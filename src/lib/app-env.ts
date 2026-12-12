/**
 * Which copy of the shop this is (plan P3.4, D-076). Set APP_ENV in each Vercel project/environment:
 *   production → the real store (its own Vercel project and database, deploys from the `production` branch)
 *   staging    → thebagstudio-mvp.vercel.app (deploys from `main`; test keys, demo logins)
 *   preview    → branch / pull request deployments of the staging project (their own Neon branch database)
 * Unset means "not production": only a deployment that says APP_ENV=production is treated as the live store.
 * Non-production copies show a banner and ask search engines not to index them; live Razorpay keys are refused
 * outside production (lib/env.ts). Pure (takes the env), no "server-only": next.config.ts and robots use it.
 */
type Env = Record<string, string | undefined>;
export type AppEnv = "production" | "staging" | "preview" | "local";
export const APP_ENVS: readonly AppEnv[] = ["production", "staging", "preview", "local"];

export function appEnv(env: Env = process.env): AppEnv {
  const set = env.APP_ENV?.trim().toLowerCase();
  if (set && (APP_ENVS as readonly string[]).includes(set)) return set as AppEnv;
  if (env.VERCEL_ENV === "preview") return "preview";
  if (env.NODE_ENV !== "production" || !env.VERCEL) return "local";
  return "staging";
}

export const isProduction = (env: Env = process.env) => appEnv(env) === "production";

/** Text for the bar shown on every page of a non-production copy (null on production and locally). */
export function envBanner(env: Env = process.env): string | null {
  switch (appEnv(env)) {
    case "staging":
      return "Staging: test payments only, orders aren't real";
    case "preview":
      return "Preview: test payments only, orders aren't real";
    default:
      return null;
  }
}
