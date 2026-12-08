import Link from "next/link";
import { ArrowRight, Truck, RotateCcw, ShieldCheck } from "lucide-react";
import { db } from "@/lib/db";
import { getCategories } from "@/lib/catalog";
import { ProductCard } from "@/components/ProductCard";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [categories, featured, newest, photos] = await Promise.all([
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
  ]);

  return (
    <div>
      {/* Hero */}
      <section className="mx-auto max-w-7xl px-4 pt-4 md:pt-8">
        <div className="relative overflow-hidden rounded-3xl bg-brand text-cream px-6 py-10 md:px-14 md:py-20">
          <div className="relative z-10 max-w-xl">
            <p className="text-xs uppercase tracking-[.2em] text-accent font-semibold">New season · Everyday carry</p>
            <h1 className="font-display text-4xl md:text-6xl font-semibold leading-[1.05] mt-3">
              Carry less.
              <br />
              Carry better.
            </h1>
            <p className="mt-4 text-cream/80 md:text-lg">
              Backpacks, totes and bottles made for the way you actually move.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/products?category=bags" className="btn-accent h-12 px-6">
                Shop bags <ArrowRight className="size-4" />
              </Link>
              <Link href="/products?category=bottles" className="btn h-12 px-6 border border-cream/30 hover:bg-cream/10">
                Shop bottles
              </Link>
            </div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/placeholder/backpack/f2a93b"
            alt=""
            className="absolute -right-12 -top-6 w-40 opacity-25 md:opacity-90 md:top-auto md:w-[26rem] md:right-10 md:-bottom-10 rounded-3xl rotate-6"
          />
        </div>
      </section>

      {/* Trust strip */}
      <section className="mx-auto max-w-7xl px-4 mt-4">
        <div className="grid grid-cols-3 gap-2 text-[11px] md:text-sm text-muted">
          {[
            { icon: Truck, t: "Free shipping over ₹999" },
            { icon: RotateCcw, t: "7-day easy returns" },
            { icon: ShieldCheck, t: "Secure checkout" },
          ].map(({ icon: Icon, t }) => (
            <div key={t} className="card flex flex-col md:flex-row items-center justify-center gap-1.5 md:gap-2 p-3 text-center">
              <Icon className="size-4 text-brand shrink-0" /> {t}
            </div>
          ))}
        </div>
      </section>

      {/* Categories */}
      <section className="mx-auto max-w-7xl px-4 mt-10">
        <h2 className="font-display text-2xl font-semibold">Shop by category</h2>
        <div className="mt-4 flex md:grid md:grid-cols-6 gap-3 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 snap-x">
          {categories
            .flatMap((c) => c.children)
            .map((c) => (
              <Link key={c.id} href={`/products?category=${c.slug}`} className="snap-start shrink-0 w-28 md:w-auto group">
                <div className="aspect-square rounded-2xl bg-sand overflow-hidden">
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

      <ProductRail title="Bestsellers" href="/products?sort=rating" products={featured} />
      <ProductRail title="New arrivals" href="/products?sort=newest" products={newest} />

      {photos.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 mt-12">
          <div className="flex items-end justify-between">
            <div>
              <h2 className="font-display text-2xl font-semibold">From our community</h2>
              <p className="text-sm text-muted">Real photos from real customers.</p>
            </div>
            <Link href="/community" className="text-sm font-medium text-brand">See all</Link>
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
        <h2 className="font-display text-2xl font-semibold">{title}</h2>
        <Link href={href} className="text-sm font-medium text-brand">View all</Link>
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
