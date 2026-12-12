import { describe, expect, it } from "vitest";
import { CONNECT_TIMEOUT_MS, DEFAULT_POOL_MAX, IDLE_TIMEOUT_MS, poolConfig } from "./db-config";

const params = (cs: string | undefined) => Object.fromEntries(new URL(cs!).searchParams);

describe("poolConfig", () => {
  it("Neon's pooled URL: default pool, short idle timeout, verify-full TLS and channel binding", () => {
    const c = poolConfig("postgresql://u:p@ep-x-pooler.c-8.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require");
    expect(c.max).toBe(DEFAULT_POOL_MAX);
    expect(c.idleTimeoutMillis).toBe(IDLE_TIMEOUT_MS);
    expect(c.connectionTimeoutMillis).toBe(CONNECT_TIMEOUT_MS);
    expect((c as { enableChannelBinding?: boolean }).enableChannelBinding).toBe(true);
    expect(params(c.connectionString)).toEqual({ sslmode: "verify-full" });
    expect(c.connectionString).toContain("ep-x-pooler.c-8.us-east-2.aws.neon.tech/neondb");
  });

  it("takes the pool size and connect timeout from Prisma's parameters and drops the rest", () => {
    const c = poolConfig("postgres://u:p@localhost:51214/template1?sslmode=disable&connection_limit=1&pgbouncer=true&connect_timeout=30&pool_timeout=20&max_idle_connection_lifetime=0");
    expect(c.max).toBe(1);
    expect(c.connectionTimeoutMillis).toBe(30_000);
    expect(params(c.connectionString)).toEqual({ sslmode: "disable" });
    expect((c as { enableChannelBinding?: boolean }).enableChannelBinding).toBeUndefined();
  });

  it("ignores a nonsense pool size", () => {
    expect(poolConfig("postgres://u:p@h/db?connection_limit=0").max).toBe(DEFAULT_POOL_MAX);
    expect(poolConfig("postgres://u:p@h/db?connection_limit=abc").max).toBe(DEFAULT_POOL_MAX);
  });

  it("doesn't throw without a URL (builds import the client without querying)", () => {
    expect(poolConfig("").connectionString).toBeUndefined();
  });
});
