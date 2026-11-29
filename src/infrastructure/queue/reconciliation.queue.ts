import { Queue } from "bullmq";
import { queueRedisConnection } from "./redis.connection";

export const RECONCILIATION_QUEUE = "payment-reconciliation";

export interface ReconciliationJobPayload {
  caseId?: string;
}

export const reconciliationQueue = new Queue<ReconciliationJobPayload>(
  RECONCILIATION_QUEUE,
  {
    connection: queueRedisConnection,
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 5000,
      },
      removeOnComplete: {
        age: 86400,
        count: 1000,
      },
      removeOnFail: false,
    },
  },
);
