
import { Prisma } from "../../generated/prisma/client";
import { idempotencyRepository } from "./idempotency.repository";
import { createRequestHash } from "./idempotency.utils";

export class IdempotencyError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode: number,
    public readonly retryAfterSeconds?: number
  ) {
    super(message);
    this.name = "IdempotencyError";
  }
}

export const idempotencyService = {
  createHash: createRequestHash,

  async reserve(params: {
    merchantId: string;
    key: string;
    requestHash: string;
    paymentData: Prisma.PaymentCreateInput;
  }) {
    try {
      const result = await idempotencyRepository.reserveAndCreatePayment({
        ...params,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });

      return {
        replay: false as const,
        idempotency: result.idempotency,
        payment: result.payment,
      };
    } catch (error) {
      // Only treat a unique-key conflict as a duplicate request.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const existing = await idempotencyRepository.findByKey(
          params.merchantId,
          params.key
        );

        if (!existing) {
          throw error;
        }

        if (existing.requestHash !== params.requestHash) {
          throw new IdempotencyError(
            "Idempotency key was already used with a different request",
            "IDEMPOTENCY_KEY_REUSED",
            409
          );
        }

        if (existing.status === "PROCESSING") {
          throw new IdempotencyError(
            "The original request is still processing",
            "IDEMPOTENCY_REQUEST_IN_PROGRESS",
            409,
            2
          );
        }

        return {
          replay: true as const,
          response: existing.response,
          responseStatus: existing.responseStatus ?? 200,
        };
      }

      throw error;
    }
  },
};
