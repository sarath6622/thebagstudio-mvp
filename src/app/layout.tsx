import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import { Footer } from "@/components/Footer";
import { getCartCount } from "@/lib/cart";
import { getSession } from "@/lib/auth";
import { StoreOnly } from "@/components/StoreOnly";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "The Bag Studio — Bags & Bottles", template: "%s · The Bag Studio" },
  description: "The leading bag retail network in Kerala — backpacks, luggage, handbags and bottles, delivered across India.",
  applicationName: "The Bag Studio",
  appleWebApp: { title: "TBS", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0e2340",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [cartCount, session] = await Promise.all([getCartCount(), getSession()]);
  return (
    <html lang="en">
      <body className={`${inter.variable} font-sans antialiased min-h-dvh flex flex-col`}>
        <StoreOnly><Header /></StoreOnly>
        <main className="flex-1 pb-safe">{children}</main>
        <StoreOnly>
          <Footer />
          <BottomNav cartCount={cartCount} loggedIn={!!session} />
        </StoreOnly>
      </body>
    </html>
  );
}
