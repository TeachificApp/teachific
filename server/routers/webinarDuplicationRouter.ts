import { TRPCError } from "@trpc/server";
import { protectedProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import { course360WebinarDuplicateInput, duplicateCourse360Webinar } from "../lib/course360WebinarDuplication";

/** Reused by the existing webinarAdmin.duplicate mount. Input never includes a
 * target school or copied rows; actual authority is reread in one transaction. */
export const duplicateWebinarProcedure = protectedProcedure.input(course360WebinarDuplicateInput).mutation(async ({ ctx, input }) => {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Webinar storage is unavailable. Please try again later." });
  return duplicateCourse360Webinar(db, ctx.user.id, input);
});

/** Small standalone contract used by the focused backend regression suite. */
export const webinarDuplicationRouter = router({ duplicate: duplicateWebinarProcedure });
