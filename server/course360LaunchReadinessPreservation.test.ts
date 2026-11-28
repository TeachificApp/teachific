import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { course360LaunchReadinessPreservation, restoreCourse360LaunchReadinessSource } from "./course360LaunchReadinessPreservation";
import { restoreCourse360LaunchSchoolCommerceSource } from "./course360LaunchSchoolCommercePreservation";
const inventory = JSON.parse(readFileSync("/home/ubuntu/course360-launch-repairs-2026-11-28/baseline-hashes.json", "utf8"));
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
describe("strict operations wave additive inverse", () => {
  it.each(course360LaunchReadinessPreservation.map(item => [item.path, item] as const))("restores only exact reviewed operations %s without losing prior school mounts", (path, item) => {
    const source = readFileSync(path, "utf8"); expect(hash(source)).toBe(item.repairedSha256);
    const priorWave = restoreCourse360LaunchReadinessSource(path, source); expect(hash(priorWave)).toBe(item.beforeSha256);
    const original = restoreCourse360LaunchSchoolCommerceSource(path, priorWave);
    expect(hash(original)).toBe(inventory[path]); expect(original).toBe(readFileSync(`/home/ubuntu/course360-launch-repairs-2026-11-28/baseline/${path}`, "utf8"));
    expect(() => restoreCourse360LaunchReadinessSource(path, `${source}\n// unrelated concurrent drift`)).toThrow("source drift");
  });
  it("does not modify any unowned source", () => { expect(restoreCourse360LaunchReadinessSource("server/db.ts", "untouched")).toBe("untouched"); });
});
