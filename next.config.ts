import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Internal single-user app reading local SQLite: classic request-time rendering is simpler.
  cacheComponents: false,
  serverExternalPackages: ["better-sqlite3"],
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
