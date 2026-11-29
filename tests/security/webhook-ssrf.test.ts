import { describe, expect, it } from "vitest";
import { assertSafeWebhookUrl } from "../../src/modules/webhooks/security/webhook-url";

describe("Webhook SSRF protection", () => {
  it("blocks cloud metadata IP", async () => {
    await expect(
      assertSafeWebhookUrl("http://169.254.169.254/latest/meta-data"),
    ).rejects.toThrow(/not allowed/i);
  });

  it("blocks metadata.google.internal", async () => {
    await expect(
      assertSafeWebhookUrl("http://metadata.google.internal/computeMetadata/v1/"),
    ).rejects.toThrow(/not allowed/i);
  });

  it("blocks non-HTTP(S) schemes", async () => {
    await expect(assertSafeWebhookUrl("file:///etc/passwd")).rejects.toThrow(
      /HTTP or HTTPS/i,
    );
  });

  it("blocks URLs containing embedded credentials", async () => {
    await expect(
      assertSafeWebhookUrl("https://user:pass@example.com/webhook"),
    ).rejects.toThrow(/credentials/i);
  });

  it("allows valid public HTTPS webhook URLs", async () => {
    const parsed = await assertSafeWebhookUrl(
      "https://example.com/webhooks/payflow",
    );
    expect(parsed.hostname).toBe("example.com");
  });
});
