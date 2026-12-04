import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  root: import.meta.dirname,
  envFile: false,
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "client/src"), "@shared": path.resolve(import.meta.dirname, "shared") } },
  esbuild: { jsx: "automatic" },
  test: {
    environment: "jsdom",
    include: ["client/src/components/course360EmailProvidersUI.test.tsx", "client/src/components/course360EmailProvidersCacheUI.test.tsx"],
    setupFiles: ["server/course360MarketingAccessDenyNetwork.ts"],
    fileParallelism: false, minWorkers: 1, maxWorkers: 1,
  },
});
