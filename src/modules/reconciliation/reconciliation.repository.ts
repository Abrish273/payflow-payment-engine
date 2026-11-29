import {
  Prisma,
  ReconciliationOutcome,
  ReconciliationStatus,
} from "../../generated/prisma/client";
import { prisma } from "../../infrastructure/database/prisma";

export interface ReconciliationCaseFilters {
  status?: ReconciliationStatus;
  provider?: string;
  outcome?: ReconciliationOutcome;
  createdFrom?: Date;
  createdTo?: Date;
  lastCheckedFrom?: Date;
  lastCheckedTo?: Date;
  paymentReference?: string;
  currency?: string;
  page: number;
  limit: number;
}

export const reconciliationRepository = {
  findEligiblePayments(limit = 50) {
    return prisma.payment.findMany({
      where: {
        status: { in: ["PENDING", "PROCESSING"] },
        reconciliationCase: { is: null },
      },
      orderBy: { createdAt: "asc" },
      take: limit,
    });
  },

  findDueCases(limit = 50) {
    return prisma.reconciliationCase.findMany({
      where: {
        status: { in: ["OPEN", "PROCESSING"] },
        nextCheckAt: { lte: new Date() },
      },
      orderBy: { nextCheckAt: "asc" },
      take: limit,
    });
  },

  findCaseById(id: string) {
    return prisma.reconciliationCase.findUnique({
      where: { id },
      include: {
        payment: {
          include: {
            attempts: {
              orderBy: { attemptNumber: "desc" },
              take: 1,
            },
          },
        },
        records: {
          orderBy: { checkedAt: "desc" },
        },
      },
    });
  },

  createCase(data: {
    paymentId: string;
    provider: string;
    internalStatus: string;
    internalAmount: bigint;
    internalCurrency: string;
  }) {
    return prisma.reconciliationCase.create({
      data: {
        ...data,
        status: "OPEN",
        nextCheckAt: new Date(),
      },
    });
  },

  recordCheck(
    caseId: string,
    data: {
      attemptNumber: number;
      outcome: ReconciliationOutcome;
      internalStatus?: string;
      providerStatus?: string;
      internalAmount?: bigint;
      providerAmount?: bigint;
      providerReference?: string;
      responseSnapshot?: Prisma.InputJsonValue;
      errorMessage?: string;
      durationMs?: number;
    },
  ) {
    return prisma.reconciliationRecord.create({
      data: {
        caseId,
        ...data,
      },
    });
  },

  updateCase(caseId: string, data: Prisma.ReconciliationCaseUpdateInput) {
    return prisma.reconciliationCase.update({
      where: { id: caseId },
      data,
    });
  },

  listCases(filters: ReconciliationCaseFilters) {
    const where: Prisma.ReconciliationCaseWhereInput = {
      ...(filters.status && { status: filters.status }),
      ...(filters.provider && { provider: filters.provider }),
      ...(filters.outcome && { outcome: filters.outcome }),
      ...(filters.currency && { internalCurrency: filters.currency }),
      ...(filters.paymentReference && {
        payment: {
          reference: filters.paymentReference,
        },
      }),
      ...((filters.createdFrom || filters.createdTo) && {
        createdAt: {
          ...(filters.createdFrom && { gte: filters.createdFrom }),
          ...(filters.createdTo && { lte: filters.createdTo }),
        },
      }),
      ...((filters.lastCheckedFrom || filters.lastCheckedTo) && {
        lastCheckedAt: {
          ...(filters.lastCheckedFrom && { gte: filters.lastCheckedFrom }),
          ...(filters.lastCheckedTo && { lte: filters.lastCheckedTo }),
        },
      }),
    };

    return prisma.$transaction([
      prisma.reconciliationCase.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (filters.page - 1) * filters.limit,
        take: filters.limit,
        include: {
          payment: {
            select: {
              id: true,
              reference: true,
              status: true,
              amountMinor: true,
              currency: true,
              provider: true,
            },
          },
        },
      }),
      prisma.reconciliationCase.count({ where }),
    ]);
  },

  async getSummaryMetrics() {
    const [
      totalCases,
      byStatus,
      byOutcome,
      resolvedCases,
      totalRecords,
      errorRecords,
    ] = await prisma.$transaction([
      prisma.reconciliationCase.count(),
      prisma.reconciliationCase.groupBy({
        by: ["status"],
        orderBy: { status: "asc" },
        _count: { _all: true },
      }),
      prisma.reconciliationCase.groupBy({
        by: ["outcome"],
        orderBy: { outcome: "asc" },
        _count: { _all: true },
      }),
      prisma.reconciliationCase.findMany({
        where: {
          status: "RESOLVED",
          resolvedAt: { not: null },
        },
        select: {
          createdAt: true,
          resolvedAt: true,
        },
        take: 1000,
        orderBy: { resolvedAt: "desc" },
      }),
      prisma.reconciliationRecord.count(),
      prisma.reconciliationRecord.count({
        where: {
          errorMessage: { not: null },
        },
      }),
    ]);

    return {
      totalCases,
      byStatus,
      byOutcome,
      resolvedCases,
      totalRecords,
      errorRecords,
    };
  },
};
