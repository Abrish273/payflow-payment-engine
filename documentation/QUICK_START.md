# PayFlow Quick Start Guide

## 1. Prerequisites

- **Node.js** >= 22
- **Docker & Docker Compose**
- **k6** (optional, for load testing: `brew install k6`)

---

## 2. Local Development Setup

### Step 1: Install dependencies and configure environment

```bash
cd payflow-payment-engine
npm install
cp .env.example .env
```

Review `.env` and ensure `DATABASE_URL` and `REDIS_URL` match `docker-compose.yml`:

```env
NODE_ENV=development
PORT=3000
API_PREFIX=/api/v1
DATABASE_URL=postgresql://payflow:payflow_dev_password@127.0.0.1:5433/payflow_db
REDIS_URL=redis://localhost:6379
LOG_LEVEL=debug
```

### Step 2: Start PostgreSQL & Redis

```bash
docker compose up -d
docker compose ps
```

### Step 3: Run database migrations & generate Prisma client

```bash
npx prisma migrate dev
npx prisma generate
```

### Step 4: Bootstrap a test merchant & API key

```bash
npm run merchant:bootstrap
```

Save the printed `pf_test_...` API key—it is only displayed once.

### Step 5: Start the API and background workers

Open two terminals:

```bash
# Terminal 1: HTTP API server (http://localhost:3000)
npm run dev
```

```bash
# Terminal 2: Outbox, payment, webhook & reconciliation workers
npm run worker:dev
```

Verify health:

```bash
curl http://localhost:3000/api/v1/health/ready
```

---

## 3. Running Automated Tests

### Unit & Security Tests (no DB/Redis required)

```bash
npm run typecheck
npm run test:unit
```

### Integration & E2E Tests (isolated test containers)

```bash
# 1. Start isolated test PostgreSQL (:5434) & Redis (:6380)
npm run test:infra:up

# 2. Apply migrations to payflow_test
npm run test:db:migrate

# 3. Run integration, E2E, or all suites
npm run test:integration
npm run test:e2e
npm run test:all

# 4. Stop test containers when done
npm run test:infra:down
```

---

## 4. Load & Performance Testing (k6)

With `npm run dev` running:

```bash
export PAYFLOW_BASE_URL="http://localhost:3000"
export PAYFLOW_TEST_API_KEY="pf_test_your_key_here"

k6 run \
  -e PAYFLOW_BASE_URL="$PAYFLOW_BASE_URL" \
  -e PAYFLOW_TEST_API_KEY="$PAYFLOW_TEST_API_KEY" \
  --summary-export tests/performance/reports/payment-create-summary.json \
  tests/performance/scenarios/payment-create.js
```

Concurrency idempotency test:

```bash
k6 run \
  -e PAYFLOW_BASE_URL="$PAYFLOW_BASE_URL" \
  -e PAYFLOW_TEST_API_KEY="$PAYFLOW_TEST_API_KEY" \
  tests/performance/scenarios/idempotency-concurrency.js
```

---

## 5. Production-Style Docker Deployment

Using `docker-compose.prod.yml` (runs `api`, `worker`, `postgres`, and `redis` on a private `payflow-internal` bridge network):

```bash
# 1. Build production image
docker compose -f docker-compose.prod.yml build

# 2. Start PostgreSQL & Redis
docker compose -f docker-compose.prod.yml up -d postgres redis

# 3. Apply migrations cleanly as a one-off step
docker compose -f docker-compose.prod.yml run --rm api npx prisma migrate deploy

# 4. Start API & Worker
docker compose -f docker-compose.prod.yml up -d api worker

# 5. Verify health
curl http://localhost:3000/api/v1/health/live
curl http://localhost:3000/api/v1/health/ready
```
