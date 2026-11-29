import { restoreCourse360LaunchContinuationSource } from "./course360LaunchContinuationPreservation";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { COURSE360_LAUNCH_CORRECTIVE_COMMERCE_INVERSES, restoreCourse360LaunchCorrectiveCommerceSource } from "./course360LaunchCorrectiveCommercePreservation";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const archive = "/home/ubuntu/course360-launch-repairs-2026-11-28/corrective-types-commerce-before";
describe("launch corrective commerce exact reversible preservation", () => {
  it.each(COURSE360_LAUNCH_CORRECTIVE_COMMERCE_INVERSES)("reconstructs pre-correction $path without source widening", record => {
    const current = restoreCourse360LaunchContinuationSource(record.path, readFileSync(record.path, "utf8"));
    const previous = readFileSync(`${archive}/${record.path}`, "utf8");
    expect(hash(current)).toBe(record.approvedSha256);
    expect(hash(previous)).toBe(record.baselineSha256);
    expect(restoreCourse360LaunchCorrectiveCommerceSource(record.path, current)).toBe(previous);
    expect(restoreCourse360LaunchCorrectiveCommerceSource(record.path, previous)).toBe(previous);
  });
  it.each(COURSE360_LAUNCH_CORRECTIVE_COMMERCE_INVERSES)("rejects appended/missing/partial bytes for $path", record => {
    const current = restoreCourse360LaunchContinuationSource(record.path, readFileSync(record.path, "utf8"));
    const edit = record.edits.find(item => item.after.length > 0);
    if (!edit) throw new Error("Missing reviewed change");
    expect(() => restoreCourse360LaunchCorrectiveCommerceSource(record.path, `${current}\n// foreign appended bytes`)).toThrow("Unexpected corrective commerce source bytes");
    expect(() => restoreCourse360LaunchCorrectiveCommerceSource(record.path, current.slice(1))).toThrow("Unexpected corrective commerce source bytes");
    expect(() => restoreCourse360LaunchCorrectiveCommerceSource(record.path, current.replace(edit.after, `${edit.before}// partial corrective fragment\n`))).toThrow("Unexpected corrective commerce source bytes");
  });
});
