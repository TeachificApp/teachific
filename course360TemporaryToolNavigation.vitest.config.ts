import { defineConfig } from "vitest/config";
import path from "node:path";

const root = import.meta.dirname;
export default defineConfig({
  root,
  envFile: false,
  cacheDir: path.join(root, "node_modules/.cache/course360-temporary-tool-navigation"),
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared") } },
  esbuild: { jsx: "automatic" },
  test: {
    environment: "jsdom",
    minWorkers: 1,
    maxWorkers: 1,
    fileParallelism: false,
    include: ["client/src/components/course360TemporaryToolNavigation.test.tsx"],
    setupFiles: ["client/src/components/course360NativeCollectionLinks.test.setup.ts"],
  },
});
