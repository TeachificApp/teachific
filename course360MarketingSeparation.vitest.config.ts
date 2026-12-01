import { defineConfig } from "vitest/config";
import path from "node:path";
const root = import.meta.dirname;
export default defineConfig({
  root, envDir: false,
  cacheDir: path.join(root, "node_modules/.cache/course360-marketing-separation"),
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared"), "@assets": path.join(root, "attached_assets") } },
  esbuild: { jsx: "automatic" },
  test: { environment: "node", minWorkers: 1, maxWorkers: 1, fileParallelism: false,
    include: ["server/course360SeparateLmsMarketing.test.tsx", "server/course360SeparateQuizMarketing.test.tsx", "server/course360SeparateQuizEntry.test.tsx"] },
});
