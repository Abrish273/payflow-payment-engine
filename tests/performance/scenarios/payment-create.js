import http from "k6/http";
import { check, sleep } from "k6";
import { Counter } from "k6/metrics";
import { paymentThresholds } from "../config/options.js";
import { BASE_URL, buildHeaders } from "../helpers/auth.js";

const paymentCreated = new Counter("payment_created");
const paymentRejected = new Counter("payment_rejected");

export const options = {
  stages: [
    { duration: "30s", target: 10 },
    { duration: "1m", target: 30 },
    { duration: "1m", target: 50 },
    { duration: "30s", target: 0 },
  ],
  thresholds: paymentThresholds,
};

export default function () {
  const uniqueKey = `k6_${__VU}_${__ITER}_${Date.now()}`;

  const payload = JSON.stringify({
    amountMinor: 10000,
    currency: "ETB",
    paymentMethod: "MOBILE_MONEY",
    provider: "MOCK_TELEBIRR",
    description: `k6 load test ${uniqueKey}`,
  });

  const response = http.post(`${BASE_URL}/api/v1/payments`, payload, {
    headers: buildHeaders(uniqueKey),
    tags: {
      endpoint: "payment_create",
    },
  });

  const accepted = check(response, {
    "payment accepted": (r) => [200, 201, 202].includes(r.status),
    "response has body": (r) => r.body !== null && r.body !== "",
  });

  if (accepted) {
    paymentCreated.add(1);
  } else {
    paymentRejected.add(1);
  }

  sleep(1);
}
