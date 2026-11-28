
import { prisma } from "../../infrastructure/database/prisma";
import { Prisma } from "../../generated/prisma/client";
import { PAYMENT_PROCESSING_REQUESTED } from "../outbox/outbox.constants";

export const idempotencyRepository = {
  async reserveAndCreatePayment(params: {
    merchantId: string;
    key: string;
    requestHash: string;
    expiresAt: Date;
    paymentData: Prisma.PaymentCreateInput;
  }) {
    return prisma.$transaction(async (tx) => {
      const idempotency = await tx.idempotencyKey.create({
        data: {
          merchantId: params.merchantId,
          key: params.key,
          requestHash: params.requestHash,
          expiresAt: params.expiresAt,
          status: "PROCESSING",
        },
      });

      const payment = await tx.payment.create({
        data: params.paymentData,
      });

      await tx.outboxEvent.create({
        data: {
          aggregateType: "PAYMENT",
          aggregateId: payment.id,
          eventType: PAYMENT_PROCESSING_REQUESTED,
          payload: {
            paymentId: payment.id,
          },
        },
      });

      return { idempotency, payment };
    });
  },

  findByKey(merchantId: string, key: string) {
    return prisma.idempotencyKey.findUnique({
      where: {
        merchantId_key: {
          merchantId,
          key,
        },
      },
    });
  },

  async complete(
    id: string,
    paymentId: string,
    response: Prisma.InputJsonValue,
    responseStatus: number
  ) {
    return prisma.idempotencyKey.update({
      where: { id },
      data: {
        status: "COMPLETED",
        paymentId,
        response,
        responseStatus,
      },
    });
  },
};
