import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Photo uploads go through server actions (default limit 1 MB).
    // Images are compressed in the browser first; 4 MB keeps us under Vercel's 4.5 MB cap.
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;
