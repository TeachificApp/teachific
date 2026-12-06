import { defineConfig } from "vitest/config";
import path from "node:path";

const root = import.meta.dirname;
export default defineConfig({
  root,
  envFile: false,
  resolve: { alias: { "@": path.join(root, "client/src"), "@shared": path.join(root, "shared") } },
  test: {
    environment: "node",
    include: ["server/course360AiNewLesson.test.ts"],
    minWorkers: 1,
    maxWorkers: 1,
    fileParallelism: false,
  },
});
