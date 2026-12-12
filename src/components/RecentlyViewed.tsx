import { clearViewHistory } from "@/actions/history";
import { historyOwner, recentlyViewed } from "@/lib/history";
import { ProductRail } from "@/components/ProductRail";

/**
 * "Recently viewed" (D-085): the shopper's own products, read live (never from the shared data cache). Render
 * it inside <Suspense> so the rest of the page doesn't wait for it. Shows nothing for a first visit.
 */
export async function RecentlyViewed({ exceptProductId, className }: { exceptProductId?: string; className?: string }) {
  const products = await recentlyViewed(await historyOwner(), 8, exceptProductId);
  if (!products.length) return null;
  return (
    <ProductRail
      title="Recently viewed"
      products={products}
      className={className}
      action={
        <form action={clearViewHistory}>
          <button className="text-sm font-medium text-muted underline underline-offset-2 hover:text-ink">Clear</button>
        </form>
      }
    />
  );
}
