import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";
import { poolConfig } from "./db-config";
import { log } from "./log";

/**
 * The app's database client (plan P4.2, D-079): Prisma on node-postgres (driver adapter) with one pool per server
 * instance, talking to Neon's pooled URL.
 * - attachDatabasePool: on Vercel (Fluid compute) the instance stays alive until idle connections have closed, so
 *   none are left half-open when it suspends; elsewhere it does nothing.
 * - The pool's "error" listener: Neon closes idle connections when its compute suspends; without a listener that
 *   would crash the process. The pool replaces the connection on the next query.
 * Scripts (seed, demo data, e2e setup) keep a plain `new PrismaClient()`: they run once, outside Vercel.
 */
function createClient() {
  const pool = new Pool(poolConfig(process.env.DATABASE_URL ?? ""));
  pool.on("error", (e) => log.warn("db", "idle database connection closed", { error: e.message }));
  attachDatabasePool(pool);
  return new PrismaClient({ adapter: new PrismaPg(pool) });
}

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const db = globalForPrisma.prisma ?? createClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db;
