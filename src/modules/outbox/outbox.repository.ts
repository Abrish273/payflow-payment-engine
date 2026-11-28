import { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../infrastructure/database/prisma";

export const outboxRepository = {
  async claimBatch(batchSize: number) {
    return prisma.$transaction(async (tx) => {
      const events = await tx.$queryRaw<
        Array<{
          id: string;
          aggregateId: string;
          eventType: string;
          payload: Prisma.JsonValue;
          attempts: number;
        }>
      >(Prisma.sql`
        UPDATE "OutboxEvent"
        SET
          "status" = 'PROCESSING',
          "lockedAt" = NOW(),
          "attempts" = "attempts" + 1,
          "updatedAt" = NOW()
        WHERE "id" IN (
          SELECT "id"
          FROM "OutboxEvent"
          WHERE
            (
              "status" = 'PENDING'
              AND "availableAt" <= NOW()
            )
            OR (
              "status" = 'PROCESSING'
              AND "lockedAt" < NOW() - INTERVAL '2 minutes'
            )
          ORDER BY "createdAt"
          FOR UPDATE SKIP LOCKED
          LIMIT ${batchSize}
        )
        RETURNING
          "id",
          "aggregateId",
          "eventType",
          "payload",
          "attempts"
      `);

      return events;
    });
  },

  async markProcessed(id: string) {
    return prisma.outboxEvent.update({
      where: { id },
      data: {
        status: "PROCESSED",
        processedAt: new Date(),
        lockedAt: null,
        lastError: null,
      },
    });
  },

  async retryLater(id: string, error: string, delayMs: number) {
    return prisma.outboxEvent.update({
      where: { id },
      data: {
        status: "PENDING",
        lockedAt: null,
        availableAt: new Date(Date.now() + delayMs),
        lastError: error.slice(0, 2000),
      },
    });
  },

  async markFailed(id: string, error: string) {
    return prisma.outboxEvent.update({
      where: { id },
      data: {
        status: "FAILED",
        lockedAt: null,
        lastError: error.slice(0, 2000),
      },
    });
  },
};
