import http from "k6/http";
import { check } from "k6";
import { concurrencyThresholds } from "../config/options.js";
import { BASE_URL, buildHeaders } from "../helpers/auth.js";

export const options = {
  scenarios: {
    concurrent_duplicate_requests: {
      executor: "shared-iterations",
      vus: 20,
      iterations: 100,
      maxDuration: "30s",
    },
  },
  thresholds: concurrencyThresholds,
};

export default function () {
  const key = __ENV.PAYFLOW_CONCURRENCY_KEY || "k6_concurrency_test_001";

  const payload = JSON.stringify({
    amountMinor: 10000,
    currency: "ETB",
    paymentMethod: "MOBILE_MONEY",
    provider: "MOCK_TELEBIRR",
    description: "k6 concurrency idempotency test",
  });

  const response = http.post(`${BASE_URL}/api/v1/payments`, payload, {
    headers: buildHeaders(key),
    tags: {
      endpoint: "idempotency_concurrency",
    },
  });

  check(response, {
    "duplicate request handled": (r) =>
      [200, 201, 202, 409].includes(r.status),
  });
}
