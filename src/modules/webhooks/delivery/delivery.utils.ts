export const MAX_WEBHOOK_ATTEMPTS = 6;
export const WEBHOOK_REQUEST_TIMEOUT_MS = 10_000;
export const MAX_RESPONSE_BODY_LENGTH = 4000;

export function calculateNextRetryAt(attemptNumber: number): Date {
  const delayMs = Math.min(
    2000 * 2 ** Math.max(0, attemptNumber - 1),
    15 * 60 * 1000,
  );
  return new Date(Date.now() + delayMs);
}

export function truncateResponseBody(body: string): string {
  return body.slice(0, MAX_RESPONSE_BODY_LENGTH);
}
