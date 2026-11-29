import { NextFunction, Request, Response } from "express";
import { redis } from "../../infrastructure/redis/redis";
import { logger } from "../../config/logger";

interface RateLimitOptions {
  keyPrefix: string;
  windowMs: number;
  limit: number;
  message: string;
}

const memoryFallback = new Map<string, { count: number; resetAt: number }>();

export function createRateLimiter(options: RateLimitOptions) {
  const windowSeconds = Math.max(1, Math.ceil(options.windowMs / 1000));

  return async (req: Request, res: Response, next: NextFunction) => {
    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    const key = `ratelimit:${options.keyPrefix}:${clientIp}`;

    let count = 0;
    let resetSeconds = windowSeconds;

    try {
      if (redis.status === "ready") {
        count = await redis.incr(key);
        if (count === 1) {
          await redis.expire(key, windowSeconds);
        }
        const ttl = await redis.ttl(key);
        resetSeconds = ttl > 0 ? ttl : windowSeconds;
      } else {
        const now = Date.now();
        const existing = memoryFallback.get(key);
        if (!existing || existing.resetAt <= now) {
          memoryFallback.set(key, { count: 1, resetAt: now + options.windowMs });
          count = 1;
          resetSeconds = windowSeconds;
        } else {
          existing.count += 1;
          count = existing.count;
          resetSeconds = Math.max(
            1,
            Math.ceil((existing.resetAt - now) / 1000),
          );
        }
      }
    } catch (error) {
      logger.warn({ err: error }, "Rate limiter Redis fallback triggered");
      next();
      return;
    }

    const remaining = Math.max(0, options.limit - count);
    res.setHeader("RateLimit-Limit", String(options.limit));
    res.setHeader("RateLimit-Remaining", String(remaining));
    res.setHeader("RateLimit-Reset", String(resetSeconds));

    if (count > options.limit) {
      res.status(429).json({
        success: false,
        error: {
          code: "RATE_LIMIT_EXCEEDED",
          message: options.message,
        },
      });
      return;
    }

    next();
  };
}

export const globalRateLimiter = createRateLimiter({
  keyPrefix: "global",
  windowMs: 60 * 1000,
  limit: 120,
  message: "Too many requests. Please try again later.",
});

export const paymentRateLimiter = createRateLimiter({
  keyPrefix: "payments",
  windowMs: 60 * 1000,
  limit: 30,
  message: "Payment request rate limit exceeded.",
});

export const authRateLimiter = createRateLimiter({
  keyPrefix: "auth",
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: "Too many authentication attempts.",
});
