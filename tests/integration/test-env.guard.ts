export function assertTestEnvironment() {
  const databaseUrl = process.env.DATABASE_URL ?? "";
  const redisUrl = process.env.REDIS_URL ?? "";
  const redisPort = process.env.REDIS_PORT;

  if (process.env.NODE_ENV !== "test") {
    throw new Error("Integration tests require NODE_ENV=test");
  }

  if (!databaseUrl.includes("payflow_test")) {
    throw new Error(
      "Safety check failed: database is not payflow_test",
    );
  }

  if (redisPort !== "6380" && !redisUrl.includes(":6380")) {
    throw new Error(
      "Safety check failed: Redis is not the test instance (port 6380)",
    );
  }
}
