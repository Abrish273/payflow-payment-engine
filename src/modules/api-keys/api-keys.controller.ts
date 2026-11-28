
import { Request, Response } from "express";
import { z } from "zod";

import { apiKeysService } from "./api-keys.service";
import { asyncHandler } from "../../common/utils/async-handler";
import { AppError } from "../../common/errors/app-error";

const createApiKeySchema = z.object({
  name: z.string().trim().min(2).max(80),
  environment: z.enum(["TEST", "LIVE"]).default("TEST"),
});

export const createApiKey = asyncHandler(
  async (req: Request, res: Response) => {
    const result = createApiKeySchema.safeParse(req.body);

    if (!result.success) {
      throw new AppError(
        "Invalid API key request",
        400,
        "VALIDATION_ERROR",
      );
    }

    const apiKey = await apiKeysService.create(
      req.merchant!.id,
      result.data.name,
      result.data.environment,
    );

    res.status(201).json({
      success: true,
      data: {
        apiKey,
      },
    });
  },
);

export const listApiKeys = asyncHandler(
  async (req: Request, res: Response) => {
    const apiKeys = await apiKeysService.list(
      req.merchant!.id,
    );

    res.status(200).json({
      success: true,
      data: {
        apiKeys,
      },
    });
  },
);

export const revokeApiKey = asyncHandler(
  async (req: Request, res: Response) => {
    const keyId = Array.isArray(req.params.keyId)
      ? req.params.keyId[0]
      : req.params.keyId;

    const result = await apiKeysService.revoke(
      req.merchant!.id,
      keyId,
    );

    res.status(200).json({
      success: true,
      data: {
        apiKey: result,
      },
    });
  },
);
