import { cn } from "@/lib/utils";

/**
 * Placeholder block for loading.tsx screens. Route-level loading files are what make navigation feel
 * instant: every store page is dynamic (session cookie + cart in the root layout), and Next can only
 * prefetch a dynamic route up to its nearest loading.tsx, so without one a tap shows nothing until the
 * server responds (D-045).
 */
export function Sk({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-xl bg-sand", className)} />;
}

/** Product-card shaped placeholder (matches ProductCard's square image + 3 text lines). */
export function CardSk() {
  return (
    <div className="card overflow-hidden">
      <Sk className="aspect-square rounded-none" />
      <div className="p-3 space-y-2">
        <Sk className="h-4 w-4/5" />
        <Sk className="h-3 w-1/3" />
        <Sk className="h-5 w-1/2" />
      </div>
    </div>
  );
}

/** Screen-reader-only status so assistive tech knows the page is loading. */
export function LoadingLabel() {
  return <p role="status" className="sr-only">Loading…</p>;
}
