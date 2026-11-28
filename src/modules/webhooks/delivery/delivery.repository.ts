import { Prisma } from "../../../generated/prisma/client";
import { prisma } from "../../../infrastructure/database/prisma";

export const webhookDeliveryRepository = {
  async claimPendingBatch(batchSize: number) {
    return prisma.$transaction(async (tx) => {
      return tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        UPDATE "WebhookDelivery"
        SET
          "status" = 'PROCESSING',
          "updatedAt" = NOW()
        WHERE "id" IN (
          SELECT "id"
          FROM "WebhookDelivery"
          WHERE
            (
              "status" = 'PENDING'
              AND "nextAttemptAt" <= NOW()
            )
            OR (
              "status" = 'PROCESSING'
              AND "updatedAt" < NOW() - INTERVAL '2 minutes'
            )
          ORDER BY "createdAt" ASC
          FOR UPDATE SKIP LOCKED
          LIMIT ${batchSize}
        )
        RETURNING "id"
      `);
    });
  },

  async claimForExecution(deliveryId: string) {
    return prisma.$transaction(async (tx) => {
      const claimed = await tx.webhookDelivery.updateMany({
        where: {
          id: deliveryId,
          status: { in: ["PENDING", "PROCESSING"] },
        },
        data: {
          status: "PROCESSING",
          attemptCount: { increment: 1 },
          lastAttemptAt: new Date(),
        },
      });

      if (claimed.count === 0) {
        return null;
      }

      return tx.webhookDelivery.findUnique({
        where: { id: deliveryId },
        include: {
          event: true,
          endpoint: true,
        },
      });
    });
  },

  findByMerchant(merchantId: string, page: number, limit: number) {
    const where = {
      endpoint: { merchantId },
    };

    return prisma.$transaction([
      prisma.webhookDelivery.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          event: {
            select: {
              id: true,
              eventType: true,
              aggregateId: true,
              createdAt: true,
            },
          },
          endpoint: {
            select: {
              id: true,
              url: true,
              status: true,
            },
          },
        },
      }),
      prisma.webhookDelivery.count({ where }),
    ]);
  },

  findByIdForMerchant(merchantId: string, deliveryId: string) {
    return prisma.webhookDelivery.findFirst({
      where: {
        id: deliveryId,
        endpoint: { merchantId },
      },
      include: {
        event: true,
        endpoint: {
          select: {
            id: true,
            url: true,
            status: true,
            subscribedEvents: true,
          },
        },
        attempts: {
          orderBy: { attemptNumber: "asc" },
        },
      },
    });
  },

  prepareReplay(merchantId: string, deliveryId: string) {
    return prisma.$transaction(async (tx) => {
      const delivery = await tx.webhookDelivery.findFirst({
        where: {
          id: deliveryId,
          endpoint: { merchantId },
        },
        include: {
          endpoint: true,
          event: true,
        },
      });

      if (!delivery) {
        return { kind: "NOT_FOUND" as const };
      }

      if (delivery.status !== "FAILED") {
        return { kind: "NOT_FAILED" as const };
      }

      if (delivery.endpoint.status !== "ACTIVE") {
        return { kind: "ENDPOINT_DISABLED" as const };
      }

      const updated = await tx.webhookDelivery.update({
        where: { id: deliveryId },
        data: {
          status: "PENDING",
          nextAttemptAt: new Date(),
          lastError: null,
        },
      });

      return { kind: "READY" as const, delivery: updated };
    });
  },
};
