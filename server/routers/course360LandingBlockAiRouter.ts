import { TRPCError } from "@trpc/server";
import { protectedProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import { course360LandingBlockAiInput, reformatCourse360LandingBlock } from "../lib/course360LandingBlockAi";

/** Stateless preview only: the caller reviews/applies patches to its draft and
 * retains the existing explicit save flow. There are no database writes here. */
export const course360LandingBlockAiRouter = router({
  aiReformatLandingBlock: protectedProcedure.input(course360LandingBlockAiInput).mutation(async ({ ctx, input }) => {
    const db = await getDb();
    if (!db) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Database unavailable. Nothing was changed." });
    return reformatCourse360LandingBlock(db, ctx.user.id, input);
  }),
});
