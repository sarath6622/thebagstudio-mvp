import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Run tests on UTC like Vercel, not on the laptop's IST, so time-zone bugs fail here (D-070).
process.env.TZ = "UTC";

export default defineConfig({
  resolve: {
    alias: {
      "@/": fileURLToPath(new URL("./src/", import.meta.url)),
      "server-only": fileURLToPath(new URL("./src/test/server-only-stub.ts", import.meta.url)),
    },
  },
  test: { include: ["src/**/*.test.ts"], exclude: ["src/**/*.db.test.ts", "e2e/**", "node_modules/**"] },
});
