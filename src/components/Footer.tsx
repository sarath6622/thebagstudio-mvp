import Link from "next/link";
import { Logo } from "./Logo";
import { currentVersion } from "@/data/releases";
import { istYear } from "@/lib/dates";

export function Footer() {
  return (
    <footer className="hidden md:block bg-navy text-white/75 mt-16">
      <div className="mx-auto max-w-7xl px-4 py-10 flex items-start justify-between gap-8 text-sm">
        <div className="space-y-4 max-w-sm">
          <Logo className="h-12" />
          <p>The leading bag retail network in Kerala. Free shipping above ₹999, easy 7-day returns.</p>
        </div>
        <nav className="flex gap-6">
          <Link href="/products" className="hover:text-gold-light">Shop all</Link>
          <Link href="/community" className="hover:text-gold-light">Community photos</Link>
          <Link href="/orders" className="hover:text-gold-light">My orders</Link>
        </nav>
        <div className="text-right space-y-1">
          <p>© {istYear()} The Bag Studio</p>
          <Link href="/releases" className="hover:text-gold-light">Version {currentVersion} · What&apos;s new</Link>
        </div>
      </div>
    </footer>
  );
}
