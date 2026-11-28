import { prisma } from "../../infrastructure/database/prisma";
import {
  Prisma,
  PaymentStatus,
  PaymentProvider,
  PaymentAttemptStatus,
} from "../../generated/prisma/client";

export const paymentsRepository = {
  create(data: Prisma.PaymentCreateInput) {
    return prisma.payment.create({
      data,
      include: {
        attempts: true,
      },
    });
  },

  findById(id: string, merchantId: string) {
    return prisma.payment.findFirst({
      where: {
        id,
        merchantId,
      },
      include: {
        attempts: {
          orderBy: { attemptNumber: "asc" },
        },
      },
    });
  },

  findByReference(reference: string, merchantId: string) {
    return prisma.payment.findFirst({
      where: {
        reference,
        merchantId,
      },
      include: {
        attempts: true,
      },
    });
  },

  updatePaymentStatus(id: string, status: PaymentStatus) {
    return prisma.payment.update({
      where: { id },
      data: { status },
    });
  },

  createAttempt(data: {
    paymentId: string;
    attemptNumber: number;
    provider: PaymentProvider;
    status: PaymentAttemptStatus;
  }) {
    return prisma.paymentAttempt.create({
      data,
    });
  },

  updateAttempt(
    id: string,
    data: {
      status: PaymentAttemptStatus;
      providerReference?: string;
      errorCode?: string;
      errorMessage?: string;
      completedAt?: Date;
    },
  ) {
    return prisma.paymentAttempt.update({
      where: { id },
      data,
    });
  },

  list(params: {
    merchantId: string;
    page: number;
    limit: number;
    status?: PaymentStatus;
    customerId?: string;
  }) {
    const where: Prisma.PaymentWhereInput = {
      merchantId: params.merchantId,
      ...(params.status && { status: params.status }),
      ...(params.customerId && {
        customerId: params.customerId,
      }),
    };

    return prisma.$transaction([
      prisma.payment.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (params.page - 1) * params.limit,
        take: params.limit,
        include: {
          attempts: true,
        },
      }),
      prisma.payment.count({ where }),
    ]);
  },
};
