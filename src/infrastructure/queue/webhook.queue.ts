import { Queue } from "bullmq";
import { env } from "../../config/env";
import { queueRedisConnection } from "./redis.connection";

export interface WebhookJobPayload {
  deliveryId: string;
}

export const WEBHOOK_QUEUE = env.WEBHOOK_QUEUE_NAME;

export const webhookQueue = new Queue<WebhookJobPayload>(
  WEBHOOK_QUEUE,
  {
    connection: queueRedisConnection,
    defaultJobOptions: {
      attempts: 6,
      backoff: {
        type: "exponential",
        delay: 2000,
      },
      removeOnComplete: {
        age: 24 * 60 * 60,
        count: 1000,
      },
      removeOnFail: false,
    },
  },
);
