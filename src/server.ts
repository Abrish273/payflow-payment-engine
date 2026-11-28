import { app } from "./app";
import { env } from "./config/env";
import { logger } from "./config/logger";

import { prisma } from "./infrastructure/database/prisma";
import {
  connectRedis,
  disconnectRedis,
} from "./infrastructure/redis/redis";

const server = app.listen(env.PORT, async () => {
  try {
    await connectRedis();
    await prisma.$connect();

    logger.info(
      {
        port: env.PORT,
        environment: env.NODE_ENV,
      },
      "PayFlow API started successfully",
    );
  } catch (error) {
    logger.error({ err: error }, "Startup failed");

    server.close(() => {
      process.exit(1);
    });
  }
});

server.on("error", (error) => {
  logger.error({ err: error }, "HTTP server error");
  process.exit(1);
});

let isShuttingDown = false;

async function shutdown(signal: string) {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  logger.info({ signal }, "Shutdown initiated");

  const forceExitTimer = setTimeout(() => {
    logger.error("Shutdown timeout exceeded");
    process.exit(1);
  }, 10_000);
  forceExitTimer.unref();

  server.close(async () => {
    try {
      await prisma.$disconnect();
      await disconnectRedis();

      logger.info("PayFlow shutdown completed");
      process.exit(0);
    } catch (error) {
      logger.error({ err: error }, "Shutdown error");
      process.exit(1);
    }
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

process.on("unhandledRejection", (reason) => {
  logger.error({ err: reason }, "Unhandled promise rejection");
  shutdown("unhandledRejection");
});

process.on("uncaughtException", (error) => {
  logger.fatal({ err: error }, "Uncaught exception");
  shutdown("uncaughtException");
});
