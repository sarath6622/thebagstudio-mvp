import "server-only";
import { cookies } from "next/headers";
import { db } from "./db";
import { getSession } from "./auth";

/**
 * Cart storage: DB for signed-in users, a cookie for guests.
 * The guest cart is merged into the user's cart on login.
 */
const GUEST_COOKIE = "tbs_cart";
type GuestLine = { p: string; q: number };
const MAX_QTY = 10;

async function readGuest(): Promise<GuestLine[]> {
  const raw = (await cookies()).get(GUEST_COOKIE)?.value;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    // The cookie is the visitor's to edit: keep only well-formed lines (D-064).
    return Array.isArray(parsed)
      ? parsed.filter((l) => typeof l?.p === "string" && l.p.length <= 64 && Number.isInteger(l.q) && l.q > 0 && l.q <= MAX_QTY).slice(0, 50)
      : [];
  } catch {
    return [];
  }
}

async function writeGuest(lines: GuestLine[]) {
  (await cookies()).set(GUEST_COOKIE, JSON.stringify(lines), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
}

export async function getCartLines() {
  const session = await getSession();
  const include = { images: { orderBy: { sortOrder: "asc" as const }, take: 1 } };
  if (session) {
    const items = await db.cartItem.findMany({
      where: { userId: session.uid, product: { active: true } },
      include: { product: { include } },
      orderBy: { id: "asc" },
    });
    return items.map((i) => ({ product: i.product, quantity: i.quantity }));
  }
  const guest = await readGuest();
  if (!guest.length) return [];
  const products = await db.product.findMany({
    where: { id: { in: guest.map((g) => g.p) }, active: true },
    include,
  });
  return guest
    .map((g) => ({ product: products.find((p) => p.id === g.p)!, quantity: g.q }))
    .filter((l) => l.product);
}
export type CartLine = Awaited<ReturnType<typeof getCartLines>>[number];

export async function getCartCount() {
  const session = await getSession();
  if (session) {
    const agg = await db.cartItem.aggregate({ where: { userId: session.uid }, _sum: { quantity: true } });
    return agg._sum.quantity ?? 0;
  }
  return (await readGuest()).reduce((n, l) => n + l.q, 0);
}

/** Set absolute quantity (0 removes). */
export async function setCartQty(productId: string, quantity: number) {
  const qty = Math.max(0, Math.min(MAX_QTY, Math.floor(quantity)));
  const session = await getSession();
  if (session) {
    if (qty === 0) {
      await db.cartItem.deleteMany({ where: { userId: session.uid, productId } });
    } else {
      await db.cartItem.upsert({
        where: { userId_productId: { userId: session.uid, productId } },
        create: { userId: session.uid, productId, quantity: qty },
        update: { quantity: qty },
      });
    }
    return;
  }
  const lines = (await readGuest()).filter((l) => l.p !== productId);
  if (qty > 0) lines.push({ p: productId, q: qty });
  await writeGuest(lines);
}

export async function addToCartQty(productId: string, quantity: number) {
  const session = await getSession();
  let current = 0;
  if (session) {
    const item = await db.cartItem.findUnique({
      where: { userId_productId: { userId: session.uid, productId } },
    });
    current = item?.quantity ?? 0;
  } else {
    current = (await readGuest()).find((l) => l.p === productId)?.q ?? 0;
  }
  await setCartQty(productId, current + quantity);
}

export async function mergeGuestCart(userId: string) {
  const guest = await readGuest();
  for (const line of guest) {
    const exists = await db.product.findUnique({ where: { id: line.p }, select: { id: true } });
    if (!exists) continue;
    const item = await db.cartItem.findUnique({ where: { userId_productId: { userId, productId: line.p } } });
    await db.cartItem.upsert({
      where: { userId_productId: { userId, productId: line.p } },
      create: { userId, productId: line.p, quantity: Math.min(MAX_QTY, line.q) },
      update: { quantity: Math.min(MAX_QTY, (item?.quantity ?? 0) + line.q) },
    });
  }
  if (guest.length) (await cookies()).delete(GUEST_COOKIE);
}
