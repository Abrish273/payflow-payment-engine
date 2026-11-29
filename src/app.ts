import express from "express";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { randomUUID } from "node:crypto";

import { env } from "./config/env";
import { corsMiddleware } from "./config/cors";
import { logger } from "./config/logger";
import {
  globalRateLimiter,
  paymentRateLimiter,
} from "./common/middleware/rate-limit";

import { healthRouter } from "./modules/health/health.routes";
import { merchantsRouter } from "./modules/merchants/merchants.routes";
import paymentsRouter from "./modules/payments/payments.routes";
import { providersRouter } from "./modules/providers/providers.routes";
import refundsRouter from "./modules/refunds/refunds.routes";
import webhooksRouter from "./modules/webhooks/webhooks.routes";
import reconciliationRouter from "./modules/reconciliation/reconciliation.routes";

import { notFoundHandler } from "./common/middleware/not-found";
import { errorHandler } from "./common/middleware/error-handler";

export const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
  }),
);

app.use(corsMiddleware);
app.use(globalRateLimiter);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

app.use(
  pinoHttp({
    logger,
    genReqId: (req, res) => {
      const requestId =
        req.headers["x-request-id"]?.toString() || randomUUID();

      res.setHeader("x-request-id", requestId);

      return requestId;
    },
    customLogLevel: (_req, res, err) => {
      if (err || res.statusCode >= 500) return "error";
      if (res.statusCode >= 400) return "warn";
      return "info";
    },
    serializers: {
      req: (req) => ({
        id: req.id,
        method: req.method,
        url: req.url,
      }),
      res: (res) => ({
        statusCode: res.statusCode,
      }),
    },
  }),
);

app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to PayFlow Payment Engine",
    version: "1.0.0",
  });
});

app.use(`${env.API_PREFIX}/health`, healthRouter);
app.use(`${env.API_PREFIX}/merchants`, merchantsRouter);
app.use(`${env.API_PREFIX}/payments`, paymentRateLimiter, paymentsRouter);
app.use(`${env.API_PREFIX}/providers`, providersRouter);
app.use(`${env.API_PREFIX}/webhooks`, webhooksRouter);
app.use(`${env.API_PREFIX}/admin/reconciliation`, reconciliationRouter);
app.use(`${env.API_PREFIX}`, refundsRouter);

app.use(notFoundHandler);
app.use(errorHandler);
