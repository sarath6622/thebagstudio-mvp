import { beforeEach, describe, expect, it } from "vitest";
import { db } from "./db";
import { clearViews, forgetSearches, getAffinity, recentSearches, recentlyViewed, recordView } from "./history";
import { getBoughtTogether, liveStocks, withLiveStock } from "./storefront";
import { deleteMyAccount, exportMyData } from "./my-data";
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

describe("whose history (real Postgres, D-084)", () => {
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

  it("each forgotten row gets its own random id, so they can't be grouped back into one person", async () => {
    await search("tote");
    await search("bottle");
    await search("gym bag");
    expect(await forgetSearches({ userId: null, visitorId: DEVICE })).toBe(3);
    const ids = (await db.searchEvent.findMany()).map((r) => r.visitorId);
    expect(new Set(ids).size).toBe(3);
    for (const id of ids) expect(id).toMatch(/^forgotten-/);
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

  it("a shared phone: a guest's view after sign-out is not credited to the customer who signed out", async () => {
    const a = await makeUser();
    const x = await makeProduct({ name: "Tote X" });
    await recordView(x.slug, DEVICE, a.id); // customer A views X on this phone, then signs out
    const before = await db.productView.findFirstOrThrow({ where: { userId: a.id } });

    await recordView(x.slug, DEVICE, null); // guest B views X on the same phone
    expect(await db.productView.count()).toBe(2);
    expect((await recentlyViewed({ userId: null, visitorId: DEVICE })).map((p) => p.id)).toEqual([x.id]);

    const after = await db.productView.findUniqueOrThrow({ where: { id: before.id } });
    expect(after.views).toBe(1);
    expect(after.lastViewedAt).toEqual(before.lastViewedAt);
    expect((await db.productView.findFirstOrThrow({ where: { userId: null } })).views).toBe(1);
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

  it("the product page uses live stock: sold-out items leave bought-together and go last in similar", async () => {
    const [bag, bottle, strap, pouch] = await Promise.all(["Bag", "Bottle", "Strap", "Pouch"].map((name) => makeProduct({ name })));
    for (let i = 0; i < 2; i++)
      await makeOrder({ lines: [bag, bottle, strap].map((product) => ({ product, quantity: 1 })), status: "PAID" });
    const together = await getBoughtTogether(bag.id);
    expect(together.map((p) => p.id).sort()).toEqual([bottle.id, strap.id].sort());

    await db.product.update({ where: { id: bottle.id }, data: { stock: 0 } }); // sells out after the list was cached
    const related = [bottle, pouch].map((p) => ({ ...p, stock: 5 })); // cached copies still say in stock
    const live = withLiveStock(await liveStocks([...related, ...together].map((p) => p.id)), related, together);
    expect(live.together.map((p) => p.id)).toEqual([strap.id]);
    expect(live.related.map((p) => [p.id, p.stock])).toEqual([[pouch.id, pouch.stock], [bottle.id, 0]]);
  });
});

describe("download my data / delete my account include search history (P5.1 + D-084)", () => {
  it("the download lists the customer's searches and viewed products, nobody else's, without internal ids", async () => {
    const user = await makeUser();
    const tote = await makeProduct({ name: "Canvas Tote" });
    await search("canvas tote", { userId: user.id, visitorId: "my-phone-xxxxxxxxxxxx" });
    await search("someone else", { visitorId: "other-device-xxxxxxxx" });
    await db.searchEvent.updateMany({ where: { query: "canvas tote" }, data: { clickedProductId: tote.id } });
    await recordView(tote.slug, "my-phone-xxxxxxxxxxxx", user.id);

    const data = await exportMyData(user.id);
    expect(data.searches).toEqual([expect.objectContaining({ search: "canvas tote", productsFound: 1, opened: "Canvas Tote" })]);
    expect(data.viewedProducts).toEqual([expect.objectContaining({ product: "Canvas Tote", views: 1 })]);
    const json = JSON.stringify(data);
    expect(json).not.toContain("my-phone-xxxxxxxxxxxx");
    expect(json).not.toContain("someone else");
  });

  it("deleting the account deletes viewed products and unlinks searches, keeping the shop's counts", async () => {
    const user = await makeUser();
    const p = await makeProduct();
    await search("gym bag", { userId: user.id, visitorId: "my-phone-xxxxxxxxxxxx" });
    await recordView(p.slug, "my-phone-xxxxxxxxxxxx", user.id);

    expect(await deleteMyAccount(user.id)).toMatchObject({ ok: true });
    expect(await db.productView.count()).toBe(0);
    const row = await db.searchEvent.findFirstOrThrow({ where: { query: "gym bag" } });
    expect(row.userId).toBeNull();
    expect(row.visitorId).toMatch(/^forgotten-/);
    expect(await recentSearches({ userId: null, visitorId: "my-phone-xxxxxxxxxxxx" })).toEqual([]);
  });
});
