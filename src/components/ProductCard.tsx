import Link from "next/link";
import type { Product, ProductImage } from "@prisma/client";
import { Stars } from "./Stars";
import { Price } from "./Price";
import { discountPct } from "@/lib/money";

type P = Product & { images: ProductImage[] };

export function ProductCard({ product }: { product: P }) {
  const img = product.images[0]?.url;
  const off = discountPct(product.price, product.mrp);
  return (
    <Link href={`/products/${product.slug}`} className="group flex flex-col h-full rounded-2xl bg-white border border-line overflow-hidden hover:border-navy/40 hover:shadow-md hover:shadow-navy/5 transition">
      <div className="relative aspect-square overflow-hidden bg-sand">
        {img && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={img}
            alt={product.name}
            loading="lazy"
            className="size-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        )}
        {product.stock === 0 ? (
          <span className="absolute inset-0 grid place-items-center bg-white/60">
            <span className="chip h-7 bg-navy text-white border-navy">Out of stock</span>
          </span>
        ) : off >= 5 ? (
          <span className="absolute top-2 left-2 rounded-md bg-accent px-1.5 py-0.5 text-[11px] font-bold text-navy">{off}% OFF</span>
        ) : null}
      </div>
      <div className="flex-1 flex flex-col gap-1 p-2.5 md:p-3">
        <h3 className="text-[13px] md:text-sm leading-snug line-clamp-2 min-h-[2lh]">{product.name}</h3>
        {product.ratingCount > 0 && (
          <div className="flex items-center gap-1 text-xs text-muted">
            <Stars value={product.ratingAvg} size={12} />
            <span>({product.ratingCount})</span>
          </div>
        )}
        <div className="mt-auto pt-0.5">
          <Price price={product.price} mrp={product.mrp} showOff={off < 5} />
          {product.stock > 0 && product.stock <= 5 && (
            <p className="text-[11px] font-semibold text-red-700 mt-0.5">Only {product.stock} left</p>
          )}
        </div>
      </div>
    </Link>
  );
}
