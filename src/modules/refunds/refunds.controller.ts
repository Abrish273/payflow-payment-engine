import { Request, Response } from "express";
import Joi from "joi";
import { asyncHandler } from "../../common/utils/async-handler";
import { AppError } from "../../common/errors/app-error";
import { refundsService } from "./refunds.service";
import { serializeRefund } from "./refunds.serializer";
import {
  createRefundSchema,
  listRefundsSchema,
  CreateRefundInput,
  ListRefundsInput,
} from "./refunds.validation";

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

export const createRefund = asyncHandler(
  async (req: Request, res: Response) => {
    const input = validateSchema<CreateRefundInput>(createRefundSchema, req.body);

    const refund = await refundsService.create(
      req.merchant!.id,
      getParam(req.params.paymentId),
      input
    );

    res.status(201).json({
      success: true,
      data: serializeRefund(refund),
    });
  }
);

export const getRefund = asyncHandler(
  async (req: Request, res: Response) => {
    const refund = await refundsService.getById(
      getParam(req.params.refundId),
      req.merchant!.id
    );

    res.status(200).json({
      success: true,
      data: serializeRefund(refund),
    });
  }
);

export const getRefundByReference = asyncHandler(
  async (req: Request, res: Response) => {
    const refund = await refundsService.getByReference(
      getParam(req.params.reference),
      req.merchant!.id
    );

    res.status(200).json({
      success: true,
      data: serializeRefund(refund),
    });
  }
);

export const listRefunds = asyncHandler(
  async (req: Request, res: Response) => {
    const filters = validateSchema<ListRefundsInput>(listRefundsSchema, req.query);

    const result = await refundsService.list(
      req.merchant!.id,
      filters
    );

    res.status(200).json({
      success: true,
      data: result.data.map(serializeRefund),
      pagination: result.pagination,
    });
  }
);
