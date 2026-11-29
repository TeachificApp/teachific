import { restoreCourse360LaunchContinuationSource } from "./course360LaunchContinuationPreservation";
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { COURSE360_LAUNCH_REPAIR_INVERSES, restoreCourse360LaunchRepairSource } from "./course360LaunchRepairPreservation";
const archive = "/home/ubuntu/course360-launch-repairs-2026-11-28";
const inventory = JSON.parse(readFileSync(`${archive}/baseline-hashes.json`, "utf8"));
const hash = (source: string) => createHash("sha256").update(source).digest("hex");
describe("exact final launch repair byte preservation", () => {
  it("retains every one of the independently inventoried 1532 original files", () => {
    expect(Object.keys(inventory)).toHaveLength(1532);
    for (const path of Object.keys(inventory)) expect(existsSync(path), path).toBe(true);
  });
  for (const entry of COURSE360_LAUNCH_REPAIR_INVERSES) {
    it(`${entry.path}: reconstructs independent inventory baseline exactly`, () => {
      const current = restoreCourse360LaunchContinuationSource(entry.path, readFileSync(entry.path, "utf8")), baseline = readFileSync(`${archive}/baseline/${entry.path}`, "utf8");
      expect(entry.baselineSha256).toBe(inventory[entry.path]);
      expect(hash(current)).toBe(entry.approvedSha256);
      expect(restoreCourse360LaunchRepairSource(entry.path, current)).toBe(baseline);
      expect(hash(baseline)).toBe(inventory[entry.path]);
      expect(restoreCourse360LaunchRepairSource(entry.path, baseline)).toBe(baseline);
    });
    it(`${entry.path}: rejects appended, missing and partial approved bytes`, () => {
      const current = restoreCourse360LaunchContinuationSource(entry.path, readFileSync(entry.path, "utf8")), fragment = entry.edits.find(edit => edit.after.length > 0)!;
      expect(() => restoreCourse360LaunchRepairSource(entry.path, current + "\n")).toThrow();
      expect(() => restoreCourse360LaunchRepairSource(entry.path, current.replace(fragment.after, "/*unexpected removal*/"))).toThrow();
      expect(() => restoreCourse360LaunchRepairSource(entry.path, current.replace(fragment.after, fragment.before + "/*unreviewed partial*/"))).toThrow();
    });
  }
  it("retains original old case and assertion occurrences, without skipped tests", () => {
    const occurrences = (source: string, regex: RegExp) => [...source.matchAll(regex)].length;
    for (const path of Object.keys(inventory).filter(path => /\.(test|spec)\.[jt]sx?$/.test(path))) {
      const old = readFileSync(`${archive}/baseline/${path}`, "utf8"), current = readFileSync(path, "utf8");
      expect(occurrences(current, /\b(?:it|test)\s*(?:\.each\s*\(|\()/g), path).toBeGreaterThanOrEqual(occurrences(old, /\b(?:it|test)\s*(?:\.each\s*\(|\()/g));
      expect(occurrences(current, /\bexpect\s*\(/g), path).toBeGreaterThanOrEqual(occurrences(old, /\bexpect\s*\(/g));
      expect(occurrences(current, /\b(?:it|test|describe)\.skip\b/g), path).toBe(occurrences(old, /\b(?:it|test|describe)\.skip\b/g));
    }
  });
});
