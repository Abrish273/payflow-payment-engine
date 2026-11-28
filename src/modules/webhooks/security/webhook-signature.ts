import { createHmac, timingSafeEqual } from "node:crypto";

export function signWebhook(
  secret: string,
  timestamp: string,
  rawBody: string,
): string {
  const signedPayload = `${timestamp}.${rawBody}`;

  const signature = createHmac("sha256", secret)
    .update(signedPayload)
    .digest("hex");

  return `v1=${signature}`;
}

export function verifyWebhookSignature(
  secret: string,
  timestamp: string,
  rawBody: string,
  receivedSignature: string,
): boolean {
  const expected = signWebhook(secret, timestamp, rawBody);

  const expectedBuffer = Buffer.from(expected);
  const receivedBuffer = Buffer.from(receivedSignature);

  if (expectedBuffer.length !== receivedBuffer.length) {
    return false;
  }

  return timingSafeEqual(expectedBuffer, receivedBuffer);
}
