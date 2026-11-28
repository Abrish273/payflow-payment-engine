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

    const payment = await paymentsService.create(
      req.merchant!.id,
      input,
    );

    res.status(201).json({
      success: true,
      data: payment,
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
