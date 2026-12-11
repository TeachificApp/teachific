import { describe, expect, it } from "vitest";
import { normalizeCourseInternalTags, COURSE_INTERNAL_TAGS_PER_COURSE } from "./routers/lmsCourseInternalTagsRouter";

describe("normalizeCourseInternalTags", () => {
  it("trims, collapses spaces and drops empties", () => {
    expect(normalizeCourseInternalTags(["  Q1   review ", "", "   "])).toEqual(["Q1 review"]);
  });
  it("removes case-insensitive duplicates keeping the first spelling", () => {
    expect(normalizeCourseInternalTags(["CME", "cme", "Echo"])).toEqual(["CME", "Echo"]);
  });
  it("caps tag length and tag count", () => {
    expect(normalizeCourseInternalTags(["x".repeat(80)])[0]).toHaveLength(50);
    const many = Array.from({ length: 40 }, (_, i) => `t${i}`);
    expect(normalizeCourseInternalTags(many)).toHaveLength(COURSE_INTERNAL_TAGS_PER_COURSE);
  });
});
