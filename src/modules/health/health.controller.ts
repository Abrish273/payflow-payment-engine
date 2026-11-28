import { Request, Response } from "express";

import { prisma } from "../../infrastructure/database/prisma";
import { redis } from "../../infrastructure/redis/redis";

export async function getLiveness(_req: Request, res: Response) {
  res.status(200).json({
    success: true,
    data: {
      status: "alive",
      service: "payflow-api",
      uptime: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
}

export async function getReadiness(_req: Request, res: Response) {
  const [dbResult, redisResult] = await Promise.allSettled([
    prisma.$queryRaw`SELECT 1`,
    redis.ping(),
  ]);

  const checks = {
    database: dbResult.status === "fulfilled" ? "healthy" : "unhealthy",
    redis:
      redisResult.status === "fulfilled" && redisResult.value === "PONG"
        ? "healthy"
        : "unhealthy",
  };

  const isReady =
    checks.database === "healthy" && checks.redis === "healthy";

  res.status(isReady ? 200 : 503).json({
    success: isReady,
    data: {
      status: isReady ? "ready" : "not_ready",
      checks,
      timestamp: new Date().toISOString(),
    },
  });
}

export async function getHealth(req: Request, res: Response) {
  return getReadiness(req, res);
}
