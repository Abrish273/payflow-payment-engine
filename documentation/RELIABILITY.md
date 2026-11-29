# PayFlow Reliability, Fault Tolerance & Recovery

PayFlow is designed around the principle that **network timeouts and process crashes must never cause duplicate charges or lost financial state**.

---

## 1. Asynchronous Outbox Architecture

![Queue-Based Payment Architecture](./queue-based-payment-arch.png)

### Atomic Payment + Outbox Persistence
In `src/modules/idempotency/idempotency.repository.ts`, `reserveAndCreatePayment` executes a single PostgreSQL transaction that creates:
1. `IdempotencyKey` (`PROCESSING`)
2. `Payment` (`CREATED`)
3. `OutboxEvent` (`PAYMENT_PROCESSING_REQUESTED`, containing only `{ paymentId }`)

The HTTP API returns `202 Accepted` immediately without waiting on external provider latency.

### Concurrent-Safe Outbox Dispatching (`src/modules/outbox/outbox.repository.ts`)
- `claimBatch` uses `UPDATE ... WHERE id IN (SELECT id ... FOR UPDATE SKIP LOCKED LIMIT $batchSize)` so multiple dispatcher replicas never claim the same event.
- Claimed rows receive a `2 minute` lock (`lockedAt`); crashed dispatchers are automatically recovered once the lock expires.
- Failed dispatches retry with exponential backoff up to `10` attempts before marking the outbox event `FAILED`.

---

## 2. Idempotent Payment Processing & Finalization

### Worker Claim (`src/modules/payments/payments-processing.service.ts`)
- Enforces an atomic conditional update (`updateMany` where `status: "CREATED"` → `"PROCESSING"`) inside a transaction so duplicate BullMQ jobs cannot initiate two provider charges.
- If `providersService.initiate` throws an error (e.g., timeout), the attempt is marked `UNKNOWN` and the payment is set to `PENDING` (never `FAILED` blindly), without rethrowing to BullMQ.

### Shared Finalizer (`src/modules/payments/payments-finalization.service.ts`)
Used by both normal worker completion and reconciliation recovery:
1. Acquires a PostgreSQL row lock (`SELECT id FROM "Payment" WHERE id = $1 FOR UPDATE`).
2. Exits safely without side effects if the payment is already `SUCCEEDED`, `PARTIALLY_REFUNDED`, `REFUNDED`, `FAILED`, or `CANCELLED`.
3. Validates `amountMinor`, `currency`, and `providerReference` (throwing `FinancialDiscrepancyError` on mismatch).
4. Updates `PaymentAttempt` + `Payment.status` + `WebhookEvent`/`WebhookDelivery` (and `ReconciliationCase` when applicable) in **one atomic transaction**.

---

## 3. Provider Circuit Breaker

Implemented in `src/modules/providers/circuit-breaker.ts` and wrapped around `adapter.initiatePayment` in `src/modules/providers/providers.service.ts`:

| Parameter | Default |
|---|---|
| `failureThreshold` | 5 consecutive failures |
| `openDurationMs` | 30,000 ms (30s) |
| `halfOpenMaxRequests` | 2 probe requests |

When `OPEN`, requests fail fast with `CircuitBreakerOpenError` (`503 PROVIDER_CIRCUIT_OPEN`), preventing cascading worker saturation when a downstream provider is down.

---

## 4. Reconciliation & Recovery Engine

### Discovery & Inquiry (`src/modules/reconciliation/reconciliation.service.ts`)
- `reconciliation.scheduler.ts` enqueues `discover-cases` every 60s and due `reconcile-case` jobs every 30s using window-scoped BullMQ `jobId`s.
- `discoverCases()` creates `ReconciliationCase` rows for `PENDING` / `PROCESSING` payments (`P2002` unique `paymentId` conflicts are safely ignored).
- `reconcileCase()` queries `ProviderReconciliationAdapter` (backed by persistent `MockProviderTransaction` records) and records every inquiry in `ReconciliationRecord`.

### Outcome Handling

| Outcome | Action |
|---|---|
| `MATCHED` | Case marked `RESOLVED` |
| `PROVIDER_SUCCEEDED` / `PROVIDER_FAILED` | Finalized via `paymentsFinalizationService.finalize()` and marked `RESOLVED` |
| `PROVIDER_PENDING` / `NOT_FOUND` / `UNKNOWN` | Scheduled for exponential backoff retry (up to 10 attempts, then `MANUAL_REVIEW`) |
| `AMOUNT_MISMATCH` / `CURRENCY_MISMATCH` / `REFERENCE_MISMATCH` | Immediately escalated to `MANUAL_REVIEW` |

---

## 5. Health Checks & Graceful Shutdown

- **Liveness (`GET /api/v1/health/live`)**: Returns `200 { status: "alive" }` without querying DB/Redis, preventing container restart loops during transient dependency blips.
- **Readiness (`GET /api/v1/health/ready`)**: Verifies `prisma.$queryRaw\`SELECT 1\`` and `redis.ping()`, returning `503` if unhealthy.
- **Graceful Shutdown**:
  - `src/server.ts` closes HTTP server, Prisma, and Redis with a `10s` force-exit timeout.
  - `src/worker-server.ts` stops all dispatchers/schedulers, closes `paymentWorker`, `webhookDeliveryWorker`, `reconciliationWorker`, all BullMQ queues, Redis, and Prisma cleanly on `SIGTERM` / `SIGINT`.
