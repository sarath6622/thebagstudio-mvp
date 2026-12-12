import Link from "next/link";
import { Logo } from "./Logo";
import { currentVersion } from "@/data/releases";
import { business } from "@/data/business";
import { istYear } from "@/lib/dates";
import { POLICY_LINKS } from "./policy-links";

/**
 * Site footer, on every store page and on phones too (P5.1): the policy pages, and the business's legal name and
 * address, which Razorpay and the e-commerce consumer rules expect to find on the site. On phones the fixed
 * bottom nav covers the last 4rem, hence the extra bottom padding there.
 */
export function Footer() {
  return (
    <footer className="bg-navy text-white/75 mt-16 pb-24 md:pb-0">
      <div className="mx-auto max-w-7xl px-4 py-8 md:py-10 grid gap-6 md:grid-cols-[1fr_auto_auto] md:gap-10 text-sm">
        <div className="space-y-3 max-w-sm">
          <Logo className="h-10 md:h-12" />
          <p>The leading bag retail network in Kerala. Free shipping above ₹999, easy 7-day returns.</p>
        </div>
        <nav aria-label="Shop" className="hidden md:flex flex-col gap-2">
          <Link href="/products" className="hover:text-gold-light">Shop all</Link>
          <Link href="/community" className="hover:text-gold-light">Community photos</Link>
          <Link href="/orders" className="hover:text-gold-light">My orders</Link>
        </nav>
        <nav aria-label="Help and policies" className="grid grid-cols-2 gap-x-6 gap-y-2 md:flex md:flex-col">
          {POLICY_LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="py-1 md:py-0 hover:text-gold-light">{l.label}</Link>
          ))}
        </nav>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-1 text-xs text-white/60">
          <p>
            © {istYear()} {business.legalName ?? business.brand}
            {business.address && <> · {business.address}</>}
          </p>
          <Link href="/releases" className="hover:text-gold-light">Version {currentVersion} · What&apos;s new</Link>
        </div>
      </div>
    </footer>
  );
}
