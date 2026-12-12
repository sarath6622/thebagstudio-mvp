/**
 * Environment checks (D-063, plan P2.5). One place that knows which settings the store needs.
 * - `errors`: broken in any environment (the store can't work anyway): always stop the server at startup.
 *   Kept to settings that already fail at runtime, so adding this check can't take a working site down.
 * - `launch`: demo or test settings that must not run with real customers. With LAUNCHED="true" these
 *   also stop the server; before launch (QA, the client demo) they're logged and listed for the owner
 *   on Admins & security, so the demo keeps working.
 * Checked once at server start (src/instrumentation.ts). The demo-only code paths also switch themselves
 * off when launched (otpDevMode, the PIN, the test gateway, console SMS), in case this check is bypassed.
 * Pure (takes the env as an argument) so it's unit-tested. No "server-only": instrumentation imports it.
 */

import { APP_ENVS, appEnv } from "./app-env";
import { missingBusinessDetails } from "@/data/business";

type Env = Record<string, string | undefined>;
export type EnvReport = { errors: string[]; launch: string[] };

const PLACEHOLDER = "replace-with-a-long-random-string";
const set = (v?: string) => !!v && v.trim() !== "";

export const isLaunched = (env: Env = process.env) => env.LAUNCHED === "true";

/** `missing`: business details not filled in yet (data/business.ts); a parameter so tests can choose. */
export function checkEnv(env: Env = process.env, missing: string[] = missingBusinessDetails()): EnvReport {
  const errors: string[] = [];
  const launch: string[] = [];

  if (!set(env.DATABASE_URL)) errors.push("DATABASE_URL is not set.");
  if (!set(env.AUTH_SECRET)) errors.push("AUTH_SECRET is not set (sessions, codes and two-step login depend on it).");

  const payment = (env.PAYMENT_PROVIDER ?? "dummy").toLowerCase();
  if (!["dummy", "razorpay"].includes(payment)) errors.push(`PAYMENT_PROVIDER "${env.PAYMENT_PROVIDER}" isn't known (use razorpay).`);
  if (payment === "razorpay" && !(set(env.RAZORPAY_KEY_ID) && set(env.RAZORPAY_KEY_SECRET))) errors.push("PAYMENT_PROVIDER=razorpay needs RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET.");

  const smsProvider = (env.SMS_PROVIDER ?? "console").toLowerCase();
  if (smsProvider === "twilio" && !(set(env.TWILIO_ACCOUNT_SID) && set(env.TWILIO_AUTH_TOKEN) && set(env.TWILIO_FROM))) errors.push("SMS_PROVIDER=twilio needs TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM.");
  if (smsProvider === "msg91" && !((set(env.MSG91_API_KEY) || set(env.MSG91_AUTH_KEY)) && set(env.MSG91_TEMPLATE_ID))) errors.push("SMS_PROVIDER=msg91 needs MSG91_API_KEY and MSG91_TEMPLATE_ID.");

  // Which copy this is (D-076): live money and the launch switch belong to production only.
  const where = appEnv(env);
  if (set(env.APP_ENV) && !(APP_ENVS as readonly string[]).includes(env.APP_ENV!.trim().toLowerCase())) errors.push(`APP_ENV "${env.APP_ENV}" isn't known (use production, staging or preview).`);
  if (where !== "production" && set(env.RAZORPAY_KEY_ID) && env.RAZORPAY_KEY_ID!.startsWith("rzp_live_")) errors.push(`Live Razorpay keys on ${where}: real money would be taken outside the live store. Use rzp_test_ keys here (live keys only with APP_ENV=production).`);
  if (where !== "production" && env.LAUNCHED === "true") errors.push(`LAUNCHED=true on ${where}: only the live store (APP_ENV=production) is launched.`);

  if (set(env.TURNSTILE_SITE_KEY) !== set(env.TURNSTILE_SECRET_KEY)) errors.push("Set both TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY, or neither.");

  // ── Real customers: no demo shortcuts, real money, real texts ──
  if (where !== "production") launch.push(`This copy isn't marked as the live store (APP_ENV is ${set(env.APP_ENV) ? `"${env.APP_ENV}"` : "not set"}; the live store needs APP_ENV=production).`);
  if (env.OTP_DEV_MODE === "true") launch.push("Login codes are shown on screen (OTP_DEV_MODE=true): anyone can log in as any number.");
  if (set(env.ADMIN_DEMO_PIN)) launch.push("Admins can log in with a fixed PIN (ADMIN_DEMO_PIN is set).");
  if (!["twilio", "msg91"].includes(smsProvider)) launch.push("Login codes aren't texted (SMS_PROVIDER isn't msg91 or twilio): set up MSG91.");
  if (payment === "dummy") launch.push("Payments use the built-in test gateway (PAYMENT_PROVIDER=dummy): no real money is taken.");
  if (payment === "razorpay" && set(env.RAZORPAY_KEY_ID) && !env.RAZORPAY_KEY_ID!.startsWith("rzp_live_")) launch.push("Razorpay is in test mode (RAZORPAY_KEY_ID isn't a rzp_live_ key).");
  if (payment === "razorpay" && !set(env.RAZORPAY_WEBHOOK_SECRET)) launch.push("RAZORPAY_WEBHOOK_SECRET isn't set: payments are only confirmed if the customer comes back to the site.");
  if (set(env.AUTH_SECRET) && (env.AUTH_SECRET!.length < 32 || env.AUTH_SECRET === PLACEHOLDER)) launch.push("AUTH_SECRET is too short or the example value (use openssl rand -hex 32).");
  if (!set(env.CRON_SECRET)) launch.push("CRON_SECRET isn't set: the daily jobs (unpaid order expiry, payment check) refuse to run.");
  if (!set(env.TURNSTILE_SECRET_KEY)) launch.push("The login bot check is off (TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY).");
  if (env.CSP_ENFORCE !== "true") launch.push("The Content Security Policy only reports problems (CSP_ENFORCE isn't true): check the server log has no csp policy violation lines, then turn it on.");
  if (!set(env.NEXT_PUBLIC_SENTRY_DSN)) launch.push("Errors aren't tracked (NEXT_PUBLIC_SENTRY_DSN isn't set): crashes and payment problems only reach the server log.");
  if (!set(env.NEXT_PUBLIC_SENTRY_DSN) && !set(env.ALERT_WEBHOOK_URL)) launch.push("Nobody is told about payment problems: set ALERT_WEBHOOK_URL (Telegram/Slack) or Sentry with an alert rule.");
  if (!set(env.BLOB_READ_WRITE_TOKEN)) launch.push("Product photos are saved to the server's disk (BLOB_READ_WRITE_TOKEN isn't set); on Vercel they'd be lost.");
  if (missing.length) launch.push(`The shop's business details aren't all filled in (src/data/business.ts): ${missing.join(", ")}. The policy pages, contact page and footer need them, and so do Razorpay and the e-commerce consumer rules.`);

  return { errors, launch };
}

let checked = false;

/** Server start: stop on errors (and, once launched, on demo settings); otherwise log what's still in demo mode. */
export function assertEnv(env: Env = process.env) {
  if (checked) return;
  checked = true;
  const { errors, launch } = checkEnv(env);
  const fatal = isLaunched(env) ? [...errors, ...launch] : errors;
  if (fatal.length) {
    const why = isLaunched(env) ? "LAUNCHED=true, so the store won't start with these settings" : "the store can't run with these settings";
    throw new Error(`[env] ${why}:\n- ${fatal.join("\n- ")}`);
  }
  if (launch.length && env.NODE_ENV === "production") {
    console.warn(`[env] Not ready for real customers (fine before launch; LAUNCHED=true would refuse to start):\n- ${launch.join("\n- ")}`);
  }
}
