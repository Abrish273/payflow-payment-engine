import { Request, Response, NextFunction } from "express";

import { AppError } from "../errors/app-error";
import { IdempotencyError } from "../../modules/idempotency/idempotency.service";
import { logger } from "../../config/logger";
import { env } from "../../config/env";

export function errorHandler(
  error: Error,
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  const requestId = req.id ? String(req.id) : undefined;

  if (error instanceof IdempotencyError) {
    logger.warn(
      {
        code: error.code,
        requestId,
        method: req.method,
        path: req.originalUrl,
      },
      error.message,
    );

    res.status(error.statusCode).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
      },
      ...(error.retryAfterSeconds !== undefined && {
        retryAfterSeconds: error.retryAfterSeconds,
      }),
    });
    return;
  }

  const isAppError = error instanceof AppError;
  const statusCode = isAppError ? error.statusCode : 500;
  const code = isAppError ? error.code : "INTERNAL_SERVER_ERROR";

  if (statusCode >= 500) {
    logger.error(
      {
        err: error,
        requestId,
        method: req.method,
        path: req.originalUrl,
      },
      "Request failed",
    );
  } else {
    logger.warn(
      {
        code,
        requestId,
        method: req.method,
        path: req.originalUrl,
      },
      error.message,
    );
  }

  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message:
        env.NODE_ENV === "production" && statusCode === 500
          ? "An unexpected error occurred"
          : error.message,
      ...(requestId ? { requestId } : {}),
    },
  });
}
