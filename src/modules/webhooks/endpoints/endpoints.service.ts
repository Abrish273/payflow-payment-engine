import { AppError } from "../../../common/errors/app-error";
import { webhookEndpointsRepository } from "./endpoints.repository";
import {
  encryptWebhookSecret,
  generateWebhookSecret,
} from "../security/webhook-secret";
import { assertSafeWebhookUrl } from "../security/webhook-url";
import type {
  CreateWebhookEndpointInput,
  UpdateWebhookEndpointInput,
} from "./endpoints.validation";

export const webhookEndpointsService = {
  async create(merchantId: string, input: CreateWebhookEndpointInput) {
    await assertSafeWebhookUrl(input.url);

    const secret = generateWebhookSecret();
    const encryptedSecret = encryptWebhookSecret(secret);

    const endpoint = await webhookEndpointsRepository.create({
      merchantId,
      url: input.url,
      description: input.description,
      subscribedEvents: input.subscribedEvents,
      secret: encryptedSecret,
    });

    return {
      endpoint: {
        id: endpoint.id,
        url: endpoint.url,
        description: endpoint.description,
        subscribedEvents: endpoint.subscribedEvents,
        status: endpoint.status,
        createdAt: endpoint.createdAt,
      },
      secret, // Display only once to the merchant.
    };
  },

  list(merchantId: string) {
    return webhookEndpointsRepository.findByMerchant(merchantId);
  },

  async update(
    merchantId: string,
    id: string,
    input: UpdateWebhookEndpointInput,
  ) {
    if (input.url) {
      await assertSafeWebhookUrl(input.url);
    }

    const result = await webhookEndpointsRepository.update(
      merchantId,
      id,
      input,
    );

    if (result.count === 0) {
      throw new AppError(
        "Webhook endpoint not found",
        404,
        "WEBHOOK_ENDPOINT_NOT_FOUND",
      );
    }

    return webhookEndpointsRepository.findById(merchantId, id);
  },

  async remove(merchantId: string, id: string) {
    const result = await webhookEndpointsRepository.delete(merchantId, id);

    if (result.count === 0) {
      throw new AppError(
        "Webhook endpoint not found",
        404,
        "WEBHOOK_ENDPOINT_NOT_FOUND",
      );
    }
  },
};
