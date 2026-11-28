import { env } from "../../config/env";
import { logger } from "../../config/logger";
import { providersService } from "../providers/providers.service";
import { reconciliationRepository } from "./reconciliation.repository";
import type {
  ReconciliationRecord,
  ReconciliationRunSummary,
} from "./reconciliation.types";

const MAX_RECONCILIATION_ATTEMPTS = 5;

const attemptTracker = new Map<string, number>();

export const reconciliationService = {
  async runOnce(
    thresholdMs = env.RECONCILIATION_PENDING_THRESHOLD_MS,
  ): Promise<ReconciliationRunSummary> {
    const candidates =
      await reconciliationRepository.findStalePendingOrUnknown(thresholdMs);

    const results: ReconciliationRecord[] = [];
    let resolved = 0;
    let stillPending = 0;
    let escalated = 0;

    for (const candidate of candidates) {
      const attempts = (attemptTracker.get(candidate.paymentId) ?? 0) + 1;
      attemptTracker.set(candidate.paymentId, attempts);

      try {
        const check = await providersService.checkPaymentStatus(
          candidate.provider,
          {
            paymentId: candidate.paymentId,
            reference: candidate.reference,
            providerReference: candidate.providerReference,
          },
        );

        if (check.status === "SUCCEEDED" || check.status === "FAILED") {
          await reconciliationRepository.applyConfirmedOutcome({
            paymentId: candidate.paymentId,
            attemptId: candidate.latestAttemptId,
            status: check.status,
            providerReference:
              check.providerReference ?? candidate.providerReference ?? undefined,
            errorCode: check.errorCode,
            errorMessage: check.errorMessage,
          });

          attemptTracker.delete(candidate.paymentId);
          resolved += 1;
          results.push({
            paymentId: candidate.paymentId,
            outcome: check.status,
            attempts,
          });
          continue;
        }

        if (attempts >= MAX_RECONCILIATION_ATTEMPTS) {
          logger.error(
            {
              paymentId: candidate.paymentId,
              reference: candidate.reference,
              provider: candidate.provider,
              attempts,
              reason: check.errorMessage ?? "Unresolved after max reconciliation attempts",
            },
            "Escalating unresolved payment for manual review",
          );
          escalated += 1;
          results.push({
            paymentId: candidate.paymentId,
            outcome: "ESCALATED",
            attempts,
            error: check.errorMessage,
          });
        } else {
          stillPending += 1;
          results.push({
            paymentId: candidate.paymentId,
            outcome: "STILL_PENDING",
            attempts,
            error: check.errorMessage,
          });
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Reconciliation query failed";

        logger.error(
          {
            paymentId: candidate.paymentId,
            attempts,
            error: message,
          },
          "Reconciliation attempt failed",
        );

        if (attempts >= MAX_RECONCILIATION_ATTEMPTS) {
          logger.error(
            {
              paymentId: candidate.paymentId,
              reference: candidate.reference,
              attempts,
            },
            "Escalating payment for manual review after reconciliation errors",
          );
          escalated += 1;
          results.push({
            paymentId: candidate.paymentId,
            outcome: "ESCALATED",
            attempts,
            error: message,
          });
        } else {
          stillPending += 1;
          results.push({
            paymentId: candidate.paymentId,
            outcome: "STILL_PENDING",
            attempts,
            error: message,
          });
        }
      }
    }

    return {
      scanned: candidates.length,
      resolved,
      stillPending,
      escalated,
      results,
    };
  },
};
