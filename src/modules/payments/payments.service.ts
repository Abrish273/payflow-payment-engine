import { randomBytes } from "node:crypto";
import { Prisma } from "../../generated/prisma/client";
import { paymentsRepository } from "./payments.repository";
import type { CreatePaymentInput, ListPaymentsInput } from "./payments.validation";
import { AppError } from "../../common/errors/app-error";
import { serializePayment } from "./payments.serializer";
import { idempotencyService } from "../idempotency/idempotency.service";
import { idempotencyRepository } from "../idempotency/idempotency.repository";

function generatePaymentReference(): string {
  return `PF-${randomBytes(8).toString("hex").toUpperCase()}`;
}

export const paymentsService = {
  async create(merchantId: string, input: CreatePaymentInput, key: string) {
    if (!Number.isSafeInteger(input.amountMinor)) {
      throw new AppError(
        "Amount must be a safe integer",
        400,
        "INVALID_AMOUNT",
      );
    }

    const requestHash = idempotencyService.createHash(input);

    const reservation = await idempotencyService.reserve({
      merchantId,
      key,
      requestHash,
      paymentData: {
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
        metadata: input.metadata as Prisma.InputJsonValue,
      },
    });

    if (reservation.replay) {
      return {
        replay: true,
        status: reservation.responseStatus,
        data: reservation.response,
      };
    }

    const { payment, idempotency } = reservation;

    const createdPayment = await paymentsRepository.findById(
      payment.id,
      merchantId,
    );

    if (!createdPayment) {
      throw new Error("Created payment could not be retrieved");
    }

    const response = serializePayment(createdPayment);

    await idempotencyRepository.complete(
      idempotency.id,
      payment.id,
      response as Prisma.InputJsonValue,
      202,
    );

    return {
      replay: false,
      status: 202,
      data: response,
    };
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
