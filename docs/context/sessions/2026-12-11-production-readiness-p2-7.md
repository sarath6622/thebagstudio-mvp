# 2026-12-11 · P2.7 Security headers + CSP (v0.14.0)

## Asked
- Commit + push P2.6 (`1784b27`, QA deployed v0.13.1), start P2.7.

## Changed (D-065)
- `lib/csp.ts` (+ test): `buildCsp`, `cspHeaderName`, `newNonce`, `STATIC_SECURITY_HEADERS`.
- `next.config.ts`: static headers on every response, `poweredByHeader: false`.
- `middleware.ts`: runs on every page now; sets the CSP (request + response) with a fresh nonce; auth redirect and `x-tbs-path` unchanged.
- `/api/csp-report`: logs violations as `[csp] …` lines.
- `lib/env.ts`: "CSP not enforced" launch item; `.env.example` `CSP_ENFORCE`.
- Release 0.14.0, D-065, architecture, plan, CLAUDE.md.

## Verified
- tsc, lint, 206 unit tests.
- Dev with `CSP_ENFORCE=true` + Cloudflare's always-pass Turnstile test keys: home, products, product, add to cart, login (Turnstile frame loaded, code sent), checkout (PIN autofill), Razorpay Checkout opened, test netbanking → Success → order PAID, payment captured ₹778. No CSP violations on our page (Razorpay's own frame logs harmless "unsafe header" messages).
- Production build (scratch copy): all pages dynamic (only icons static, excluded from middleware); `next start` with enforcement: no console errors, quantity stepper works, every script has the nonce.
- Report-only mode: header is `content-security-policy-report-only`; a POSTed report logs `[csp] script-src-elem blocked https://evil.example/x.js on …`; garbage body → 204.
- Test customer, order and payment removed; stock restored; rate-limit rows cleared.

## QA admin error (found by the user, fixed here, D-066)
- `/admin` on QA: "Application error … Digest: 2056896723". Vercel log (Hobby keeps ~1 h; `npx vercel logs --since 55m -q 'level:error' --json`): `The column Refund.sentAt does not exist`. Also the refund webhook.
- The v0.8.2 migration was empty. Replay into a throwaway `prisma dev -n driftcheck` DB → only `Refund.error/processedAt/sentAt` missing. New migration `20261211040000_refund_columns` (IF NOT EXISTS); after it, replay diff and local diff both clean (`--exit-code` 0).
- Razorpay retries the failed webhook event (it was saved with its error and answered 500), so it's processed after the deploy.

## Open
- After deploy: watch QA's Vercel logs for `[csp]` lines (admin pages, Razorpay, uploads on Blob), then set `CSP_ENFORCE=true` on QA.
- Scratch build folder left at `/private/tmp/claude-501/s/732677902948/scratchpad/buildcheck` (removal was blocked; safe to delete).

## Next
- P2.8 upload hardening.
