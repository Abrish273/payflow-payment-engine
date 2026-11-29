import { prisma } from "../../src/infrastructure/database/prisma";

export async function cleanupPaymentFixtures(prefix = "it_") {
  const payments = await prisma.payment.findMany({
    where: { reference: { startsWith: prefix } },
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

    await prisma.idempotencyKey.deleteMany({
      where: { paymentId: { in: paymentIds } },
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
}

export async function cleanupMerchantByEmail(email: string) {
  const merchant = await prisma.merchant.findUnique({
    where: { email },
    select: { id: true },
  });

  if (!merchant) return;

  await prisma.webhookAttempt.deleteMany({
    where: { delivery: { endpoint: { merchantId: merchant.id } } },
  });
  await prisma.webhookDelivery.deleteMany({
    where: { endpoint: { merchantId: merchant.id } },
  });
  await prisma.webhookEndpoint.deleteMany({
    where: { merchantId: merchant.id },
  });
  await prisma.idempotencyKey.deleteMany({
    where: { merchantId: merchant.id },
  });
  await prisma.apiKey.deleteMany({
    where: { merchantId: merchant.id },
  });
  await prisma.merchant.delete({
    where: { id: merchant.id },
  });
}
