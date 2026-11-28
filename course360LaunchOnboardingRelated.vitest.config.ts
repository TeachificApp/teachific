import { defineConfig } from "vitest/config";
import path from "node:path";
const root = import.meta.dirname;
export default defineConfig({ root, envFile: false,
  cacheDir: path.join(root, "node_modules/.cache/course360-launch-onboarding-related"),
  resolve: { alias: { "@shared": path.join(root, "shared"), "@": path.join(root, "client/src"), "@assets": path.join(root, "attached_assets") } },
  test: { environment: "node", minWorkers: 1, maxWorkers: 1, fileParallelism: false,
    include: ["server/course360CrossToolOffers.test.ts", "server/course360CrossToolCaller.test.ts", "server/course360BillingCatalogRepairs.test.ts", "server/course360CrossToolVerifiedCatalog.test.ts", "server/course360FunnelRouter.regression.test.ts"] } });
