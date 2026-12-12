import { beforeEach, describe, expect, it } from "vitest";
import { db } from "./db";
import { clearViews, forgetSearches, getAffinity, recentSearches, recentlyViewed, recordView } from "./history";
import { getBoughtTogether } from "./storefront";
import { makeOrder, makeProduct, makeUser, resetDb } from "@/test/fixtures";

beforeEach(resetDb);

const DEVICE = "device-aaaaaaaaaaaaaaaa";
const search = (query: string, o: { visitorId?: string; userId?: string | null; ago?: number } = {}) =>
  db.searchEvent.create({
    data: {
      query,
      results: 1,
      source: "results",
      visitorId: o.visitorId ?? DEVICE,
      network: "n",
      userId: o.userId ?? null,
      createdAt: new Date(Date.now() - (o.ago ?? 0)),
    },
  });

describe("whose history (real Postgres, D-081)", () => {
  it("a guest sees this device's signed-out searches; after sign-out they don't see the customer's", async () => {
    const user = await makeUser();
    await search("steel bottle", { ago: 2000 });
    await search("leather tote", { userId: user.id, ago: 1000 }); // made on this device while signed in
    await search("gym bag", { visitorId: "other-device-xxxxxxxx", userId: user.id }); // the customer's phone

    expect(await recentSearches({ userId: null, visitorId: DEVICE })).toEqual(["steel bottle"]);
    expect(await recentSearches({ userId: user.id, visitorId: DEVICE })).toEqual(["gym bag", "leather tote", "steel bottle"]);
    expect(await recentSearches({ userId: null, visitorId: null })).toEqual([]);
  });

  it("ignores searches older than 90 days and repeats", async () => {
    await search("old", { ago: 91 * 86_400_000 });
    await search("tote", { ago: 3000 });
    await search("tote", { ago: 1000 });
    expect(await recentSearches({ userId: null, visitorId: DEVICE })).toEqual(["tote"]);
  });

  it("forgetting a search keeps the shop's count but cuts every link to the person", async () => {
    await search("tote");
    await search("bottle");
    expect(await forgetSearches({ userId: null, visitorId: DEVICE }, "tote")).toBe(1);
    expect(await recentSearches({ userId: null, visitorId: DEVICE })).toEqual(["bottle"]);

    const forgotten = await db.searchEvent.findFirstOrThrow({ where: { query: "tote" } });
    expect(forgotten.userId).toBeNull();
    expect(forgotten.visitorId).not.toBe(DEVICE);
    expect(await db.searchEvent.count()).toBe(2);

    await forgetSearches({ userId: null, visitorId: DEVICE });
    expect(await recentSearches({ userId: null, visitorId: DEVICE })).toEqual([]);
  });
});

describe("recently viewed", () => {
  it("one row per product, newest first, without the current product, and clearable", async () => {
    const a = await makeProduct({ name: "Tote A" });
    const b = await makeProduct({ name: "Tote B" });
    await recordView(a.slug, DEVICE, null);
    await recordView(b.slug, DEVICE, null);
    await recordView(a.slug, DEVICE, null);

    const me = { userId: null, visitorId: DEVICE };
    expect((await recentlyViewed(me)).map((p) => p.id)).toEqual([a.id, b.id]);
    expect((await recentlyViewed(me, 8, a.id)).map((p) => p.id)).toEqual([b.id]);
    expect((await db.productView.findFirstOrThrow({ where: { productId: a.id } })).views).toBe(2);

    await clearViews(me);
    expect(await recentlyViewed(me)).toEqual([]);
  });

  it("hidden products and unknown slugs aren't recorded", async () => {
    const hidden = await makeProduct();
    await db.product.update({ where: { id: hidden.id }, data: { active: false } });
    await recordView(hidden.slug, DEVICE, null);
    await recordView("no-such-product", DEVICE, null);
    expect(await db.productView.count()).toBe(0);
  });

  it("views and purchases build the taste profile", async () => {
    const user = await makeUser();
    const p = await makeProduct();
    expect(await getAffinity({ userId: user.id, visitorId: DEVICE })).toBeNull();
    await makeOrder({ userId: user.id, lines: [{ product: p, quantity: 1 }], status: "PAID" });
    const a = await getAffinity({ userId: user.id, visitorId: DEVICE });
    expect(a?.categories[p.categoryId]).toBe(1);
  });
});

describe("frequently bought together", () => {
  it("needs two customers buying both in one paid order", async () => {
    const [bag, bottle, strap] = await Promise.all([makeProduct({ name: "Bag" }), makeProduct({ name: "Bottle" }), makeProduct({ name: "Strap" })]);
    await makeOrder({ lines: [{ product: bag, quantity: 1 }, { product: bottle, quantity: 1 }], status: "PAID" });
    await makeOrder({ lines: [{ product: bag, quantity: 1 }, { product: strap, quantity: 1 }], status: "PAID" });
    await makeOrder({ lines: [{ product: bag, quantity: 1 }, { product: strap, quantity: 1 }], status: "PENDING_PAYMENT" }); // unpaid: ignored
    expect(await getBoughtTogether(bag.id)).toEqual([]);

    await makeOrder({ lines: [{ product: bag, quantity: 1 }, { product: bottle, quantity: 1 }], status: "DELIVERED" });
    expect((await getBoughtTogether(bag.id)).map((p) => p.id)).toEqual([bottle.id]);
  });
});
