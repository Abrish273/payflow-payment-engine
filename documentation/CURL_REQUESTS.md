# PayFlow API — cURL Request Reference

Base URL: `http://localhost:3000/api/v1`

Set your tokens in your shell before running the examples:

```bash
export BASE_URL="http://localhost:3000/api/v1"
export API_KEY="pf_test_your_merchant_api_key"
export ADMIN_TOKEN="pf_admin_dev_secret_key"
```

---

## 1. Health & Providers (Public)

### Liveness Check
```bash
curl -s "$BASE_URL/health/live"
```

### Readiness Check (PostgreSQL + Redis)
```bash
curl -s "$BASE_URL/health/ready"
```

### List Supported Providers
```bash
curl -s "$BASE_URL/providers"
```

Filter by payment method or currency:
```bash
curl -s "$BASE_URL/providers?paymentMethod=MOBILE_MONEY&currency=ETB"
```

---

## 2. Merchants & API Keys

### Get Current Merchant
```bash
curl -s "$BASE_URL/merchants/me" \
  -H "Authorization: Bearer $API_KEY"
```

### Get Merchant Profile
```bash
curl -s "$BASE_URL/merchants/profile" \
  -H "Authorization: Bearer $API_KEY"
```

### Create a New API Key
```bash
curl -s -X POST "$BASE_URL/merchants/api-keys" \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Secondary Test Key",
    "environment": "TEST"
  }'
```

### List API Keys
```bash
curl -s "$BASE_URL/merchants/api-keys" \
  -H "Authorization: Bearer $API_KEY"
```

### Revoke an API Key
```bash
curl -s -X DELETE "$BASE_URL/merchants/api-keys/KEY_ID" \
  -H "Authorization: Bearer $API_KEY"
```

---

## 3. Payments

### Create Payment (Async `202 Accepted`)
```bash
curl -i -X POST "$BASE_URL/payments" \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: pay-order-001" \
  -d '{
    "amountMinor": 150000,
    "currency": "ETB",
    "paymentMethod": "MOBILE_MONEY",
    "provider": "MOCK_TELEBIRR",
    "customerId": "cust_123",
    "customerEmail": "customer@example.com",
    "description": "Order #001"
  }'
```

### Get Payment by ID
```bash
curl -s "$BASE_URL/payments/PAYMENT_ID" \
  -H "Authorization: Bearer $API_KEY"
```

### Get Payment by Reference
```bash
curl -s "$BASE_URL/payments/reference/PF-REFERENCE" \
  -H "Authorization: Bearer $API_KEY"
```

### List Payments
```bash
curl -s "$BASE_URL/payments?page=1&limit=20&status=SUCCEEDED" \
  -H "Authorization: Bearer $API_KEY"
```

---

## 4. Refunds

### Create Full or Partial Refund
```bash
curl -s -X POST "$BASE_URL/payments/PAYMENT_ID/refunds" \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "amountMinor": 50000,
    "reason": "Partial order cancellation"
  }'
```

### List Refunds
```bash
curl -s "$BASE_URL/refunds?page=1&limit=20" \
  -H "Authorization: Bearer $API_KEY"
```

### Get Refund by ID
```bash
curl -s "$BASE_URL/refunds/REFUND_ID" \
  -H "Authorization: Bearer $API_KEY"
```

### Get Refund by Reference
```bash
curl -s "$BASE_URL/refunds/reference/REFUND_REFERENCE" \
  -H "Authorization: Bearer $API_KEY"
```

---

## 5. Webhooks

### Register Webhook Endpoint
```bash
curl -s -X POST "$BASE_URL/webhooks/endpoints" \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://example.com/webhooks/payflow",
    "description": "Production payment receiver",
    "subscribedEvents": [
      "payment.succeeded",
      "payment.failed",
      "refund.succeeded"
    ]
  }'
```

### List Webhook Endpoints
```bash
curl -s "$BASE_URL/webhooks/endpoints" \
  -H "Authorization: Bearer $API_KEY"
```

### Update / Disable Webhook Endpoint
```bash
curl -s -X PATCH "$BASE_URL/webhooks/endpoints/ENDPOINT_ID" \
  -H "Authorization: Bearer $API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "status": "DISABLED"
  }'
```

### Delete Webhook Endpoint
```bash
curl -s -X DELETE "$BASE_URL/webhooks/endpoints/ENDPOINT_ID" \
  -H "Authorization: Bearer $API_KEY"
```

### List Webhook Deliveries
```bash
curl -s "$BASE_URL/webhooks/deliveries?page=1&limit=20" \
  -H "Authorization: Bearer $API_KEY"
```

### Get Webhook Delivery Details
```bash
curl -s "$BASE_URL/webhooks/deliveries/DELIVERY_ID" \
  -H "Authorization: Bearer $API_KEY"
```

### Replay Failed Webhook Delivery
```bash
curl -s -X POST "$BASE_URL/webhooks/deliveries/DELIVERY_ID/replay" \
  -H "Authorization: Bearer $API_KEY"
```

---

## 6. Admin Reconciliation (Internal Operations)

### List Reconciliation Cases
```bash
curl -s "$BASE_URL/admin/reconciliation?status=OPEN&page=1&limit=20" \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

### Reconciliation Operational Summary
```bash
curl -s "$BASE_URL/admin/reconciliation/summary" \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

### Get Reconciliation Case Details & Check History
```bash
curl -s "$BASE_URL/admin/reconciliation/CASE_ID" \
  -H "Authorization: Bearer $ADMIN_TOKEN"
```

### Trigger Immediate Provider Inquiry
```bash
curl -s -X POST "$BASE_URL/admin/reconciliation/CASE_ID/run" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "X-Operator-Id: ops-lead-01"
```

### Resolve Case via Manual Review
```bash
curl -s -X POST "$BASE_URL/admin/reconciliation/CASE_ID/review" \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H "X-Operator-Id: ops-lead-01" \
  -H "Content-Type: application/json" \
  -d '{
    "reason": "Verified settlement in provider portal",
    "evidence": "Provider settlement batch #2026-11-29-A",
    "decision": "SUCCEEDED",
    "providerReference": "TEL-PF-ABC123"
  }'
```
