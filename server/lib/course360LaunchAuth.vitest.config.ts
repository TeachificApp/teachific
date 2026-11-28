import { defineConfig } from "vitest/config";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "../..");
export default defineConfig({ root, resolve: { alias: { "@shared": path.resolve(root, "shared"), "@": path.resolve(root, "client/src") } },
  test: { environment: "node", include: ["server/lib/course360LaunchAuth*.test.ts"], maxWorkers: 1, minWorkers: 1 } });
