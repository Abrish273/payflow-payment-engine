import { Queue } from "bullmq";
import { env } from "../../config/env";
import { queueRedisConnection } from "./redis.connection";

export const PAYMENT_QUEUE = env.PAYMENT_QUEUE_NAME;

export interface PaymentJobPayload {
  paymentId: string;
  outboxEventId: string;
}

export const paymentQueue = new Queue<PaymentJobPayload>(
  PAYMENT_QUEUE,
  {
    connection: queueRedisConnection,
    defaultJobOptions: {
      attempts: 3,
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
