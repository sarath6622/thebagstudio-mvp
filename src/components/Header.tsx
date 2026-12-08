import Link from "next/link";
import { Suspense } from "react";
import { ShoppingBag, User, LayoutDashboard } from "lucide-react";
import { Logo } from "./Logo";
import { SearchBar } from "./SearchBar";
import { getCategories } from "@/lib/catalog";
import { getCartCount } from "@/lib/cart";
import { getUser } from "@/lib/auth";

export async function Header() {
  const [categories, cartCount, user] = await Promise.all([getCategories(), getCartCount(), getUser()]);
  return (
    <header className="md:sticky top-0 z-40 bg-cream/95 backdrop-blur border-b border-line">
      <div className="mx-auto max-w-7xl px-4 h-14 md:h-16 flex items-center gap-4">
        <Logo />
        <div className="hidden md:block flex-1 max-w-2xl mx-auto">
          <Suspense fallback={<div className="h-10 rounded-full border border-line bg-white" />}><SearchBar /></Suspense>
        </div>
        <nav className="ml-auto flex items-center gap-1">
          {user?.role === "ADMIN" && (
            <Link href="/admin" className="btn h-9 px-3 hover:bg-sand" title="Admin panel">
              <LayoutDashboard className="size-4" />
              <span className="hidden lg:inline">Admin</span>
            </Link>
          )}
          <Link href={user ? "/account" : "/login"} className="hidden md:inline-flex btn h-9 px-3 hover:bg-sand">
            <User className="size-4" />
            <span className="max-w-28 truncate">{user ? user.name || "Account" : "Log in"}</span>
          </Link>
          <Link href="/cart" className="hidden md:inline-flex btn h-9 px-3 hover:bg-sand relative" aria-label="Cart">
            <ShoppingBag className="size-4" />
            <span>Cart</span>
            {cartCount > 0 && (
              <span className="grid place-items-center min-w-5 h-5 px-1 rounded-full bg-accent text-[11px] font-bold">
                {cartCount}
              </span>
            )}
          </Link>
        </nav>
      </div>
      <div className="md:hidden px-4 pb-2.5">
        <Suspense fallback={<div className="h-10 rounded-full border border-line bg-white" />}><SearchBar /></Suspense>
      </div>
      <div className="border-t border-line/70">
        <nav className="mx-auto max-w-7xl px-4 flex gap-5 overflow-x-auto no-scrollbar text-sm h-10 items-center">
          <Link href="/products" className="shrink-0 font-medium hover:text-brand">All</Link>
          {categories.flatMap((c) => [
            <Link key={c.id} href={`/products?category=${c.slug}`} className="shrink-0 font-medium hover:text-brand">
              {c.name}
            </Link>,
            ...c.children.map((s) => (
              <Link key={s.id} href={`/products?category=${s.slug}`} className="shrink-0 text-muted hover:text-brand">
                {s.name}
              </Link>
            )),
          ])}
          <Link href="/community" className="shrink-0 text-brand font-medium">Community photos</Link>
        </nav>
      </div>
    </header>
  );
}
