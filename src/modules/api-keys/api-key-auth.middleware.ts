
import { Request, Response, NextFunction } from "express";
import { prisma } from "../../infrastructure/database/prisma";
import { hashApiKey } from "./api-key.utils";

import { AppError } from "../../common/errors/app-error";
import { asyncHandler } from "../../common/utils/async-handler";

export const apiKeyAuth = asyncHandler(
  async (req: Request, _res: Response, next: NextFunction) => {
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
      throw new AppError(
        "Missing API key",
        401,
        "AUTHENTICATION_REQUIRED",
      );
    }

    const rawKey = authorization.slice(7).trim();

    if (!rawKey || !/^pf_(test|live)_[a-f0-9]{64}$/.test(rawKey)) {
      throw new AppError(
        "Invalid API key format",
        401,
        "INVALID_API_KEY",
      );
    }

    const keyHash = hashApiKey(rawKey);

    const apiKey = await prisma.apiKey.findUnique({
      where: { keyHash },
      include: {
        merchant: true,
      },
    });

    if (!apiKey) {
      throw new AppError(
        "Invalid API key",
        401,
        "INVALID_API_KEY",
      );
    }

    if (apiKey.revokedAt) {
      throw new AppError(
        "API key has been revoked",
        401,
        "API_KEY_REVOKED",
      );
    }

    if (apiKey.expiresAt && apiKey.expiresAt <= new Date()) {
      throw new AppError(
        "API key has expired",
        401,
        "API_KEY_EXPIRED",
      );
    }

    if (apiKey.merchant.status !== "ACTIVE") {
      throw new AppError(
        "Merchant account is not active",
        403,
        "MERCHANT_INACTIVE",
      );
    }

    const expectedEnvironment =
      rawKey.startsWith("pf_live_") ? "LIVE" : "TEST";

    if (apiKey.environment !== expectedEnvironment) {
      throw new AppError(
        "API key environment mismatch",
        401,
        "API_KEY_ENVIRONMENT_MISMATCH",
      );
    }

    // Attach authenticated merchant context.
    req.merchant = {
      id: apiKey.merchant.id,
      name: apiKey.merchant.name,
      email: apiKey.merchant.email,
      apiKeyId: apiKey.id,
      environment: apiKey.environment,
    };

    // Update last-used timestamp without blocking the request.
    void prisma.apiKey.update({
      where: { id: apiKey.id },
      data: { lastUsedAt: new Date() },
    }).catch(() => undefined);

    next();
  },
);
