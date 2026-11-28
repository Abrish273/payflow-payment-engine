import Joi from "joi";
import { PaymentMethod, PaymentProvider } from "../../generated/prisma/client";

export interface ListProvidersQuery {
  paymentMethod?: PaymentMethod;
  currency?: string;
}

export const providerNameSchema = Joi.string()
  .valid(...Object.values(PaymentProvider))
  .required();

export const listProvidersQuerySchema = Joi.object<ListProvidersQuery>({
  paymentMethod: Joi.string()
    .valid(...Object.values(PaymentMethod))
    .optional(),

  currency: Joi.string()
    .trim()
    .uppercase()
    .pattern(/^[A-Z]{3}$/)
    .optional()
    .messages({
      "string.pattern.base": "currency must be a 3-letter ISO code",
    }),
});

export const providerPaymentRequestSchema = Joi.object({
  paymentId: Joi.string().uuid().required(),
  reference: Joi.string().trim().min(1).required(),
  amountMinor: Joi.any()
    .custom((value, helpers) => {
      if (typeof value !== "bigint" || value <= 0n) {
        return helpers.error("any.invalid");
      }
      return value;
    }, "positive bigint")
    .required()
    .messages({
      "any.invalid": "amountMinor must be a positive bigint",
    }),
  currency: Joi.string()
    .pattern(/^[A-Z]{3}$/)
    .required(),
  paymentMethod: Joi.string()
    .valid(...Object.values(PaymentMethod))
    .required(),
  customerId: Joi.string().allow(null).optional(),
  customerEmail: Joi.string().email().allow(null).optional(),
  description: Joi.string().max(500).allow(null).optional(),
});
