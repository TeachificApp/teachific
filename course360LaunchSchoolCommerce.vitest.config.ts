import { defineConfig } from "vitest/config";
import path from "node:path";
const root = import.meta.dirname;
export default defineConfig({ root, envFile: false, cacheDir: path.join(root, "node_modules/.cache/course360-launch-school-commerce"), resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared"), "@assets": path.join(root, "attached_assets") } }, esbuild: { jsx: "automatic" }, test: { environment: "node", minWorkers: 1, maxWorkers: 1, fileParallelism: false, include: ["server/course360LaunchSchoolCommerce*.test.ts", "server/course360LaunchSchoolCommerce*.test.tsx", "server/course360SchoolStripeWebhook.test.ts"] } });
