import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Internal single-user app: classic request-time rendering is simpler.
  cacheComponents: false,
  serverExternalPackages: ["@electric-sql/pglite"],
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
