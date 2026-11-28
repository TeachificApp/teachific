import { defineConfig } from "vitest/config";
import path from "node:path";
const root = import.meta.dirname;
export default defineConfig({
  root, envFile: false, cacheDir: path.join(root, "node_modules/.cache/course360-launch-tenant"),
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared"), "@assets": path.join(root, "attached_assets") } },
  esbuild: { jsx: "automatic" },
  test: { environment: "node", minWorkers: 1, maxWorkers: 1, fileParallelism: false,
    include: ["server/course360LaunchTenant*.test.ts", "server/organizationEmailActionScope.test.ts", "server/customerAccountBilling.regression.test.ts", "server/course360AppRootAuthorization.test.ts", "server/activeOrganizationResolver.test.ts", "server/orgLinkInvitationDomain.test.ts"] },
});
