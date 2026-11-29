import { afterAll, beforeAll } from "vitest";
import { assertTestEnvironment } from "./test-env.guard";
import { prisma } from "../../src/infrastructure/database/prisma";

beforeAll(async () => {
  assertTestEnvironment();
  await prisma.$connect();
});

afterAll(async () => {
  await prisma.$disconnect();
});
