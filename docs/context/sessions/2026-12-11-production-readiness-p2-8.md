# 2026-12-11 · P2.8 Upload hardening (v0.15.0)

## Asked
- Commit + push P2.7 (`7c813e9`, v0.14.0, which also repaired QA's missing Refund columns), start P2.8.

## Changed (D-067)
- `lib/image-process.ts` (+ 8 tests with real images): `sniffImageType` (magic bytes), `processImage` (≤4 MB, ≤40 MP, sharp → WebP, upright, ≤2000 px, no metadata), `UploadError`.
- `lib/uploads.ts`: processes all files before storing any; random 128-bit `.webp` names; `uploadErrorMessage`.
- `app/uploads/[file]/route.ts`: 404 whenever Blob is configured; sandbox CSP on served files.
- `actions/reviews.ts`: 5 reviews with photos per customer per day; `actions/admin.ts` uses `uploadErrorMessage`.
- `sharp` pinned as a direct dependency (0.35.6, the version Next.js already installs).
- Product editor hint: no "5 MB" (the browser shrinks photos); says location data is removed.
- Release 0.15.0, D-067, architecture, plan, CLAUDE.md.

## Verified
- tsc, lint, 214 unit tests.
- Live (admin, 1280 px, dev server with Blob switched off so test files stayed local): an HTML file named `.jpg` → "Please use a JPG, PNG or WebP photo."; a 2 KB JPEG with GPS + camera EXIF → stored as `/uploads/<32 hex>.webp`, sharp metadata shows no EXIF/ICC/XMP; served with `nosniff` + sandbox CSP.
- Not clicked through: a customer review with photos (needs a bought product); covered by the shared `saveImages` path and unit tests.
- Cleanup: test photo row + file removed; owner's authenticator reset; sessions and rate-limit rows cleared.

## QA admin sign-in loop (reported by the user, fixed here, D-068)
- QA `/login/2fa?next=/admin` → "Application error: a client-side exception". Reproduced on a local production build (`next build` + `next start -p 3100` in the scratch copy, `OTP_DEV_MODE=true`; staff codes are hidden in production, read from the `[sms:console]` log): after the code, 150+ repeated `GET /login/2fa?_rsc=…` (cached prefetched redirect for /admin).
- Fix: `verifyAdminCode` returns `{ done }` → `window.location.replace`; "Continue to admin" links are `<a>`. Re-tested on a fresh production build: code entry → Dashboard with 0 repeat requests; shop → Admin again goes straight in; first-time setup → backup codes → Continue → Dashboard. Owner's authenticator reset afterwards.
- Also: `upgrade-insecure-requests` only when the CSP is enforced (browsers warn about it in report-only).

## Note
- A command meant to mask secrets printed the local `BLOB_READ_WRITE_TOKEN` into this session's tool output (macOS sed has no `\+`). It wasn't sent anywhere; the user was told and can rotate it in Vercel → Storage if wanted.

## Next
- P2.9 rate-limit other sensitive endpoints (reuse `lib/rate-limit.ts`).
