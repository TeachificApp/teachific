import { defineConfig } from "vitest/config";
import path from "node:path";

const root = import.meta.dirname;
export default defineConfig({
  root,
  envFile: false,
  cacheDir: path.join(root, "node_modules/.cache/course360-animated-text-sales"),
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared") } },
  esbuild: { jsx: "automatic" },
  test: {
    environment: "jsdom",
    minWorkers: 1,
    maxWorkers: 1,
    fileParallelism: false,
    include: ["server/course360AnimatedTextSales.test.tsx"],
    testTimeout: 5000,
    hookTimeout: 5000,
  },
});
