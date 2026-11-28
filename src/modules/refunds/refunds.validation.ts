import Joi from "joi";

export const createRefundSchema = Joi.object({
  amountMinor: Joi.number()
    .integer()
    .positive()
    .max(Number.MAX_SAFE_INTEGER)
    .required(),

  reason: Joi.string()
    .max(500)
    .optional(),
});

export const listRefundsSchema = Joi.object({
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
      "REQUESTED",
      "PROCESSING",
      "SUCCEEDED",
      "FAILED"
    )
    .optional(),
});

// TypeScript types
export type CreateRefundInput = {
  amountMinor: number;
  reason?: string;
};

export type ListRefundsInput = {
  page: number;
  limit: number;
  status?:
    | "REQUESTED"
    | "PROCESSING"
    | "SUCCEEDED"
    | "FAILED";
};