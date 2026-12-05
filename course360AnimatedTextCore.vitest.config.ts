import { defineConfig, type UserConfig } from "vitest/config";
import path from "node:path";

const root = import.meta.dirname;
// Vitest 2's bundled Vite type predates this flag; the running Vite honors it.
const config: UserConfig & { envFile: false } = {
  root,
  envFile: false,
  cacheDir: path.join(root, "node_modules/.cache/course360-animated-text-core"),
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared") } },
  esbuild: { jsx: "automatic" },
  test: {
    environment: "jsdom",
    environmentOptions: { jsdom: { pretendToBeVisual: true } },
    setupFiles: ["client/src/components/course360NativeCollectionLinks.test.setup.ts"],
    minWorkers: 1, maxWorkers: 1, fileParallelism: false,
    include: ["client/src/components/course360AnimatedTextCore.test.tsx"],
  },
};
export default defineConfig(config);
