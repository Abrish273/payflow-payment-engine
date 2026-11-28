import { Worker } from "bullmq";
import { env } from "../../../config/env";
import { logger } from "../../../config/logger";
import { prisma } from "../../../infrastructure/database/prisma";
import { queueRedisConnection } from "../../../infrastructure/queue/redis.connection";
import {
  WEBHOOK_QUEUE,
  WebhookJobPayload,
} from "../../../infrastructure/queue/webhook.queue";
import { decryptWebhookSecret } from "../security/webhook-secret";
import { signWebhook } from "../security/webhook-signature";
import { assertSafeWebhookUrl } from "../security/webhook-url";
import { webhookDeliveryRepository } from "./delivery.repository";
import {
  calculateNextRetryAt,
  MAX_WEBHOOK_ATTEMPTS,
  truncateResponseBody,
  WEBHOOK_REQUEST_TIMEOUT_MS,
} from "./delivery.utils";

export const webhookDeliveryWorker = new Worker<WebhookJobPayload>(
  WEBHOOK_QUEUE,
  async (job) => {
    const delivery = await webhookDeliveryRepository.claimForExecution(
      job.data.deliveryId,
    );

    if (!delivery) {
      return;
    }

    if (delivery.endpoint.status !== "ACTIVE") {
      await prisma.webhookDelivery.update({
        where: { id: delivery.id },
        data: {
          status: "FAILED",
          lastError: "Webhook endpoint is disabled",
        },
      });
      return;
    }

    const attemptNumber = delivery.attemptCount;
    const startedAt = Date.now();

    try {
      await assertSafeWebhookUrl(delivery.endpoint.url);

      const timestamp = Math.floor(Date.now() / 1000).toString();
      const rawBody = JSON.stringify(delivery.event.payload);
      const secret = decryptWebhookSecret(delivery.endpoint.secret);
      const signature = signWebhook(secret, timestamp, rawBody);

      const response = await fetch(delivery.endpoint.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-PayFlow-Event": delivery.event.eventType,
          "X-PayFlow-Delivery": delivery.id,
          "X-PayFlow-Timestamp": timestamp,
          "X-PayFlow-Signature": signature,
        },
        body: rawBody,
        redirect: "manual",
        signal: AbortSignal.timeout(WEBHOOK_REQUEST_TIMEOUT_MS),
      });

      const durationMs = Date.now() - startedAt;
      const responseText = truncateResponseBody(await response.text());
      const successful = response.status >= 200 && response.status < 300;
      const exhausted = attemptNumber >= MAX_WEBHOOK_ATTEMPTS;

      await prisma.$transaction(async (tx) => {
        await tx.webhookAttempt.create({
          data: {
            deliveryId: delivery.id,
            attemptNumber,
            responseStatus: response.status,
            responseBody: responseText,
            errorMessage: successful ? null : `HTTP ${response.status}`,
            durationMs,
          },
        });

        await tx.webhookDelivery.update({
          where: { id: delivery.id },
          data: successful
            ? {
                status: "SUCCEEDED",
                deliveredAt: new Date(),
                responseStatus: response.status,
                responseBody: responseText,
                lastError: null,
              }
            : {
                status: exhausted ? "FAILED" : "PENDING",
                responseStatus: response.status,
                responseBody: responseText,
                lastError: `HTTP ${response.status}`,
                nextAttemptAt: calculateNextRetryAt(attemptNumber),
              },
        });
      });

      if (!successful) {
        logger.warn(
          {
            deliveryId: delivery.id,
            attemptNumber,
            responseStatus: response.status,
          },
          "Webhook delivery received non-2xx response",
        );
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Webhook delivery failed";
      const durationMs = Date.now() - startedAt;
      const exhausted = attemptNumber >= MAX_WEBHOOK_ATTEMPTS;

      await prisma.$transaction(async (tx) => {
        await tx.webhookAttempt.create({
          data: {
            deliveryId: delivery.id,
            attemptNumber,
            errorMessage: message.slice(0, 2000),
            durationMs,
          },
        });

        await tx.webhookDelivery.update({
          where: { id: delivery.id },
          data: {
            status: exhausted ? "FAILED" : "PENDING",
            lastError: message.slice(0, 2000),
            nextAttemptAt: calculateNextRetryAt(attemptNumber),
          },
        });
      });

      logger.error(
        { deliveryId: delivery.id, attemptNumber, error: message },
        "Webhook delivery failed",
      );
    }
  },
  {
    connection: queueRedisConnection,
    concurrency: env.WEBHOOK_WORKER_CONCURRENCY,
  },
);

webhookDeliveryWorker.on("error", (error) => {
  logger.error({ error }, "Webhook delivery worker error");
});
