import Link from "next/link";
import { ProductCard } from "@/components/ProductCard";

type Card = Parameters<typeof ProductCard>[0]["product"];

/** A titled row of product cards: swipeable on phones, four columns from md. `action` replaces "View all". */
export function ProductRail({ title, href, action, products, className = "mx-auto max-w-7xl px-4 mt-12" }: {
  title: string;
  href?: string;
  action?: React.ReactNode;
  products: Card[];
  className?: string;
}) {
  if (!products.length) return null;
  return (
    <section className={className}>
      <div className="flex items-end justify-between gap-4">
        <h2 className="font-display text-2xl font-bold">{title}</h2>
        {action ?? (href && <Link href={href} className="text-sm font-semibold text-gold-ink">View all →</Link>)}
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
