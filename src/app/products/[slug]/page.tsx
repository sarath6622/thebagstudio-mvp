import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BadgeCheck, Banknote, Camera, ChevronRight, RotateCcw, Truck } from "lucide-react";
import { db } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { Gallery } from "@/components/Gallery";
import { AddToCart } from "@/components/AddToCart";
import { Price } from "@/components/Price";
import { Stars } from "@/components/Stars";
import { ReviewForm } from "@/components/ReviewForm";
import { hasBought } from "@/lib/catalog";
import { ProductCard } from "@/components/ProductCard";
import { PhotoLightbox } from "@/components/PhotoLightbox";
import { FREE_SHIPPING_ABOVE, formatINR } from "@/lib/money";
import { cn } from "@/lib/utils";

const REVIEWS_SHOWN = 6;

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ stars?: string; photos?: string; all?: string }> };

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
  const { stars, photos: photosOnly, all } = await searchParams;
  const product = await load(slug);
  if (!product || !product.active) notFound();
  const user = await getUser();
  const starFilter = Number(stars) || undefined;

  const [reviews, histogram, allPhotos, myReview, related, bought] = await Promise.all([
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
    user ? hasBought(user.id, product.id) : false,
  ]);

  // Fill "You may also like" to a full row: same category first, then the rest of the shop's best-rated.
  if (related.length < 4) {
    const more = await db.product.findMany({
      where: { active: true, id: { notIn: [product.id, ...related.map((r) => r.id)] }, ...(product.category.parentId ? { category: { parentId: product.category.parentId } } : {}) },
      include: { images: { orderBy: { sortOrder: "asc" }, take: 1 } },
      orderBy: { ratingCount: "desc" },
      take: 4 - related.length,
    });
    related.push(...more);
  }

  const counts = Object.fromEntries(histogram.map((h) => [h.rating, h._count._all])) as Record<number, number>;
  const totalReviews = product.ratingCount;
  const specs = [
    ["Brand", product.brand],
    ["Colour", product.color],
    ["Material", product.material],
    ["Capacity", product.capacity],
  ].filter(([, v]) => v) as [string, string][];

  const shown = all ? reviews : reviews.slice(0, REVIEWS_SHOWN);
  const filtered = !!(starFilter || photosOnly);
  const href = (q: Record<string, string | undefined>) => {
    const sp = new URLSearchParams(Object.entries(q).filter(([, v]) => v) as [string, string][]);
    return `/products/${slug}${sp.size ? `?${sp}` : ""}#reviews`;
  };
  const save = product.mrp > product.price ? product.mrp - product.price : 0;

  return (
    <div className="mx-auto max-w-7xl md:px-6 md:py-6 pb-24 md:pb-10">
      <nav className="hidden md:flex items-center gap-1 text-xs text-muted mb-5">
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

      <div className="md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] md:gap-8 lg:gap-12">
        <Gallery images={product.images.map((i) => i.url)} alt={product.name} />

        <div className="px-4 md:px-0 pt-4 md:pt-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-gold-ink">{product.brand}</p>
          <h1 className="font-display text-2xl md:text-[2rem] font-bold leading-tight mt-1">{product.name}</h1>
          {totalReviews > 0 && (
            <a href="#reviews" className="mt-2 inline-flex items-center gap-2 text-sm">
              <Stars value={product.ratingAvg} />
              <span className="font-semibold">{product.ratingAvg.toFixed(1)}</span>
              <span className="text-muted underline-offset-2 hover:underline">{totalReviews} {totalReviews === 1 ? "review" : "reviews"}</span>
            </a>
          )}

          <div className="mt-4 pt-4 border-t border-line">
            <Price price={product.price} mrp={product.mrp} large />
            <p className="text-xs text-muted mt-1">
              {save > 0 && <span className="text-success font-medium">You save {formatINR(save)} · </span>}Inclusive of all taxes
            </p>
          </div>

          <p className={cn("mt-4 inline-flex items-center gap-2 text-sm font-semibold", product.stock > 0 ? (product.stock <= 5 ? "text-red-700" : "text-success") : "text-red-700")}>
            <span className={cn("size-2 rounded-full", product.stock > 5 ? "bg-success" : "bg-red-600")} />
            {product.stock === 0 ? "Currently unavailable" : product.stock <= 5 ? `Hurry, only ${product.stock} left in stock` : "In stock, ready to ship"}
          </p>

          <AddToCart productId={product.id} stock={product.stock} price={product.price} />

          <ul className="mt-5 grid grid-cols-3 rounded-2xl border border-line bg-white divide-x divide-line text-center text-[11px] md:text-xs leading-snug">
            <li className="flex flex-col items-center gap-1.5 px-2 py-3"><Truck className="size-5 text-navy" /> Free delivery above {formatINR(FREE_SHIPPING_ABOVE)}</li>
            <li className="flex flex-col items-center gap-1.5 px-2 py-3"><RotateCcw className="size-5 text-navy" /> 7-day easy returns</li>
            <li className="flex flex-col items-center gap-1.5 px-2 py-3"><Banknote className="size-5 text-navy" /> Cash on delivery available</li>
          </ul>

          <section className="mt-7">
            <h2 className="font-semibold">About this item</h2>
            <p className="mt-2 text-[15px] leading-relaxed text-ink/85 whitespace-pre-line">{product.description}</p>
          </section>
          {specs.length > 0 && (
            <dl className="mt-5 grid grid-cols-2 gap-2 text-sm [&>*:last-child:nth-child(odd)]:col-span-2">
              {specs.map(([k, v]) => (
                <div key={k} className="rounded-xl bg-white border border-line px-3.5 py-2.5">
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="font-medium mt-0.5">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </div>

      {/* Reviews */}
      <section id="reviews" className="px-4 md:px-0 mt-12 md:mt-16 scroll-mt-24">
        <h2 className="font-display text-2xl font-bold">Customer reviews</h2>
        {/* Phones: summary, reviews, then "write a review". Desktop: summary and form on the left, reviews on the right. */}
        <div className="mt-5 grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-10 lg:gap-y-4 items-start">
            <div className="card p-5 lg:col-start-1 lg:row-start-1">
              <div className="flex items-center gap-4">
                <p className="font-display text-5xl font-bold leading-none tabular-nums">{totalReviews ? product.ratingAvg.toFixed(1) : "–"}</p>
                <div>
                  <Stars value={product.ratingAvg} size={18} />
                  <p className="text-sm text-muted mt-1">{totalReviews ? `Based on ${totalReviews} ${totalReviews === 1 ? "review" : "reviews"}` : "No reviews yet"}</p>
                </div>
              </div>
              <div className="mt-5 space-y-1.5">
                {[5, 4, 3, 2, 1].map((n) => {
                  const c = counts[n] ?? 0;
                  const pct = totalReviews ? Math.round((c / totalReviews) * 100) : 0;
                  const active = starFilter === n;
                  return (
                    <Link
                      key={n}
                      scroll={false}
                      href={href({ stars: active ? undefined : String(n), photos: photosOnly })}
                      className={cn("flex items-center gap-3 text-sm rounded-md -mx-1.5 px-1.5 py-0.5 hover:bg-cream", active && "bg-cream font-semibold")}
                      aria-label={`${n} star: ${c} reviews`}
                    >
                      <span className="w-8 shrink-0 tabular-nums">{n} ★</span>
                      <span className="flex-1 h-2 rounded-full bg-sand overflow-hidden">
                        <span className="block h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                      </span>
                      <span className="w-7 text-right text-muted tabular-nums">{c}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
            <div className="card p-5 lg:col-start-1 lg:row-start-2 order-last lg:order-none">
              <h3 className="font-semibold">{myReview ? "Update your review" : "Review this product"}</h3>
              <p className="text-sm text-muted mt-1">Share your thoughts and photos with other customers.</p>
              <ReviewForm productId={product.id} loggedIn={!!user} canReview={bought} existing={myReview} slug={slug} />
            </div>

          <div className="min-w-0 lg:col-start-2 lg:row-start-1 lg:row-span-2">
            {allPhotos.length > 0 && (
              <div className="mb-6">
                <h3 className="flex items-center gap-2 text-sm font-semibold"><Camera className="size-4" /> Customer photos</h3>
                <PhotoLightbox
                  photos={allPhotos.map((p) => ({ url: p.url, caption: `${p.review.user.name ?? "Customer"} · ${p.review.rating}★` }))}
                  className="mt-3 flex gap-2 overflow-x-auto no-scrollbar"
                  thumbClass="size-24 shrink-0"
                />
              </div>
            )}

            {/* Filter chips (URL-driven) */}
            {totalReviews > 0 && (
              <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 mb-4">
                <Link scroll={false} href={href({})} className={cn("chip", !filtered && "bg-navy text-white border-navy")}>All ({totalReviews})</Link>
                {[5, 4, 3, 2, 1].filter((n) => counts[n]).map((n) => (
                  <Link key={n} scroll={false} href={href({ stars: starFilter === n ? undefined : String(n), photos: photosOnly })} className={cn("chip", starFilter === n && "bg-navy text-white border-navy")}>
                    {n} ★ ({counts[n]})
                  </Link>
                ))}
                {allPhotos.length > 0 && (
                  <Link scroll={false} href={href({ stars: starFilter ? String(starFilter) : undefined, photos: photosOnly ? undefined : "1" })} className={cn("chip", photosOnly && "bg-navy text-white border-navy")}>
                    <Camera className="size-3.5" /> With photos
                  </Link>
                )}
              </div>
            )}

            {reviews.length === 0 ? (
              <div className="card p-8 text-center text-sm text-muted">
                {totalReviews ? <>No reviews match this filter. <Link scroll={false} href={href({})} className="text-brand font-medium">Show all</Link></> : "Be the first to review this product."}
              </div>
            ) : (
              <>
                <ul className="grid gap-3 xl:grid-cols-2">
                  {shown.map((r) => (
                    <li key={r.id} className="card p-4 md:p-5 flex flex-col">
                      <div className="flex items-center justify-between gap-2">
                        <Stars value={r.rating} />
                        <span className="text-xs text-muted">{r.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" })}</span>
                      </div>
                      {r.title && <p className="mt-2 font-semibold">{r.title}</p>}
                      <p className="mt-1 text-sm leading-relaxed text-ink/85 whitespace-pre-line">{r.body}</p>
                      {r.photos.length > 0 && (
                        <PhotoLightbox
                          photos={r.photos.map((p) => ({ url: p.url, caption: r.user.name ?? "Customer" }))}
                          className="mt-3 flex gap-2 flex-wrap"
                          thumbClass="size-16"
                        />
                      )}
                      <div className="mt-auto pt-3 flex items-center gap-2 text-xs">
                        <span className="grid place-items-center size-6 rounded-full bg-navy text-gold-light text-[11px] font-semibold">
                          {(r.user.name ?? "C")[0].toUpperCase()}
                        </span>
                        <span className="font-medium">{r.user.name ?? "Customer"}</span>
                        {r.verified && (
                          <span className="inline-flex items-center gap-1 text-success font-medium">
                            <BadgeCheck className="size-3.5" /> Verified purchase
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
                {reviews.length > shown.length && (
                  <Link scroll={false} href={href({ stars: starFilter ? String(starFilter) : undefined, photos: photosOnly, all: "1" } as Record<string, string | undefined>)} className="btn-outline w-full mt-4">
                    Show all {reviews.length} reviews
                  </Link>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      {related.length > 0 && (
        <section className="px-4 md:px-0 mt-14">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-2xl font-bold">You may also like</h2>
            <Link href={`/products?category=${(product.category.parent ?? product.category).slug}`} className="text-sm text-brand font-medium">See all</Link>
          </div>
          <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
