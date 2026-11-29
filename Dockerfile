# -------------------------
# Stage 1: Dependencies
# -------------------------
FROM node:22-bookworm-slim AS deps

WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma/
COPY prisma.config.ts ./

RUN npm ci

# Generate Prisma client (DATABASE_URL is only read by prisma.config.ts)
RUN DATABASE_URL="postgresql://payflow:payflow@localhost:5432/payflow" npx prisma generate

# -------------------------
# Stage 2: Build
# -------------------------
FROM node:22-bookworm-slim AS build

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/src/generated ./src/generated
COPY . .

RUN npm run build

# -------------------------
# Stage 3: Production
# -------------------------
FROM node:22-bookworm-slim AS production

WORKDIR /app

ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev

COPY --from=build /app/dist ./dist
COPY --from=deps /app/prisma ./prisma
COPY --from=deps /app/prisma.config.ts ./

RUN groupadd --system appgroup \
  && useradd --system --gid appgroup appuser \
  && chown -R appuser:appgroup /app

USER appuser

EXPOSE 3000

CMD ["node", "dist/server.js"]
