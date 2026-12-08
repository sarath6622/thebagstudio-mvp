import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, Truck, RotateCcw, ChevronRight } from "lucide-react";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { Gallery } from "@/components/Gallery";
import { AddToCart } from "@/components/AddToCart";
import { Price } from "@/components/Price";
import { Stars } from "@/components/Stars";
import { ReviewForm } from "@/components/ReviewForm";
import { ProductCard } from "@/components/ProductCard";
import { PhotoLightbox } from "@/components/PhotoLightbox";
import { FREE_SHIPPING_ABOVE, formatINR } from "@/lib/money";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ stars?: string; photos?: string }> };

async function load(slug: string) {
  return db.product.findUnique({
    where: { slug },
    include: { images: { orderBy: { sortOrder: "asc" } }, category: { include: { parent: true } } },
  });
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).slug);
  return p ? { title: p.name, description: p.description.slice(0, 150) } : {};
}

export default async function ProductPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const { stars, photos: photosOnly } = await searchParams;
  const product = await load(slug);
  if (!product || !product.active) notFound();
  const user = await getUser();
  const starFilter = Number(stars) || undefined;

  const [reviews, histogram, allPhotos, myReview, related] = await Promise.all([
    db.review.findMany({
      where: {
        productId: product.id,
        hidden: false,
        ...(starFilter ? { rating: starFilter } : {}),
        ...(photosOnly ? { photos: { some: {} } } : {}),
      },
      include: { user: true, photos: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    db.review.groupBy({ by: ["rating"], where: { productId: product.id, hidden: false }, _count: { _all: true } }),
    db.reviewPhoto.findMany({
      where: { review: { productId: product.id, hidden: false } },
      include: { review: { include: { user: true } } },
      take: 30,
    }),
    user ? db.review.findUnique({ where: { productId_userId: { productId: product.id, userId: user.id } } }) : null,
    db.product.findMany({
      where: { categoryId: product.categoryId, active: true, NOT: { id: product.id } },
      include: { images: { orderBy: { sortOrder: "asc" }, take: 1 } },
      take: 4,
    }),
  ]);

  const counts = Object.fromEntries(histogram.map((h) => [h.rating, h._count._all])) as Record<number, number>;
  const totalReviews = product.ratingCount;
  const specs = [
    ["Brand", product.brand],
    ["Colour", product.color],
    ["Material", product.material],
    ["Capacity", product.capacity],
    ["Category", product.category.name],
  ].filter(([, v]) => v) as [string, string][];

  return (
    <div className="mx-auto max-w-7xl md:px-4 md:py-6 pb-20 md:pb-6">
      <nav className="hidden md:flex items-center gap-1 text-xs text-muted mb-4">
        <Link href="/products" className="hover:text-ink">Shop</Link>
        {product.category.parent && (
          <>
            <ChevronRight className="size-3" />
            <Link href={`/products?category=${product.category.parent.slug}`} className="hover:text-ink">{product.category.parent.name}</Link>
          </>
        )}
        <ChevronRight className="size-3" />
        <Link href={`/products?category=${product.category.slug}`} className="hover:text-ink">{product.category.name}</Link>
      </nav>

      <div className="md:grid md:grid-cols-2 md:gap-10">
        <Gallery images={product.images.map((i) => i.url)} alt={product.name} />

        <div className="px-4 md:px-0 pt-4 md:pt-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand">{product.brand}</p>
          <h1 className="font-display text-2xl md:text-4xl font-semibold leading-tight mt-1">{product.name}</h1>
          {totalReviews > 0 && (
            <a href="#reviews" className="mt-2 inline-flex items-center gap-2 text-sm">
              <span className="font-semibold">{product.ratingAvg.toFixed(1)}</span>
              <Stars value={product.ratingAvg} />
              <span className="text-brand">{totalReviews} ratings</span>
            </a>
          )}
          <div className="mt-4">
            <Price price={product.price} mrp={product.mrp} large />
            <p className="text-xs text-muted mt-1">Inclusive of all taxes</p>
          </div>

          <p className={`mt-4 text-sm font-semibold ${product.stock > 0 ? "text-success" : "text-red-700"}`}>
            {product.stock === 0 ? "Currently unavailable" : product.stock <= 5 ? `Hurry — only ${product.stock} left in stock` : "In stock"}
          </p>

          <AddToCart productId={product.id} stock={product.stock} price={product.price} />

          <div className="mt-6 grid grid-cols-2 gap-3 text-xs">
            <div className="card p-3 flex items-center gap-2">
              <Truck className="size-4 text-brand shrink-0" /> Free delivery above {formatINR(FREE_SHIPPING_ABOVE)}
            </div>
            <div className="card p-3 flex items-center gap-2">
              <RotateCcw className="size-4 text-brand shrink-0" /> 7-day easy returns
            </div>
          </div>

          <section className="mt-8">
            <h2 className="font-semibold">About this item</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink/85 whitespace-pre-line">{product.description}</p>
          </section>
          {specs.length > 0 && (
            <dl className="mt-6 card divide-y divide-line text-sm">
              {specs.map(([k, v]) => (
                <div key={k} className="flex px-4 py-2.5">
                  <dt className="w-28 text-muted">{k}</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>

      {/* Reviews */}
      <section id="reviews" className="px-4 md:px-0 mt-12 scroll-mt-20 md:grid md:grid-cols-[18rem_1fr] md:gap-12">
        <div>
          <h2 className="font-display text-2xl font-semibold">Customer reviews</h2>
          <div className="mt-3 flex items-center gap-2">
            <Stars value={product.ratingAvg} size={18} />
            <span className="font-semibold">{totalReviews ? `${product.ratingAvg.toFixed(1)} out of 5` : "No reviews yet"}</span>
          </div>
          <p className="text-sm text-muted mt-1">{totalReviews} global ratings</p>
          <div className="mt-4 space-y-1.5">
            {[5, 4, 3, 2, 1].map((s) => {
              const pct = totalReviews ? Math.round(((counts[s] ?? 0) / totalReviews) * 100) : 0;
              const active = starFilter === s;
              return (
                <Link
                  key={s}
                  scroll={false}
                  href={active ? `/products/${slug}#reviews` : `/products/${slug}?stars=${s}#reviews`}
                  className={`flex items-center gap-3 text-sm hover:text-brand ${active ? "text-brand font-semibold" : ""}`}
                >
                  <span className="w-10 shrink-0">{s} star</span>
                  <span className="flex-1 h-4 rounded bg-sand overflow-hidden border border-line">
                    <span className="block h-full bg-accent" style={{ width: `${pct}%` }} />
                  </span>
                  <span className="w-9 text-right text-muted">{pct}%</span>
                </Link>
              );
            })}
          </div>

          <div className="mt-8 border-t border-line pt-6">
            <h3 className="font-semibold">{myReview ? "Update your review" : "Review this product"}</h3>
            <p className="text-sm text-muted mt-1">Share your thoughts and photos with other customers.</p>
            <ReviewForm productId={product.id} loggedIn={!!user} existing={myReview} slug={slug} />
          </div>
        </div>

        <div className="mt-10 md:mt-0">
          {allPhotos.length > 0 && (
            <div className="mb-8">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Customer photos ({allPhotos.length})</h3>
                <Link scroll={false} href={photosOnly ? `/products/${slug}#reviews` : `/products/${slug}?photos=1#reviews`} className="text-sm text-brand">
                  {photosOnly ? "Show all reviews" : "Reviews with photos"}
                </Link>
              </div>
              <PhotoLightbox
                photos={allPhotos.map((p) => ({ url: p.url, caption: `${p.review.user.name ?? "Customer"} · ${p.review.rating}★` }))}
                className="mt-3 flex gap-2 overflow-x-auto no-scrollbar"
                thumbClass="size-24 shrink-0"
              />
            </div>
          )}

          {(starFilter || photosOnly) && (
            <p className="text-sm mb-4">
              Showing {starFilter ? `${starFilter}-star` : ""} {photosOnly ? "reviews with photos" : "reviews"}.{" "}
              <Link scroll={false} href={`/products/${slug}#reviews`} className="text-brand">Clear filter</Link>
            </p>
          )}

          {reviews.length === 0 ? (
            <p className="text-sm text-muted">{totalReviews ? "No reviews match this filter." : "Be the first to review this product."}</p>
          ) : (
            <ul className="space-y-6">
              {reviews.map((r) => (
                <li key={r.id} className="border-b border-line pb-6 last:border-0">
                  <div className="flex items-center gap-2">
                    <span className="grid place-items-center size-8 rounded-full bg-sand text-sm font-semibold">
                      {(r.user.name ?? "C")[0].toUpperCase()}
                    </span>
                    <span className="text-sm font-medium">{r.user.name ?? "Customer"}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <Stars value={r.rating} />
                    {r.title && <span className="font-semibold text-sm">{r.title}</span>}
                  </div>
                  <p className="text-xs text-muted mt-1">
                    Reviewed on {r.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
                    {r.verified && (
                      <span className="ml-2 inline-flex items-center gap-1 text-brand font-semibold">
                        <BadgeCheck className="size-3.5" /> Verified Purchase
                      </span>
                    )}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed whitespace-pre-line">{r.body}</p>
                  {r.photos.length > 0 && (
                    <PhotoLightbox
                      photos={r.photos.map((p) => ({ url: p.url, caption: r.user.name ?? "Customer" }))}
                      className="mt-3 flex gap-2 flex-wrap"
                      thumbClass="size-20"
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {related.length > 0 && (
        <section className="px-4 md:px-0 mt-14">
          <h2 className="font-display text-2xl font-semibold">You may also like</h2>
          <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-4">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
