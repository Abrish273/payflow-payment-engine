import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";

const { mockQueryRaw, mockRedisPing } = vi.hoisted(() => ({
  mockQueryRaw: vi.fn(),
  mockRedisPing: vi.fn(),
}));

vi.mock("../src/infrastructure/database/prisma", () => ({
  prisma: {
    $queryRaw: mockQueryRaw,
    $connect: vi.fn(),
    $disconnect: vi.fn(),
  },
}));

vi.mock("../src/infrastructure/redis/redis", () => ({
  redis: {
    ping: mockRedisPing,
    status: "ready",
  },
  connectRedis: vi.fn(),
  disconnectRedis: vi.fn(),
}));

import { app } from "../src/app";

describe("Core & Health Endpoints", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("GET / returns 200 with welcome payload", async () => {
    const res = await request(app).get("/");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: "Welcome to PayFlow Payment Engine",
      version: "1.0.0",
    });
  });

  it("GET /api/v1/health/live returns 200", async () => {
    const res = await request(app).get("/api/v1/health/live");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe("alive");
    expect(res.body.data.service).toBe("payflow-api");
    expect(typeof res.body.data.timestamp).toBe("string");
  });

  it("GET /api/v1/health/ready returns 200 when PostgreSQL and Redis are healthy", async () => {
    mockQueryRaw.mockResolvedValueOnce([{ "?column?": 1 }]);
    mockRedisPing.mockResolvedValueOnce("PONG");

    const res = await request(app).get("/api/v1/health/ready");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe("ready");
    expect(res.body.data.checks).toEqual({
      database: "healthy",
      redis: "healthy",
    });
  });

  it("GET /api/v1/health/ready returns 503 when a dependency is unhealthy", async () => {
    mockQueryRaw.mockResolvedValueOnce([{ "?column?": 1 }]);
    mockRedisPing.mockRejectedValueOnce(new Error("Connection refused"));

    const res = await request(app).get("/api/v1/health/ready");

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.data.status).toBe("not_ready");
    expect(res.body.data.checks).toEqual({
      database: "healthy",
      redis: "unhealthy",
    });
  });

  it("returns structured 404 for unknown endpoints", async () => {
    const res = await request(app).get("/api/v1/non-existent");

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("ROUTE_NOT_FOUND");
    expect(res.body.error.message).toContain("/api/v1/non-existent");
    expect(typeof res.body.error.requestId).toBe("string");
  });
});
