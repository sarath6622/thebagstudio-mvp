# Monitoring setup: Sentry, owner alerts, uptime (P3.1 D-071, P3.5 D-077)

The code is in place since v0.17.0 and does nothing until these settings exist. Do it once for QA
(thebagstudio-mvp.vercel.app) and again for the real production project.

## 1. Sentry (error tracking)

1. Create a free account at sentry.io (Developer plan: 5k errors/month, 1 user, email alerts; enough for this store).
   Pick the **EU or US** data region; either works.
2. Create a project: platform **Next.js**, name `thebagstudio`. Skip the wizard (`npx @sentry/wizard`): the code is already set up.
3. Project → Settings → Client Keys (DSN): copy the DSN (`https://…@o….ingest.sentry.io/…`). It's public by design.
4. Vercel → project → Settings → Environment Variables (Production):
   - `NEXT_PUBLIC_SENTRY_DSN` = the DSN
   - `NEXT_PUBLIC_SENTRY_ENVIRONMENT` = `qa` on the QA project, `production` on the real one
     (Vercel calls both "production", so without this they'd look the same in Sentry)
5. Readable stack traces (optional, recommended): Sentry → Settings → Auth Tokens → create an **Organization token**.
   Add in Vercel: `SENTRY_AUTH_TOKEN` (Sensitive), `SENTRY_ORG` (org slug from the Sentry URL), `SENTRY_PROJECT=thebagstudio`.
   The build then uploads source maps and deletes them from the deployment.
6. Redeploy (the DSN is built into the browser code, so a redeploy is required).
7. Check: Sentry → Issues should stay empty on a healthy site. To test, send a bad webhook (below) and an
   issue "[alert] A payment webhook was refused…" appears within a minute.

### Alert rules in Sentry (Alerts → Create Alert)

| Rule | Type | Conditions | Action |
|---|---|---|---|
| **Owner alerts** | Issue alert | "A new issue is created" OR "The issue changes state from resolved to unresolved" OR "The issue is seen more than 1 time in 1 hour"; filter: **The event's tags match `alert` is set** | Email the owner (and the developer) |
| **Errors spike (5xx)** | Issue alert or Metric alert | Number of errors (`event.type:error`) **> 20 in 5 minutes** | Email |
| **New error** | Issue alert | A new issue is created (any) | Email the developer |

Every alert kind is its own Sentry issue (grouped by kind, not by order), so "Resolve" it once handled; it
reopens and emails again if it happens again.

## 2. Alerts to a phone (optional, recommended)

`ALERT_WEBHOOK_URL` receives a short message for each alert, at most one per kind every 30 minutes.
Works with Telegram, Slack, Discord and Google Chat. WhatsApp needs a paid business API, so isn't supported.

**Telegram (free, easiest for a phone):**
1. In Telegram, open **@BotFather** → `/newbot` → name it (e.g. "TBS alerts") → copy the bot token.
2. Send any message to the new bot from the owner's Telegram (or add the bot to a group with the people who should get alerts).
3. Open `https://api.telegram.org/bot<token>/getUpdates` in a browser; find `"chat":{"id":…}` and copy the number
   (group ids start with `-`).
4. In Vercel set `ALERT_WEBHOOK_URL` (Sensitive) = `https://api.telegram.org/bot<token>/sendMessage?chat_id=<id>`, redeploy.

**Slack / Discord / Google Chat:** create an incoming webhook for a channel and paste its URL as `ALERT_WEBHOOK_URL`.

## 3. Test after setup

```sh
# A webhook with a bad signature: should produce one alert (Sentry issue + chat message). Only on a site with PAYMENT_PROVIDER=razorpay.
curl -X POST -H 'x-razorpay-signature: bad' -d '{}' https://thebagstudio-mvp.vercel.app/api/webhooks/razorpay
```

## 4. Uptime monitor (P3.5, D-077)

Sentry and the alerts above report problems the shop notices itself. If the whole site or its database is down,
nothing runs to notice it, so a service outside Vercel checks the shop every few minutes and alerts the owner.

**What it checks**
- `GET /api/health` → `200 {"status":"ok","checks":{"database":"ok"},"ms":…}` when the database answers `SELECT 1`
  within 5 s, otherwise `503 {"status":"down",…}`. Also answers `HEAD`. Public on purpose (monitors can't log in):
  no input, no details beyond ok/down, never cached. One result is shared for 5 s per server, so hammering it costs
  at most one tiny query every 5 s.
- The home page and one product page, so a broken page (not just a broken database) is noticed too.

**Better Stack (free plan: 10 monitors, 3-minute checks, email alerts, a status page; betterstack.com/uptime).**
Check its terms at sign-up: one comparison says the free plan is meant for personal use. If so, use a paid tier for the
live store, or **UptimeRobot** (free: 50 monitors, 5-minute checks, commercial use allowed by its current terms), set up the same way.
1. Sign up; Uptime → Monitors → **Create monitor**, three times per copy of the shop:

   | Monitor | URL | Alert when |
   |---|---|---|
   | Health | `https://<site>/api/health` | URL becomes unavailable (any status other than 2xx, or no answer in 30 s) |
   | Home page | `https://<site>/` | URL doesn't contain the keyword `The Bag Studio` |
   | Product page | `https://<site>/products/<slug of a product that will stay listed>` | URL becomes unavailable |

2. **Interval (mind the database bill).** Every check wakes the Neon database, which otherwise sleeps after
   5 idle minutes. A check every 3 minutes keeps it awake all month: about 180 compute-hours at the smallest size
   (0.25 CU), more than the 100 CU-hours a month Neon's free plan includes; past that, Neon suspends the database
   until the next month, which would take staging down.
   - **Staging** (free Neon plan): every **30 minutes**. It's a test copy; a late alert costs nothing.
   - **Live store:** every **3 minutes**. Keeping the database awake also spares customers the ~1 s cold start
     after a quiet spell; budget it on the live Neon plan (or check less often if cost matters more).
3. **Who is alerted:** Better Stack → Team: add the owner (email, plus the Better Stack phone app for push
   notifications if the plan allows). Alert after **2 failed checks in a row** ("confirmation period"), so a
   single slow cold start doesn't page anyone. Vercel's own outages show up here too.
4. Optional: a public status page (Better Stack → Status pages) at e.g. `status.thebagstudio…`, listing the three monitors.

**Test:** pause nothing; open `https://<site>/api/health` and expect `{"status":"ok",…}`. To see an alert end to end,
add a monitor for `https://<site>/api/health-test-404` (it answers 404), wait for the alert, then delete it.

**Live store:** repeat this for the live URL once the live Vercel project exists (week of 2026-12-14). The live URL
doesn't exist yet, so only staging is monitored for now.

## What gets alerted (lib/alerts.ts)

| Kind | When |
|---|---|
| `webhook_signature` | Razorpay webhook with a bad signature, or `RAZORPAY_WEBHOOK_SECRET` missing (wrong secret = every payment notification fails) |
| `webhook_failed` | A signed webhook couldn't be processed (Razorpay retries for 24 h) |
| `payment_mismatch` | Wrong amount paid, a payment for another order, or money for an unknown Razorpay order |
| `auto_refund` | A payment the order couldn't take (paid twice, cancelled, sold out) is being refunded |
| `refund_failed` | A refund couldn't be sent, or Razorpay refused it |
| `reconciliation` | The daily payment check found new problems, or couldn't run |
| `sms_failed` | The SMS provider failed to send a login code |
| `otp_cap` | The store-wide daily login-code limit (`OTP_DAILY_CAP`) was reached |

## Logs

Server logs are one JSON line each in production: search in Vercel → Logs, e.g. `"alert"`, `"orderNumber":"TBS-1042"`,
`"scope":"payments"`. Phones are masked (`+91******3210`); login codes, tokens, addresses and emails are never written.
Hobby keeps logs ~1 hour; Sentry keeps errors 30 days (free plan).
