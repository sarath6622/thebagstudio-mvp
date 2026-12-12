import { afterEach, describe, expect, it, vi } from "vitest";
import { cachedHealthCheck, runHealthCheck } from "./health";

vi.mock("./log", () => ({ log: { error: vi.fn(), warn: vi.fn(), info: vi.fn() } }));

afterEach(() => vi.useRealTimers());

describe("runHealthCheck", () => {
  it("is ok when the database answers", async () => {
    const h = await runHealthCheck(async () => [{ "?column?": 1 }]);
    expect(h.status).toBe("ok");
    expect(h.checks.database).toBe("ok");
    expect(h.ms).toBeGreaterThanOrEqual(0);
  });

  it("is down, without the error text, when the database fails", async () => {
    const h = await runHealthCheck(async () => {
      throw new Error("Can't reach database server at db.secret-host.neon.tech");
    });
    expect(h).toMatchObject({ status: "down", checks: { database: "down" } });
    expect(JSON.stringify(h)).not.toMatch(/secret-host|reach/);
  });

  it("is down when the database doesn't answer in time", async () => {
    vi.useFakeTimers();
    const pending = runHealthCheck(() => new Promise(() => {}), 5_000);
    await vi.advanceTimersByTimeAsync(5_000);
    expect((await pending).status).toBe("down");
  });
});

describe("cachedHealthCheck", () => {
  it("shares one query between concurrent callers and reuses the result for a few seconds", async () => {
    let t = 0;
    const probe = vi.fn(async () => 1);
    const check = cachedHealthCheck(probe, { cacheMs: 5_000, now: () => t });

    await Promise.all([check(), check(), check()]);
    expect(probe).toHaveBeenCalledTimes(1);

    t = 4_999;
    await check();
    expect(probe).toHaveBeenCalledTimes(1);

    t = 5_000;
    await check();
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it("notices recovery once the cached failure runs out", async () => {
    let t = 0;
    let up = false;
    const check = cachedHealthCheck(
      async () => {
        if (!up) throw new Error("down");
      },
      { cacheMs: 5_000, now: () => t },
    );
    expect((await check()).status).toBe("down");
    up = true;
    expect((await check()).status).toBe("down");
    t = 5_000;
    expect((await check()).status).toBe("ok");
  });
});
