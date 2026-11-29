import { describe, expect, it } from "vitest";
import {
  decryptWebhookSecret,
  encryptWebhookSecret,
  generateWebhookSecret,
} from "../../src/modules/webhooks/security/webhook-secret";

describe("Webhook secret encryption", () => {
  it("generates whsec_ prefixed secrets", () => {
    const secret = generateWebhookSecret();
    expect(secret).toMatch(/^whsec_[a-f0-9]{64}$/);
  });

  it("encrypts and decrypts secrets using AES-256-GCM", () => {
    const plaintext = generateWebhookSecret();
    const encrypted = encryptWebhookSecret(plaintext);

    expect(encrypted).not.toBe(plaintext);
    expect(encrypted.split(":")).toHaveLength(3);
    expect(decryptWebhookSecret(encrypted)).toBe(plaintext);
  });
});
