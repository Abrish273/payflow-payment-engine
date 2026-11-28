import { env } from "../config/env";
import { logger } from "../config/logger";
import { dispatchWebhookDeliveries } from "./webhook-dispatcher";

let running = false;

export async function runWebhookDispatcher() {
  if (running) return;

  running = true;

  try {
    await dispatchWebhookDeliveries();
  } catch (error) {
    logger.error({ error }, "Webhook dispatcher failed");
  } finally {
    running = false;
  }
}

export function startWebhookDispatcher() {
  const interval = setInterval(() => {
    void runWebhookDispatcher();
  }, env.WEBHOOK_POLL_INTERVAL_MS);

  void runWebhookDispatcher();

  return () => clearInterval(interval);
}
