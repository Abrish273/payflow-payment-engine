import { Worker } from "bullmq";
import { queueRedisConnection } from "../infrastructure/queue/redis.connection";
import {
  RECONCILIATION_QUEUE,
  ReconciliationJobPayload,
} from "../infrastructure/queue/reconciliation.queue";
import { reconciliationService } from "../modules/reconciliation/reconciliation.service";
import { logger } from "../config/logger";

export const reconciliationWorker = new Worker<ReconciliationJobPayload>(
  RECONCILIATION_QUEUE,
  async (job) => {
    if (job.name === "discover-cases") {
      return reconciliationService.discoverCases();
    }

    if (job.name === "reconcile-case") {
      if (!job.data.caseId) {
        throw new Error("Missing caseId for reconcile-case job");
      }
      return reconciliationService.reconcileCase(job.data.caseId);
    }

    throw new Error(`Unknown reconciliation job: ${job.name}`);
  },
  {
    connection: queueRedisConnection,
    concurrency: 3,
  },
);

reconciliationWorker.on("completed", (job) => {
  logger.info({ jobId: job.id, name: job.name }, "Reconciliation job completed");
});

reconciliationWorker.on("failed", (job, error) => {
  logger.error(
    { jobId: job?.id, name: job?.name, error: error.message },
    "Reconciliation job failed",
  );
});
