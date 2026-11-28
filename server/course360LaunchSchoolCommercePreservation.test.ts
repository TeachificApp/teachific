import { restoreCourse360LaunchRepairIntegrationSource } from "./course360LaunchRepairIntegrationPreservation";
import { restoreCourse360LaunchReadinessSource } from "./course360LaunchReadinessPreservation";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { course360LaunchSchoolCommercePreservation, restoreCourse360LaunchSchoolCommerceSource } from "./course360LaunchSchoolCommercePreservation";
const inventory = JSON.parse(readFileSync("/home/ubuntu/course360-launch-repairs-2026-11-28/baseline-hashes.json", "utf8"));
const hash = (source: string) => createHash("sha256").update(source).digest("hex");
describe("strict school commerce additive inverse", () => {
  it.each(course360LaunchSchoolCommercePreservation.map(item => [item.path, item] as const))("restores only reviewed %s edits to the inventory hash", (path, item) => { const source = restoreCourse360LaunchReadinessSource(path, restoreCourse360LaunchRepairIntegrationSource(path, readFileSync(path, "utf8"))); expect(hash(source)).toBe(item.repairedSha256); const restored = restoreCourse360LaunchSchoolCommerceSource(path, source); expect(hash(restored)).toBe(inventory[path]); expect(restored).toBe(readFileSync(`/home/ubuntu/course360-launch-repairs-2026-11-28/baseline/${path}`, "utf8")); expect(() => restoreCourse360LaunchSchoolCommerceSource(path, `${source}\n// unrelated change`)).toThrow("source drift"); });
  it("never touches other agents' owned source", () => { expect(restoreCourse360LaunchSchoolCommerceSource("server/db.ts", "original")).toBe("original"); });
});
