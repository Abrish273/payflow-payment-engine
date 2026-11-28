import { paymentQueue } from "../infrastructure/queue/payment.queue";
import { env } from "../config/env";
import { logger } from "../config/logger";
import { PAYMENT_PROCESSING_REQUESTED } from "../modules/outbox/outbox.constants";
import { outboxRepository } from "../modules/outbox/outbox.repository";

const MAX_OUTBOX_ATTEMPTS = 10;

export async function dispatchOutboxBatch() {
  const events = await outboxRepository.claimBatch(
    env.OUTBOX_BATCH_SIZE,
  );

  for (const event of events) {
    try {
      if (event.eventType !== PAYMENT_PROCESSING_REQUESTED) {
        await outboxRepository.markFailed(
          event.id,
          `Unsupported event type: ${event.eventType}`,
        );
        continue;
      }

      const payload = event.payload as {
        paymentId?: string;
      };

      if (!payload.paymentId) {
        await outboxRepository.markFailed(
          event.id,
          "Missing paymentId in outbox payload",
        );
        continue;
      }

      await paymentQueue.add(
        "process-payment",
        {
          paymentId: payload.paymentId,
          outboxEventId: event.id,
        },
        {
          jobId: `outbox-${event.id}`,
        },
      );

      await outboxRepository.markProcessed(event.id);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Unknown error";

      logger.error(
        { outboxEventId: event.id, error: message },
        "Failed to dispatch outbox event",
      );

      if (event.attempts >= MAX_OUTBOX_ATTEMPTS) {
        await outboxRepository.markFailed(event.id, message);
      } else {
        const delayMs = Math.min(
          1000 * 2 ** event.attempts,
          5 * 60 * 1000,
        );

        await outboxRepository.retryLater(
          event.id,
          message,
          delayMs,
        );
      }
    }
  }

  return events.length;
}
