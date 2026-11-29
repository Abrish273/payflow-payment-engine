import { AppError } from "../../common/errors/app-error";

export type CircuitState = "CLOSED" | "OPEN" | "HALF_OPEN";

export interface CircuitBreakerOptions {
  failureThreshold?: number;
  openDurationMs?: number;
  halfOpenMaxRequests?: number;
}

export class CircuitBreakerOpenError extends AppError {
  constructor(providerName: string) {
    super(
      `Provider ${providerName} is temporarily unavailable`,
      503,
      "PROVIDER_CIRCUIT_OPEN",
    );
    this.name = "CircuitBreakerOpenError";
  }
}

export class ProviderCircuitBreaker {
  private state: CircuitState = "CLOSED";
  private consecutiveFailures = 0;
  private openedAt = 0;
  private halfOpenInFlight = 0;
  private halfOpenSuccesses = 0;

  private readonly failureThreshold: number;
  private readonly openDurationMs: number;
  private readonly halfOpenMaxRequests: number;

  constructor(
    private readonly name: string,
    options: CircuitBreakerOptions = {},
  ) {
    this.failureThreshold = options.failureThreshold ?? 5;
    this.openDurationMs = options.openDurationMs ?? 30_000;
    this.halfOpenMaxRequests = options.halfOpenMaxRequests ?? 2;
  }

  getState(): CircuitState {
    if (
      this.state === "OPEN" &&
      Date.now() - this.openedAt >= this.openDurationMs
    ) {
      this.state = "HALF_OPEN";
      this.halfOpenInFlight = 0;
      this.halfOpenSuccesses = 0;
    }
    return this.state;
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    const currentState = this.getState();

    if (currentState === "OPEN") {
      throw new CircuitBreakerOpenError(this.name);
    }

    if (currentState === "HALF_OPEN") {
      if (this.halfOpenInFlight >= this.halfOpenMaxRequests) {
        throw new CircuitBreakerOpenError(this.name);
      }
      this.halfOpenInFlight += 1;
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    } finally {
      if (currentState === "HALF_OPEN" && this.halfOpenInFlight > 0) {
        this.halfOpenInFlight -= 1;
      }
    }
  }

  private onSuccess() {
    if (this.state === "HALF_OPEN") {
      this.halfOpenSuccesses += 1;
      if (this.halfOpenSuccesses >= this.halfOpenMaxRequests) {
        this.state = "CLOSED";
        this.consecutiveFailures = 0;
        this.halfOpenSuccesses = 0;
      }
      return;
    }

    this.consecutiveFailures = 0;
  }

  private onFailure() {
    if (this.state === "HALF_OPEN") {
      this.state = "OPEN";
      this.openedAt = Date.now();
      this.halfOpenSuccesses = 0;
      return;
    }

    this.consecutiveFailures += 1;
    if (this.consecutiveFailures >= this.failureThreshold) {
      this.state = "OPEN";
      this.openedAt = Date.now();
    }
  }
}
