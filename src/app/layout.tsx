import type { Metadata, Viewport } from "next";
import { Inter, Montserrat } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import { Footer } from "@/components/Footer";
import { getCartCount } from "@/lib/cart";
import { getSession } from "@/lib/auth";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const montserrat = Montserrat({ variable: "--font-montserrat", subsets: ["latin"], weight: ["600", "700", "800"] });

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
      <body className={`${inter.variable} ${montserrat.variable} font-sans antialiased min-h-dvh flex flex-col`}>
        <Header />
        <main className="flex-1 pb-safe">{children}</main>
        <Footer />
        <BottomNav cartCount={cartCount} loggedIn={!!session} />
      </body>
    </html>
  );
}
