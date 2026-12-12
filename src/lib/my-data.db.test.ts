import { beforeEach, describe, expect, it } from "vitest";
import { db } from "./db";
import { canDeleteAccount, deleteMyAccount, exportMyData } from "./my-data";
import { makeOrder, makeProduct, makeUser, resetDb } from "@/test/fixtures";

beforeEach(resetDb);

/** A customer with something of everything we store about people. */
async function customerWithData() {
  const user = await makeUser("+919812345678");
  const other = await makeUser("+919800000001");
  const p = await makeProduct({ price: 999_00 });
  const order = await makeOrder({ lines: [{ product: p, quantity: 1 }], userId: user.id, status: "DELIVERED", reservedUntil: null });
  await db.order.update({ where: { id: order.id }, data: { adminNote: "VIP, private" } });
  await db.address.create({ data: { userId: user.id, name: "Asha", phone: "9812345678", line1: "1 MG Road", city: "Kochi", state: "Kerala", pincode: "682001" } });
  await db.cartItem.create({ data: { userId: user.id, productId: p.id, quantity: 2 } });
  await db.review.create({ data: { userId: user.id, productId: p.id, rating: 5, body: "Lovely bag, sturdy straps", verified: true, photos: { create: [{ url: "/uploads/" + "a".repeat(32) + ".webp" }] } } });
  await db.review.create({ data: { userId: other.id, productId: p.id, rating: 3, body: "It is fine I suppose" } });
  await db.product.update({ where: { id: p.id }, data: { ratingAvg: 4, ratingCount: 2 } });
  await db.session.create({ data: { userId: user.id, tokenHash: "h1", expiresAt: new Date(Date.now() + 86_400_000), ip: "1.2.3.4", userAgent: "Chrome" } });
  await db.otpCode.create({ data: { phone: user.phone, codeHash: "x", expiresAt: new Date() } });
  await db.otpCode.create({ data: { phone: other.phone, codeHash: "y", expiresAt: new Date() } });
  return { user, other, p, order };
}

describe("exportMyData (real Postgres)", () => {
  it("contains the customer's own data, without the admin's private note or anyone else's", async () => {
    const { user, order } = await customerWithData();
    const data = await exportMyData(user.id);

    expect(data.account).toMatchObject({ phone: "+919812345678", name: "Test Customer" });
    expect(data.addresses).toEqual([expect.objectContaining({ line1: "1 MG Road", pincode: "682001" })]);
    expect(data.cart).toEqual([expect.objectContaining({ quantity: 2 })]);
    expect(data.orders).toEqual([expect.objectContaining({ number: order.number, status: "DELIVERED", shipCity: "Kochi" })]);
    expect(data.reviews).toEqual([expect.objectContaining({ rating: 5, photos: ["/uploads/" + "a".repeat(32) + ".webp"] })]);
    expect(data.signedInDevices).toEqual([expect.objectContaining({ ip: "1.2.3.4", userAgent: "Chrome" })]);
    expect(data.loginCodesRequested).toHaveLength(1);

    const json = JSON.stringify(data);
    expect(json).not.toContain("VIP, private");
    expect(json).not.toContain("+919800000001");
    expect(json).not.toContain("It is fine I suppose");
    expect(json).not.toContain("codeHash");
    expect(json).not.toContain("tokenHash");
  });
});

describe("deleteMyAccount (real Postgres)", () => {
  it("erases the person, keeps the order for tax records, and recomputes the product's rating", async () => {
    const { user, other, p, order } = await customerWithData();

    const res = await deleteMyAccount(user.id);

    expect(res).toEqual({ ok: true, photoUrls: ["/uploads/" + "a".repeat(32) + ".webp"] });
    const after = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(after).toMatchObject({ name: null, phone: `deleted:${user.id}`, policyVersion: null });
    expect(after.deletedAt).toBeInstanceOf(Date);
    for (const n of await Promise.all([
      db.address.count({ where: { userId: user.id } }),
      db.cartItem.count({ where: { userId: user.id } }),
      db.review.count({ where: { userId: user.id } }),
      db.reviewPhoto.count(),
      db.session.count({ where: { userId: user.id } }),
      db.otpCode.count({ where: { phone: "+919812345678" } }),
    ])) expect(n).toBe(0);

    // Kept: the order (with its delivery details), and everyone else's data.
    expect(await db.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({ userId: user.id, shipCity: "Kochi" });
    expect(await db.review.count({ where: { userId: other.id } })).toBe(1);
    expect(await db.otpCode.count({ where: { phone: other.phone } })).toBe(1);
    expect(await db.product.findUniqueOrThrow({ where: { id: p.id } })).toMatchObject({ ratingAvg: 3, ratingCount: 1 });

    // The number is free again: logging in with it makes a new account.
    await expect(db.user.create({ data: { phone: "+919812345678" } })).resolves.toBeTruthy();
  });

  it("waits for open orders: unpaid ones to be paid or cancelled, paid ones to be delivered", async () => {
    const user = await makeUser();
    const p = await makeProduct();
    const order = await makeOrder({ lines: [{ product: p, quantity: 1 }], userId: user.id });
    expect(await canDeleteAccount(user.id)).toEqual({ ok: false, reason: expect.stringMatching(/waiting for payment/) });

    await db.order.update({ where: { id: order.id }, data: { status: "SHIPPED" } });
    expect(await deleteMyAccount(user.id)).toEqual({ ok: false, reason: expect.stringMatching(/on its way/) });
    expect((await db.user.findUniqueOrThrow({ where: { id: user.id } })).deletedAt).toBeNull();

    await db.order.update({ where: { id: order.id }, data: { status: "DELIVERED" } });
    expect(await canDeleteAccount(user.id)).toEqual({ ok: true });
  });

  it("refuses staff accounts and accounts already deleted", async () => {
    const admin = await db.user.create({ data: { phone: "+919811111111", role: "ADMIN" } });
    expect(await canDeleteAccount(admin.id)).toEqual({ ok: false, reason: expect.stringMatching(/Admin accounts/) });

    const user = await makeUser();
    expect(await deleteMyAccount(user.id)).toMatchObject({ ok: true });
    expect(await deleteMyAccount(user.id)).toEqual({ ok: false, reason: expect.stringMatching(/already been deleted/) });
  });
});
