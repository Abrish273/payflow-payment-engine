
import { randomBytes, createHash } from "node:crypto";

export type ApiKeyEnvironment = "TEST" | "LIVE";

export function generateApiKey(environment: ApiKeyEnvironment) {
  const randomToken = randomBytes(32).toString("hex");

  const prefix = environment === "LIVE"
    ? "pf_live_"
    : "pf_test_";

  const rawKey = `${prefix}${randomToken}`;

  return {
    rawKey,
    keyPrefix: rawKey.slice(0, 16),
    keyHash: hashApiKey(rawKey),
    environment,
  };
}

export function hashApiKey(rawKey: string): string {
  return createHash("sha256")
    .update(rawKey)
    .digest("hex");
}