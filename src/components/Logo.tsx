import Link from "next/link";

/** Yellow TBS wordmark (client logo, transparent). Yellow on white is unreadable: always place it on charcoal (bg-navy). */
export function Logo({ className = "h-9 md:h-11" }: { className?: string }) {
  return (
    <Link href="/" className="shrink-0 inline-flex items-center" aria-label="The Bag Studio home">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/tbs-logo.webp" alt="The Bag Studio" width={855} height={230} className={`w-auto ${className}`} />
    </Link>
  );
}
