import Joi from "joi";

export const createPaymentSchema = Joi.object({
  amountMinor: Joi.number().integer().positive().required(),

  currency: Joi.string()
    .pattern(/^[A-Z]{3}$/)
    .required(),

  paymentMethod: Joi.string()
    .valid(
      "MOBILE_MONEY",
      "BANK_TRANSFER",
      "CARD",
      "WALLET"
    )
    .required(),

  provider: Joi.string()
    .valid(
      "MOCK_TELEBIRR",
      "MOCK_BANK",
      "MOCK_CARD"
    )
    .required(),

  customerId: Joi.string().optional(),

  customerEmail: Joi.string()
    .email()
    .optional(),

  description: Joi.string()
    .max(500)
    .optional(),

  metadata: Joi.object()
    .pattern(/^/, Joi.any())
    .optional(),
});

export const listPaymentsSchema = Joi.object({
  page: Joi.number()
    .integer()
    .positive()
    .default(1),

  limit: Joi.number()
    .integer()
    .positive()
    .max(100)
    .default(20),

  status: Joi.string()
    .valid(
      "CREATED",
      "PENDING",
      "PROCESSING",
      "SUCCEEDED",
      "FAILED",
      "CANCELLED",
      "PARTIALLY_REFUNDED",
      "REFUNDED"
    )
    .optional(),

  customerId: Joi.string().optional(),
});

// TypeScript types
export type CreatePaymentInput = {
  amountMinor: number;
  currency: string;
  paymentMethod:
    | "MOBILE_MONEY"
    | "BANK_TRANSFER"
    | "CARD"
    | "WALLET";
  provider:
    | "MOCK_TELEBIRR"
    | "MOCK_BANK"
    | "MOCK_CARD";
  customerId?: string;
  customerEmail?: string;
  description?: string;
  metadata?: Record<string, unknown>;
};

export type ListPaymentsInput = {
  page: number;
  limit: number;
  status?:
    | "CREATED"
    | "PENDING"
    | "PROCESSING"
    | "SUCCEEDED"
    | "FAILED"
    | "CANCELLED"
    | "PARTIALLY_REFUNDED"
    | "REFUNDED";
  customerId?: string;
};
