import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { db } from "@/lib/db";
import { getCategories } from "@/lib/catalog";
import { getSales } from "@/lib/search-popularity";
import { ProductCard } from "@/components/ProductCard";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [categories, featured, newest, photos, sales] = await Promise.all([
    getCategories(),
    db.product.findMany({
      where: { active: true, featured: true },
      include: { images: { orderBy: { sortOrder: "asc" }, take: 1 } },
      take: 8,
    }),
    db.product.findMany({
      where: { active: true },
      include: { images: { orderBy: { sortOrder: "asc" }, take: 1 } },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    db.reviewPhoto.findMany({
      where: { review: { hidden: false } },
      include: { review: { include: { product: true, user: true } } },
      orderBy: { review: { createdAt: "desc" } },
      take: 8,
    }),
    getSales(),
  ]);

  // Bestsellers = most units sold in paid orders (D-070); topped up with featured products while the shop
  // has too few sales to fill the row.
  const topIds = [...sales].sort((a, b) => b[1] - a[1]).map(([id]) => id).slice(0, 16);
  const sold = topIds.length
    ? await db.product.findMany({ where: { id: { in: topIds }, active: true }, include: { images: { orderBy: { sortOrder: "asc" }, take: 1 } } })
    : [];
  // Same order as the "Bestselling" sort: units, then featured, then reviews.
  const ranked = [...sold]
    .sort((a, b) => (sales.get(b.id) ?? 0) - (sales.get(a.id) ?? 0) || Number(b.featured) - Number(a.featured) || b.ratingCount - a.ratingCount || a.id.localeCompare(b.id))
    .slice(0, 8);
  const bestsellers = ranked.length >= 4 ? ranked : [...ranked, ...featured.filter((p) => !ranked.some((r) => r.id === p.id))].slice(0, 8);

  return (
    <div>
      {/* Hero: charcoal + logo yellow (D-042); the photo's navy wall was recoloured to charcoal */}
      <section className="mx-auto max-w-7xl md:px-4 md:pt-6">
        <div className="relative overflow-hidden md:rounded-3xl bg-gradient-to-br from-navy-soft via-navy to-navy-deep text-white min-h-[22rem] md:min-h-[26rem] flex items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/hero-bags.webp"
            alt="Backpacks, trolley and handbags from The Bag Studio"
            width={880}
            height={900}
            fetchPriority="high"
            className="absolute right-[-3.5rem] bottom-0 h-[88%] md:h-full md:right-10 w-auto object-contain hero-fade"
          />
          <div className="relative z-10 px-5 py-9 md:px-14 max-w-[15rem] sm:max-w-sm md:max-w-xl">
            <p className="text-[11px] md:text-xs uppercase tracking-[.18em] text-gold-light font-semibold">Kerala&apos;s leading bag retailer</p>
            <h1 className="font-display text-[2rem] md:text-6xl font-bold leading-[1.08] mt-3">
              Bags for every <span className="text-gold-light">journey.</span>
            </h1>
            <p className="mt-3 text-white/75 text-sm md:text-lg">
              Backpacks, luggage, handbags and bottles, delivered to your door.
            </p>
            <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
              <Link href="/products?category=bags" className="btn-accent h-12 px-6">
                Shop bags <ArrowRight className="size-4" />
              </Link>
              <Link href="/products?category=bottles" className="btn h-12 px-6 border border-white/30 text-white hover:bg-white/10">
                Shop bottles
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 mt-10">
        <h2 className="font-display text-2xl font-bold">Shop by category</h2>
        <div className="mt-4 flex md:grid md:grid-cols-6 gap-3 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 snap-x">
          {categories
            .flatMap((c) => c.children)
            .map((c) => (
              <Link key={c.id} href={`/products?category=${c.slug}`} className="snap-start shrink-0 w-24 md:w-auto group">
                <div className="aspect-square rounded-2xl bg-white border border-line overflow-hidden group-hover:border-navy transition">
                  {c.image && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.image} alt="" className="size-full object-cover group-hover:scale-105 transition" />
                  )}
                </div>
                <p className="mt-2 text-sm font-medium text-center">{c.name}</p>
              </Link>
            ))}
        </div>
      </section>

      <ProductRail title="Bestsellers" href="/products?sort=bestselling" products={bestsellers} />
      <ProductRail title="New arrivals" href="/products?sort=newest" products={newest} />

      {photos.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 mt-12">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="font-display text-2xl font-bold">From our community</h2>
              <p className="text-sm text-muted">Real photos from real customers.</p>
            </div>
            <Link href="/community" className="text-sm font-semibold text-gold-ink">See all</Link>
          </div>
          <div className="mt-4 grid grid-cols-4 md:grid-cols-8 gap-2">
            {photos.map((p) => (
              <Link key={p.id} href={`/products/${p.review.product.slug}`} className="aspect-square rounded-xl overflow-hidden bg-sand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={p.url} alt={`Photo by ${p.review.user.name ?? "a customer"}`} className="size-full object-cover" />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function ProductRail({ title, href, products }: { title: string; href: string; products: Parameters<typeof ProductCard>[0]["product"][] }) {
  if (!products.length) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 mt-12">
      <div className="flex items-end justify-between">
        <h2 className="font-display text-2xl font-bold">{title}</h2>
        <Link href={href} className="text-sm font-semibold text-gold-ink">View all →</Link>
      </div>
      <div className="mt-4 flex md:grid md:grid-cols-4 gap-4 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 snap-x">
        {products.map((p) => (
          <div key={p.id} className="snap-start shrink-0 w-[44%] sm:w-[30%] md:w-auto">
            <ProductCard product={p} />
          </div>
        ))}
      </div>
    </section>
  );
}
