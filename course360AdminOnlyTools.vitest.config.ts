import { defineConfig } from "vitest/config";
import path from "node:path";
const root = import.meta.dirname;
export default defineConfig({
  root, envDir: false,
  cacheDir: path.join(root, "node_modules/.cache/course360-admin-only-tools"),
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared"), "@assets": path.join(root, "attached_assets") } },
  esbuild: { jsx: "automatic" },
  test: { environment: "node", minWorkers: 1, maxWorkers: 1, fileParallelism: false,
    include: ["server/course360AdminOnly*.test.ts", "server/course360AdminOnly*.test.tsx", "server/course360PrivateTool*.test.ts", "server/course360PrivateTool*.test.tsx", "server/course360QuizMediaIntegration.test.tsx", "server/course360QuizCourseMediaRepair.test.ts", "server/course360QuizCourseMediaRepair.test.tsx", "server/course360QuizPublishRepair.test.ts", "server/course360QuizPublishRepair.test.tsx", "server/course360QuizCoursePublishUi.test.tsx"] },
});
