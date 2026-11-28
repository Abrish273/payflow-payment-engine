import { Request, Response } from "express";
import Joi from "joi";
import { asyncHandler } from "../../../common/utils/async-handler";
import { AppError } from "../../../common/errors/app-error";
import { webhookEndpointsService } from "./endpoints.service";
import {
  createWebhookEndpointSchema,
  updateWebhookEndpointSchema,
} from "./endpoints.validation";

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

export const webhookEndpointsController = {
  create: asyncHandler(async (req: Request, res: Response) => {
    const input = validateSchema(createWebhookEndpointSchema, req.body);

    const result = await webhookEndpointsService.create(
      req.merchant!.id,
      input,
    );

    res.status(201).json({
      success: true,
      message: "Webhook endpoint created",
      data: result,
    });
  }),

  list: asyncHandler(async (req: Request, res: Response) => {
    const endpoints = await webhookEndpointsService.list(req.merchant!.id);

    res.status(200).json({
      success: true,
      data: endpoints,
    });
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const input = validateSchema(updateWebhookEndpointSchema, req.body);
    const endpoint = await webhookEndpointsService.update(
      req.merchant!.id,
      getParam(req.params.id),
      input,
    );

    res.status(200).json({
      success: true,
      data: endpoint,
    });
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    await webhookEndpointsService.remove(
      req.merchant!.id,
      getParam(req.params.id),
    );

    res.status(200).json({
      success: true,
      message: "Webhook endpoint deleted",
    });
  }),
};
