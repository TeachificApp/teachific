import { restoreCourse360BlockToolsSource } from "./course360LaunchBlockToolsPreservation";
const readCourse360BlockToolsHistoricalSource = (path: string) => restoreCourse360BlockToolsSource(path, readFileSync(path, "utf8"));
// Preserve raw binary inventory bytes; only changed, strictly owned text is reconstructed.
const readCourse360BlockToolsHistoricalBytes = (path: string) => {
  const bytes = readFileSync(path), source = bytes.toString("utf8");
  const historical = restoreCourse360BlockToolsSource(path, source);
  return historical === source ? bytes : Buffer.from(historical, "utf8");
};
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COURSE360_WEBINAR_INVERSES, COURSE360_WEBINAR_NEW_PINS, restoreCourse360WebinarSource } from "./course360LaunchWebinarPreservation";
import { restoreCourse360LaunchReviewFixSource } from "./course360LaunchContinuationReviewFixPreservation";
import { COURSE360_CONTINUATION_INVERSES, restoreCourse360LaunchContinuationSource } from "./course360LaunchContinuationPreservation";
import { restoreCourse360LaunchRepairSource } from "./course360LaunchRepairPreservation";

const archive = "/home/ubuntu/course360-webinar-ringcentral-2026-11-30";
const inventory = JSON.parse(readFileSync(`${archive}/baseline-hashes.json`, "utf8")) as Record<string, string>;
const hash = (source: string | Buffer) => createHash("sha256").update(source).digest("hex");

describe("strict additive webinar duplication preservation over 6941a458", () => {
  it("keeps raw root-router bytes identical for the unchanged historical integration pins", () => {
    const path = "server/routers.ts";
    const current = readFileSync(path, "utf8");
    const original = readFileSync(`${archive}/baseline/${path}`, "utf8");
    const pin = COURSE360_CONTINUATION_INVERSES.find(row => row.path === path)!;
    expect(current).toBe(original);
    expect(hash(current)).toBe(pin.approvedSha256);
    expect(restoreCourse360WebinarSource(path, current)).toBe(current);
    expect(current).not.toContain("webinarDuplication: webinarDuplicationRouter");
    expect(current).toContain("webinarAdmin: webinarAdminRouter");
  });
  it("supports exact already-restored root source without broadening any historical byte guard", () => {
    const path = "server/routers.ts";
    const current = restoreCourse360LaunchContinuationSource(path, readFileSync(path, "utf8"));
    const original = readFileSync(`/home/ubuntu/course360-launch-repairs-2026-11-28/baseline/${path}`, "utf8");
    expect(restoreCourse360WebinarSource(path, current)).toBe(current);
    expect(restoreCourse360LaunchRepairSource(path, current)).toBe(original);
    expect(restoreCourse360LaunchRepairSource(path, original)).toBe(original);
    expect(() => restoreCourse360LaunchRepairSource(path, current + "\n")).toThrow();
    expect(() => restoreCourse360LaunchRepairSource(path, current.slice(1))).toThrow();
  });
  it("mounts duplication additively while preserving all original webinar admin source lines", () => {
    const path = "server/routers/webinarAdminRouter.ts";
    const original = readFileSync(`${archive}/baseline/${path}`, "utf8");
    const current = readFileSync(path, "utf8");
    expect(restoreCourse360WebinarSource(path, current)).toBe(original);
    expect(current).toContain('import { duplicateWebinarProcedure } from "./webinarDuplicationRouter";');
    expect(current).toContain("duplicate: duplicateWebinarProcedure,");
    const inverse = COURSE360_WEBINAR_INVERSES.find(row => row.path === path)!;
    expect(inverse.edits.every(edit => edit.before === "")).toBe(true);
  });
  it.each(COURSE360_WEBINAR_INVERSES)("$path reconstructs exact original bytes before every retained historical guard", row => {
    const current = readFileSync(row.path, "utf8");
    const original = readFileSync(`${archive}/baseline/${row.path}`, "utf8");
    expect(hash(current)).toBe(row.approvedSha256);
    expect(hash(original)).toBe(row.baselineSha256);
    expect(row.baselineSha256).toBe(inventory[row.path]);
    expect(restoreCourse360WebinarSource(row.path, current)).toBe(original);
    expect(restoreCourse360WebinarSource(row.path, original)).toBe(original);
  });
  it.each(COURSE360_WEBINAR_INVERSES)("$path rejects appended removed and partially inverted source", row => {
    const current = readFileSync(row.path, "utf8");
    expect(() => restoreCourse360WebinarSource(row.path, current + "\n")).toThrow();
    expect(() => restoreCourse360WebinarSource(row.path, current.slice(1))).toThrow();
    const edit = row.edits.find(item => item.after.length > 0)!;
    expect(edit).toBeDefined();
    expect(() => restoreCourse360WebinarSource(row.path, current.replace(edit.after, edit.before + "/*unapproved-partial*/"))).toThrow();
  });
  it.each(COURSE360_WEBINAR_NEW_PINS)("$path pins genuinely new behavior without blessing partial drift", row => {
    const current = readFileSync(row.path, "utf8");
    expect(inventory[row.path]).toBeUndefined();
    expect(hash(current)).toBe(row.approvedSha256);
    expect(restoreCourse360WebinarSource(row.path, current)).toBe(current);
    expect(() => restoreCourse360WebinarSource(row.path, current + "\n")).toThrow();
    expect(() => restoreCourse360WebinarSource(row.path, current.slice(1))).toThrow();
  });
  it("preserves all 1715 archived baseline paths with exact reviewed inverses only", () => {
    expect(Object.keys(inventory)).toHaveLength(1715);
    for (const [path, digest] of Object.entries(inventory)) {
      expect(hash(readFileSync(`${archive}/baseline/${path}`)), path).toBe(digest);
      const current = readCourse360BlockToolsHistoricalBytes(path);
      const inverse = COURSE360_WEBINAR_INVERSES.find(row => row.path === path);
      expect(inverse ? hash(restoreCourse360WebinarSource(path, current.toString("utf8"))) : hash(current), path).toBe(digest);
    }
  });
  it("retains every original test source byte-for-byte and the exact pinned checklist", () => {
    const tests = Object.keys(inventory).filter(path => /\.(test|spec)\.[jt]sx?$/.test(path));
    expect(tests).toHaveLength(398);
    for (const path of tests) expect(hash(readCourse360BlockToolsHistoricalSource(path)), path).toBe(inventory[path]);
    expect(hash(readFileSync("todo.md"))).toBe(inventory["todo.md"]);
  });
  it("keeps the entire previous correction pin arrays and restoration body unchanged after its two-line entry overlay", () => {
    const path = "server/course360LaunchContinuationReviewFixPreservation.ts";
    const original = readFileSync(`${archive}/baseline/${path}`, "utf8");
    const current = readFileSync(path, "utf8");
    const restored = restoreCourse360WebinarSource(path, current);
    expect(restored).toBe(original);
    expect(restoreCourse360LaunchReviewFixSource(path, current)).toBe(original);
    expect(current.replace('import { restoreCourse360WebinarSource } from "./course360LaunchWebinarPreservation";\n', "").replace(" source=restoreCourse360WebinarSource(path,source);\n", "")).toBe(original);
  });
});
