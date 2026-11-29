export const paymentThresholds = {
  http_req_failed: ["rate<0.01"],
  http_req_duration: ["p(95)<500", "p(99)<1000"],
};

export const readThresholds = {
  http_req_failed: ["rate<0.01"],
  http_req_duration: ["p(95)<300"],
};

export const concurrencyThresholds = {
  http_req_failed: ["rate<0.01"],
};
