/* Synthetic customers, orders and reviews so the admin dashboard and reports have something to show.
 *
 *   npm run db:demo              add demo data (replaces any earlier demo data)
 *   npm run db:demo -- --clean   remove all demo data, keep everything else
 *
 * LOCAL ONLY: refuses to run unless DATABASE_URL points at localhost.
 * Everything it creates is tagged so --clean can find it:
 *   customers  phone +91 70000 xxxxx
 *   orders     number TBS-D…   (12 months of history, Kerala festival peaks, evening-heavy)
 *   searches   visitorId demo-… (60 days of search log, incl. typos, searches that find nothing, a trend)
 * Product stock is not changed (orders are written directly, not through checkout).
 * Needs the catalog from `npm run db:seed` (or any products) to exist first. */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const CLEAN = process.argv.includes("--clean");

const url = process.env.DATABASE_URL ?? "";
if (!/@(localhost|127\.0\.0\.1)[:/]/.test(url)) {
  console.error("Refusing to run: DATABASE_URL is not a localhost database. Demo data is for local development only.");
  process.exit(1);
}

const PHONE_PREFIX = "+9170000";
const SEARCH_PREFIX = "demo-";
const ORDER_PREFIX = "TBS-D";
const DAY = 86_400_000;
const DAYS = 365;

// Deterministic randomness, so every run produces the same shop history.
let seed = 20261209;
const rand = () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)];
const weighted = <T,>(items: [T, number][]) => {
  let r = rand() * items.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of items) if ((r -= w) <= 0) return v;
  return items[items.length - 1][0];
};
const between = (a: number, b: number) => a + rand() * (b - a);
const id36 = (n: number) => Array.from({ length: n }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[Math.floor(rand() * 32)]).join("");

const FIRST = ["Arjun", "Anjali", "Rahul", "Meera", "Vishnu", "Lakshmi", "Akhil", "Divya", "Nikhil", "Sreelakshmi", "Abhijith", "Aparna", "Fathima", "Muhammed", "Aisha", "Jithin", "Neha", "Sandeep", "Gopika", "Anoop", "Reshma", "Joel", "Ann Mary", "Sneha", "Kiran", "Amal", "Haritha", "Sanjay", "Nayana", "Ashwin", "Riya", "Faisal", "Shilpa", "Deepak", "Athira", "Hari", "Merin", "Rohit", "Keerthana", "Basil", "Nimisha", "Vivek", "Ameena", "Sooraj", "Parvathy", "Tony", "Diya", "Adarsh"];
const LAST = ["Nair", "Menon", "Pillai", "Kurian", "Thomas", "Varghese", "Krishnan", "Joseph", "Mathew", "Rahman", "Ali", "Das", "Panicker", "Warrier", "Iyer", "George", "Jacob", "Kumar", "Babu", "Abraham", "Namboothiri", "Raj"];
const CITIES: { city: string; state: string; pins: string[]; w: number }[] = [
  { city: "Kochi", state: "Kerala", pins: ["682016", "682024", "682030", "682011"], w: 22 },
  { city: "Thiruvananthapuram", state: "Kerala", pins: ["695001", "695004", "695010"], w: 16 },
  { city: "Kozhikode", state: "Kerala", pins: ["673001", "673004", "673017"], w: 12 },
  { city: "Thrissur", state: "Kerala", pins: ["680001", "680005", "680020"], w: 11 },
  { city: "Kottayam", state: "Kerala", pins: ["686001", "686004"], w: 6 },
  { city: "Kollam", state: "Kerala", pins: ["691001", "691008"], w: 6 },
  { city: "Kannur", state: "Kerala", pins: ["670001", "670002"], w: 6 },
  { city: "Alappuzha", state: "Kerala", pins: ["688001", "688011"], w: 5 },
  { city: "Palakkad", state: "Kerala", pins: ["678001", "678014"], w: 4 },
  { city: "Malappuram", state: "Kerala", pins: ["676505", "676519"], w: 4 },
  { city: "Bengaluru", state: "Karnataka", pins: ["560034", "560095", "560102"], w: 5 },
  { city: "Chennai", state: "Tamil Nadu", pins: ["600017", "600041"], w: 3 },
];
const STREETS = ["MG Road", "Panampilly Nagar", "Kaloor", "Vazhuthacaud", "Pattom", "Mavoor Road", "Round North", "Edappally", "Kakkanad", "Civil Station Road", "SM Street", "Thampanoor", "Chalai", "Beach Road", "Palarivattom"];
const COURIERS: [string, () => string][] = [
  ["DTDC", () => `D${Math.floor(between(1e8, 9e8))}`],
  ["India Post", () => `EK${Math.floor(between(1e8, 9e8))}IN`],
  ["Delhivery", () => `${Math.floor(between(1e12, 9e12))}`],
  ["Professional Couriers", () => `CCJ${Math.floor(between(1e7, 9e7))}`],
];
const REVIEW_TEXT: [number, string, string][] = [
  [5, "Exactly as shown", "Great quality and the colour is exactly like the photos. Delivered quickly to Kochi."],
  [5, "Worth every rupee", "Using it daily for office. Stitching is solid and the zips are smooth."],
  [5, "Loved it", "Bought it as a gift and my sister loved it. Packaging was neat too."],
  [4, "Good, slightly smaller", "Nice build. A little smaller than I expected but fits my laptop fine."],
  [4, "Solid buy", "Good material, keeps water cold for hours. Lid could be tighter."],
  [4, "Nice for the price", "Happy with it for the price. Delivery took 4 days."],
  [3, "Okay", "Decent product, but the strap feels thin. Will see how it holds up."],
  [2, "Colour different", "The shade is darker than the website photo. Quality is fine."],
  [1, "Zip broke", "Zip broke within two weeks. Asked for a replacement."],
];

