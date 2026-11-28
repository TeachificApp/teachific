import { defineConfig } from "vitest/config";
import path from "node:path";
const root = import.meta.dirname;
/** Local-only owner navigation scope; no environment files or server startup. */
export default defineConfig({
  root,
  envFile: false,
  cacheDir: path.join(root, "node_modules/.cache/course360-launch-owner"),
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared") } },
  esbuild: { jsx: "automatic" },
  test: {
    environment: "jsdom",
    environmentOptions: { jsdom: { url: "https://course360.app", pretendToBeVisual: true } },
    minWorkers: 1, maxWorkers: 1, fileParallelism: false,
    include: ["server/course360LaunchOwner*.test.ts", "server/course360LaunchOwner*.test.tsx"],
  },
});
