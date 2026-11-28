
import { createHash } from "node:crypto";
import type { CreatePaymentInput } from "../payments/payments.validation";

export function createRequestHash(input: CreatePaymentInput): string {
  // Build an explicit object so the hash is independent
  // of the order of properties in the incoming JSON.
  const normalizedPayload = {
    amountMinor: input.amountMinor,
    currency: input.currency,
    paymentMethod: input.paymentMethod,
    provider: input.provider,
    customerId: input.customerId ?? null,
    customerEmail: input.customerEmail ?? null,
    description: input.description ?? null,
    metadata: input.metadata ?? null,
  };

  return createHash("sha256")
    .update(JSON.stringify(normalizedPayload))
    .digest("hex");
}
