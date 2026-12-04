import { defineConfig } from "vitest/config";
import path from "node:path";

const root = path.resolve(import.meta.dirname);
// Deliberately separate from the existing suite/config: no backend or live fixtures imported.
export default defineConfig({
  root,
  envFile: false,
  resolve: {
    alias: {
      "@": path.join(root, "client/src"),
      "@shared": path.join(root, "shared"),
    },
  },
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    environmentMatchGlobs: [["server/course360Catalog*.test.tsx", "jsdom"]],
    include: [
      "server/course360Catalog*.test.ts",
      "server/course360Catalog*.test.tsx",
    ],
    clearMocks: true,
    restoreMocks: true,
    minWorkers: 1,
    maxWorkers: 1,
    fileParallelism: false,
  },
});
