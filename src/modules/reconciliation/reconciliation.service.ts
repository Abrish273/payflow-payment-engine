import { Prisma, ReconciliationOutcome } from "../../generated/prisma/client";
import { AppError } from "../../common/errors/app-error";
import { logger } from "../../config/logger";
import {
  FinancialDiscrepancyError,
  paymentsFinalizationService,
} from "../payments/payments-finalization.service";
import { providerReconciliationRegistry } from "../providers/provider-reconciliation.registry";
import type { ProviderStatusResult } from "../providers/provider-reconciliation.types";
import {
  reconciliationRepository,
  type ReconciliationCaseFilters,
} from "./reconciliation.repository";

const MAX_ATTEMPTS = 10;

const SENSITIVE_KEYS = new Set([
  "secret",
  "token",
  "apikey",
  "password",
  "authorization",
  "cardnumber",
  "cvv",
  "cvc",
  "pin",
]);

function calculateRetryDelay(attempt: number) {
  return Math.min(30_000 * 2 ** Math.max(0, attempt - 1), 60 * 60 * 1000);
}

function sanitizeSnapshot(raw: unknown): Prisma.InputJsonValue | undefined {
  if (raw === null || raw === undefined) {
    return undefined;
  }

  if (typeof raw !== "object") {
    return raw as Prisma.InputJsonValue;
  }

  if (Array.isArray(raw)) {
    return raw.map((item) => sanitizeSnapshot(item) ?? null) as Prisma.InputJsonValue;
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      sanitized[key] = "[REDACTED]";
    } else if (typeof value === "bigint") {
      sanitized[key] = value.toString();
    } else if (value && typeof value === "object") {
      sanitized[key] = sanitizeSnapshot(value);
    } else {
      sanitized[key] = value;
    }
  }

  return sanitized as Prisma.InputJsonValue;
}

function serializeBigInt(value: unknown): unknown {
  if (typeof value === "bigint") {
    return Number(value);
  }
  if (Array.isArray(value)) {
    return value.map(serializeBigInt);
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = serializeBigInt(v);
    }
    return out;
  }
  return value;
}

