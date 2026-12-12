/* Seed sample catalog, an admin user and a few reviews. Run: npm run db:seed
 * SEED_REVIEWS=false → catalog only: no sample reviewers or reviews (use on the live site,
 * where made-up reviews would look real to visitors). */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const WITH_REVIEWS = process.env.SEED_REVIEWS !== "false";
const img = (kind: string, hex: string) => `/placeholder/${kind}/${hex}`;
const HEX: Record<string, string> = {
  Black: "2b2724", Brown: "7a4a2a", Tan: "c39563", Navy: "1f2f57", Olive: "6b6b3a", Grey: "8b8b8b",
  Red: "b3322b", Green: "2f7a4f", Blue: "2f6fb3", White: "e9e6e1", Pink: "e58fa8", Beige: "d9c6a5", Silver: "b9bcc0", Teal: "2a8c8c",
};

type Seed = {
  name: string; cat: string; kind: string; price: number; mrp: number; stock: number; color: string; alt?: string;
  material: string; capacity?: string; brand?: string; featured?: boolean; desc: string;
};

const products: Seed[] = [
  { name: "Daypack 22 — Everyday Laptop Backpack", cat: "backpacks", kind: "backpack", price: 2499, mrp: 3499, stock: 40, color: "Black", alt: "Grey", material: "Recycled Polyester", capacity: "22L", featured: true, desc: "A clean, structured backpack with a padded 15.6\" laptop sleeve, quick-access front pocket and water-resistant base. Built for the commute, comfortable all day." },
  { name: "Daypack 22 — Olive Edition", cat: "backpacks", kind: "backpack", price: 2499, mrp: 3499, stock: 18, color: "Olive", material: "Recycled Polyester", capacity: "22L", desc: "Our bestselling daypack in a muted olive. Padded laptop sleeve, hidden passport pocket and luggage pass-through." },
  { name: "Trailhead 30 Hiking Backpack", cat: "backpacks", kind: "backpack", price: 3999, mrp: 5499, stock: 12, color: "Navy", alt: "Red", material: "Ripstop Nylon", capacity: "30L", featured: true, desc: "Ventilated back panel, hip belt, rain cover and hydration sleeve. Ready for weekend treks and monsoon commutes alike." },
  { name: "Mini Pack 12", cat: "backpacks", kind: "backpack", price: 1299, mrp: 1799, stock: 4, color: "Pink", material: "Canvas", capacity: "12L", desc: "A compact backpack for light days. Fits a tablet, water bottle and the essentials." },
  { name: "Canvas Market Tote", cat: "totes", kind: "tote", price: 699, mrp: 999, stock: 60, color: "Beige", alt: "Black", material: "Canvas", capacity: "15L", featured: true, desc: "Heavy 12oz cotton canvas tote with reinforced handles and an inside zip pocket. Carries groceries, books and everything in between." },
  { name: "Leather Work Tote", cat: "totes", kind: "tote", price: 4499, mrp: 5999, stock: 8, color: "Tan", alt: "Brown", material: "Leather", capacity: "18L", desc: "Full-grain vegetable-tanned leather that ages beautifully. Fits a 14\" laptop, with a magnetic closure and two interior pockets." },
  { name: "Jute Beach Tote", cat: "totes", kind: "tote", price: 549, mrp: 799, stock: 0, color: "Beige", material: "Jute", capacity: "20L", desc: "Breathable, sturdy and eco-friendly jute tote with cotton handles." },
  { name: "Crossbody Sling", cat: "slings", kind: "sling", price: 999, mrp: 1499, stock: 35, color: "Black", alt: "Teal", material: "Nylon", capacity: "3L", featured: true, desc: "Hands-free carry for phone, wallet and keys. Adjustable strap, wear it across the body or around the waist." },
  { name: "Leather Mini Sling", cat: "slings", kind: "sling", price: 1899, mrp: 2499, stock: 14, color: "Brown", material: "Leather", capacity: "2L", desc: "A small leather crossbody with a detachable strap and card slots." },
  { name: "Slim Laptop Sleeve 14\"", cat: "laptop-bags", kind: "laptop", price: 1199, mrp: 1599, stock: 25, color: "Grey", alt: "Navy", material: "Felt", capacity: "14 inch", desc: "Snug-fit felt sleeve with a front pocket for chargers. Slides easily into any bag." },
  { name: "Executive Laptop Messenger", cat: "laptop-bags", kind: "laptop", price: 3299, mrp: 4299, stock: 9, color: "Black", material: "Leather", capacity: "16 inch", desc: "Professional messenger with organiser panel, padded 16\" compartment and trolley strap." },
  { name: "Weekender Duffel 40", cat: "duffels", kind: "duffel", price: 2999, mrp: 3999, stock: 15, color: "Navy", alt: "Olive", material: "Canvas", capacity: "40L", featured: true, desc: "Waxed-canvas duffel with a separate shoe compartment and detachable shoulder strap. Fits cabin luggage limits." },
  { name: "Gym Duffel 30", cat: "duffels", kind: "duffel", price: 1599, mrp: 2199, stock: 22, color: "Black", material: "Polyester", capacity: "30L", desc: "Wet pocket, ventilated shoe section and easy-wipe lining." },
  { name: "Insulated Steel Bottle 750ml", cat: "steel-bottles", kind: "bottle", price: 899, mrp: 1299, stock: 80, color: "Teal", alt: "Black", material: "Stainless Steel", capacity: "750ml", brand: "Hydro Studio", featured: true, desc: "Double-wall vacuum insulation keeps drinks cold for 24 hours and hot for 12. Leak-proof lid, BPA-free, fits most car cup holders." },
  { name: "Insulated Steel Bottle 1L", cat: "steel-bottles", kind: "bottle", price: 1099, mrp: 1499, stock: 45, color: "Navy", alt: "White", material: "Stainless Steel", capacity: "1L", brand: "Hydro Studio", desc: "The 1-litre version of our bestselling bottle. Powder-coated, sweat-free grip." },
  { name: "Classic Steel Bottle 500ml", cat: "steel-bottles", kind: "bottle", price: 499, mrp: 699, stock: 3, color: "Silver", material: "Stainless Steel", capacity: "500ml", desc: "Single-wall food-grade steel bottle. Lightweight and tough, perfect for school and office." },
  { name: "Copper Bottle 1L", cat: "copper-bottles", kind: "flask", price: 1299, mrp: 1899, stock: 20, color: "Brown", material: "Copper", capacity: "1L", brand: "Tamra", featured: true, desc: "Pure copper bottle with a lacquer-free interior. Traditional benefits, modern leak-proof cap." },
  { name: "Hammered Copper Bottle 900ml", cat: "copper-bottles", kind: "flask", price: 1499, mrp: 2199, stock: 11, color: "Brown", material: "Copper", capacity: "900ml", brand: "Tamra", desc: "Hand-hammered finish, each piece unique. Comes with a cotton carry pouch." },
  { name: "Kids Sipper 400ml", cat: "sippers", kind: "sipper", price: 399, mrp: 599, stock: 50, color: "Pink", alt: "Blue", material: "Tritan", capacity: "400ml", brand: "Hydro Studio", desc: "Spill-proof flip straw, easy-grip handle, dishwasher safe and BPA-free." },
  { name: "Sports Sipper 1L", cat: "sippers", kind: "sipper", price: 599, mrp: 799, stock: 30, color: "Green", alt: "Black", material: "Tritan", capacity: "1L", desc: "Time-marked sipper to keep you hydrated through the day. One-hand flip lid." },
  { name: "Glass Bottle with Sleeve 600ml", cat: "sippers", kind: "bottle", price: 649, mrp: 899, stock: 17, color: "Green", material: "Glass", capacity: "600ml", desc: "Borosilicate glass with a protective silicone sleeve. No taste transfer." },
];

