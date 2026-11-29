# PayFlow Payment Engine — Project Scope & Roadmap

## 1. System Scope

### In Scope
- **Multi-tenant Merchant API**: API key authentication (`pf_test_*` / `pf_live_*`), key rotation/revocation, strict `merchantId` data isolation.
- **Asynchronous Payment Engine**: `202 Accepted` ingestion, transactional outbox (`OutboxEvent`), BullMQ worker processing, and `PaymentAttempt` tracking.
- **Provider Abstraction**: `PaymentProviderAdapter` & `ProviderReconciliationAdapter` with deterministic mock providers (`MOCK_TELEBIRR`, `MOCK_BANK`, `MOCK_CARD`) backed by `MockProviderTransaction`.
- **Refund Engine**: Full and partial refunds with pessimistic locking and reserved-amount accounting.
- **Webhook Delivery Engine**: Endpoint management, AES-256-GCM encrypted secrets, HMAC-SHA256 signing, SSRF validation, exponential retries, and manual replay.
- **Reconciliation & Recovery**: Automated case discovery, provider status inquiry, mismatch detection, shared finalizer recovery, manual review, and operational summary metrics.
- **Security & Hardening**: Helmet, CORS allowlist, Redis rate limiting, RBAC (`requireRole`), `AuditLog`, and per-provider circuit breakers.
- **Testing & Containerization**: Unit, security, integration (PostgreSQL + Redis), E2E lifecycle, k6 load scripts, and multi-stage Docker Compose deployment.

### Out of Scope (Current Version)
- Live external PSP network integrations (live Telebirr/bank/card HTTP gateways are represented by deterministic mock adapters).
- Multi-currency FX conversion / settlement payouts to merchant bank accounts.
- Frontend merchant dashboard UI (PayFlow is an API-first backend).
- Multi-region active-active database replication.

---

## 2. Milestone Coverage

| Milestone | Scope | Status |
|---|---|---|
| **M1–M4** | Project foundation, Express, Prisma, PostgreSQL, Redis, Merchant & API Key auth | Implemented |
| **M5** | Payment creation, `IdempotencyKey` hashing & conflict handling | Implemented |
| **M6** | Partial & full refunds with row-level reservation locking | Implemented |
| **M7** | Transactional Outbox, BullMQ `payment-processing` queue, async worker | Implemented |
| **M8** | Webhook endpoints, encrypted secrets, HMAC signatures, SSRF, delivery worker & replay | Implemented |
| **M9** | Reconciliation engine, `MockProviderTransaction` store, shared finalizer, admin API | Implemented |
| **M10** | CORS allowlist, Redis rate limiting, RBAC, `AuditLog`, circuit breaker, security tests | Implemented |
| **M11.1–M11.5** | Unit, security, integration, E2E, k6 performance scripts, production Docker | Implemented |
| **M11.6–M12** | GitHub Actions CI/CD, cloud deployment, portfolio packaging | Planned |

---

## 3. API Surface Summary

| Prefix | Auth | Purpose |
|---|---|---|
| `/api/v1/health` | Public | Liveness & dependency readiness probes |
| `/api/v1/providers` | Public | List supported providers, methods, currencies |
| `/api/v1/merchants` | Merchant API Key | Merchant profile & API key management |
| `/api/v1/payments` | Merchant API Key | Payment creation (`202`) & queries |
| `/api/v1/payments/:id/refunds`, `/api/v1/refunds` | Merchant API Key | Refund creation & queries |
| `/api/v1/webhooks` | Merchant API Key | Webhook endpoints, delivery history & replay |
| `/api/v1/admin/reconciliation` | Admin Bearer Token + RBAC | Case list, summary, inquiry trigger, manual review |
