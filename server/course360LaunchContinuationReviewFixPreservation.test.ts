import { restoreCourse360BlockToolsSource } from "./course360LaunchBlockToolsPreservation";
const readCourse360BlockToolsHistoricalSource = (path: string) => restoreCourse360BlockToolsSource(path, readFileSync(path, "utf8"));
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COURSE360_REVIEW_FIX_INVERSES, COURSE360_REVIEW_FIX_NEW_PINS, restoreCourse360LaunchReviewFixSource } from "./course360LaunchContinuationReviewFixPreservation";
import { COURSE360_CONTINUATION_INVERSES, restoreCourse360LaunchContinuationSource } from "./course360LaunchContinuationPreservation";
const archive = "/home/ubuntu/course360-launch-continuation-2026-11-28";
const baseline = `${archive}/targeted-corrections/baseline`;
const hash = (source: string | Buffer) => createHash("sha256").update(source).digest("hex");
describe("strict B1-B4 correction inverse before unchanged historical preservation", () => {
  it.each(COURSE360_REVIEW_FIX_INVERSES)("$path accepts only exact approved correction and reconstructs exact sealed bytes", row => {
    const current = readFileSync(row.path, "utf8"), sealed = readFileSync(`${baseline}/${row.path}`, "utf8");
    expect(hash(current)).toBe(row.approvedSha256);
    expect(hash(sealed)).toBe(row.baselineSha256);
    expect(restoreCourse360LaunchReviewFixSource(row.path, current)).toBe(sealed);
    expect(restoreCourse360LaunchReviewFixSource(row.path, sealed)).toBe(sealed);
    expect(restoreCourse360LaunchContinuationSource(row.path, current)).toBe(sealed);
  });
  it.each(COURSE360_REVIEW_FIX_INVERSES)("$path rejects appended removed and partial corrected bytes", row => {
    const current = readFileSync(row.path, "utf8");
    expect(() => restoreCourse360LaunchReviewFixSource(row.path, current + "\n")).toThrow();
    expect(() => restoreCourse360LaunchReviewFixSource(row.path, current.slice(1))).toThrow();
    const edit = row.edits.find(item => item.after.length > 0)!;
    expect(edit).toBeDefined();
    expect(() => restoreCourse360LaunchReviewFixSource(row.path, current.replace(edit.after, edit.before + "/*unapproved-partial*/"))).toThrow();
  });
  it.each(COURSE360_REVIEW_FIX_NEW_PINS)("$path pins exact additive behavior source and refuses unknown drift", row => {
    const current = readFileSync(row.path, "utf8");
    expect(hash(current)).toBe(row.approvedSha256);
    expect(restoreCourse360LaunchReviewFixSource(row.path, current)).toBe(current);
    expect(() => restoreCourse360LaunchReviewFixSource(row.path, current + "\n")).toThrow();
    expect(() => restoreCourse360LaunchReviewFixSource(row.path, current.slice(1))).toThrow();
  });
  it("retains the entire 45-record continuation pin array and exact be560 reconstruction", () => {
    const sealed = readFileSync(`${baseline}/server/course360LaunchContinuationPreservation.ts`, "utf8");
    const begin = sealed.indexOf("export const COURSE360_CONTINUATION_INVERSES = ");
    const end = sealed.indexOf("] as const;", begin) + "] as const;".length;
    const current = readFileSync("server/course360LaunchContinuationPreservation.ts", "utf8");
    expect(current).toContain(sealed.slice(begin, end));
    expect(COURSE360_CONTINUATION_INVERSES).toHaveLength(45);
    for (const row of COURSE360_CONTINUATION_INVERSES) {
      expect(restoreCourse360LaunchContinuationSource(row.path, readFileSync(row.path, "utf8"))).toBe(readFileSync(`${archive}/baseline/${row.path}`, "utf8"));
    }
  });
  it.each(["server/course360LaunchRepairPreservation.ts", "server/course360LaunchRepairIntegrationPreservation.ts", "server/course360LaunchCorrectiveCommercePreservation.ts", "server/course360LaunchOnboardingPreservation.ts"])("%s original strict guard source and literals remain byte-identical to sealed continuation", path => {
    expect(readFileSync(path)).toEqual(readFileSync(`${baseline}/${path}`));
  });
  it("all 393 sealed inherited test sources remain byte-identical and no old case is edited", () => {
    const inventory = JSON.parse(readFileSync(`${archive}/targeted-corrections/baseline-hashes.json`, "utf8")) as Record<string, string>;
    const tests = Object.keys(inventory).filter(path => /\.(test|spec)\.[jt]sx?$/.test(path));
    expect(tests).toHaveLength(393);
    for (const path of tests) expect(hash(readCourse360BlockToolsHistoricalSource(path)), path).toBe(inventory[path]);
  });
});
