import http from "k6/http";
import { check, sleep } from "k6";
import { readThresholds } from "../config/options.js";
import { BASE_URL, buildHeaders } from "../helpers/auth.js";

export const options = {
  stages: [
    { duration: "20s", target: 10 },
    { duration: "1m", target: 40 },
    { duration: "20s", target: 0 },
  ],
  thresholds: readThresholds,
};

const PAYMENT_ID = __ENV.PAYFLOW_PAYMENT_ID || "";

export default function () {
  const response = http.get(`${BASE_URL}/api/v1/payments/${PAYMENT_ID}`, {
    headers: buildHeaders(),
    tags: {
      endpoint: "payment_read",
    },
  });

  check(response, {
    "payment read success": (r) => r.status === 200,
  });

  sleep(0.5);
}
