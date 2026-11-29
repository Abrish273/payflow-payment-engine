import { describe, expect, it, vi } from "vitest";
import {
  CircuitBreakerOpenError,
  ProviderCircuitBreaker,
} from "../../src/modules/providers/circuit-breaker";

describe("ProviderCircuitBreaker", () => {
  it("opens after reaching consecutive failure threshold and recovers via half-open", async () => {
    vi.useFakeTimers();

    const breaker = new ProviderCircuitBreaker("MOCK_TELEBIRR", {
      failureThreshold: 3,
      openDurationMs: 10_000,
      halfOpenMaxRequests: 2,
    });

    const fail = () => Promise.reject(new Error("timeout"));

    for (let i = 0; i < 3; i++) {
      await expect(breaker.execute(fail)).rejects.toThrow("timeout");
    }

    expect(breaker.getState()).toBe("OPEN");

    await expect(breaker.execute(() => Promise.resolve("ok"))).rejects.toThrow(
      CircuitBreakerOpenError,
    );

    vi.advanceTimersByTime(10_000);
    expect(breaker.getState()).toBe("HALF_OPEN");

    await expect(breaker.execute(() => Promise.resolve("ok-1"))).resolves.toBe(
      "ok-1",
    );
    await expect(breaker.execute(() => Promise.resolve("ok-2"))).resolves.toBe(
      "ok-2",
    );

    expect(breaker.getState()).toBe("CLOSED");

    vi.useRealTimers();
  });
});
