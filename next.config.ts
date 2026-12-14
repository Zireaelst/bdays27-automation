import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Internal single-user app: classic request-time rendering is simpler.
  cacheComponents: false,
  serverExternalPackages: ["@electric-sql/pglite"],
  // Private dashboard: keep it out of search engines and other sites' frames.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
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
