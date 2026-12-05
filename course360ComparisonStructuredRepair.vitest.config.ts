import { defineConfig } from "vitest/config";
import path from "node:path";

// This process must never inherit provider/database credentials or load .env files.
for (const name of Object.keys(process.env)) {
  if (/(?:API_KEY|API_TOKEN|SECRET|PASSWORD|DATABASE_URL|DB_URL|MYSQL_URL|SMTP_URL|REDIS_URL)$/.test(name)) delete process.env[name];
}
for (const name of ["OPENAI_MODEL", "OPENAI_BASE_URL", "OPENAI_API_BASE", "BUILT_IN_FORGE_API_URL", "FORGE_API_URL"]) delete process.env[name];
const root = path.resolve(import.meta.dirname);
const config = {
  root,
  envFile: false as const,
  cacheDir: path.join(root, "node_modules/.cache/course360-comparison-structured-repair"),
  test: {
    environment: "node" as const,
    include: ["server/course360ComparisonStructuredRepair.test.ts"],
    setupFiles: ["server/course360ComparisonStructuredRepair.setup.ts"],
    clearMocks: true,
    restoreMocks: true,
    fileParallelism: false,
    minWorkers: 1,
    maxWorkers: 1,
  },
};
export default defineConfig(config);
