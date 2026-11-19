import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // the dashboards in public/legacy load inside a frame; never let the browser reuse an old copy after an update
  async headers() {
    return [{ source: "/legacy/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] }];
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
