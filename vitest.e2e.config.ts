import dotenv from "dotenv";
import { defineConfig } from "vitest/config";

dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || ".env.test" });

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/e2e/**/*.test.ts"],
    setupFiles: ["tests/integration/setup.ts"],
    fileParallelism: false,
    testTimeout: 60_000,
    clearMocks: true,
    restoreMocks: true,
  },
});
