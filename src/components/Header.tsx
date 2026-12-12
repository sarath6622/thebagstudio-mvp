import Link from "next/link";
import { isAdminRole } from "@/lib/roles";
import { Suspense } from "react";
import { ShoppingBag, User, LayoutDashboard } from "lucide-react";
import { Logo } from "./Logo";
import { MobileSearchProvider, MobileSearchRow, MobileSearchToggle, SearchBar } from "./SearchBar";
import { CategoryStrip } from "./CategoryStrip";
import { getStoreCategories } from "@/lib/storefront";
import { getCartCount } from "@/lib/cart";
import { getUser } from "@/lib/auth";

export async function Header() {
  const [categories, cartCount, user] = await Promise.all([getStoreCategories(), getCartCount(), getUser()]);
  const links = [
    { href: "/products", label: "All", top: true },
    ...categories.flatMap((c) => [
      { href: `/products?category=${c.slug}`, label: c.name, top: true },
      ...c.children.map((s) => ({ href: `/products?category=${s.slug}`, label: s.name, top: false })),
    ]),
  ];
  return (
    <header className="md:sticky top-0 z-40">
      <MobileSearchProvider>
      <div className="bg-navy text-white">
        <div className="mx-auto max-w-7xl px-4 h-14 md:h-[4.5rem] flex items-center gap-4">
          <Logo />
          <div className="hidden md:block flex-1 max-w-2xl mx-auto">
            <Suspense fallback={<div className="h-11 rounded-xl bg-white" />}><SearchBar /></Suspense>
          </div>
          <nav className="ml-auto flex items-center gap-1">
            {/* Phones: magnifier that opens the search row below (logo stays visible). */}
            <div className="md:hidden"><MobileSearchToggle /></div>
            {isAdminRole(user?.role) && (
              <Link href="/admin" className="btn h-10 px-3 text-white hover:bg-white/10" title="Admin panel">
                <LayoutDashboard className="size-5" />
                <span className="hidden lg:inline">Admin</span>
              </Link>
            )}
            <Link href={user ? "/account" : "/login"} className="hidden md:inline-flex btn h-10 px-3 text-white hover:bg-white/10">
              <User className="size-5" />
              <span className="max-w-28 truncate">{user ? user.name || "Account" : "Log in"}</span>
            </Link>
            <Link href="/cart" className="hidden md:inline-flex btn h-10 px-3 text-white hover:bg-white/10 relative" aria-label="Cart">
              <ShoppingBag className="size-5" />
              <span>Cart</span>
              {cartCount > 0 && (
                <span className="grid place-items-center min-w-5 h-5 px-1 rounded-full bg-accent text-navy text-[11px] font-bold">
                  {cartCount}
                </span>
              )}
            </Link>
          </nav>
        </div>
        <div className="md:hidden">
          <Suspense fallback={null}><MobileSearchRow /></Suspense>
        </div>
      </div>
      </MobileSearchProvider>
      <div className="bg-white border-b border-line empty:hidden">
        <Suspense fallback={null}><CategoryStrip links={links} /></Suspense>
      </div>
    </header>
  );
}
