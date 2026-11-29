import { prisma } from "../../infrastructure/database/prisma";
import { providersService } from "../providers/providers.service";
import { logger } from "../../config/logger";
import { webhookEventsService } from "../webhooks/events/events.service";
import { paymentsFinalizationService } from "./payments-finalization.service";

export const paymentsProcessingService = {
  async processPayment(paymentId: string) {
    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        attempts: {
          orderBy: { attemptNumber: "desc" },
          take: 1,
        },
      },
    });

    if (!payment) {
      throw new Error(`Payment not found: ${paymentId}`);
    }

    // Never initiate another provider operation for a completed payment.
    if (
      ["SUCCEEDED", "FAILED", "CANCELLED", "PARTIALLY_REFUNDED", "REFUNDED"].includes(
        payment.status,
      )
    ) {
      return payment;
    }

    // A previous attempt with an uncertain outcome needs reconciliation,
    // not an automatic second charge.
    if (
      payment.status === "PENDING" ||
      payment.attempts.some((a) => a.status === "UNKNOWN")
    ) {
      logger.warn(
        { paymentId },
        "Payment requires reconciliation; skipping provider retry",
      );

      return payment;
    }

    const attemptNumber =
      (payment.attempts[0]?.attemptNumber ?? 0) + 1;

    // Atomic database-level claim to prevent two workers racing.
    const attempt = await prisma.$transaction(async (tx) => {
      const claimed = await tx.payment.updateMany({
        where: { id: paymentId, status: "CREATED" },
        data: { status: "PROCESSING" },
      });

      if (claimed.count === 0) {
        return null;
      }

      return tx.paymentAttempt.create({
        data: {
          paymentId,
          attemptNumber,
          provider: payment.provider,
          status: "PROCESSING",
          startedAt: new Date(),
        },
      });
    });

    if (!attempt) {
      return prisma.payment.findUnique({
        where: { id: paymentId },
        include: { attempts: true },
      });
    }

    try {
      const result = await providersService.initiate(payment.provider, {
        paymentId: payment.id,
        reference: payment.reference,
        amountMinor: payment.amountMinor,
        currency: payment.currency,
        paymentMethod: payment.paymentMethod,
        customerId: payment.customerId,
        customerEmail: payment.customerEmail,
        description: payment.description,
      });

      if (result.status === "SUCCEEDED" || result.status === "FAILED") {
        await paymentsFinalizationService.finalize({
          paymentId: payment.id,
          attemptId: attempt.id,
          outcome: {
            source: "PROVIDER_RESPONSE",
            status: result.status,
            providerReference: result.providerReference,
            amountMinor: payment.amountMinor,
            currency: payment.currency,
            errorCode: result.errorCode,
            errorMessage: result.errorMessage,
          },
        });
      } else {
        await prisma.$transaction(async (tx) => {
          await tx.paymentAttempt.update({
            where: { id: attempt.id },
            data: {
              status: "PROCESSING",
              providerReference: result.providerReference,
              errorCode: result.errorCode,
              errorMessage: result.errorMessage,
              completedAt: null,
            },
          });

          await tx.payment.update({
            where: { id: paymentId },
            data: {
              status: "PENDING",
            },
          });

          await webhookEventsService.createDeliveries(
            tx,
            payment.merchantId,
            "payment.pending",
            {
              id: payment.id,
              reference: payment.reference,
              amountMinor: payment.amountMinor.toString(),
              currency: payment.currency,
              status: "PENDING",
            },
          );
        });
      }

      return prisma.payment.findUnique({
        where: { id: paymentId },
        include: { attempts: true },
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown provider error";

      logger.error(
        { paymentId, attemptId: attempt.id, error: message },
        "Provider outcome is uncertain",
      );

      await prisma.$transaction(async (tx) => {
        await tx.paymentAttempt.update({
          where: { id: attempt.id },
          data: {
            status: "UNKNOWN",
            errorMessage: message,
            completedAt: new Date(),
          },
        });

        await tx.payment.update({
          where: { id: paymentId },
          data: { status: "PENDING" },
        });

        await webhookEventsService.createDeliveries(
          tx,
          payment.merchantId,
          "payment.pending",
          {
            id: payment.id,
            reference: payment.reference,
            amountMinor: payment.amountMinor.toString(),
            currency: payment.currency,
            status: "PENDING",
          },
        );
      });

      // Do not throw an error that causes BullMQ to initiate another
      // provider operation. This outcome needs reconciliation.
      return prisma.payment.findUnique({
        where: { id: paymentId },
        include: { attempts: true },
      });
    }
  },
};
