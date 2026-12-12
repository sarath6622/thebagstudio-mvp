import { afterAll, beforeAll, vi } from "vitest";

/** Setup for `*.db.test.ts` (vitest.db.config.ts). */
if (process.env.TEST_DATABASE !== "1") {
  throw new Error("Run integration tests with `npm run test:db` (it points them at a throwaway database).");
}

// Next.js request-only APIs: there's no request in a test.
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn(), unstable_cache: (fn: unknown) => fn }));
vi.mock("next/server", async (orig) => ({ ...(await orig<object>()), after: (fn: () => unknown) => void fn() }));

// Payment code logs (and alerts) on purpose when it refuses money; keep test output readable.
// DEBUG_TESTS=1 shows them.
if (!process.env.DEBUG_TESTS) {
  beforeAll(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
}

afterAll(async () => {
  const { db } = await import("@/lib/db");
  await db.$disconnect();
});
