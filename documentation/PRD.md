# PayFlow Payment Engine — Product Requirements Document (PRD)

## 1. Overview & Problem Statement

Modern digital commerce requires accepting payments across multiple payment rails (mobile money, bank transfers, cards) while guaranteeing financial correctness under network timeouts, duplicate client retries, and downstream provider outages.

**PayFlow** solves this by providing a unified, idempotent, asynchronous payment orchestration API with durable event delivery, automated reconciliation, and operator auditability.

---

## 2. Target Personas

| Persona | Needs |
|---|---|
| **Merchant Developer** | Simple REST API, clear idempotency semantics, signed webhooks, test/live key isolation, predictable error payloads. |
| **Platform Operations** | Visibility into stuck/ambiguous transactions, automated provider reconciliation, safe manual review with evidence & audit trail. |
| **Security / Compliance** | Hashed API keys, encrypted webhook secrets, SSRF protection, RBAC on internal admin endpoints, append-only audit logs. |

---

## 3. Functional Requirements

### 3.1 Merchant & API Key Management
- **FR-1**: Merchants authenticate using `Bearer pf_test_<hex>` or `Bearer pf_live_<hex>` API keys.
- **FR-2**: Plaintext API keys are shown only once at creation; only SHA-256 hashes are persisted (`ApiKey.keyHash`).
- **FR-3**: Merchants can list, create, and revoke API keys (`POST / GET / DELETE /api/v1/merchants/api-keys`).
- **FR-4**: Test/Live environment mismatch between key prefix and stored `ApiKey.environment` is rejected (`401`).

### 3.2 Payment Orchestration
- **FR-5**: `POST /api/v1/payments` requires an `Idempotency-Key` header and validates `amountMinor` (safe positive integer), `currency` (3-letter ISO), `paymentMethod`, and `provider`.
- **FR-6**: Payment creation atomically persists `IdempotencyKey`, `Payment` (`CREATED`), and `OutboxEvent` (`PAYMENT_PROCESSING_REQUESTED`) and responds with `202 Accepted`.
- **FR-7**: Replaying the same `Idempotency-Key` with the same payload returns the original `202` response; reusing it with a different payload returns `409 Conflict`.
- **FR-8**: Merchants can query payments by ID, reference, or filtered pagination (`GET /api/v1/payments`), strictly scoped to their `merchantId`.

### 3.3 Refunds
- **FR-9**: Merchants can initiate full or partial refunds (`POST /api/v1/payments/:paymentId/refunds`).
- **FR-10**: Concurrent refunds are serialized with PostgreSQL row locking (`FOR UPDATE`) and tracked via `reservedRefundMinor` and `refundedAmountMinor` to prevent over-refunding.
- **FR-11**: Finalized refunds update the parent payment to `PARTIALLY_REFUNDED` or `REFUNDED` and emit `refund.succeeded` / `refund.failed` webhook events.

### 3.4 Webhooks
- **FR-12**: Merchants can register, list, update, and delete webhook endpoints (`POST / GET / PATCH / DELETE /api/v1/webhooks/endpoints`) subscribed to `payment.succeeded`, `payment.failed`, `payment.pending`, `refund.succeeded`, and `refund.failed`.
- **FR-13**: Webhook signing secrets (`whsec_*`) are encrypted at rest (AES-256-GCM) and returned in plaintext only at creation.
- **FR-14**: Deliveries are signed with `X-PayFlow-Signature: v1=<hmac-sha256>` over `${timestamp}.${rawBody}`, retried with exponential backoff up to 6 attempts, and manually replayable (`POST /api/v1/webhooks/deliveries/:id/replay`).

### 3.5 Reconciliation & Recovery
- **FR-15**: A background scheduler discovers `PENDING` / `PROCESSING` payments without an active `ReconciliationCase`.
- **FR-16**: The reconciliation worker queries the provider status adapter, compares status, `amountMinor`, `currency`, and `providerReference`, and logs a sanitized `ReconciliationRecord`.
- **FR-17**: Confirmed outcomes are recovered through the shared `paymentsFinalizationService.finalize()` path; discrepancies (`AMOUNT_MISMATCH`, `CURRENCY_MISMATCH`, `REFERENCE_MISMATCH`) or exhausted retries escalate to `MANUAL_REVIEW`.
- **FR-18**: Internal operators can list cases, inspect check history, view summary metrics, trigger inquiries, and perform manual review via `/api/v1/admin/reconciliation/*` protected by RBAC and `AuditLog`.

---

## 4. Non-Functional Requirements

| Category | Target |
|---|---|
| **Financial Correctness** | Zero duplicate payment creations per `(merchantId, idempotencyKey)`; zero double-finalizations. |
| **Availability & Health** | Dedicated `/api/v1/health/live` (process liveness) and `/api/v1/health/ready` (PostgreSQL + Redis readiness). |
| **Performance (Local Benchmark Target)** | Payment create `P95 < 500ms`, `P99 < 1000ms`, error rate `< 1%`; payment read `P95 < 300ms`. |
| **Security** | Non-root Docker runtime, private DB/Redis network, encrypted webhook secrets, SSRF URL validation, sanitized 500 responses. |
| **Observability** | Structured JSON logs (`pino`) with `x-request-id` correlation and secret redaction. |