const reviewers = [
  { phone: "+919000000001", name: "Ananya" },
  { phone: "+919000000002", name: "Rahul" },
  { phone: "+919000000003", name: "Priya" },
  { phone: "+919000000004", name: "Karthik" },
];

const sampleReviews = [
  { rating: 5, title: "Exactly what I needed", body: "Excellent quality and finish. Use it every day for office and it still looks new. Worth every rupee." },
  { rating: 4, title: "Great value", body: "Solid build and looks premium. Only wish it came in more colours. Delivery was quick too." },
  { rating: 5, title: "Love it!", body: "Got so many compliments on this. Packaging was lovely and it arrived in two days." },
  { rating: 3, title: "Good, but a bit small", body: "Quality is good but it is slightly smaller than I expected from the photos. Check the capacity before ordering." },
];

async function main() {
  console.log("Seeding…");
  await db.$transaction([
    db.reviewPhoto.deleteMany(), db.review.deleteMany(), db.cartItem.deleteMany(), db.orderItem.deleteMany(),
    // Tax documents first (they point at orders and refunds); credit notes before the invoices they reduce.
    db.invoice.deleteMany({ where: { kind: "credit_note" } }), db.invoice.deleteMany(), db.invoiceCounter.deleteMany(),
    db.refund.deleteMany(), db.payment.deleteMany(), db.paymentEvent.deleteMany(),
    db.order.deleteMany(), db.productImage.deleteMany(), db.product.deleteMany(), db.category.deleteMany(),
  ]);

  const tree = [
    { name: "Bags", slug: "bags", kids: [["Backpacks", "backpacks", "backpack", "8a3b12"], ["Totes", "totes", "tote", "c39563"], ["Slings", "slings", "sling", "2a8c8c"], ["Laptop Bags", "laptop-bags", "laptop", "1f2f57"], ["Duffels", "duffels", "duffel", "6b6b3a"]] },
    { name: "Bottles", slug: "bottles", kids: [["Steel Bottles", "steel-bottles", "bottle", "2f6fb3"], ["Copper Bottles", "copper-bottles", "flask", "b0683a"], ["Sippers", "sippers", "sipper", "e58fa8"]] },
  ];
  const catId: Record<string, string> = {};
  for (const [i, t] of tree.entries()) {
    const parent = await db.category.create({ data: { name: t.name, slug: t.slug, sortOrder: i } });
    for (const [j, [name, slug, kind, hex]] of t.kids.entries()) {
      const c = await db.category.create({ data: { name, slug, parentId: parent.id, sortOrder: j, image: img(kind, hex) } });
      catId[slug] = c.id;
    }
  }

  const users = WITH_REVIEWS
    ? await Promise.all(reviewers.map((r) => db.user.upsert({ where: { phone: r.phone }, create: r, update: { name: r.name } })))
    : [];

  // GST details (D-082) so sample orders can be shipped and invoiced. SAMPLE values: the owner's accountant gives the real ones.
  const GST: Record<string, { hsnCode: string; gstRate: number }> = {
    backpacks: { hsnCode: "4202", gstRate: 18 }, totes: { hsnCode: "4202", gstRate: 18 }, slings: { hsnCode: "4202", gstRate: 18 },
    "laptop-bags": { hsnCode: "4202", gstRate: 18 }, duffels: { hsnCode: "4202", gstRate: 18 },
    "steel-bottles": { hsnCode: "7323", gstRate: 5 }, "copper-bottles": { hsnCode: "7418", gstRate: 5 }, sippers: { hsnCode: "3924", gstRate: 5 },
  };

  const now = Date.now();
  for (const [i, p] of products.entries()) {
    const slug = p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const images = [img(p.kind, HEX[p.color]), ...(p.alt ? [img(p.kind, HEX[p.alt])] : []), img(p.kind, "d4c4ae")];
    const product = await db.product.create({
      data: {
        name: p.name, slug, description: p.desc, brand: p.brand ?? "The Bag Studio", categoryId: catId[p.cat],
        price: p.price * 100, mrp: p.mrp * 100, stock: p.stock, color: p.color, material: p.material, capacity: p.capacity,
        featured: !!p.featured, createdAt: new Date(now - i * 86_400_000), ...GST[p.cat],
        images: { create: images.map((url, k) => ({ url, sortOrder: k })) },
      },
    });
    // A few reviews on most products, varied ratings.
    const n = !WITH_REVIEWS || i % 5 === 4 ? 0 : (i % 4) + 1;
    for (let k = 0; k < n; k++) {
      const r = sampleReviews[(i + k) % sampleReviews.length];
      await db.review.create({
        data: {
          productId: product.id, userId: users[k].id, rating: r.rating, title: r.title, body: r.body, verified: k % 2 === 0,
          createdAt: new Date(now - (i + k) * 3_600_000 * 7),
          photos: k === 0 && i % 2 === 0 ? { create: [{ url: img(p.kind, HEX[p.alt ?? p.color]) }] } : undefined,
        },
      });
    }
    const agg = await db.review.aggregate({ where: { productId: product.id }, _avg: { rating: true }, _count: { _all: true } });
    await db.product.update({
      where: { id: product.id },
      data: { ratingAvg: Math.round((agg._avg.rating ?? 0) * 10) / 10, ratingCount: agg._count._all },
    });
  }

  const admins = (process.env.ADMIN_PHONES ?? "9999999999").split(",").map((p) => p.trim().replace(/\D/g, "").slice(-10));
  // Only the first owner (D-060): admins are managed from the admin panel after that, so roles are never changed here.
  if (!(await db.user.count({ where: { role: "OWNER" } }))) {
    const phone = `+91${admins[0]}`;
    await db.user.upsert({ where: { phone }, create: { phone, name: "Admin", role: "OWNER" }, update: { role: "OWNER" } });
  }
  console.log(`Seeded ${products.length} products${WITH_REVIEWS ? " with sample reviews" : " (no reviews)"}. Admin login: ${admins.map((a) => "+91 " + a).join(", ")}`);
}

main().finally(() => db.$disconnect());
