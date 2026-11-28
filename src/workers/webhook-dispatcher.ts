import { webhookQueue } from "../infrastructure/queue/webhook.queue";
import { logger } from "../config/logger";
import { webhookDeliveryRepository } from "../modules/webhooks/delivery/delivery.repository";

export async function dispatchWebhookDeliveries() {
  const deliveries = await webhookDeliveryRepository.claimPendingBatch(50);

  for (const delivery of deliveries) {
    try {
      await webhookQueue.add(
        "deliver-webhook",
        { deliveryId: delivery.id },
        { jobId: `webhook-${delivery.id}-${Date.now()}` },
      );
    } catch (error) {
      logger.error(
        { deliveryId: delivery.id, error },
        "Failed to enqueue webhook delivery",
      );
    }
  }

  return deliveries.length;
}
