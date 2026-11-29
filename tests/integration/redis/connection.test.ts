import { afterAll, beforeAll, describe, expect, it } from "vitest";
import IORedis from "ioredis";

describe("Redis integration", () => {
  let client: IORedis;

  beforeAll(async () => {
    client = new IORedis("redis://localhost:6380", {
      maxRetriesPerRequest: 3,
    });
  });

  afterAll(async () => {
    if (client && client.status !== "end") {
      await client.quit();
    }
  });

  it("connects to the test Redis instance", async () => {
    const result = await client.ping();
    expect(result).toBe("PONG");
  });

  it("stores and retrieves a test value", async () => {
    const key = "payflow:integration:test";
    await client.set(key, "hello", "EX", 30);
    const result = await client.get(key);

    expect(result).toBe("hello");
    await client.del(key);
  });
});
