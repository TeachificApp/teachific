import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  root: import.meta.dirname,
  envFile: false,
  cacheDir: path.join(import.meta.dirname, "node_modules/.cache/course360-collections-backend"),
  resolve: { alias: { "@": path.join(import.meta.dirname, "client/src"), "@shared": path.join(import.meta.dirname, "shared") } },
  test: {
    environment: "node",
    include: ["server/course360CollectionsBackend.test.ts"],
    setupFiles: ["server/course360MarketingAccessDenyNetwork.ts"],
    fileParallelism: false,
    minWorkers: 1,
    maxWorkers: 1,
    testTimeout: 5000,
    hookTimeout: 5000,
  },
});
