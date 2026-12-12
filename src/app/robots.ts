import type { MetadataRoute } from "next";
import { isProduction } from "@/lib/app-env";

/** Only the live store may be indexed; staging, previews and local copies tell crawlers to stay out (D-076). */
export default function robots(): MetadataRoute.Robots {
  if (!isProduction()) return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/account", "/orders", "/checkout", "/pay", "/cart", "/login", "/api/"] } };
}
