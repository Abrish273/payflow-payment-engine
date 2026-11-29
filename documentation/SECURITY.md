# PayFlow Security Architecture & Controls

PayFlow enforces defense-in-depth across HTTP transport, authentication, authorization, input validation, secret storage, webhook delivery, and audit logging.

---

## 1. HTTP & Network Security

- **Security Headers (`src/app.ts`)**: `helmet({ contentSecurityPolicy: false })` and `app.disable("x-powered-by")`.
- **CORS Allowlist (`src/config/cors.ts`)**: Enforces `CORS_ORIGINS` for browser requests while permitting authenticated server-to-server requests without an `Origin` header.
- **Request Size Limits (`src/app.ts`)**: `express.json({ limit: "1mb" })` and `express.urlencoded({ extended: true, limit: "1mb" })`.
- **Private Infrastructure (`docker-compose.prod.yml`)**: PostgreSQL and Redis are attached only to `payflow-internal` with no host ports exposed; the runtime container executes as non-root `appuser`.

---

## 2. Authentication & API Key Security

![API Key Generation](./secure-apikey-generation.png)

- **Key Format (`src/modules/api-keys/api-key.utils.ts`)**: `pf_test_<64-hex>` or `pf_live_<64-hex>` (32 random bytes).
- **Hashed Storage**: Plaintext keys are returned once at creation and stored exclusively as SHA-256 hashes (`ApiKey.keyHash`).
- **Validation (`src/modules/api-keys/api-key-auth.middleware.ts`)**:
  - Verifies regex format, hash match, non-revoked (`revokedAt === null`), non-expired (`expiresAt`), active merchant (`status === "ACTIVE"`), and prefix/environment agreement (`pf_live_` ↔ `LIVE`, `pf_test_` ↔ `TEST`).
- **Merchant Isolation**: All payment, refund, and webhook queries scope by `req.merchant.id` derived from the verified API key—never from client-supplied body parameters.

---

## 3. Rate Limiting

Implemented in `src/common/middleware/rate-limit.ts` using Redis (`ioredis` `INCR` + `EXPIRE`) with an in-memory fallback when Redis is unavailable:

| Limiter | Scope | Limit |
|---|---|---|
| `globalRateLimiter` | All routes | 120 requests / 60s per IP |
| `paymentRateLimiter` | `/api/v1/payments` | 30 requests / 60s per IP |
| `authRateLimiter` | Auth-sensitive endpoints | 20 requests / 15m per IP |

Standard `RateLimit-Limit`, `RateLimit-Remaining`, and `RateLimit-Reset` headers are returned on responses, and exceeded limits return HTTP `429 RATE_LIMIT_EXCEEDED`.

---

## 4. Webhook Security

### Secret Encryption at Rest (`src/modules/webhooks/security/webhook-secret.ts`)
- Generated secrets (`whsec_<64-hex>`) are encrypted with **AES-256-GCM** using a key derived from `WEBHOOK_SECRET_ENCRYPTION_KEY` before saving to `WebhookEndpoint.secret`.
- `findByMerchant` and `findById` explicitly exclude `secret` from API responses.

### HMAC Payload Signing (`src/modules/webhooks/security/webhook-signature.ts`)
- Each delivery computes `v1=<hmac-sha256>` over `${timestamp}.${rawBody}` and sends:
  - `X-PayFlow-Event`
  - `X-PayFlow-Delivery`
  - `X-PayFlow-Timestamp`
  - `X-PayFlow-Signature`
- Verification uses `crypto.timingSafeEqual` to prevent timing attacks.

### SSRF Protection (`src/modules/webhooks/security/webhook-url.ts`)
- Enforced both at endpoint registration/update **and** immediately before outbound delivery:
  - Requires `https:` in `production`.
  - Rejects embedded URL credentials (`user:pass@`).
  - Blocks cloud metadata targets (`169.254.169.254`, `metadata.google.internal`).
  - In `production`, blocks `localhost`, `.local`, private/reserved IPv4/IPv6 ranges, and resolves DNS (`dns.lookup(..., { all: true })`) to block domains resolving to private IPs.
  - Disables HTTP redirects (`redirect: "manual"`) and enforces a `10s` timeout.

---

## 5. Admin RBAC & Audit Logging

- **Admin Auth (`src/common/middleware/admin-auth.middleware.ts`)**: Uses `timingSafeEqual` against `ADMIN_API_KEY` and assigns `req.admin.role` server-side.
- **RBAC (`src/common/middleware/require-role.middleware.ts`)**:
  - `GET /api/v1/admin/reconciliation*`: `SUPER_ADMIN`, `OPERATIONS`, `SUPPORT`
  - `POST /api/v1/admin/reconciliation/:id/run` & `/review`: `SUPER_ADMIN`, `OPERATIONS`
- **Audit Trail (`src/modules/audit/audit.service.ts`)**: Records `RECONCILIATION_INQUIRY_TRIGGERED` and `RECONCILIATION_MANUALLY_RESOLVED` into `AuditLog` with `actorId`, `actorType`, `resourceId`, `requestId`, `ipAddress`, and `metadata`.

---

## 6. Log Redaction & Sanitized Errors

- **Logger (`src/config/logger.ts`)**: Pino automatically redacts `req.headers.authorization`, `req.headers.cookie`, `*.password`, `*.apiKey`, `*.secret`, and `*.token`.
- **Error Handler (`src/common/middleware/error-handler.ts`)**: Never exposes stack traces or internal database errors in `production` (`500` returns `"An unexpected error occurred"` with `requestId`).
- **Reconciliation Snapshots**: `sanitizeSnapshot` strips sensitive keys (`secret`, `token`, `apiKey`, `password`, `authorization`, `cardNumber`, `cvv`, `cvc`, `pin`) before persisting `ReconciliationRecord.responseSnapshot`.

---

## 7. Security Test Suite

Located in `tests/security/`:
- `webhook-signature.test.ts` — HMAC signing & tampered payload rejection
- `webhook-ssrf.test.ts` — Metadata IP, scheme, and credential blocking
- `secrets.test.ts` — AES-256-GCM encryption/decryption round-trip
- `rbac.test.ts` — `requireRole` 401/403/allow enforcement
- `circuit-breaker.test.ts` — `CLOSED` → `OPEN` → `HALF_OPEN` → `CLOSED` transitions