/** Onam (late Aug–early Sep), Diwali (early Nov), year-end gifting. */
function festive(d: Date) {
  const m = d.getUTCMonth() + 1, day = d.getUTCDate();
  if ((m === 8 && day >= 18) || (m === 9 && day <= 5)) return 2.4;
  if ((m === 10 && day >= 28) || (m === 11 && day <= 10)) return 2.0;
  if (m === 12 && day >= 1) return 1.3;
  return 1;
}

async function clean() {
  const users = await db.user.findMany({ where: { phone: { startsWith: PHONE_PREFIX } }, select: { id: true } });
  const ids = users.map((u) => u.id);
  const reviews = await db.review.findMany({ where: { userId: { in: ids } }, select: { productId: true } });
  const demoOrders = { OR: [{ number: { startsWith: ORDER_PREFIX } }, { userId: { in: ids } }] };
  // Ledger rows block order deletion (D-052), so remove the demo orders' money rows first.
  await db.invoice.deleteMany({ where: { kind: "credit_note", order: demoOrders } }); // tax documents first (D-082)
  await db.invoice.deleteMany({ where: { order: demoOrders } });
  await db.refund.deleteMany({ where: { payment: { order: demoOrders } } });
  await db.payment.deleteMany({ where: { order: demoOrders } });
  const o = await db.order.deleteMany({ where: demoOrders });
  await db.review.deleteMany({ where: { userId: { in: ids } } });
  const u = await db.user.deleteMany({ where: { id: { in: ids } } });
  const s = await db.searchEvent.deleteMany({ where: { visitorId: { startsWith: SEARCH_PREFIX } } });
  await refreshRatings([...new Set(reviews.map((r) => r.productId))]);
  return { orders: o.count, customers: u.count, reviews: reviews.length, searches: s.count };
}

async function refreshRatings(productIds: string[]) {
  for (const id of productIds) {
    const agg = await db.review.aggregate({ where: { productId: id, hidden: false }, _avg: { rating: true }, _count: true });
    await db.product.update({ where: { id }, data: { ratingAvg: agg._avg.rating ?? 0, ratingCount: agg._count } });
  }
}

