import Link from "next/link";
import { db } from "@/lib/db";
import { Stars } from "@/components/Stars";
import { ReviewModeration } from "@/components/admin/ReviewModeration";

export const metadata = { title: "Reviews" };

export default async function AdminReviews({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const { filter } = await searchParams;
  const reviews = await db.review.findMany({
    where: filter === "hidden" ? { hidden: true } : filter === "low" ? { rating: { lte: 2 } } : filter === "photos" ? { photos: { some: {} } } : {},
    include: { user: true, product: true, photos: true },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const tabs = [["", "All"], ["photos", "With photos"], ["low", "1–2 stars"], ["hidden", "Hidden"]];
  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl md:text-3xl font-semibold">Reviews</h1>
      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        {tabs.map(([k, v]) => (
          <Link key={k} href={k ? `/admin/reviews?filter=${k}` : "/admin/reviews"} className={`chip ${(filter ?? "") === k ? "bg-ink text-cream border-ink" : ""}`}>{v}</Link>
        ))}
      </div>
      <ul className="space-y-3">
        {reviews.length === 0 && <li className="card p-6 text-center text-sm text-muted">No reviews.</li>}
        {reviews.map((r) => (
          <li key={r.id} className={`card p-4 ${r.hidden ? "opacity-60" : ""}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <Link href={`/products/${r.product.slug}#reviews`} className="text-sm font-medium hover:text-brand">{r.product.name}</Link>
                <div className="flex items-center gap-2 mt-1">
                  <Stars value={r.rating} />
                  <span className="text-xs text-muted">by {r.user.name ?? r.user.phone} · {r.createdAt.toLocaleDateString("en-IN")}</span>
                  {r.hidden && <span className="chip h-5 text-[10px]">Hidden</span>}
                </div>
              </div>
              <ReviewModeration id={r.id} hidden={r.hidden} />
            </div>
            {r.title && <p className="font-semibold text-sm mt-2">{r.title}</p>}
            <p className="text-sm mt-1">{r.body}</p>
            {r.photos.length > 0 && (
              <div className="flex gap-2 mt-2">
                {r.photos.map((p) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <a key={p.id} href={p.url} target="_blank"><img src={p.url} alt="" className="size-16 rounded-lg object-cover" /></a>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
