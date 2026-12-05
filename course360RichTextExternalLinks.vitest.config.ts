import { defineConfig } from "vitest/config";
import path from "node:path";

const root = import.meta.dirname;
export default defineConfig({
  root,
  envFile: false,
  cacheDir: path.join(root, "node_modules/.cache/course360-rich-text-external-links"),
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared") } },
  esbuild: { jsx: "automatic" },
  test: {
    environment: "jsdom",
    environmentOptions: { jsdom: { url: "https://course360.app/courses/fixture" } },
    minWorkers: 1,
    maxWorkers: 1,
    fileParallelism: false,
    include: ["client/src/components/course360RichTextExternalLinks.test.tsx"],
    // Existing setup denies provider/DB/network access and clears credential-like environment variables.
    setupFiles: ["client/src/components/course360NativeCollectionLinks.test.setup.ts"],
  },
});
