import { describe, expect, it } from "vitest";
import { appEnv, envBanner, isProduction } from "./app-env";

describe("appEnv (D-076)", () => {
  it("uses APP_ENV when it's a known value", () => {
    expect(appEnv({ APP_ENV: "production" })).toBe("production");
    expect(appEnv({ APP_ENV: " Staging " })).toBe("staging");
    expect(appEnv({ APP_ENV: "preview" })).toBe("preview");
  });

  it("is never production unless APP_ENV says so", () => {
    expect(appEnv({ NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "production" })).toBe("staging");
    expect(appEnv({ NODE_ENV: "production", VERCEL: "1", VERCEL_ENV: "preview" })).toBe("preview");
    expect(appEnv({ APP_ENV: "prod", NODE_ENV: "production", VERCEL: "1" })).toBe("staging");
    expect(isProduction({ NODE_ENV: "production", VERCEL: "1" })).toBe(false);
  });

  it("is local off Vercel or in development", () => {
    expect(appEnv({ NODE_ENV: "development" })).toBe("local");
    expect(appEnv({ NODE_ENV: "production" })).toBe("local"); // next start on a laptop, E2E
  });

  it("shows a banner on staging and previews only", () => {
    expect(envBanner({ APP_ENV: "staging" })).toMatch(/Staging/);
    expect(envBanner({ APP_ENV: "preview" })).toMatch(/Preview/);
    expect(envBanner({ APP_ENV: "production" })).toBeNull();
    expect(envBanner({ NODE_ENV: "development" })).toBeNull();
  });
});
