# PayFlow Payment Engine

PayFlow is a production-oriented **payment orchestration backend** built with Node.js, TypeScript, Express, Prisma, PostgreSQL, Redis, and BullMQ. It models the core reliability, security, and operational patterns required by modern fintech APIs: idempotent payment creation, transactional outbox dispatching, asynchronous worker processing, webhook delivery with HMAC signatures and SSRF protection, automated reconciliation with discrepancy detection, and role-based audit logging.

---

## Architecture Overview

![System Architecture](./documentation/system-architecture.png)

### Core Request & Processing Flow

1. **API Ingestion (`src/app.ts`)**: Express server protected by `helmet`, allowlist `corsMiddleware`, Redis-backed rate limiting, request ID correlation (`pino-http`), and `Joi` input validation.
2. **Atomic Payment & Outbox Creation (`src/modules/idempotency/`)**: `POST /api/v1/payments` validates the `Idempotency-Key`, creates the `IdempotencyKey`, `Payment` (`CREATED`), and `OutboxEvent` (`PAYMENT_PROCESSING_REQUESTED`) in a single PostgreSQL transaction, and returns `202 Accepted`.
3. **Outbox Dispatcher & Payment Worker (`src/workers/`)**: Polls `OutboxEvent` using `FOR UPDATE SKIP LOCKED`, enqueues jobs to BullMQ (`payment-processing`), and invokes `paymentsProcessingService` with an atomic DB claim and per-provider `ProviderCircuitBreaker`.
4. **Shared Finalization & Webhooks (`src/modules/payments/payments-finalization.service.ts`)**: Locks the `Payment` row (`FOR UPDATE`), verifies amount/currency/reference invariants, updates `Payment` & `PaymentAttempt`, and atomically creates `WebhookEvent` + `WebhookDelivery` records delivered asynchronously with `X-PayFlow-Signature` (`v1=HMAC-SHA256`).
5. **Reconciliation & Recovery (`src/modules/reconciliation/`)**: Discovers `PENDING` / `PROCESSING` payments, queries `ProviderReconciliationAdapter` (`MockProviderTransaction`), detects amount/currency/reference mismatches, recovers confirmed outcomes through `paymentsFinalizationService`, or escalates to `MANUAL_REVIEW` with an `AuditLog` trail.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime & Language | Node.js 22, TypeScript 5.8 |
| HTTP Framework | Express 4, Helmet, CORS, Pino |
| Database & ORM | PostgreSQL 16, Prisma 7 (`@prisma/adapter-pg`) |
| Cache, Locks & Queues | Redis 7, `ioredis`, BullMQ |
| Validation | Joi |
| Testing | Vitest, Supertest, k6 |
| Containerization | Docker (multi-stage), Docker Compose |

---

## Project Structure

```text
payflow-payment-engine/
├── prisma/                     # Prisma schema & migrations
├── src/
│   ├── common/                 # AppError, middleware (rate-limit, adminAuth, requireRole, error-handler)
│   ├── config/                 # env validation, cors, pino logger
│   ├── infrastructure/         # Prisma client, Redis client, BullMQ queues
│   ├── modules/
│   │   ├── api-keys/           # SHA-256 API key auth & lifecycle
│   │   ├── audit/              # Append-only AuditLog service
│   │   ├── health/             # /health, /health/live, /health/ready
│   │   ├── idempotency/        # Request hashing & atomic reservation
│   │   ├── merchants/          # Merchant profile & key management
│   │   ├── outbox/             # Transactional outbox repository & constants
│   │   ├── payments/           # Payment API, async processor, shared finalizer
│   │   ├── providers/          # Mock adapters, circuit breaker, reconciliation registry
│   │   ├── reconciliation/     # Discovery, inquiry, recovery, manual review, summary
│   │   ├── refunds/            # Refund reservation, finalization & serializer
│   │   └── webhooks/           # Endpoints, AES-256-GCM secrets, HMAC, SSRF, delivery worker
│   ├── workers/                # Outbox, webhook & reconciliation dispatchers/workers
│   ├── server.ts               # HTTP API entry point
│   └── worker-server.ts        # Background worker entry point
├── tests/
│   ├── unit/                   # Unit tests
│   ├── security/               # RBAC, SSRF, HMAC, encryption, circuit-breaker tests
│   ├── integration/            # Real PostgreSQL, Redis & BullMQ tests
│   ├── e2e/                    # Full HTTP -> worker -> DB -> reconciliation lifecycle tests
│   └── performance/            # k6 load, read, and concurrency test scripts
├── documentation/              # Architecture diagrams & engineering docs
├── Dockerfile                  # Multi-stage production image
├── docker-compose.yml          # Local dev PostgreSQL & Redis
├── docker-compose.test.yml     # Isolated test PostgreSQL & Redis
└── docker-compose.prod.yml     # Production-like API + Worker + DB + Redis stack
```

---

## Quick Start

```bash
cd payflow-payment-engine
cp .env.example .env
npm install
docker compose up -d
npx prisma migrate deploy
npx prisma generate
npm run merchant:bootstrap
npm run dev          # Terminal 1: API server on :3000
npm run worker:dev   # Terminal 2: Background workers
```

See [Quick Start Guide](./documentation/QUICK_START.md) and [cURL Requests](./documentation/CURL_REQUESTS.md) for full setup and API examples.

---

## Documentation Index

- [Product Requirements Document (PRD)](./documentation/PRD.md)
- [Project Scope & Roadmap](./documentation/SCOPE.md)
- [Security Architecture & Controls](./documentation/SECURITY.md)
- [Reliability & Recovery Engineering](./documentation/RELIABILITY.md)
- [Quick Start Guide](./documentation/QUICK_START.md)
- [cURL API Reference](./documentation/CURL_REQUESTS.md)
