import { Worker } from "bullmq";
import { env } from "../config/env";
import { logger } from "../config/logger";
import { queueRedisConnection } from "../infrastructure/queue/redis.connection";
import {
  PAYMENT_QUEUE,
  PaymentJobPayload,
} from "../infrastructure/queue/payment.queue";
import { paymentsProcessingService } from "../modules/payments/payments-processing.service";

export const paymentWorker = new Worker<PaymentJobPayload>(
  PAYMENT_QUEUE,
  async (job) => {
    if (job.name !== "process-payment") {
      throw new Error(`Unsupported job: ${job.name}`);
    }

    const { paymentId } = job.data;

    logger.info(
      { jobId: job.id, paymentId },
      "Processing payment job",
    );

    return paymentsProcessingService.processPayment(paymentId);
  },
  {
    connection: queueRedisConnection,
    concurrency: env.PAYMENT_WORKER_CONCURRENCY,
  },
);

paymentWorker.on("completed", (job) => {
  logger.info(
    { jobId: job.id },
    "Payment job completed",
  );
});

paymentWorker.on("failed", (job, error) => {
  logger.error(
    {
      jobId: job?.id,
      error: error.message,
    },
    "Payment job failed",
  );
});

paymentWorker.on("error", (error) => {
  logger.error({ error }, "Payment worker error");
});
