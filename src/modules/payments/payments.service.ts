import { randomBytes } from "node:crypto";
import { paymentsRepository } from "./payments.repository";
import type { CreatePaymentInput, ListPaymentsInput } from "./payments.validation";
import { AppError } from "../../common/errors/app-error";
import { serializePayment } from "./payments.serializer";
import { providersService } from "../providers/providers.service";

function generatePaymentReference(): string {
  return `PF-${randomBytes(8).toString("hex").toUpperCase()}`;
}

export const paymentsService = {
  async create(merchantId: string, input: CreatePaymentInput) {
    if (!Number.isSafeInteger(input.amountMinor)) {
      throw new AppError(
        "Amount must be a safe integer",
        400,
        "INVALID_AMOUNT",
      );
    }

    const payment = await paymentsRepository.create({
      reference: generatePaymentReference(),
      amountMinor: BigInt(input.amountMinor),
      currency: input.currency,
      paymentMethod: input.paymentMethod,
      provider: input.provider,
      status: "CREATED",
      merchant: {
        connect: { id: merchantId },
      },
      customerId: input.customerId,
      customerEmail: input.customerEmail,
      description: input.description,
      metadata: input.metadata as any,
    });

    await paymentsRepository.updatePaymentStatus(payment.id, "PROCESSING");

    const attempt = await paymentsRepository.createAttempt({
      paymentId: payment.id,
      attemptNumber: 1,
      provider: input.provider,
      status: "PROCESSING",
    });

    try {
      const result = await providersService.initiate(input.provider, {
        paymentId: payment.id,
        reference: payment.reference,
        amountMinor: payment.amountMinor,
        currency: payment.currency,
        paymentMethod: payment.paymentMethod,
        customerId: payment.customerId,
        customerEmail: payment.customerEmail,
        description: payment.description,
      });

      const paymentStatus = {
        SUCCEEDED: "SUCCEEDED",
        FAILED: "FAILED",
        PENDING: "PENDING",
      } as const;

      const attemptStatus = {
        SUCCEEDED: "SUCCEEDED",
        FAILED: "FAILED",
        PENDING: "PROCESSING",
      } as const;

      await paymentsRepository.updateAttempt(attempt.id, {
        status: attemptStatus[result.status],
        providerReference: result.providerReference,
        errorCode: result.errorCode,
        errorMessage: result.errorMessage,
        completedAt: result.status === "PENDING" ? undefined : new Date(),
      });

      await paymentsRepository.updatePaymentStatus(
        payment.id,
        paymentStatus[result.status],
      );
    } catch (error) {
      await paymentsRepository.updateAttempt(attempt.id, {
        status: "FAILED",
        errorCode:
          error instanceof AppError ? error.code : "PROVIDER_PROCESSING_ERROR",
        errorMessage:
          error instanceof Error
            ? error.message
            : "Provider processing failed",
        completedAt: new Date(),
      });

      await paymentsRepository.updatePaymentStatus(payment.id, "FAILED");
    }

    const updatedPayment = await paymentsRepository.findById(
      payment.id,
      merchantId,
    );

    return serializePayment(updatedPayment);
  },

  async getById(paymentId: string, merchantId: string) {
    const payment = await paymentsRepository.findById(paymentId, merchantId);

    if (!payment) {
      throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");
    }

    return serializePayment(payment);
  },

  async getByReference(reference: string, merchantId: string) {
    const payment = await paymentsRepository.findByReference(
      reference,
      merchantId,
    );

    if (!payment) {
      throw new AppError("Payment not found", 404, "PAYMENT_NOT_FOUND");
    }

    return serializePayment(payment);
  },

  async list(merchantId: string, filters: ListPaymentsInput) {
    const [payments, total] = await paymentsRepository.list({
      merchantId,
      ...filters,
    });

    return {
      data: payments.map(serializePayment),
      pagination: {
        page: filters.page,
        limit: filters.limit,
        total,
        totalPages: Math.ceil(total / filters.limit),
      },
    };
  },
};