async function main() {
  const removed = await clean();
  if (CLEAN) {
    console.log(`Removed demo data: ${removed.orders} orders, ${removed.customers} customers, ${removed.reviews} reviews, ${removed.searches} searches.`);
    return;
  }

  const products = await db.product.findMany({ where: { active: true }, include: { images: { orderBy: { sortOrder: "asc" }, take: 1 }, category: { include: { parent: true } } } });
  if (!products.length) throw new Error("No products found. Run `npm run db:seed` first.");
  // Some products sell much better than others; bags outsell bottles.
  const popularity: [(typeof products)[number], number][] = products.map((p) => [p, (p.category.parent?.slug === "bags" || p.category.slug === "bags" ? 1.6 : 1) * (p.featured ? 2.2 : 1) * between(0.4, 1.6)]);

  // Customers: a pool where a few people buy often (repeat buyers) and most buy once.
  const now = Date.now();
  const customers = Array.from({ length: 600 }, (_, i) => {
    const place = weighted(CITIES.map((c) => [c, c.w] as [typeof c, number]));
    const name = `${pick(FIRST)} ${pick(LAST)}`;
    return {
      phone: `${PHONE_PREFIX}${String(10000 + i).slice(-5)}`,
      name,
      place,
      line1: `${Math.floor(between(1, 400))}/${Math.floor(between(1, 90))}, ${pick(STREETS)}`,
      pin: pick(place.pins),
      // A few regulars, some returning shoppers, most buy once; the last 22 only signed up.
      loyalty: i < 8 ? 3 : i < 38 ? 1.2 : i < 578 ? 0.15 : 0,
      firstOrder: Infinity as number,
    };
  });
  const custWeights = customers.filter((c) => c.loyalty > 0).map((c) => [c, c.loyalty] as [typeof c, number]);

  type Draft = { at: number; cust: (typeof customers)[number] };
  const drafts: Draft[] = [];
  for (let d = DAYS; d >= 0; d--) {
    const dayStart = now - d * DAY;
    const date = new Date(dayStart + 5.5 * 3600_000);
    const growth = 0.45 + 1.4 * ((DAYS - d) / DAYS);
    const weekend = [0, 6].includes(date.getUTCDay()) ? 1.35 : 1;
    const expected = 1.25 * growth * weekend * festive(date);
    let n = Math.floor(expected) + (rand() < expected % 1 ? 1 : 0);
    if (rand() < 0.15) n += 1;
    for (let k = 0; k < n; k++) {
      // Evening-heavy shopping hours (IST), converted back to UTC.
      const hourIst = weighted([[9, 1], [11, 1.5], [13, 2], [15, 1.5], [18, 2.5], [20, 3.5], [22, 2]]) + rand() * 2;
      const istMidnight = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - 5.5 * 3600_000;
      const at = istMidnight + hourIst * 3600_000 + rand() * 3600_000;
      if (at > now - 10 * 60_000) continue;
      drafts.push({ at, cust: weighted(custWeights) });
    }
  }
  for (const dr of drafts) dr.cust.firstOrder = Math.min(dr.cust.firstOrder, dr.at);

  // Create customers (signed up shortly before their first order; a few never ordered).
  const userId = new Map<string, string>();
  for (const c of customers) {
    const created = Number.isFinite(c.firstOrder) ? c.firstOrder - between(5 * 60_000, 3 * DAY) : now - between(1, 120) * DAY;
    const u = await db.user.create({
      data: {
        phone: c.phone,
        name: c.name,
        createdAt: new Date(created),
        addresses: { create: { name: c.name, phone: c.phone.slice(3), line1: c.line1, city: c.place.city, state: c.place.state, pincode: c.pin } },
      },
    });
    userId.set(c.phone, u.id);
  }

  let made = 0;
  const delivered: { userId: string; productId: string; at: number }[] = [];
  for (const dr of drafts.sort((a, b) => a.at - b.at)) {
    const ageDays = (now - dr.at) / DAY;
    const lines = new Map<string, { p: (typeof products)[number]; qty: number }>();
    const count = weighted([[1, 70], [2, 25], [3, 5]]);
    for (let i = 0; i < count; i++) {
      const p = weighted(popularity);
      const isBottle = !(p.category.parent?.slug === "bags");
      const qty = isBottle && rand() < 0.25 ? 2 : 1;
      lines.set(p.id, { p, qty: (lines.get(p.id)?.qty ?? 0) + qty });
    }
    const items = [...lines.values()];
    const subtotal = items.reduce((s, l) => s + l.p.price * l.qty, 0);
    const shipping = subtotal >= 999_00 ? 0 : 79_00;
    const method = weighted([["UPI", 55], ["COD", 25], ["CARD", 15], ["NETBANKING", 5]]);

    // Outcome: older orders have finished their journey; recent ones are still moving.
    const r = rand();
    let status: string;
    // Unpaid orders older than ~2 weeks count as abandoned (cancelled).
    if (method !== "COD" && r < 0.05) status = ageDays < 14 ? "PAYMENT_FAILED" : "CANCELLED";
    else if (r < 0.08) status = ageDays < 10 ? "PENDING_PAYMENT" : "CANCELLED";
    else if (r < 0.11) status = "CANCELLED";
    else if (ageDays < 1.5) status = "PAID";
    else if (ageDays < 2.5) status = rand() < 0.5 ? "PAID" : "SHIPPED";
    else if (ageDays < 6) status = rand() < 0.75 ? "SHIPPED" : "DELIVERED";
    else if (ageDays < 9) status = rand() < 0.2 ? "SHIPPED" : "DELIVERED";
    else status = "DELIVERED";

    const paid = ["PAID", "SHIPPED", "DELIVERED"].includes(status) || (status === "CANCELLED" && r >= 0.08);
    const t = (ms: number) => new Date(dr.at + ms);
    const events: { status: string | null; message: string; actor: string; createdAt: Date }[] = [
      { status: "PENDING_PAYMENT", message: "Order placed", actor: "customer", createdAt: t(0) },
    ];
    const paidAt = between(30_000, 6 * 60_000);
    if (status === "PAYMENT_FAILED" || (status === "CANCELLED" && r < 0.05)) events.push({ status: "PAYMENT_FAILED", message: `Payment failed (${method}): Payment declined`, actor: "system", createdAt: t(paidAt) });
    if (paid) events.push({ status: "PAID", message: method === "COD" ? "Confirmed: cash on delivery" : `Payment received (${method})`, actor: "system", createdAt: t(paidAt) });

    let courier: string | null = null, tracking: string | null = null;
    const shippedAt = paidAt + between(0.6, 1.8) * DAY;
    if (["SHIPPED", "DELIVERED"].includes(status)) {
      const [c, gen] = pick(COURIERS);
      courier = c; tracking = gen();
      events.push({ status: null, message: `Tracking: ${courier} · ${tracking}`, actor: "admin", createdAt: t(shippedAt) });
      events.push({ status: "SHIPPED", message: "Status changed to Shipped", actor: "admin", createdAt: t(shippedAt + 60_000) });
    }
    if (status === "DELIVERED") {
      const deliveredAt = shippedAt + between(1.5, 4.5) * DAY;
      events.push({ status: "DELIVERED", message: "Status changed to Delivered", actor: "admin", createdAt: t(Math.min(deliveredAt, now - dr.at - 60_000)) });
    }
    if (status === "CANCELLED") {
      const byShop = paid;
      events.push({
        status,
        message: byShop ? "Cancelled by the shop; stock returned" : r < 0.08 && ageDays >= 10 ? "Cancelled: payment never completed" : "Cancelled by the customer",
        actor: byShop ? "admin" : "customer",
        createdAt: t(between(1, 20) * 3600_000),
      });
    }

    const c = dr.cust;
    const gift = rand() < 0.08;
    const shipName = gift ? `${pick(FIRST)} ${c.name.split(" ").slice(-1)[0]}` : c.name;
    const payId = method !== "COD" && paid ? `pay_${id36(14)}` : null;
    const order = await db.order.create({
      data: {
        number: `${ORDER_PREFIX}${id36(7)}`,
        userId: userId.get(c.phone)!,
        status,
        // Paid orders hold stock (D-050). Old unpaid ones have no hold time, so they never expire.
        stockReserved: ["PAID", "SHIPPED", "DELIVERED"].includes(status),
        subtotal,
        shipping,
        total: subtotal + shipping,
        paymentMethod: method,
        paymentRef: method === "COD" ? (paid ? "COD" : null) : payId,
        courier,
        trackingNumber: tracking,
        adminNote: rand() < 0.04 ? pick(["Customer asked for gift wrap", "Call before delivery, gate is locked", "Deliver after 6 pm", "Repeat customer, add a thank-you card"]) : null,
        shipName,
        shipPhone: c.phone.slice(3),
        shipLine1: c.line1,
        shipCity: c.place.city,
        shipState: c.place.state,
        shipPincode: c.pin,
        createdAt: t(0),
        updatedAt: events[events.length - 1].createdAt,
        items: { create: items.map((l) => ({ productId: l.p.id, name: l.p.name, price: l.p.price, quantity: l.qty, image: l.p.images[0]?.url })) },
        events: { create: events },
        // Ledger (D-052): paid orders have a Payment row; COD is collected on delivery; shop-cancelled
        // online payments were refunded, shop-cancelled COD was never collected.
        payments: paid
          ? {
              create: [
                {
                  provider: method === "COD" ? "cod" : "dummy",
                  providerPaymentId: payId,
                  amount: subtotal + shipping,
                  method,
                  status: method === "COD" ? (status === "DELIVERED" ? "captured" : status === "CANCELLED" ? "voided" : "pending") : "captured",
                  createdAt: t(paidAt),
                  ...(method !== "COD" && status === "CANCELLED"
                    ? { refunds: { create: [{ amount: subtotal + shipping, reason: "order cancelled by the shop", status: "processed", createdBy: "system" }] } }
                    : {}),
                },
              ],
            }
          : undefined,
      },
    });
    made++;
    if (status === "DELIVERED") for (const l of items) delivered.push({ userId: order.userId, productId: l.p.id, at: dr.at });
  }

  // Verified reviews from some delivered orders.
  const seen = new Set<string>();
  let reviews = 0;
  for (const d of delivered) {
    const key = `${d.userId}:${d.productId}`;
    if (seen.has(key) || rand() > 0.22) continue;
    seen.add(key);
    const [rating, title, body] = weighted(REVIEW_TEXT.map((r) => [r, r[0] >= 4 ? 4 : r[0] === 3 ? 1.2 : 0.5] as [typeof r, number]));
    await db.review.create({
      data: { productId: d.productId, userId: d.userId, rating, title, body, verified: true, hidden: rating === 1 && rand() < 0.5, createdAt: new Date(d.at + between(4, 12) * DAY > now ? now - DAY : d.at + between(4, 12) * DAY) },
    });
    reviews++;
  }
  await refreshRatings([...new Set(delivered.map((d) => d.productId))]);

  const searches = await demoSearches(products, now);

  const counts = await db.order.groupBy({ by: ["status"], where: { number: { startsWith: ORDER_PREFIX } }, _count: true });
  console.log(`Demo data: ${customers.length} customers, ${made} orders over ${DAYS} days, ${reviews} reviews, ${searches} searches.`);
  console.log("By status:", Object.fromEntries(counts.map((c) => [c.status, c._count])));
  console.log("Remove it any time with: npm run db:demo -- --clean");
}

