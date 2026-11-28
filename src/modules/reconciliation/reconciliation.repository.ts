import { prisma } from "../../infrastructure/database/prisma";
import { PaymentStatus } from "../../generated/prisma/client";
import { webhookEventsService } from "../webhooks/events/events.service";
import type { ReconciliationCandidate } from "./reconciliation.types";

export const reconciliationRepository = {
  async findStalePendingOrUnknown(
    thresholdMs: number,
    limit = 50,
  ): Promise<ReconciliationCandidate[]> {
    const cutoff = new Date(Date.now() - thresholdMs);

    const payments = await prisma.payment.findMany({
      where: {
        OR: [
          {
            status: "PENDING",
            updatedAt: { lte: cutoff },
          },
          {
            status: { in: ["PENDING", "PROCESSING"] },
            attempts: {
              some: {
                status: "UNKNOWN",
              },
            },
          },
        ],
      },
      include: {
        attempts: {
          orderBy: { attemptNumber: "desc" },
          take: 1,
        },
      },
      orderBy: { updatedAt: "asc" },
      take: limit,
    });

    return payments.map((payment) => ({
      paymentId: payment.id,
      merchantId: payment.merchantId,
      reference: payment.reference,
      amountMinor: payment.amountMinor,
      currency: payment.currency,
      provider: payment.provider,
      status: payment.status,
      updatedAt: payment.updatedAt,
      latestAttemptId: payment.attempts[0]?.id,
      latestAttemptStatus: payment.attempts[0]?.status,
      providerReference: payment.attempts[0]?.providerReference,
    }));
  },

  async applyConfirmedOutcome(params: {
    paymentId: string;
    attemptId?: string;
    status: Extract<PaymentStatus, "SUCCEEDED" | "FAILED">;
    providerReference?: string;
    errorCode?: string;
    errorMessage?: string;
  }) {
    return prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({
        where: { id: params.paymentId },
      });

      if (!payment) {
        return null;
      }

      if (["SUCCEEDED", "FAILED", "CANCELLED"].includes(payment.status)) {
        return payment;
      }

      if (params.attemptId) {
        await tx.paymentAttempt.update({
          where: { id: params.attemptId },
          data: {
            status: params.status,
            providerReference: params.providerReference,
            errorCode: params.errorCode,
            errorMessage: params.errorMessage,
            completedAt: new Date(),
          },
        });
      }

      const updated = await tx.payment.update({
        where: { id: params.paymentId },
        data: { status: params.status },
      });

      await webhookEventsService.createDeliveries(
        tx,
        payment.merchantId,
        params.status === "SUCCEEDED" ? "payment.succeeded" : "payment.failed",
        {
          id: payment.id,
          reference: payment.reference,
          amountMinor: payment.amountMinor.toString(),
          currency: payment.currency,
          status: params.status,
        },
      );

      return updated;
    });
  },
};
