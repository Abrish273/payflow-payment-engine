export const BASE_URL = __ENV.PAYFLOW_BASE_URL || "http://localhost:3000";
export const API_KEY = __ENV.PAYFLOW_TEST_API_KEY || "";

export function buildHeaders(idempotencyKey) {
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${API_KEY}`,
  };

  if (idempotencyKey) {
    headers["Idempotency-Key"] = idempotencyKey;
  }

  return headers;
}
