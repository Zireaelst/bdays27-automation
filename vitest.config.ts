import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "scripts/**/*.test.ts"],
    // Each file boots an in-memory Postgres (WASM): generous timeouts keep a busy machine from failing hooks.
    hookTimeout: 60_000,
    testTimeout: 60_000,
  },
});
