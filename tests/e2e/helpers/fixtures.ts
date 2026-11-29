import { randomUUID } from "node:crypto";
import { prisma } from "../../../src/infrastructure/database/prisma";
import {
  generateApiKey,
  hashApiKey,
} from "../../../src/modules/api-keys/api-key.utils";

export async function createE2EMerchant(label = "E2E Test Merchant") {
  const rawKey = generateApiKey("test");
  const email = `e2e-${randomUUID()}@payflow.test`;

  const merchant = await prisma.merchant.create({
    data: {
      name: label,
      email,
      status: "ACTIVE",
    },
  });

  await prisma.apiKey.create({
    data: {
      merchantId: merchant.id,
      name: `${label} key`,
      keyPrefix: rawKey.slice(0, 12),
      keyHash: hashApiKey(rawKey),
      environment: "TEST",
    },
  });

  return { merchant, apiKey: rawKey };
}

export async function cleanupE2EMerchant(merchantId: string) {
  const payments = await prisma.payment.findMany({
    where: { merchantId },
    select: { id: true, reference: true },
  });

  const paymentIds = payments.map((p) => p.id);
  const references = payments.map((p) => p.reference);

  if (paymentIds.length > 0) {
    await prisma.reconciliationRecord.deleteMany({
      where: { case: { paymentId: { in: paymentIds } } },
    });
    await prisma.reconciliationCase.deleteMany({
      where: { paymentId: { in: paymentIds } },
    });
    await prisma.refundAttempt.deleteMany({
      where: { refund: { paymentId: { in: paymentIds } } },
    });
    await prisma.refund.deleteMany({
      where: { paymentId: { in: paymentIds } },
    });
    await prisma.paymentAttempt.deleteMany({
      where: { paymentId: { in: paymentIds } },
    });
    await prisma.outboxEvent.deleteMany({
      where: { aggregateId: { in: paymentIds } },
    });
    await prisma.webhookAttempt.deleteMany({
      where: { delivery: { event: { aggregateId: { in: paymentIds } } } },
    });
    await prisma.webhookDelivery.deleteMany({
      where: { event: { aggregateId: { in: paymentIds } } },
    });
    await prisma.webhookEvent.deleteMany({
      where: { aggregateId: { in: paymentIds } },
    });
    await prisma.payment.deleteMany({
      where: { id: { in: paymentIds } },
    });
  }

  if (references.length > 0) {
    await prisma.mockProviderTransaction.deleteMany({
      where: { paymentReference: { in: references } },
    });
  }

  await prisma.webhookAttempt.deleteMany({
    where: { delivery: { endpoint: { merchantId } } },
  });
  await prisma.webhookDelivery.deleteMany({
    where: { endpoint: { merchantId } },
  });
  await prisma.webhookEndpoint.deleteMany({
    where: { merchantId },
  });
  await prisma.idempotencyKey.deleteMany({
    where: { merchantId },
  });
  await prisma.apiKey.deleteMany({
    where: { merchantId },
  });
  await prisma.merchant.delete({
    where: { id: merchantId },
  });
}
