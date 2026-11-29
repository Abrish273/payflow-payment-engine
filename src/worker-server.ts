import { logger } from "./config/logger";
import { prisma } from "./infrastructure/database/prisma";
import { queueRedisConnection } from "./infrastructure/queue/redis.connection";
import { paymentQueue } from "./infrastructure/queue/payment.queue";
import { webhookQueue } from "./infrastructure/queue/webhook.queue";
import { reconciliationQueue } from "./infrastructure/queue/reconciliation.queue";
import { paymentWorker } from "./workers/payment.worker";
import { startOutboxDispatcher } from "./workers/outbox.runner";
import { webhookDeliveryWorker } from "./modules/webhooks/delivery/delivery.worker";
import { startWebhookDispatcher } from "./workers/webhook.runner";
import { reconciliationWorker } from "./workers/reconciliation.worker";
import { startReconciliationScheduler } from "./workers/reconciliation.scheduler";

async function start() {
  await queueRedisConnection.ping();
  await prisma.$connect();

  const stopOutboxDispatcher = startOutboxDispatcher();
  const stopWebhookDispatcher = startWebhookDispatcher();
  const stopReconciliationScheduler = startReconciliationScheduler();

  logger.info("PayFlow background workers started");

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutting down workers");

    stopOutboxDispatcher();
    stopWebhookDispatcher();
    stopReconciliationScheduler();

    await paymentWorker.close();
    await webhookDeliveryWorker.close();
    await reconciliationWorker.close();
    await paymentQueue.close();
    await webhookQueue.close();
    await reconciliationQueue.close();
    await queueRedisConnection.quit();
    await prisma.$disconnect();

    process.exit(0);
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

start().catch((error) => {
  logger.fatal({ error }, "Failed to start background workers");
  process.exit(1);
});
