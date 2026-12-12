import "server-only";
import { db } from "./db";
import { refreshRating } from "./catalog";
import { UNPAID_STATUSES } from "./order-state";
import { business } from "@/data/business";
import { anonymiseSearches } from "./history";

/**
 * A customer's own data (plan P5.1, D-081; DPDP Act 2023 rights to access and erasure).
 * - exportMyData: everything we hold about them, as JSON (the account page's "Download my data").
 * - deleteMyAccount: erases what we're allowed to erase. Orders stay (tax law), with their delivery details.
 * Both take the signed-in user's id only: callers never pass someone else's.
 */

/** Orders that block deletion: unpaid ones (the customer can cancel them) and paid ones not yet delivered. */
const OPEN_STATUSES: string[] = [...UNPAID_STATUSES, "PAID", "SHIPPED"];

export async function exportMyData(userId: string) {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { id: true, phone: true, name: true, role: true, createdAt: true, policyVersion: true, policyAcceptedAt: true },
  });
  const [addresses, cart, orders, reviews, sessions, loginCodes, searches, viewed] = await Promise.all([
    db.address.findMany({ where: { userId }, omit: { userId: true } }),
    db.cartItem.findMany({ where: { userId }, select: { quantity: true, product: { select: { name: true, slug: true } } } }),
    db.order.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      // Not the admin's private note, and not internal ids or checkout keys.
      select: {
        number: true, status: true, createdAt: true, subtotal: true, shipping: true, total: true, paymentMethod: true,
        courier: true, trackingNumber: true,
        shipName: true, shipPhone: true, shipLine1: true, shipLine2: true, shipCity: true, shipState: true, shipPincode: true,
        items: { select: { name: true, price: true, quantity: true } },
        invoices: { select: { kind: true, number: true, issuedAt: true, total: true } }, // tax invoices + credit notes (D-082)
        payments: { select: { amount: true, method: true, status: true, createdAt: true, providerPaymentId: true, refunds: { select: { amount: true, status: true, createdAt: true } } } },
      },
    }),
    db.review.findMany({
      where: { userId },
      select: { rating: true, title: true, body: true, verified: true, hidden: true, createdAt: true, product: { select: { name: true } }, photos: { select: { url: true } } },
    }),
    db.session.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, select: { createdAt: true, lastSeenAt: true, expiresAt: true, revokedAt: true, ip: true, userAgent: true } }),
    db.otpCode.findMany({ where: { phone: user.phone }, orderBy: { createdAt: "desc" }, select: { createdAt: true, consumed: true } }),
    // Search and browsing history linked to the account (D-084, D-085); not the visitor id or network hash.
    db.searchEvent.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, select: { query: true, results: true, createdAt: true, clickedProductId: true } }),
    db.productView.findMany({ where: { userId }, orderBy: { lastViewedAt: "desc" }, select: { views: true, lastViewedAt: true, product: { select: { name: true, slug: true } } } }),
  ]);
  const clicked = await db.product.findMany({
    where: { id: { in: [...new Set(searches.map((x) => x.clickedProductId).filter((id): id is string => !!id))] } },
    select: { id: true, name: true },
  });
  return {
    about: `Your data held by ${business.legalName ?? business.brand}, exported ${new Date().toISOString()}. Amounts are in paise (₹1 = 100 paise).`,
    account: { phone: user.phone, name: user.name, role: user.role, createdAt: user.createdAt, privacyNoticeVersion: user.policyVersion, privacyNoticeAcceptedAt: user.policyAcceptedAt },
    addresses,
    cart: cart.map((c) => ({ product: c.product.name, slug: c.product.slug, quantity: c.quantity })),
    orders: orders.map(({ items, payments, ...o }) => ({ ...o, items, payments })),
    reviews: reviews.map(({ product, photos, ...r }) => ({ ...r, product: product.name, photos: photos.map((p) => p.url) })),
    signedInDevices: sessions,
    loginCodesRequested: loginCodes.map((c) => ({ at: c.createdAt, used: c.consumed })),
    searches: searches.map((x) => ({ search: x.query, productsFound: x.results, at: x.createdAt, opened: clicked.find((p) => p.id === x.clickedProductId)?.name ?? null })),
    viewedProducts: viewed.map((v) => ({ product: v.product.name, slug: v.product.slug, views: v.views, lastViewed: v.lastViewedAt })),
  };
}