export const reconciliationService = {
  async discoverCases() {
    const payments = await reconciliationRepository.findEligiblePayments(50);
    let created = 0;

    for (const payment of payments) {
      try {
        await reconciliationRepository.createCase({
          paymentId: payment.id,
          provider: payment.provider,
          internalStatus: payment.status,
          internalAmount: payment.amountMinor,
          internalCurrency: payment.currency,
        });
        created++;
      } catch (error: unknown) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === "P2002"
        ) {
          continue;
        }
        logger.error(
          { paymentId: payment.id, error },
          "Failed to create reconciliation case",
        );
      }
    }

    return { discovered: payments.length, created };
  },

  async reconcileCase(caseId: string) {
    const reconciliationCase = await reconciliationRepository.findCaseById(
      caseId,
    );

    if (!reconciliationCase) {
      throw new AppError(
        "Reconciliation case not found",
        404,
        "RECONCILIATION_CASE_NOT_FOUND",
      );
    }

    if (
      ["RESOLVED", "MANUAL_REVIEW", "FAILED"].includes(
        reconciliationCase.status,
      )
    ) {
      return serializeBigInt(reconciliationCase);
    }

    const payment = reconciliationCase.payment;
    const latestAttempt = payment.attempts[0];
    const startedAt = Date.now();
    const attemptNumber = reconciliationCase.attempts + 1;

    try {
      const adapter = providerReconciliationRegistry.get(
        reconciliationCase.provider,
      );

      const providerResult = await adapter.getPaymentStatus({
        paymentReference: payment.reference,
        providerReference: latestAttempt?.providerReference ?? undefined,
      });

      const amountMatches =
        providerResult.amountMinor === undefined ||
        providerResult.amountMinor === payment.amountMinor;

      const currencyMatches =
        providerResult.currency === undefined ||
        providerResult.currency === payment.currency;

      const referenceMatches =
        !latestAttempt?.providerReference ||
        !providerResult.providerReference ||
        latestAttempt.providerReference === providerResult.providerReference;

      let outcome: ReconciliationOutcome;

      if (!amountMatches) {
        outcome = "AMOUNT_MISMATCH";
      } else if (!currencyMatches) {
        outcome = "CURRENCY_MISMATCH";
      } else if (!referenceMatches) {
        outcome = "REFERENCE_MISMATCH";
      } else {
        switch (providerResult.status) {
          case "SUCCEEDED":
            outcome =
              payment.status === "SUCCEEDED"
                ? "MATCHED"
                : "PROVIDER_SUCCEEDED";
            break;
          case "FAILED":
            outcome =
              payment.status === "FAILED" ? "MATCHED" : "PROVIDER_FAILED";
            break;
          case "PENDING":
            outcome = "PROVIDER_PENDING";
            break;
          case "NOT_FOUND":
            outcome = "NOT_FOUND";
            break;
          default:
            outcome = "UNKNOWN";
        }
      }

      await reconciliationRepository.recordCheck(caseId, {
        attemptNumber,
        outcome,
        internalStatus: payment.status,
        providerStatus: providerResult.status,
        internalAmount: payment.amountMinor,
        providerAmount: providerResult.amountMinor,
        providerReference: providerResult.providerReference,
        responseSnapshot: sanitizeSnapshot(providerResult.rawResponse),
        durationMs: Date.now() - startedAt,
      });

      const updated = await this.applyOutcome(
        reconciliationCase,
        providerResult,
        outcome,
        attemptNumber,
      );

      return serializeBigInt(updated);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown error";

      await reconciliationRepository.recordCheck(caseId, {
        attemptNumber,
        outcome: "UNKNOWN",
        internalStatus: payment.status,
        errorMessage: message.slice(0, 2000),
        durationMs: Date.now() - startedAt,
      });

      const updated = await reconciliationRepository.updateCase(caseId, {
        attempts: attemptNumber,
        lastCheckedAt: new Date(),
        lastError: message.slice(0, 2000),
        nextCheckAt: new Date(Date.now() + calculateRetryDelay(attemptNumber)),
        status: attemptNumber >= MAX_ATTEMPTS ? "MANUAL_REVIEW" : "OPEN",
      });

      logger.error(
        { caseId, paymentId: payment.id, error: message },
        "Reconciliation inquiry failed",
      );

      return serializeBigInt(updated);
    }
  },

  async applyOutcome(
    reconciliationCase: NonNullable<
      Awaited<ReturnType<typeof reconciliationRepository.findCaseById>>
    >,
    providerResult: ProviderStatusResult,
    outcome: ReconciliationOutcome,
    attemptNumber: number,
  ) {
    const caseId = reconciliationCase.id;

    if (
      outcome === "AMOUNT_MISMATCH" ||
      outcome === "CURRENCY_MISMATCH" ||
      outcome === "REFERENCE_MISMATCH"
    ) {
      return reconciliationRepository.updateCase(caseId, {
        status: "MANUAL_REVIEW",
        outcome,
        providerStatus: providerResult.status,
        providerAmount: providerResult.amountMinor,
        providerCurrency: providerResult.currency,
        attempts: attemptNumber,
        lastCheckedAt: new Date(),
        resolvedAt: null,
        lastError: `Financial discrepancy: ${outcome}`,
      });
    }

    if (outcome === "MATCHED") {
      return reconciliationRepository.updateCase(caseId, {
        status: "RESOLVED",
        outcome,
        providerStatus: providerResult.status,
        providerAmount: providerResult.amountMinor,
        providerCurrency: providerResult.currency,
        attempts: attemptNumber,
        lastCheckedAt: new Date(),
        resolvedAt: new Date(),
        lastError: null,
      });
    }

    if (
      outcome === "PROVIDER_PENDING" ||
      outcome === "NOT_FOUND" ||
      outcome === "UNKNOWN"
    ) {
      if (attemptNumber >= MAX_ATTEMPTS) {
        return reconciliationRepository.updateCase(caseId, {
          status: "MANUAL_REVIEW",
          outcome,
          providerStatus: providerResult.status,
          attempts: attemptNumber,
          lastCheckedAt: new Date(),
          lastError: `Maximum reconciliation attempts reached: ${outcome}`,
        });
      }

      return reconciliationRepository.updateCase(caseId, {
        status: "OPEN",
        outcome,
        providerStatus: providerResult.status,
        attempts: attemptNumber,
        lastCheckedAt: new Date(),
        nextCheckAt: new Date(Date.now() + calculateRetryDelay(attemptNumber)),
      });
    }

    if (outcome === "PROVIDER_SUCCEEDED" || outcome === "PROVIDER_FAILED") {
      return this.recoverConfirmedPayment(
        reconciliationCase,
        providerResult,
        outcome,
        attemptNumber,
      );
    }

    return reconciliationRepository.updateCase(caseId, {
      status: "MANUAL_REVIEW",
      outcome: "UNKNOWN",
      attempts: attemptNumber,
      lastCheckedAt: new Date(),
      lastError: "Unhandled reconciliation outcome",
    });
  },

  async recoverConfirmedPayment(
    reconciliationCase: NonNullable<
      Awaited<ReturnType<typeof reconciliationRepository.findCaseById>>
    >,
    providerResult: ProviderStatusResult,
    outcome: "PROVIDER_SUCCEEDED" | "PROVIDER_FAILED",
    attemptNumber: number,
  ) {
    const payment = reconciliationCase.payment;

    try {
      await paymentsFinalizationService.finalize({
        paymentId: reconciliationCase.paymentId,
        reconciliationCaseId: reconciliationCase.id,
        outcome: {
          source: "RECONCILIATION",
          status: outcome === "PROVIDER_SUCCEEDED" ? "SUCCEEDED" : "FAILED",
          providerReference: providerResult.providerReference,
          amountMinor: providerResult.amountMinor ?? payment.amountMinor,
          currency: providerResult.currency ?? payment.currency,
        },
      });

      return reconciliationRepository.updateCase(reconciliationCase.id, {
        status: "RESOLVED",
        outcome,
        providerStatus: providerResult.status,
        providerAmount: providerResult.amountMinor ?? payment.amountMinor,
        providerCurrency: providerResult.currency ?? payment.currency,
        attempts: attemptNumber,
        lastCheckedAt: new Date(),
        resolvedAt: new Date(),
        lastError: null,
      });
    } catch (error) {
      if (error instanceof FinancialDiscrepancyError) {
        return reconciliationRepository.updateCase(reconciliationCase.id, {
          status: "MANUAL_REVIEW",
          outcome: error.code,
          providerStatus: providerResult.status,
          providerAmount: providerResult.amountMinor,
          providerCurrency: providerResult.currency,
          attempts: attemptNumber,
          lastCheckedAt: new Date(),
          lastError: error.message,
        });
      }

      throw error;
    }
  },

  async listCases(filters: ReconciliationCaseFilters) {
    const [cases, total] = await reconciliationRepository.listCases(filters);

    return {
      data: serializeBigInt(cases),
      pagination: {
        page: filters.page,
        limit: filters.limit,
        total,
        totalPages: Math.ceil(total / filters.limit),
      },
    };
  },

  async getCaseById(caseId: string) {
    const reconciliationCase = await reconciliationRepository.findCaseById(
      caseId,
    );

    if (!reconciliationCase) {
      throw new AppError(
        "Reconciliation case not found",
        404,
        "RECONCILIATION_CASE_NOT_FOUND",
      );
    }

    return serializeBigInt(reconciliationCase);
  },

  async manualReview(params: {
    caseId: string;
    operatorId: string;
    reason: string;
    evidence: string;
    decision: "SUCCEEDED" | "FAILED" | "NO_ACTION";
    providerReference?: string;
  }) {
    const reconciliationCase = await reconciliationRepository.findCaseById(
      params.caseId,
    );

    if (!reconciliationCase) {
      throw new AppError(
        "Reconciliation case not found",
        404,
        "RECONCILIATION_CASE_NOT_FOUND",
      );
    }

    if (reconciliationCase.status === "RESOLVED") {
      throw new AppError(
        "Reconciliation case is already resolved",
        409,
        "RECONCILIATION_ALREADY_RESOLVED",
      );
    }

    const payment = reconciliationCase.payment;
    const beforeStatus = payment.status;
    const attemptNumber = reconciliationCase.attempts + 1;

    if (params.decision === "SUCCEEDED" || params.decision === "FAILED") {
      await paymentsFinalizationService.finalize({
        paymentId: payment.id,
        reconciliationCaseId: reconciliationCase.id,
        outcome: {
          source: "MANUAL_REVIEW",
          status: params.decision,
          providerReference: params.providerReference,
          amountMinor: payment.amountMinor,
          currency: payment.currency,
          errorMessage:
            params.decision === "FAILED" ? params.reason : undefined,
        },
      });
    }

    const auditSummary = `Operator ${params.operatorId} resolved (${params.decision}); before=${beforeStatus}, after=${params.decision === "NO_ACTION" ? beforeStatus : params.decision}; reason=${params.reason}; evidence=${params.evidence}`;

    await reconciliationRepository.recordCheck(reconciliationCase.id, {
      attemptNumber,
      outcome:
        params.decision === "SUCCEEDED"
          ? "PROVIDER_SUCCEEDED"
          : params.decision === "FAILED"
            ? "PROVIDER_FAILED"
            : "MATCHED",
      internalStatus: beforeStatus,
      providerStatus: params.decision,
      internalAmount: payment.amountMinor,
      providerAmount: payment.amountMinor,
      providerReference: params.providerReference,
      responseSnapshot: {
        operatorId: params.operatorId,
        decision: params.decision,
        reason: params.reason,
        evidence: params.evidence,
        beforeStatus,
        afterStatus:
          params.decision === "NO_ACTION" ? beforeStatus : params.decision,
        reviewedAt: new Date().toISOString(),
      },
    });

    const updated = await reconciliationRepository.updateCase(
      reconciliationCase.id,
      {
        status: "RESOLVED",
        outcome:
          params.decision === "SUCCEEDED"
            ? "PROVIDER_SUCCEEDED"
            : params.decision === "FAILED"
              ? "PROVIDER_FAILED"
              : "MATCHED",
        attempts: attemptNumber,
        lastCheckedAt: new Date(),
        resolvedAt: new Date(),
        manualReason: auditSummary.slice(0, 2000),
        lastError: null,
      },
    );

    logger.info(
      {
        caseId: reconciliationCase.id,
        paymentId: payment.id,
        operatorId: params.operatorId,
        decision: params.decision,
        beforeStatus,
      },
      "Reconciliation case manually resolved",
    );

    return serializeBigInt(updated);
  },

  async getSummaryReport() {
    const metrics = await reconciliationRepository.getSummaryMetrics();

    const statusCounts: Record<string, number> = {};
    for (const row of metrics.byStatus) {
      const count =
        typeof row._count === "object" && row._count ? (row._count._all ?? 0) : 0;
      statusCounts[row.status] = count;
    }

    const outcomeCounts: Record<string, number> = {};
    for (const row of metrics.byOutcome) {
      if (row.outcome) {
        const count =
          typeof row._count === "object" && row._count ? (row._count._all ?? 0) : 0;
        outcomeCounts[row.outcome] = count;
      }
    }

    const resolutionDurationsMs = metrics.resolvedCases
      .filter((c) => c.resolvedAt !== null)
      .map((c) => c.resolvedAt!.getTime() - c.createdAt.getTime());

    const averageResolutionTimeMs =
      resolutionDurationsMs.length > 0
        ? Math.round(
            resolutionDurationsMs.reduce((a, b) => a + b, 0) /
              resolutionDurationsMs.length,
          )
        : 0;

    const providerInquiryErrorRate =
      metrics.totalRecords > 0
        ? Number((metrics.errorRecords / metrics.totalRecords).toFixed(4))
        : 0;

    return {
      totalCases: metrics.totalCases,
      automaticallyResolved: statusCounts.RESOLVED ?? 0,
      manualReviewCases: statusCounts.MANUAL_REVIEW ?? 0,
      openCases: (statusCounts.OPEN ?? 0) + (statusCounts.PROCESSING ?? 0),
      matchedRecords: outcomeCounts.MATCHED ?? 0,
      recoveredSuccessfulPayments: outcomeCounts.PROVIDER_SUCCEEDED ?? 0,
      confirmedFailures: outcomeCounts.PROVIDER_FAILED ?? 0,
      amountDiscrepancies: outcomeCounts.AMOUNT_MISMATCH ?? 0,
      currencyDiscrepancies: outcomeCounts.CURRENCY_MISMATCH ?? 0,
      averageResolutionTimeMs,
      providerInquiryErrorRate,
    };
  },
};
