import type { Metadata, Viewport } from "next";
import { Montserrat, Poppins } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import { Footer } from "@/components/Footer";
import { getCartCount } from "@/lib/cart";
import { getSession } from "@/lib/auth";
import { StoreOnly } from "@/components/StoreOnly";
import { EnvBanner } from "@/components/EnvBanner";
import { sweepExpiredOrdersSoon } from "@/lib/order-expiry";

const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], display: "swap" });
const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "The Bag Studio — Bags & Bottles", template: "%s · The Bag Studio" },
  description: "The leading bag retail network in Kerala — backpacks, luggage, handbags and bottles, delivered across India.",
  applicationName: "The Bag Studio",
  appleWebApp: { title: "TBS", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#222224",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [cartCount, session] = await Promise.all([getCartCount(), getSession()]);
  sweepExpiredOrdersSoon(); // runs after the response, at most once a minute (D-050)
  return (
    <html lang="en">
      <body className={`${montserrat.variable} ${poppins.variable} font-sans antialiased min-h-dvh flex flex-col`}>
        <EnvBanner />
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
