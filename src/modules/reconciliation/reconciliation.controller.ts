import { Request, Response } from "express";
import Joi from "joi";
import { AppError } from "../../common/errors/app-error";
import { asyncHandler } from "../../common/utils/async-handler";
import { auditService } from "../audit/audit.service";
import { reconciliationService } from "./reconciliation.service";
import {
  listReconciliationCasesSchema,
  manualReviewSchema,
} from "./reconciliation.validation";

function validateSchema<T>(schema: Joi.ObjectSchema<T>, payload: unknown): T {
  const { error, value } = schema.validate(payload, {
    abortEarly: false,
    stripUnknown: true,
    convert: true,
  });

  if (error) {
    throw new AppError(
      error.details.map((detail) => detail.message).join("; "),
      400,
      "VALIDATION_ERROR",
    );
  }

  return value;
}

function getParam(value: string | string[]): string {
  return Array.isArray(value) ? value[0] : value;
}

export const reconciliationController = {
  listCases: asyncHandler(async (req: Request, res: Response) => {
    const filters = validateSchema(listReconciliationCasesSchema, req.query);
    const result = await reconciliationService.listCases(filters);

    res.status(200).json({
      success: true,
      ...result,
    });
  }),

  getCaseById: asyncHandler(async (req: Request, res: Response) => {
    const data = await reconciliationService.getCaseById(
      getParam(req.params.id),
    );

    res.status(200).json({
      success: true,
      data,
    });
  }),

  runInquiry: asyncHandler(async (req: Request, res: Response) => {
    const caseId = getParam(req.params.id);
    const data = await reconciliationService.reconcileCase(caseId);

    await auditService.record({
      actorId: req.admin?.operatorId,
      actorType: "ADMIN",
      action: "RECONCILIATION_INQUIRY_TRIGGERED",
      resourceType: "RECONCILIATION_CASE",
      resourceId: caseId,
      requestId: req.id ? String(req.id) : undefined,
      ipAddress: req.ip,
    });

    res.status(200).json({
      success: true,
      data,
    });
  }),

  manualReview: asyncHandler(async (req: Request, res: Response) => {
    const input = validateSchema(manualReviewSchema, req.body);
    const caseId = getParam(req.params.id);
    const operatorId = input.operatorId || req.admin!.operatorId;

    const data = await reconciliationService.manualReview({
      caseId,
      operatorId,
      reason: input.reason,
      evidence: input.evidence,
      decision: input.decision,
      providerReference: input.providerReference,
    });

    await auditService.record({
      actorId: operatorId,
      actorType: "ADMIN",
      action: "RECONCILIATION_MANUALLY_RESOLVED",
      resourceType: "RECONCILIATION_CASE",
      resourceId: caseId,
      requestId: req.id ? String(req.id) : undefined,
      ipAddress: req.ip,
      metadata: {
        decision: input.decision,
        reason: input.reason,
        evidence: input.evidence,
      },
    });

    res.status(200).json({
      success: true,
      message: "Reconciliation case resolved via manual review",
      data,
    });
  }),

  summary: asyncHandler(async (_req: Request, res: Response) => {
    const report = await reconciliationService.getSummaryReport();

    res.status(200).json({
      success: true,
      data: report,
    });
  }),
};
