import { defineConfig } from "vitest/config";
import path from "node:path";
const root = import.meta.dirname;
export default defineConfig({ root, envFile: false,
  cacheDir: path.join(root, "node_modules/.cache/course360-launch-onboarding"),
  resolve: { alias: { "@shared": path.join(root, "shared"), "@": path.join(root, "client/src"), "@assets": path.join(root, "attached_assets") } },
  test: { environment: "node", minWorkers: 1, maxWorkers: 1, fileParallelism: false,
    include: ["server/course360LaunchOnboarding*.test.ts", "server/lib/course360PaymentLedger.test.ts", "server/course360CrossToolOnboardingReadiness.test.ts", "server/subscriptionEntitlement.test.ts", "server/courseVisibilityEntitlement.test.ts"] } });
