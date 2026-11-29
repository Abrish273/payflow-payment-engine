import { Prisma } from "../../generated/prisma/client";
import { prisma } from "../../infrastructure/database/prisma";
import { webhookEventsService } from "../webhooks/events/events.service";

export class FinancialDiscrepancyError extends Error {
  constructor(
    public readonly code:
      | "AMOUNT_MISMATCH"
      | "CURRENCY_MISMATCH"
      | "REFERENCE_MISMATCH",
    message: string,
  ) {
    super(message);
    this.name = "FinancialDiscrepancyError";
  }
}

export interface VerifiedPaymentOutcome {
  source: "PROVIDER_RESPONSE" | "RECONCILIATION" | "MANUAL_REVIEW";
  status: "SUCCEEDED" | "FAILED";
  providerReference?: string;
  amountMinor: bigint;
  currency: string;
  errorCode?: string;
  errorMessage?: string;
}

export interface PaymentFinalizationInput {
  paymentId: string;
  attemptId?: string;
  outcome: VerifiedPaymentOutcome;
  reconciliationCaseId?: string;
}

export interface PaymentFinalizationResult {
  finalized: boolean;
  reason?: string;
  previousStatus: string;
  newStatus: string;
}

export const paymentsFinalizationService = {
  async finalize(
    input: PaymentFinalizationInput,
  ): Promise<PaymentFinalizationResult> {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw(
        Prisma.sql`SELECT "id" FROM "Payment" WHERE "id" = ${input.paymentId} FOR UPDATE`,
      );

      const payment = await tx.payment.findUnique({
        where: { id: input.paymentId },
        include: {
          attempts: {
            orderBy: { attemptNumber: "desc" },
            take: 1,
          },
        },
      });

      if (!payment) {
        throw new Error(`Payment not found: ${input.paymentId}`);
      }

      if (
        payment.status === "SUCCEEDED" ||
        payment.status === "PARTIALLY_REFUNDED" ||
        payment.status === "REFUNDED"
      ) {
        return {
          finalized: false,
          reason: "ALREADY_SUCCEEDED",
          previousStatus: payment.status,
          newStatus: payment.status,
        };
      }

      if (payment.status === "FAILED" || payment.status === "CANCELLED") {
        return {
          finalized: false,
          reason: "ALREADY_FAILED",
          previousStatus: payment.status,
          newStatus: payment.status,
        };
      }

      if (input.outcome.amountMinor !== payment.amountMinor) {
        throw new FinancialDiscrepancyError(
          "AMOUNT_MISMATCH",
          `Amount mismatch: expected ${payment.amountMinor}, got ${input.outcome.amountMinor}`,
        );
      }

      if (input.outcome.currency !== payment.currency) {
        throw new FinancialDiscrepancyError(
          "CURRENCY_MISMATCH",
          `Currency mismatch: expected ${payment.currency}, got ${input.outcome.currency}`,
        );
      }

      const targetAttempt = input.attemptId
        ? await tx.paymentAttempt.findUnique({ where: { id: input.attemptId } })
        : payment.attempts[0];

      if (
        targetAttempt?.providerReference &&
        input.outcome.providerReference &&
        targetAttempt.providerReference !== input.outcome.providerReference
      ) {
        throw new FinancialDiscrepancyError(
          "REFERENCE_MISMATCH",
          `Provider reference mismatch: expected ${targetAttempt.providerReference}, got ${input.outcome.providerReference}`,
        );
      }

      if (
        targetAttempt &&
        (targetAttempt.status === "PROCESSING" ||
          targetAttempt.status === "UNKNOWN" ||
          targetAttempt.status === "CREATED")
      ) {
        await tx.paymentAttempt.update({
          where: { id: targetAttempt.id },
          data: {
            status: input.outcome.status,
            providerReference:
              input.outcome.providerReference ?? targetAttempt.providerReference,
            errorCode: input.outcome.errorCode,
            errorMessage: input.outcome.errorMessage,
            completedAt: new Date(),
          },
        });
      } else {
        const nextAttemptNumber = (payment.attempts[0]?.attemptNumber ?? 0) + 1;
        await tx.paymentAttempt.create({
          data: {
            paymentId: payment.id,
            attemptNumber: nextAttemptNumber,
            provider: payment.provider,
            status: input.outcome.status,
            providerReference: input.outcome.providerReference,
            errorCode: input.outcome.errorCode,
            errorMessage: input.outcome.errorMessage,
            completedAt: new Date(),
          },
        });
      }

      await tx.payment.update({
        where: { id: payment.id },
        data: { status: input.outcome.status },
      });

      await webhookEventsService.createDeliveries(
        tx,
        payment.merchantId,
        input.outcome.status === "SUCCEEDED"
          ? "payment.succeeded"
          : "payment.failed",
        {
          id: payment.id,
          reference: payment.reference,
          amountMinor: payment.amountMinor.toString(),
          currency: payment.currency,
          status: input.outcome.status,
        },
      );

      if (input.reconciliationCaseId) {
        await tx.reconciliationCase.update({
          where: { id: input.reconciliationCaseId },
          data: {
            status: "RESOLVED",
            outcome:
              input.outcome.status === "SUCCEEDED"
                ? "PROVIDER_SUCCEEDED"
                : "PROVIDER_FAILED",
            providerStatus: input.outcome.status,
            providerAmount: input.outcome.amountMinor,
            providerCurrency: input.outcome.currency,
            resolvedAt: new Date(),
            lastError: null,
          },
        });
      }

      return {
        finalized: true,
        previousStatus: payment.status,
        newStatus: input.outcome.status,
      };
    });
  },
};
