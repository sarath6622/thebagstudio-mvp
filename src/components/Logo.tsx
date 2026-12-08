import Link from "next/link";

export function Logo({ className = "" }: { className?: string }) {
  return (
    <Link href="/" className={`flex items-center gap-2 shrink-0 ${className}`} aria-label="The Bag Studio home">
      <span className="grid place-items-center size-8 rounded-lg bg-brand text-cream font-display text-lg leading-none">b</span>
      <span className="font-display text-lg sm:text-xl font-semibold tracking-tight leading-none">
        The Bag Studio
      </span>
    </Link>
  );
}
