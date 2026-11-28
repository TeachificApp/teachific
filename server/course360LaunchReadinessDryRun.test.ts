import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
const script = path.join(root, "scripts/course360LaunchReadinessDryRun.mjs");
describe("source-only operations dry-run script", () => {
  it("returns source hashes/hazards without any DB/env/provider execution", () => {
    const output = execFileSync(process.execPath, [script], { cwd: root, encoding: "utf8", env: { PATH: process.env.PATH, HOME: "/home/ubuntu", LANG: "C.UTF-8", NODE_ENV: "test", NODE_OPTIONS: "--require=/home/ubuntu/scorm-host/scripts/course360-repair-deny-network.cjs" } });
    const result = JSON.parse(output); expect(result).toMatchObject({ dryRun: true, writes: false, networkCalls: false, sqlExecution: false, environmentLoaded: false, authoritativeApplyOrderVerified: false, migrationReceiptVerified: false });
    expect(result.migrationInventory.some(item => item.path === "drizzle/0110_course360_launch_auth.sql" && /^[a-f0-9]{64}$/.test(item.sha256))).toBe(true);
    expect(result.hazardousSources.find(item => item.path === "scripts/migrate-to-railway.mjs").destinationDropPresent).toBe(true);
    expect(result.installedCronEvidence.activeStateVerified).toBe(false); expect(result.evidence.backupRestore).toBe("unverified");
    expect(result.migrationInventory.every(item => item.installationVerified === false)).toBe(true);
  });
  it("has no apply/execute argument and rejects unsupported invocation before inspection", () => { expect(() => execFileSync(process.execPath, [script, "--apply"], { cwd: root, encoding: "utf8", stdio: "pipe", env: { PATH: process.env.PATH } })).toThrow(); });
  it("contains no env loads, DB/provider imports, writes, subprocess or remote invocation", () => {
    const source = readFileSync(script, "utf8"); expect(source).not.toMatch(/dotenv|mysql2|from ["']stripe|child_process|writeFile|appendFile|createConnection|fetch\(|https\.request|crontab\(/);
    expect(source).toContain('console.error("Unsupported argument. This dry-run has no apply/execute mode.")');
    expect(source).not.toContain("console.log(text)");
  });
});
