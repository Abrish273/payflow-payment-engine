import { describe, expect, it } from "vitest";
import {
  signWebhook,
  verifyWebhookSignature,
} from "../../src/modules/webhooks/security/webhook-signature";

describe("Webhook HMAC signature verification", () => {
  const secret = "whsec_test_secret_1234567890";
  const timestamp = "1795850000";
  const rawBody = JSON.stringify({
    id: "evt_1",
    type: "payment.succeeded",
    data: { amountMinor: "150000" },
  });

  it("verifies a valid signature", () => {
    const signature = signWebhook(secret, timestamp, rawBody);
    expect(verifyWebhookSignature(secret, timestamp, rawBody, signature)).toBe(
      true,
    );
  });

  it("rejects a modified payload", () => {
    const signature = signWebhook(secret, timestamp, rawBody);
    const tamperedBody = rawBody.replace("150000", "999999");

    expect(
      verifyWebhookSignature(secret, timestamp, tamperedBody, signature),
    ).toBe(false);
  });

  it("rejects an invalid signature", () => {
    expect(
      verifyWebhookSignature(secret, timestamp, rawBody, "v1=deadbeef"),
    ).toBe(false);
  });
});
