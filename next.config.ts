import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false, // do not announce the framework
  // the sign-in check buffers request bodies; Excel uploads go up to ~75 MB (Part Life reports)
  experimental: { proxyClientMaxBodySize: "110mb" },
  // the dashboards in public/legacy load inside a frame; never let the browser reuse an old copy after an update
  async headers() {
    return [
      { source: "/legacy/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      {
        // only this site may show its pages in a frame (the dashboards use same-site frames); no type guessing; no full URLs to other sites
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
