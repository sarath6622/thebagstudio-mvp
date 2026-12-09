import Link from "next/link";

/** Gold TBS wordmark (cut from the brand banner). Always place it on a navy surface. */
export function Logo({ className = "h-9 md:h-11" }: { className?: string }) {
  return (
    <Link href="/" className="shrink-0 inline-flex items-center" aria-label="The Bag Studio home">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo.webp" alt="The Bag Studio" width={640} height={181} className={`w-auto ${className}`} />
    </Link>
  );
}
