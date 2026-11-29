import Joi from "joi";
import {
  ReconciliationOutcome,
  ReconciliationStatus,
} from "../../generated/prisma/client";

export interface ListReconciliationCasesInput {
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

export interface ManualReviewInput {
  operatorId?: string;
  reason: string;
  evidence: string;
  decision: "SUCCEEDED" | "FAILED" | "NO_ACTION";
  providerReference?: string;
}

export const listReconciliationCasesSchema =
  Joi.object<ListReconciliationCasesInput>({
    status: Joi.string()
      .valid("OPEN", "PROCESSING", "RESOLVED", "MANUAL_REVIEW", "FAILED")
      .optional(),
    provider: Joi.string().trim().optional(),
    outcome: Joi.string()
      .valid(
        "MATCHED",
        "PROVIDER_SUCCEEDED",
        "PROVIDER_FAILED",
        "PROVIDER_PENDING",
        "NOT_FOUND",
        "AMOUNT_MISMATCH",
        "CURRENCY_MISMATCH",
        "REFERENCE_MISMATCH",
        "UNKNOWN",
      )
      .optional(),
    createdFrom: Joi.date().iso().optional(),
    createdTo: Joi.date().iso().optional(),
    lastCheckedFrom: Joi.date().iso().optional(),
    lastCheckedTo: Joi.date().iso().optional(),
    paymentReference: Joi.string().trim().optional(),
    currency: Joi.string().trim().length(3).uppercase().optional(),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
  });

export const manualReviewSchema = Joi.object<ManualReviewInput>({
  operatorId: Joi.string().trim().min(2).max(100).optional(),
  reason: Joi.string().trim().min(5).max(1000).required(),
  evidence: Joi.string().trim().min(5).max(1000).required(),
  decision: Joi.string()
    .valid("SUCCEEDED", "FAILED", "NO_ACTION")
    .required(),
  providerReference: Joi.string().trim().max(255).optional(),
});
