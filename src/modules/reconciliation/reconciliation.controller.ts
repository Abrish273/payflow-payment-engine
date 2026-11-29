import { Request, Response } from "express";
import Joi from "joi";
import { AppError } from "../../common/errors/app-error";
import { asyncHandler } from "../../common/utils/async-handler";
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
    const data = await reconciliationService.reconcileCase(
      getParam(req.params.id),
    );

    res.status(200).json({
      success: true,
      data,
    });
  }),

  manualReview: asyncHandler(async (req: Request, res: Response) => {
    const input = validateSchema(manualReviewSchema, req.body);

    const data = await reconciliationService.manualReview({
      caseId: getParam(req.params.id),
      operatorId: input.operatorId || req.admin!.operatorId,
      reason: input.reason,
      evidence: input.evidence,
      decision: input.decision,
      providerReference: input.providerReference,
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
