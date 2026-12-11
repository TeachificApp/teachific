/**
 * Internal course tags — admin-only labels used to filter the course list.
 * Tags live in their own table so no public, learner or catalog query ever reads them.
 */
import { z } from "zod";
import { and, eq, inArray, sql } from "drizzle-orm";
import { protectedProcedure, router } from "../_core/trpc";
import { lmsCourseInternalTags, lmsCourses } from "../../drizzle/schema";
import { assertCourse360BuilderCourse, requireCourse360BuilderSchool } from "../lib/course360BuilderSchoolScope";

export const COURSE_INTERNAL_TAG_MAX_LENGTH = 50;
export const COURSE_INTERNAL_TAGS_PER_COURSE = 20;

/** Trim, collapse whitespace, drop empties and case-insensitive duplicates (first spelling wins). */
export function normalizeCourseInternalTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const tag = raw.replace(/\s+/g, " ").trim().slice(0, COURSE_INTERNAL_TAG_MAX_LENGTH).trim();
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  return out.slice(0, COURSE_INTERNAL_TAGS_PER_COURSE);
}

let ensured: Promise<void> | null = null;
/** The table is additive and self-installing, so no manual migration step is needed on deploy. */
async function ensureCourseInternalTagsTable(db: any) {
  if (!ensured) {
    ensured = db.execute(sql`CREATE TABLE IF NOT EXISTS \`lms_course_internal_tags\` (
      \`id\` int AUTO_INCREMENT NOT NULL,
      \`orgId\` int NOT NULL,
      \`courseId\` int NOT NULL,
      \`tag\` varchar(50) NOT NULL,
      \`createdAt\` timestamp NOT NULL DEFAULT (now()),
      CONSTRAINT \`lms_course_internal_tags_id\` PRIMARY KEY(\`id\`),
      CONSTRAINT \`lms_course_internal_tags_course_tag\` UNIQUE(\`courseId\`,\`tag\`),
      KEY \`lms_course_internal_tags_org_tag\` (\`orgId\`,\`tag\`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`).then(() => undefined);
    ensured!.catch(() => { ensured = null; });
  }
  return ensured;
}

export const lmsCourseInternalTagsRouter = router({
  /** All internal tags for the active school's courses, keyed by course id. */
  listCourseInternalTags: protectedProcedure.query(async ({ ctx }) => {
    const { db, orgId } = await requireCourse360BuilderSchool(ctx);
    await ensureCourseInternalTagsTable(db);
    const rows = await db
      .select({ courseId: lmsCourseInternalTags.courseId, tag: lmsCourseInternalTags.tag })
      .from(lmsCourseInternalTags)
      .innerJoin(lmsCourses, and(eq(lmsCourses.id, lmsCourseInternalTags.courseId), eq(lmsCourses.orgId, orgId)))
      .where(eq(lmsCourseInternalTags.orgId, orgId))
      .orderBy(lmsCourseInternalTags.tag);
    const byCourse: Record<number, string[]> = {};
    const counts = new Map<string, { tag: string; count: number }>();
    for (const row of rows) {
      (byCourse[row.courseId] ??= []).push(row.tag);
      const key = row.tag.toLowerCase();
      const entry = counts.get(key);
      if (entry) entry.count += 1;
      else counts.set(key, { tag: row.tag, count: 1 });
    }
    const allTags = Array.from(counts.values()).sort((a, b) => a.tag.localeCompare(b.tag, undefined, { sensitivity: "base" }));
    return { byCourse, allTags };
  }),

  /** Replace a course's internal tags. */
  setCourseInternalTags: protectedProcedure
    .input(z.object({
      courseId: z.number().int(),
      tags: z.array(z.string().max(200)).max(100),
    }))
    .mutation(async ({ ctx, input }) => {
      const { db, orgId } = await assertCourse360BuilderCourse(ctx, input.courseId);
      await ensureCourseInternalTagsTable(db);
      const tags = normalizeCourseInternalTags(input.tags);
      await db.transaction(async (tx: any) => {
        await tx.delete(lmsCourseInternalTags).where(and(
          eq(lmsCourseInternalTags.courseId, input.courseId),
          eq(lmsCourseInternalTags.orgId, orgId),
        ));
        if (tags.length) {
          await tx.insert(lmsCourseInternalTags).values(tags.map(tag => ({ orgId, courseId: input.courseId, tag })));
        }
      });
      return { courseId: input.courseId, tags };
    }),

  /** Rename or remove a tag on every course in the active school. */
  renameCourseInternalTag: protectedProcedure
    .input(z.object({ from: z.string().min(1).max(200), to: z.string().max(200) }))
    .mutation(async ({ ctx, input }) => {
      const { db, orgId } = await requireCourse360BuilderSchool(ctx);
      await ensureCourseInternalTagsTable(db);
      const [to] = normalizeCourseInternalTags([input.to]);
      const rows = await db.select({ id: lmsCourseInternalTags.id, courseId: lmsCourseInternalTags.courseId, tag: lmsCourseInternalTags.tag })
        .from(lmsCourseInternalTags)
        .where(eq(lmsCourseInternalTags.orgId, orgId));
      const fromKey = input.from.trim().toLowerCase();
      const matching = rows.filter(r => r.tag.toLowerCase() === fromKey);
      if (!matching.length) return { updated: 0 };
      await db.transaction(async (tx: any) => {
        await tx.delete(lmsCourseInternalTags).where(and(
          eq(lmsCourseInternalTags.orgId, orgId),
          inArray(lmsCourseInternalTags.id, matching.map(r => r.id)),
        ));
        if (to) {
          const toKey = to.toLowerCase();
          const removed = new Set(matching.map(r => r.id));
          const already = new Set(rows.filter(r => !removed.has(r.id) && r.tag.toLowerCase() === toKey).map(r => r.courseId));
          const courseIds = Array.from(new Set(matching.map(r => r.courseId))).filter(id => !already.has(id));
          if (courseIds.length) {
            await tx.insert(lmsCourseInternalTags).values(courseIds.map(courseId => ({ orgId, courseId, tag: to })));
          }
        }
      });
      return { updated: matching.length };
    }),
});
