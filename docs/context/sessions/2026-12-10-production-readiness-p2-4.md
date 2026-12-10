# 2026-12-10 · P2.4 OTP abuse protection (v0.12.0)

## Asked
- Commit + push P2.3 (`8afd819`, QA deployed v0.11.0), start P2.4.

## Changed (D-062)
- Migration `20261211030000_rate_limit`: `RateLimit { key, count, resetAt }`.
- New: `lib/rate-limit.ts`, `lib/otp-limits.ts`, `lib/turnstile.ts`, `lib/client-ip.ts` (+ tests), `components/Turnstile.tsx`.
- `actions/auth.ts`: `requestOtp(phone, captchaToken)` with Turnstile, IP/network limits, daily cap (staff exempt); `verifyOtpAction` per-IP limit.
- `LoginForm` hosts the Turnstile widget (outside the steps); login page passes the site key.
- Dashboard banner when the daily cap is reached. Expire-orders cron also prunes rate-limit rows.
- Sessions and audit log use `clientIp` (Vercel headers first).
- Release 0.12.0, D-062, architecture, plan, CLAUDE.md, .env.example.

## Verified
- tsc, lint, unit tests.
- Playwright with Cloudflare test keys (temporarily in .env.local, removed after): Turnstile loads and the code is sent; with Cloudflare blocked → "Please complete the security check"; per-IP hourly counter at 10 → "Too many login codes from this network. Try again in 16 minutes"; daily total at 300 → customer refused ("try again later today"), admin 9999999999 still logs in; dashboard shows the red "Login codes are paused" notice; global window resets at midnight IST (18:30 UTC).
- Local cleanup: counters cleared, owner's authenticator reset again, dev server restarted without the test keys.

## To do (user)
- Create a Turnstile widget in Cloudflare (free): Cloudflare dashboard → Turnstile → Add widget, hostname thebagstudio-mvp.vercel.app (+ the production domain later), mode Managed. Put the site key and secret in Vercel as TURNSTILE_SITE_KEY / TURNSTILE_SECRET_KEY (Production), redeploy.

## Next
- P2.5 kill demo mode in production (boot guard).