export type DeleteCheck = { ok: true } | { ok: false; reason: string };

/** Can this account be deleted now? Staff can't delete themselves here, and open orders must finish first. */
export async function canDeleteAccount(userId: string): Promise<DeleteCheck> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { role: true, deletedAt: true } });
  if (!user || user.deletedAt) return { ok: false, reason: "This account has already been deleted." };
  if (user.role !== "CUSTOMER") return { ok: false, reason: "Admin accounts can't be deleted here. Ask the store owner to remove your admin access first." };
  const open = await db.order.findFirst({ where: { userId, status: { in: OPEN_STATUSES } }, orderBy: { createdAt: "desc" }, select: { number: true, status: true } });
  if (open) {
    const unpaid = (UNPAID_STATUSES as readonly string[]).includes(open.status);
    return {
      ok: false,
      reason: unpaid
        ? `Order ${open.number} is waiting for payment. Pay for it or cancel it on its order page, then delete your account.`
        : `Order ${open.number} is on its way. You can delete your account once it has been delivered.`,
    };
  }
  return { ok: true };
}

/**
 * Erases the account. Kept: orders, payments and refunds with their delivery details, for
 * `policy.retention.orderYears` (GST law), linked to an anonymous user row. Erased: name, phone (the number can
 * sign up again as a new customer), saved addresses, cart, reviews and their photos, signed-in devices, login codes,
 * recently viewed products. Searches stay in the shop's counts but lose every link to the person (D-085).
 * Returns the photo URLs to delete from storage (after the transaction), or the reason it can't be done.
 * Throws OpenOrderError if an order was placed in another tab between the check and the deletion.
 */
export async function deleteMyAccount(userId: string): Promise<{ ok: true; photoUrls: string[] } | { ok: false; reason: string }> {
  const check = await canDeleteAccount(userId);
  if (!check.ok) return check;

  const user = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { phone: true } });
  const reviews = await db.review.findMany({ where: { userId }, select: { productId: true, photos: { select: { url: true } } } });

  await db.$transaction(async (tx) => {
    // An order placed in another tab since the check: refuse rather than delete under it.
    if (await tx.order.count({ where: { userId, status: { in: OPEN_STATUSES } } })) throw new OpenOrderError();
    await tx.review.deleteMany({ where: { userId } }); // photos cascade
    await tx.cartItem.deleteMany({ where: { userId } });
    await tx.address.deleteMany({ where: { userId } });
    await tx.session.deleteMany({ where: { userId } });
    await tx.backupCode.deleteMany({ where: { userId } });
    await tx.otpCode.deleteMany({ where: { phone: user.phone } });
    await tx.productView.deleteMany({ where: { userId } });
    await anonymiseSearches(tx, { userId, visitorId: null });
    await tx.user.update({
      where: { id: userId },
      data: {
        name: null,
        phone: `deleted:${userId}`,
        deletedAt: new Date(),
        policyVersion: null,
        policyAcceptedAt: null,
        totpSecret: null,
        totpEnabledAt: null,
        totpLastStep: null,
      },
    });
  });

  for (const productId of new Set(reviews.map((r) => r.productId))) await refreshRating(productId);
  return { ok: true, photoUrls: reviews.flatMap((r) => r.photos.map((p) => p.url)) };
}

export class OpenOrderError extends Error {
  constructor() {
    super("An order was placed while the account was being deleted.");
  }
}
