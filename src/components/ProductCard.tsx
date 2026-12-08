import Link from "next/link";
import type { Product, ProductImage } from "@prisma/client";
import { Stars } from "./Stars";
import { Price } from "./Price";

type P = Product & { images: ProductImage[] };

export function ProductCard({ product }: { product: P }) {
  const img = product.images[0]?.url;
  return (
    <Link href={`/products/${product.slug}`} className="group flex flex-col">
      <div className="relative aspect-square rounded-2xl overflow-hidden bg-sand">
        {img && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={img}
            alt={product.name}
            loading="lazy"
            className="size-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        )}
        {product.stock === 0 && (
          <span className="absolute top-2 left-2 chip h-6 bg-ink text-cream border-ink">Out of stock</span>
        )}
        {product.stock > 0 && product.stock <= 5 && (
          <span className="absolute top-2 left-2 chip h-6 text-brand">Only {product.stock} left</span>
        )}
      </div>
      <div className="pt-2.5 space-y-1">
        <h3 className="text-sm leading-snug line-clamp-2 group-hover:text-brand">{product.name}</h3>
        {product.ratingCount > 0 && (
          <div className="flex items-center gap-1 text-xs text-muted">
            <Stars value={product.ratingAvg} size={12} />
            <span>({product.ratingCount})</span>
          </div>
        )}
        <Price price={product.price} mrp={product.mrp} />
      </div>
    </Link>
  );
}
