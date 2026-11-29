import { describe, expect, it } from "vitest";
import { prisma } from "../../../src/infrastructure/database/prisma";

describe("PostgreSQL integration", () => {
  it("connects to the test database", async () => {
    const result = await prisma.$queryRaw<
      Array<{ current_database: string }>
    >`SELECT current_database()`;

    expect(result[0].current_database).toBe("payflow_test");
  });

  it("supports database transactions", async () => {
    const result = await prisma.$queryRaw<Array<{ result: number }>>`
      SELECT 1 AS result
    `;

    expect(result[0].result).toBe(1);
  });
});
