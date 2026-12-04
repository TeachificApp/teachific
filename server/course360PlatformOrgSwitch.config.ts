import { defineConfig } from "vitest/config";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
export default defineConfig({
  root,
  ...{ envFile: false },
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared") } },
  esbuild: { jsx: "automatic" },
  test: {
    include: ["server/course360PlatformOrgSwitch*.test.ts", "server/course360PlatformOrgSwitch*.test.tsx"],
    environment: "node",
    environmentMatchGlobs: [["server/**/*.test.tsx", "jsdom"]],
    pool: "forks",
    poolOptions: { forks: { singleFork: true } },
  },
});
