import { defineConfig } from "vitest/config";
import path from "node:path";
const root = import.meta.dirname;
export default defineConfig({ root, envFile: false,
  cacheDir: path.join(root, "node_modules/.cache/course360-launch-readiness"),
  resolve: { alias: { "@shared": path.join(root, "shared"), "@": path.join(root, "client/src") } },
  test: { environment: "node", minWorkers: 1, maxWorkers: 1, fileParallelism: false,
    include: ["server/course360LaunchReadiness*.test.ts", "server/lib/course360PaymentBootstrap.test.ts"] } });
