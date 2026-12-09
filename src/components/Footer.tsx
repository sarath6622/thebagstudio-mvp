import Link from "next/link";
import { Logo } from "./Logo";
import { currentVersion } from "@/data/releases";

export function Footer() {
  return (
    <footer className="hidden md:block border-t border-line mt-16">
      <div className="mx-auto max-w-7xl px-4 py-10 flex items-start justify-between gap-8 text-sm text-muted">
        <div className="space-y-3 max-w-sm">
          <Logo />
          <p>Bags and bottles for everyday carry. Free shipping above ₹999, easy 7-day returns.</p>
        </div>
        <div className="text-right space-y-1">
          <p>© {new Date().getFullYear()} The Bag Studio</p>
          <Link href="/releases" className="hover:text-ink">Version {currentVersion} · What&apos;s new</Link>
        </div>
      </div>
    </footer>
  );
}
