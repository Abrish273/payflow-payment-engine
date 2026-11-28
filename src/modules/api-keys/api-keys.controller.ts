
import { Request, Response } from "express";
import Joi from "joi";

import { apiKeysService } from "./api-keys.service";
import { asyncHandler } from "../../common/utils/async-handler";
import { AppError } from "../../common/errors/app-error";

interface CreateApiKeyBody {
  name: string;
  environment: "TEST" | "LIVE";
}

const createApiKeySchema = Joi.object<CreateApiKeyBody>({
  name: Joi.string().trim().min(2).max(80).required(),
  environment: Joi.string().valid("TEST", "LIVE").default("TEST"),
});

export const createApiKey = asyncHandler(
  async (req: Request, res: Response) => {
    const { error, value } = createApiKeySchema.validate(req.body, {
      abortEarly: false,
      stripUnknown: true,
    });

    if (error) {
      throw new AppError(
        error.details.map((detail) => detail.message).join("; "),
        400,
        "VALIDATION_ERROR",
      );
    }

    const apiKey = await apiKeysService.create(
      req.merchant!.id,
      value.name,
      value.environment,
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
