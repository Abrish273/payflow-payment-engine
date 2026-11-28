import { env } from "../config/env";
import { logger } from "../config/logger";
import { dispatchOutboxBatch } from "./outbox-dispatcher";

let running = false;

export async function runOutboxDispatcher() {
  if (running) return;

  running = true;

  try {
    await dispatchOutboxBatch();
  } catch (error) {
    logger.error({ error }, "Outbox dispatcher failed");
  } finally {
    running = false;
  }
}

export function startOutboxDispatcher() {
  const interval = setInterval(() => {
    void runOutboxDispatcher();
  }, env.OUTBOX_POLL_INTERVAL_MS);

  void runOutboxDispatcher();

  return () => clearInterval(interval);
}
