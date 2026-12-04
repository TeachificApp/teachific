import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  root: import.meta.dirname,
  envFile: false,
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "client/src"), "@shared": path.resolve(import.meta.dirname, "shared") } },
  esbuild: { jsx: "automatic" },
  test: { environment: "node", include: ["server/teachGamesAccess.test.ts"], fileParallelism: false, minWorkers: 1, maxWorkers: 1 },
});
