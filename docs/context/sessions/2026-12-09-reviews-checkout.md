# 2026-12-09 · Buyer-only reviews, checkout redesign, PIN autofill (v0.5.1)

Shipped in commit `cb41162` (pushed to `main`, so it deploys to production).

## Asked
1. "Make sure that only the verified customers can add a review… customers who bought this product should only be able to review it, because I don't want any spam customers… to reduce its credibility." Also "fix the submit review button" (on phones it was grey and its label wrapped onto two lines).
2. "Can you redesign this screen?": the checkout delivery details page (`/checkout`), shown on desktop as one wide card of full-width inputs.
3. "Yes, add the PIN code autofill" (offered as a follow-up to the redesign).
4. Commit and push.

## Decisions taken with the user
- Reviews are **buyer-only**, not "anyone can review, buyers get a badge" (D-036).
- PIN autofill via India Post's free public API through our own cached route, not straight from the browser (D-038).
- Checkout layout: pay button in a sticky summary on desktop and a fixed bottom bar on phones (D-037).

## Done
**Reviews**
- `src/lib/catalog.ts`: new `hasBought(userId, productId)` checks for an order item whose order status is in `REVENUE_STATUSES` (PAID/SHIPPED/DELIVERED).
- `src/actions/reviews.ts`: `submitReview` rejects non-buyers before uploading photos; reviews are always saved with `verified: true`.
- `src/app/products/[slug]/page.tsx`: computes `bought` and passes `canReview` to `ReviewForm`.
- `src/components/ReviewForm.tsx`: non-buyers see a note ("Only customers who bought this product can review it…") instead of the form. The Submit button is no longer disabled until a star is picked; it uses `whitespace-nowrap`, the Cancel button is narrower, and an `onSubmit` check shows "Pick a star rating".

**Checkout redesign**
- `src/app/checkout/page.tsx`: builds the order summary on the server (items with a quantity badge, subtotal, delivery or FREE, an "Add ₹X more for free delivery" nudge using `FREE_SHIPPING_ABOVE`, total) and passes it to `CheckoutForm` as `summary`. Page is `max-w-6xl`; the steps bar is capped at `max-w-xl`.
- `src/components/CheckoutForm.tsx`: one `<form>` wrapping:
  - a collapsible `<details>` summary (below lg);
  - Contact (name, phone with a +91 prefix) and Delivery address (line1, optional line2, PIN/city/state on one row at md) sections;
  - a sticky desktop aside (summary, gold CTA, note about payment methods, Reassurance badges);
  - a fixed mobile pay bar with the total and CTA.
- Both CTAs are submit buttons of the same form.

**PIN autofill**
- `src/lib/india.ts` (new): `STATES` (moved out of CheckoutForm) and the `PincodeInfo` type, shared by client and server.
- `src/lib/pincode.ts` (new, server-only): `lookupPincode(pin)` fetches `https://api.postalpincode.in/pincode/<pin>` (4s timeout, `revalidate` 30 days), maps India Post state names to `STATES` (`&`→`and`, aliases such as Pondicherry→Puducherry, Daman & Diu→Dadra and Nagar Haveli and Daman and Diu, Andaman & Nicobar→…Islands), and returns `{city: District, state}` or null.
- `src/app/api/pincode/[pin]/route.ts` (new): GET returns JSON or 404, with `s-maxage` 30 days.
- CheckoutForm: city and state are now controlled. On 6 digits it fetches, shows a spinner then a tick, always sets the state, and sets the city only if the city is empty or was auto-filled (`autoCity` ref). A polite live line says "PIN code found: X, Y" or "couldn't find this PIN code". Non-digits are stripped, and stale responses are ignored (`latest` ref).

- Release notes: v0.5.1 in `src/data/releases.ts`; `package.json` is 0.5.1.

## Bugs found / gotchas
- **Never export plain helpers from a `"use server"` file.** Every export becomes a public POST endpoint. `hasBought(userId, …)` there would let anyone probe who bought what. It lives in `lib/catalog.ts` (server-only) instead.
- **City not replaced on a second PIN (dev only).** The `setCity(updater)` also wrote a ref; React StrictMode runs updaters twice, so the second run saw the ref already changed and kept the old city. Fix: decide outside the updater using `cityRef` (mirrors `city` each render).
- A native `required` on the review textarea blocks submit before `onSubmit` runs, so "Pick a star rating" only shows once the text is filled. That is acceptable.
- **Testing:** the Playwright MCP browser was again locked by another session. Headless Playwright was driven from scratchpad scripts (`npm i playwright` in the scratchpad).
  - The OTP rate limit ("Too many OTP requests") trips after a few logins per number; switch to another demo-tagged number (`+917000099999`, `+917000099998`).
  - Test users, orders, reviews and the cart item were deleted afterwards, and the Canvas Market Tote rating was reset to 4.4 (18 reviews).
- India Post's "city" is the **district** (a Kochi PIN gives "Ernakulam", 110001 gives "Central Delhi"). Customers can edit it.

## Open items
1. Live check of v0.5.1 on https://thebagstudio-mvp.vercel.app was not done: confirm the deploy succeeded and that `/api/pincode/688004` works from Vercel (i.e. Vercel can reach api.postalpincode.in).
2. Production has no orders, so nobody there can review until a real order is confirmed. That is expected.
3. Existing local reviews from non-buyers were not purged (production has none).
4. Carried over: Razorpay, MSG91, vector logo, real product photos; the backlog in `2026-12-09-admin-oms.md`.
