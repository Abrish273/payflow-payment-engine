import Redis from "ioredis";
import { env } from "../../config/env";
import { logger } from "../../config/logger";

export const redis = new Redis(env.REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 3,
  retryStrategy(times) {
    if (times > 10) {
      return null;
    }
    return Math.min(times * 200, 2000);
  },
});

redis.on("connect", () => {
  logger.info("Redis socket connected");
});

redis.on("ready", () => {
  logger.info("Redis connection ready");
});

redis.on("error", (error) => {
  logger.error({ err: error }, "Redis connection error");
});

redis.on("close", () => {
  logger.info("Redis connection closed");
});

export async function connectRedis(): Promise<void> {
  if (redis.status === "wait" || redis.status === "end") {
    await redis.connect();
  }
}

export async function disconnectRedis(): Promise<void> {
  if (redis.status !== "end") {
    await redis.quit();
  }
}
