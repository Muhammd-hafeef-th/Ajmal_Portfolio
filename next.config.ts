import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Automated tests build into their own folder so they never share a data
  // cache with the real site (see tests/e2e/run.mjs).
  // The dev-only "N" badge would sit over controls the tests tap, so it is hidden there.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR, devIndicators: false as const } : {}),
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    // Cloudinary images use a custom loader (see components/ui/img.tsx), so
    // these settings apply to local images (seed content and dev uploads).
    formats: ["image/avif", "image/webp"],
    qualities: [75, 85],
    deviceSizes: [640, 828, 1080, 1440, 1920, 2560],
    minimumCacheTTL: 2678400,
    remotePatterns: [{ protocol: "https", hostname: "res.cloudinary.com" }],
  },
  poweredByHeader: false,
};

export default nextConfig;
