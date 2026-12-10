import type { NextConfig } from "next";
import { STATIC_SECURITY_HEADERS } from "./src/lib/csp";

const nextConfig: NextConfig = {
  experimental: {
    // Photo uploads go through server actions (default limit 1 MB).
    // Images are compressed in the browser first; 4 MB keeps us under Vercel's 4.5 MB cap.
    serverActions: { bodySizeLimit: "4mb" },
  },
  poweredByHeader: false,
  // Security headers on every response (D-065). The CSP is added per page by middleware (it needs a nonce).
  async headers() {
    return [{ source: "/:path*", headers: STATIC_SECURITY_HEADERS }];
  },
};

export default nextConfig;
