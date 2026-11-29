import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { app } from "../../src/app";
import { prisma } from "../../src/infrastructure/database/prisma";
import { paymentsProcessingService } from "../../src/modules/payments/payments-processing.service";
import { reconciliationService } from "../../src/modules/reconciliation/reconciliation.service";
import { cleanupE2EMerchant, createE2EMerchant } from "./helpers/fixtures";

describe("Payment lifecycle E2E", () => {
  let merchantAId: string;
  let merchantAApiKey: string;
  let merchantBId: string;
  let merchantBApiKey: string;

  beforeAll(async () => {
    const fixtureA = await createE2EMerchant("E2E Merchant A");
    merchantAId = fixtureA.merchant.id;
    merchantAApiKey = fixtureA.apiKey;

    const fixtureB = await createE2EMerchant("E2E Merchant B");
    merchantBId = fixtureB.merchant.id;
    merchantBApiKey = fixtureB.apiKey;
  });

  afterAll(async () => {
    await cleanupE2EMerchant(merchantAId);
    await cleanupE2EMerchant(merchantBId);
  });

  it("creates, processes, and emits a webhook event for a successful payment", async () => {
    const response = await request(app)
      .post("/api/v1/payments")
      .set("Authorization", `Bearer ${merchantAApiKey}`)
      .set("Idempotency-Key", "e2e_payment_success_001")
      .send({
        amountMinor: 250000,
        currency: "ETB",
        paymentMethod: "MOBILE_MONEY",
        provider: "MOCK_TELEBIRR",
      });

    expect(response.status).toBe(202);
    const paymentId = response.body.data?.id as string;
    expect(paymentId).toBeDefined();
    expect(response.body.data?.status).toBe("CREATED");

    const outbox = await prisma.outboxEvent.findFirst({
      where: { aggregateId: paymentId },
    });
    expect(outbox).not.toBeNull();
    expect(outbox?.eventType).toBe("PAYMENT_PROCESSING_REQUESTED");

    await paymentsProcessingService.processPayment(paymentId);

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
    });
    expect(payment?.status).toBe("SUCCEEDED");
    expect(payment?.merchantId).toBe(merchantAId);

    const events = await prisma.webhookEvent.findMany({
      where: {
        aggregateId: paymentId,
        eventType: "payment.succeeded",
      },
    });
    expect(events).toHaveLength(1);
  });

  it("enforces idempotency replay and rejects payload mismatch", async () => {
    const payload = {
      amountMinor: 50000,
      currency: "ETB",
      paymentMethod: "MOBILE_MONEY",
      provider: "MOCK_TELEBIRR",
    };

    const first = await request(app)
      .post("/api/v1/payments")
      .set("Authorization", `Bearer ${merchantAApiKey}`)
      .set("Idempotency-Key", "e2e_duplicate_001")
      .send(payload);

    const second = await request(app)
      .post("/api/v1/payments")
      .set("Authorization", `Bearer ${merchantAApiKey}`)
      .set("Idempotency-Key", "e2e_duplicate_001")
      .send(payload);

    expect(first.status).toBe(202);
    expect(second.status).toBe(202);
    expect(first.body.data.id).toBe(second.body.data.id);

    const conflict = await request(app)
      .post("/api/v1/payments")
      .set("Authorization", `Bearer ${merchantAApiKey}`)
      .set("Idempotency-Key", "e2e_duplicate_001")
      .send({ ...payload, amountMinor: 99999 });

    expect(conflict.status).toBe(409);
  });

  it("enforces merchant isolation on payment retrieval", async () => {
    const created = await request(app)
      .post("/api/v1/payments")
      .set("Authorization", `Bearer ${merchantBApiKey}`)
      .set("Idempotency-Key", "e2e_isolation_001")
      .send({
        amountMinor: 15000,
        currency: "ETB",
        paymentMethod: "MOBILE_MONEY",
        provider: "MOCK_TELEBIRR",
      });

    const paymentBId = created.body.data.id as string;

    const unauthorized = await request(app)
      .get(`/api/v1/payments/${paymentBId}`)
      .set("Authorization", `Bearer ${merchantAApiKey}`);

    expect([403, 404]).toContain(unauthorized.status);
  });

  it("recovers a pending payment via reconciliation without duplicate events", async () => {
    const reference = `E2E-REC-${Date.now()}`;
    const payment = await prisma.payment.create({
      data: {
        merchantId: merchantAId,
        reference,
        amountMinor: 250000n,
        currency: "ETB",
        paymentMethod: "MOBILE_MONEY",
        provider: "MOCK_TELEBIRR",
        status: "PENDING",
      },
    });

    await prisma.mockProviderTransaction.create({
      data: {
        provider: "MOCK_TELEBIRR",
        paymentReference: reference,
        providerReference: `TEL-${reference}`,
        status: "SUCCEEDED",
        amountMinor: 250000n,
        currency: "ETB",
      },
    });

    await reconciliationService.discoverCases();
    const recCase = await prisma.reconciliationCase.findUnique({
      where: { paymentId: payment.id },
    });
    expect(recCase).not.toBeNull();

    await reconciliationService.reconcileCase(recCase!.id);
    // Run a second time to verify idempotency.
    await reconciliationService.reconcileCase(recCase!.id);

    const updatedPayment = await prisma.payment.findUnique({
      where: { id: payment.id },
    });
    expect(updatedPayment?.status).toBe("SUCCEEDED");

    const updatedCase = await prisma.reconciliationCase.findUnique({
      where: { id: recCase!.id },
    });
    expect(updatedCase?.status).toBe("RESOLVED");

    const events = await prisma.webhookEvent.findMany({
      where: { aggregateId: payment.id, eventType: "payment.succeeded" },
    });
    expect(events).toHaveLength(1);
  });
});
