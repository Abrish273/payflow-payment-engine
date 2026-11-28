import { AppError } from "../../../common/errors/app-error";
import { webhookQueue } from "../../../infrastructure/queue/webhook.queue";
import { webhookDeliveryRepository } from "./delivery.repository";

export const webhookDeliveryService = {
  async list(merchantId: string, page = 1, limit = 20) {
    const [data, total] = await webhookDeliveryRepository.findByMerchant(
      merchantId,
      page,
      limit,
    );

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  },

  async getById(merchantId: string, deliveryId: string) {
    const delivery = await webhookDeliveryRepository.findByIdForMerchant(
      merchantId,
      deliveryId,
    );

    if (!delivery) {
      throw new AppError(
        "Webhook delivery not found",
        404,
        "WEBHOOK_DELIVERY_NOT_FOUND",
      );
    }

    return delivery;
  },

  async replay(merchantId: string, deliveryId: string) {
    const result = await webhookDeliveryRepository.prepareReplay(
      merchantId,
      deliveryId,
    );

    if (result.kind === "NOT_FOUND") {
      throw new AppError(
        "Webhook delivery not found",
        404,
        "WEBHOOK_DELIVERY_NOT_FOUND",
      );
    }

    if (result.kind === "NOT_FAILED") {
      throw new AppError(
        "Only failed deliveries can be replayed",
        400,
        "WEBHOOK_DELIVERY_NOT_FAILED",
      );
    }

    if (result.kind === "ENDPOINT_DISABLED") {
      throw new AppError(
        "Webhook endpoint is disabled",
        400,
        "WEBHOOK_ENDPOINT_DISABLED",
      );
    }

    await webhookQueue.add(
      "deliver-webhook",
      { deliveryId },
      { jobId: `replay-${deliveryId}-${Date.now()}` },
    );

    return result.delivery;
  },
};
