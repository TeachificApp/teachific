import { defineConfig } from "vitest/config";
import path from "node:path";
const root = import.meta.dirname;
export default defineConfig({
  root,
  envFile: false,
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared") } },
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    environmentMatchGlobs: [["server/course360CatalogSubscriptionPriceRendering.test.tsx", "jsdom"]],
    include: ["server/course360CatalogSubscriptionPricing.test.ts", "server/course360CatalogSubscriptionPriceRendering.test.tsx"],
    minWorkers: 1, maxWorkers: 1, fileParallelism: false,
  },
});
