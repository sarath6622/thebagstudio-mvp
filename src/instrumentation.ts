/** Runs once when a server instance starts (Next.js). Settings check: see src/lib/env.ts (D-063). */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { assertEnv } = await import("./lib/env");
    assertEnv();
  }
}