/**
 * 60 days of search log (D-084). [search, weight, word that finds its products (null = finds nothing)].
 * Results are counted with a simple name/category match: close enough for the report and popular searches.
 */
const SEARCHES: [string, number, string | null][] = [
  ["backpack", 14, "backpack"], ["laptop bag", 9, "laptop"], ["water bottle", 12, "bottle"], ["copper bottle", 8, "copper"],
  ["tote bag", 7, "tote"], ["steel bottle", 7, "steel"], ["sling bag", 6, "sling"], ["duffel", 4, "duffel"],
  ["kids bottle", 5, "kids"], ["leather tote", 3, "leather"], ["gym bag", 4, "gym"], ["sipper", 4, "sipper"],
  ["bagpack", 5, "backpack"], ["botle", 2, "bottle"], ["coper bottle", 2, "copper"], ["insulated bottle", 4, "insulated"],
  ["trolley bag", 6, null], ["wallet", 4, null], ["lunch box", 3, null], ["umbrella", 2, null], ["school bag", 5, "backpack"],
];

async function demoSearches(products: { id: string; name: string; category: { name: string } }[], now: number) {
  const matches = (word: string | null) =>
    word ? products.filter((p) => `${p.name} ${p.category.name}`.toLowerCase().includes(word)) : [];
  const rows: { query: string; results: number; corrected: string | null; source: string; visitorId: string; network: string; clickedProductId: string | null; createdAt: Date }[] = [];
  const add = (query: string, word: string | null, ageDays: number) => {
    const found = matches(word);
    const visitor = Math.floor(rand() * 900);
    rows.push({
      query,
      results: found.length,
      corrected: ["bagpack", "botle", "coper bottle"].includes(query) ? query.replace("bagpack", "backpack").replace("botle", "bottle").replace("coper", "copper") : null,
      source: rand() < 0.12 && found.length ? "suggest" : "results",
      visitorId: `${SEARCH_PREFIX}v${visitor}`,
      network: `${SEARCH_PREFIX}n${Math.floor(visitor / 3)}`,
      clickedProductId: found.length && rand() < 0.55 ? pick(found).id : null,
      createdAt: new Date(now - ageDays * DAY - rand() * DAY),
    });
  };
  for (let day = 0; day < 60; day++) {
    for (let n = Math.floor(between(18, 30)); n > 0; n--) {
      const [query, , word] = weighted(SEARCHES.map((x) => [x, x[1]] as [typeof x, number]));
      add(query, word, day);
    }
    // A trend: holiday travel this week.
    if (day < 7) for (let n = Math.floor(between(4, 8)); n > 0; n--) add("weekender bag", "weekender", day);
  }
  await db.searchEvent.createMany({ data: rows });
  return rows.length;
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => db.$disconnect());
