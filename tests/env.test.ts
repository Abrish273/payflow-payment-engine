import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { validateEnv } from "../src/config/env";

describe("Environment validation", () => {
  const validEnv: NodeJS.ProcessEnv = {
    NODE_ENV: "test",
    PORT: "3000",
    API_PREFIX: "/api/v1",
    DATABASE_URL: "postgresql://payflow:payflow_dev_password@localhost:5432/payflow_db",
    REDIS_URL: "redis://localhost:6379",
    LOG_LEVEL: "silent",
  };

  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy.mockRestore();
  });

  it("accepts a valid environment configuration", () => {
    const parsed = validateEnv(validEnv);
    expect(parsed.PORT).toBe(3000);
    expect(parsed.NODE_ENV).toBe("test");
    expect(parsed.API_PREFIX).toBe("/api/v1");
  });

  it("throws when DATABASE_URL is missing", () => {
    const { DATABASE_URL: _, ...missingDb } = validEnv;
    expect(() => validateEnv(missingDb)).toThrow(
      "Invalid environment configuration",
    );
  });

  it("throws when REDIS_URL is missing", () => {
    const { REDIS_URL: _, ...missingRedis } = validEnv;
    expect(() => validateEnv(missingRedis)).toThrow(
      "Invalid environment configuration",
    );
  });

  it("throws when DATABASE_URL has an invalid scheme", () => {
    expect(() =>
      validateEnv({ ...validEnv, DATABASE_URL: "mysql://localhost/db" }),
    ).toThrow("Invalid environment configuration");
  });

  it("throws when PORT is invalid", () => {
    expect(() =>
      validateEnv({ ...validEnv, PORT: "not-a-number" }),
    ).toThrow("Invalid environment configuration");
  });
});
