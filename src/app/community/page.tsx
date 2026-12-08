import type { Metadata } from "next";
import Link from "next/link";
import { Camera } from "lucide-react";
import { db } from "@/lib/db";
import { Stars } from "@/components/Stars";

export const metadata: Metadata = { title: "Community photos" };
export const dynamic = "force-dynamic";

export default async function CommunityPage() {
  const reviews = await db.review.findMany({
    where: { hidden: false, photos: { some: {} } },
    include: { photos: true, user: true, product: true },
    orderBy: { createdAt: "desc" },
    take: 60,
  });
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:py-10">
      <h1 className="font-display text-2xl md:text-4xl font-semibold">#CarriedWithTBS</h1>
      <p className="text-muted mt-1 max-w-xl">
        How our community carries their bags and bottles. Bought something? Share a photo in your review and it&apos;ll show up here.
      </p>
      {reviews.length === 0 ? (
        <div className="card p-10 mt-6 text-center">
          <Camera className="size-8 mx-auto text-brand" />
          <p className="mt-3 font-medium">No photos yet, be the first!</p>
        </div>
      ) : (
        <div className="mt-6 columns-2 md:columns-3 lg:columns-4 gap-3 [&>*]:mb-3">
          {reviews.map((r) => (
            <Link key={r.id} href={`/products/${r.product.slug}#reviews`} className="block break-inside-avoid card overflow-hidden group">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={r.photos[0].url} alt={`${r.product.name}, photo by ${r.user.name ?? "a customer"}`} className="w-full object-cover group-hover:opacity-95" />
              <div className="p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">{r.user.name ?? "Customer"}</span>
                  <Stars value={r.rating} size={12} />
                </div>
                <p className="text-xs text-muted line-clamp-2 mt-1">{r.body}</p>
                <p className="text-xs text-brand font-medium mt-1.5 truncate">{r.product.name}</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
