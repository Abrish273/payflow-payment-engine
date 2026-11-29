import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../../src/infrastructure/database/prisma";
import { paymentsRepository } from "../../../src/modules/payments/payments.repository";
import { paymentsService } from "../../../src/modules/payments/payments.service";
import {
  cleanupMerchantByEmail,
  cleanupPaymentFixtures,
} from "../../fixtures/cleanup";

describe("Payment repository & idempotency integration", () => {
  const testEmail = "it-merchant@payflow.test";
  let merchantId: string;

  beforeAll(async () => {
    await cleanupPaymentFixtures("it_");
    await cleanupMerchantByEmail(testEmail);

    const merchant = await prisma.merchant.create({
      data: {
        name: "IT Merchant",
        email: testEmail,
        status: "ACTIVE",
      },
    });
    merchantId = merchant.id;
  });

  beforeEach(async () => {
    await cleanupPaymentFixtures("it_");
  });

  afterEach(async () => {
    await cleanupPaymentFixtures("it_");
  });

  afterAll(async () => {
    await cleanupPaymentFixtures("it_");
    await cleanupMerchantByEmail(testEmail);
  });

  it("persists and retrieves a payment with BigInt minor units", async () => {
    const payment = await paymentsRepository.create({
      reference: "it_payment_repository_001",
      amountMinor: 250000n,
      currency: "ETB",
      paymentMethod: "MOBILE_MONEY",
      provider: "MOCK_TELEBIRR",
      status: "CREATED",
      merchant: {
        connect: { id: merchantId },
      },
    });

    const stored = await prisma.payment.findUnique({
      where: { id: payment.id },
    });

    expect(stored).not.toBeNull();
    expect(stored?.reference).toBe("it_payment_repository_001");
    expect(stored?.amountMinor).toBe(250000n);
    expect(stored?.status).toBe("CREATED");
  });

  it("does not create duplicate payments for the same idempotency key", async () => {
    const idempotencyKey = "it_idempotency_001";
    const input = {
      amountMinor: 10000,
      currency: "ETB",
      paymentMethod: "MOBILE_MONEY" as const,
      provider: "MOCK_TELEBIRR" as const,
    };

    const first = await paymentsService.create(
      merchantId,
      input,
      idempotencyKey,
    );
    const second = await paymentsService.create(
      merchantId,
      input,
      idempotencyKey,
    );

    expect(first.replay).toBe(false);
    expect(second.replay).toBe(true);
    expect((first.data as { id: string }).id).toBe(
      (second.data as { id: string }).id,
    );

    const count = await prisma.payment.count({
      where: {
        id: (first.data as { id: string }).id,
        merchantId,
      },
    });
    expect(count).toBe(1);
  });
});
