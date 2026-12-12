import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { cachedHealthCheck } from "@/lib/health";

export const dynamic = "force-dynamic";

/**
 * GET /api/health → 200 {"status":"ok",…} when the database answers, 503 {"status":"down",…} when it doesn't
 * (plan P3.5, D-077). For the uptime monitor (setup: docs/context/monitoring-setup.md). Public on purpose:
 * takes no input and says nothing beyond ok/down; never cached, so a monitor always sees the live state.
 */
const check = cachedHealthCheck(() => db.$queryRaw`SELECT 1`);
const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

export async function GET() {
  const health = await check();
  return NextResponse.json(health, { status: health.status === "ok" ? 200 : 503, headers: NO_STORE });
}

/** Some monitors only send HEAD: same check and status, no body. */
export async function HEAD() {
  const health = await check();
  return new Response(null, { status: health.status === "ok" ? 200 : 503, headers: NO_STORE });
}
