
import { prisma } from "../../infrastructure/database/prisma";
import { Prisma } from "../../generated/prisma/client";
import { webhookEventsService } from "../webhooks/events/events.service";
import { AppError } from "../../common/errors/app-error";
import { generateRefundReference } from "./refunds.utils";

export class RefundLimitError extends AppError {
  constructor(message: string, code: string) {
    const statusCode = code === "PAYMENT_NOT_FOUND" ? 404 : 400;
    super(message, statusCode, code);
    this.name = "RefundLimitError";
  }
}

export const refundsRepository = {
  async reserveRefund(params: {
    paymentId: string;
    merchantId: string;
    amountMinor: bigint;
    reason?: string;
  }) {
    return prisma.$transaction(async (tx) => {
      // Lock this payment row until the transaction completes.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id
        FROM "Payment"
        WHERE id = ${params.paymentId}
          AND "merchantId" = ${params.merchantId}
        FOR UPDATE
      `;

      if (locked.length === 0) {
        throw new RefundLimitError(
          "Payment not found",
          "PAYMENT_NOT_FOUND"
        );
      }

      const payment = await tx.payment.findUnique({
        where: { id: params.paymentId },
      });

      if (!payment) {
        throw new RefundLimitError(
          "Payment not found",
          "PAYMENT_NOT_FOUND"
        );
      }

      if (payment.status !== "SUCCEEDED" &&
          payment.status !== "PARTIALLY_REFUNDED") {
        throw new RefundLimitError(
          "Only successfully captured payments can be refunded",
          "PAYMENT_NOT_REFUNDABLE"
        );
      }

      const available =
        payment.amountMinor -
        payment.refundedAmountMinor -
        payment.reservedRefundMinor;

      if (params.amountMinor > available) {
        throw new RefundLimitError(
          "Refund amount exceeds the remaining refundable balance",
          "REFUND_AMOUNT_EXCEEDED"
        );
      }

      const refund = await tx.refund.create({
        data: {
          reference: generateRefundReference(),
          paymentId: payment.id,
          merchantId: params.merchantId,
          amountMinor: params.amountMinor,
          currency: payment.currency,
          reason: params.reason,
          status: "PROCESSING",
        },
      });

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          reservedRefundMinor: {
            increment: params.amountMinor,
          },
        },
      });

      const attempt = await tx.refundAttempt.create({
        data: {
          refundId: refund.id,
          attemptNumber: 1,
          provider: payment.provider,
          status: "PROCESSING",
        },
      });

      return {
        refund,
        attempt,
        payment,
      };
    }, {
      isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
    });
  },

  async findById(id: string, merchantId: string) {
    return prisma.refund.findFirst({
      where: { id, merchantId },
      include: {
        attempts: {
          orderBy: { attemptNumber: "asc" },
        },
      },
    });
  },

  async findByReference(reference: string, merchantId: string) {
    return prisma.refund.findFirst({
      where: { reference, merchantId },
      include: { attempts: true },
    });
  },

  async list(params: {
    merchantId: string;
    page: number;
    limit: number;
    status?: "REQUESTED" | "PROCESSING" | "SUCCEEDED" | "FAILED";
  }) {
    const where = {
      merchantId: params.merchantId,
      ...(params.status && { status: params.status }),
    };

    return prisma.$transaction([
      prisma.refund.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
        include: { attempts: true },
      }),
      prisma.refund.count({ where }),
    ]);
  },

  async finalizeRefund(params: {
    refundId: string;
    attemptId: string;
    status: "SUCCEEDED" | "FAILED" | "PENDING";
    providerReference?: string;
    errorCode?: string;
    errorMessage?: string;
  }) {
    return prisma.$transaction(async (tx) => {
      const refund = await tx.refund.findUnique({
        where: { id: params.refundId },
      });

      if (!refund) {
        throw new Error("Refund not found");
      }

      // Lock the original payment row so finalization serializes with reservations.
      await tx.$queryRaw`
        SELECT id
        FROM "Payment"
        WHERE id = ${refund.paymentId}
        FOR UPDATE
      `;

      const payment = await tx.payment.findUnique({
        where: { id: refund.paymentId },
      });

      if (!payment) {
        throw new Error("Original payment not found");
      }

      const attempt = await tx.refundAttempt.findUnique({
        where: { id: params.attemptId },
      });

      if (!attempt) {
        throw new Error("Refund attempt not found");
      }

      // Prevent a second finalization from changing balances again.
      if (refund.status !== "PROCESSING") {
        return refund;
      }

      await tx.refundAttempt.update({
        where: { id: attempt.id },
        data: {
          status:
            params.status === "PENDING"
              ? "UNKNOWN"
              : params.status,
          providerReference: params.providerReference,
          errorCode: params.errorCode,
          errorMessage: params.errorMessage,
          completedAt:
            params.status === "PENDING"
              ? null
              : new Date(),
        },
      });

      if (params.status === "PENDING") {
        return tx.refund.update({
          where: { id: refund.id },
          data: {
            status: "PROCESSING",
          },
        });
      }

      if (params.status === "FAILED") {
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            reservedRefundMinor: {
              decrement: refund.amountMinor,
            },
          },
        });

        const failedRefund = await tx.refund.update({
          where: { id: refund.id },
          data: {
            status: "FAILED",
            failureCode: params.errorCode,
            failureMessage: params.errorMessage,
          },
        });

        await webhookEventsService.createDeliveries(
          tx,
          refund.merchantId,
          "refund.failed",
          {
            id: failedRefund.id,
            paymentId: failedRefund.paymentId,
            reference: failedRefund.reference,
            amountMinor: failedRefund.amountMinor.toString(),
            currency: failedRefund.currency,
            status: "FAILED",
          },
        );

        return failedRefund;
      }

      const updatedPayment = await tx.payment.update({
        where: { id: payment.id },
        data: {
          reservedRefundMinor: {
            decrement: refund.amountMinor,
          },
          refundedAmountMinor: {
            increment: refund.amountMinor,
          },
        },
      });

      const fullyRefunded =
        updatedPayment.refundedAmountMinor ===
        updatedPayment.amountMinor;

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: fullyRefunded
            ? "REFUNDED"
            : "PARTIALLY_REFUNDED",
        },
      });

      const succeededRefund = await tx.refund.update({
        where: { id: refund.id },
        data: {
          status: "SUCCEEDED",
          providerReference: params.providerReference,
        },
      });

      await webhookEventsService.createDeliveries(
        tx,
        refund.merchantId,
        "refund.succeeded",
        {
          id: succeededRefund.id,
          paymentId: succeededRefund.paymentId,
          reference: succeededRefund.reference,
          amountMinor: succeededRefund.amountMinor.toString(),
          currency: succeededRefund.currency,
          status: "SUCCEEDED",
        },
      );

      return succeededRefund;
    });
  },
};
