import Joi from "joi";

const allowedEvents = [
  "payment.succeeded",
  "payment.failed",
  "payment.pending",
  "refund.succeeded",
  "refund.failed",
] as const;

export interface CreateWebhookEndpointInput {
  url: string;
  description?: string;
  subscribedEvents: Array<(typeof allowedEvents)[number]>;
}

export interface UpdateWebhookEndpointInput {
  url?: string;
  description?: string;
  subscribedEvents?: Array<(typeof allowedEvents)[number]>;
  status?: "ACTIVE" | "DISABLED";
}

export const createWebhookEndpointSchema =
  Joi.object<CreateWebhookEndpointInput>({
    url: Joi.string()
      .trim()
      .uri({ scheme: ["http", "https"] })
      .max(2048)
      .required(),
    description: Joi.string().trim().max(255).optional(),
    subscribedEvents: Joi.array()
      .items(Joi.string().valid(...allowedEvents))
      .min(1)
      .unique()
      .required(),
  });

export const updateWebhookEndpointSchema =
  Joi.object<UpdateWebhookEndpointInput>({
    url: Joi.string()
      .trim()
      .uri({ scheme: ["http", "https"] })
      .max(2048)
      .optional(),
    description: Joi.string().trim().max(255).optional(),
    subscribedEvents: Joi.array()
      .items(Joi.string().valid(...allowedEvents))
      .min(1)
      .unique()
      .optional(),
    status: Joi.string().valid("ACTIVE", "DISABLED").optional(),
  }).min(1);
