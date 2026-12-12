import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Integration tests against a real Postgres (plan P3.2). Run with `npm run test:db` (scripts/test-db.mjs sets
 * DATABASE_URL to a throwaway database first). One file at a time: they share the database.
 */
process.env.TZ = "UTC";

export default defineConfig({
  resolve: {
    alias: {
      "@/": fileURLToPath(new URL("./src/", import.meta.url)),
      "server-only": fileURLToPath(new URL("./src/test/server-only-stub.ts", import.meta.url)),
    },
  },
  test: {
    include: ["src/**/*.db.test.ts"],
    setupFiles: ["src/test/db-setup.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    env: { PAYMENT_PROVIDER: "dummy", AUTH_SECRET: "test-secret-".padEnd(64, "x"), SMS_PROVIDER: "console", ALERT_WEBHOOK_URL: "" },
  },
});
