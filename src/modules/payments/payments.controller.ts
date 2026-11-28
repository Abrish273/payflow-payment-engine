import { Request, Response } from "express";
import Joi from "joi";
import { asyncHandler } from "../../common/utils/async-handler";
import { AppError } from "../../common/errors/app-error";
import { paymentsService } from "./payments.service";
import {
  createPaymentSchema,
  listPaymentsSchema,
} from "./payments.validation";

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

export const createPayment = asyncHandler(
  async (req: Request, res: Response) => {
    const input = validateSchema(createPaymentSchema, req.body);

    const idempotencyKey = req.header("Idempotency-Key");

    if (
      !idempotencyKey ||
      idempotencyKey.length > 128 ||
      !/^[A-Za-z0-9._:-]+$/.test(idempotencyKey)
    ) {
      res.status(400).json({
        success: false,
        error: {
          code: "INVALID_IDEMPOTENCY_KEY",
          message: "A valid Idempotency-Key header is required",
        },
      });
      return;
    }

    const result = await paymentsService.create(
      req.merchant!.id,
      input,
      idempotencyKey,
    );

    res.status(result.status).json({
      success: true,
      message: "Payment accepted for processing",
      data: result.data,
    });
  },
);

export const getPayment = asyncHandler(
  async (req: Request, res: Response) => {
    const payment = await paymentsService.getById(
      getParam(req.params.paymentId),
      req.merchant!.id,
    );

    res.status(200).json({
      success: true,
      data: payment,
    });
  },
);

export const getPaymentByReference = asyncHandler(
  async (req: Request, res: Response) => {
    const payment = await paymentsService.getByReference(
      getParam(req.params.reference),
      req.merchant!.id,
    );

    res.status(200).json({
      success: true,
      data: payment,
    });
  },
);

export const listPayments = asyncHandler(
  async (req: Request, res: Response) => {
    const filters = validateSchema(listPaymentsSchema, req.query);

    const result = await paymentsService.list(
      req.merchant!.id,
      filters,
    );

    res.status(200).json({
      success: true,
      ...result,
    });
  },
);
