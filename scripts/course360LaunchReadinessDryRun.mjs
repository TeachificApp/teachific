#!/usr/bin/env node
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createHash } from "node:crypto";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
let cronInventory;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--cron-inventory" && args[i + 1]) cronInventory = args[++i];
  else if (args[i] === "--help") {
    console.log("Usage: node scripts/course360LaunchReadinessDryRun.mjs [--cron-inventory OWNER_REDACTED_LOCAL_FILE]\nRead-only source inventory. Does not load env, connect, run cron, execute SQL, write files or certify deployment.");
    process.exit(0);
  } else { console.error("Unsupported argument. This dry-run has no apply/execute mode."); process.exit(2); }
}
const hash = value => createHash("sha256").update(value).digest("hex");
const risks = text => {
  const normalized = text.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/--[^\n]*/g, " ");
  return [
    [/\bDROP\s+(TABLE|DATABASE|COLUMN|INDEX)\b/i, "destructive_drop_requires_review"],
    [/\bTRUNCATE\b/i, "destructive_truncate_requires_review"],
    [/\bDELETE\s+FROM\b/i, "row_delete_requires_review"],
    [/\bUPDATE\b/i, "existing_row_mutation_requires_review"],
    [/\bALTER\s+TABLE\b/i, "existing_schema_change_requires_review"],
    [/\bFOREIGN_KEY_CHECKS\s*=\s*0/i, "foreign_key_checks_disabled"],
  ].filter(([pattern]) => pattern.test(normalized)).map(([, category]) => category);
};
try {
  const migrations = readdirSync(path.join(root, "drizzle")).filter(name => /^\d{4}_[A-Za-z0-9_-]+\.sql$/.test(name)).sort().map(name => {
    const content = readFileSync(path.join(root, "drizzle", name), "utf8");
    return { path: `drizzle/${name}`, sha256: hash(content), reviewCategories: risks(content), installationVerified: false };
  });
  const byPrefix = new Map();
  for (const item of migrations) { const prefix = item.path.slice(8, 12); byPrefix.set(prefix, (byPrefix.get(prefix) ?? 0) + 1); }
  const hazardousSources = ["scripts/setup-cron.sh", "scripts/migrate-to-railway.mjs", "scripts/sync-r2-bucket.mjs"].map(file => {
    const text = readFileSync(path.join(root, file), "utf8");
    return { path: file, sha256: hash(text), destructiveSyncReferenced: /migrate-to-railway\.mjs/.test(text), destinationDropPresent: /DROP TABLE IF EXISTS/.test(text), storagePaginationPresent: /ContinuationToken|IsTruncated/.test(text) };
  });
  let installedCronEvidence = { inspected: false, destructiveReferenceCount: null, activeStateVerified: false };
  if (cronInventory) {
    const text = readFileSync(path.resolve(cronInventory), "utf8");
    installedCronEvidence = { inspected: true, destructiveReferenceCount: text.split(/\r?\n/).filter(line => !/^\s*#/.test(line) && /migrate-to-railway\.mjs|setup-cron\.sh|enable-replication\.mjs/.test(line)).length, activeStateVerified: false };
  }
  console.log(JSON.stringify({ dryRun: true, writes: false, networkCalls: false, sqlExecution: false, environmentLoaded: false,
    migrationInventory: migrations, duplicateMigrationPrefixes: [...byPrefix].filter(([, count]) => count > 1).map(([prefix]) => prefix),
    authoritativeApplyOrderVerified: false, migrationReceiptVerified: false, hazardousSources, installedCronEvidence,
    evidence: { backupRestore: "unverified", deployedAcceptance: "unverified", rollback: "unverified" },
    warning: "Do not run legacy migration/replication/cron/storage-sync tooling as a launch probe. File inventory is not an apply plan or installed-schema receipt." }, null, 2));
} catch { console.error("Local dry-run inventory unavailable; no action executed."); process.exit(1); }
