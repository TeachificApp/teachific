import { z } from "zod";
import { protectedProcedure } from "./_core/trpc";
import { getCourse360PrivateToolProfileAccess, setCourse360PrivateToolProfileAccess } from "./lib/course360PrivateToolProfiles";

const identity = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

/** Persisted platform authorization and exact current-school checks live in the
 * helper transaction; neither a session role nor a supplied org ID grants access. */
export const course360PrivateToolProcedures = {
  getProfileAppAccess: protectedProcedure
    .input(z.object({ userId: identity, orgId: identity.optional() }).strict())
    .query(({ ctx, input }) => getCourse360PrivateToolProfileAccess(ctx.user.id, input.userId, input.orgId)),
  setProfileAppAccess: protectedProcedure
    .input(z.object({ userId: identity, orgId: identity, product: z.enum(["studio", "creator"]), mode: z.enum(["disabled", "complimentary", "payment_required"]) }).strict())
    .mutation(({ ctx, input }) => setCourse360PrivateToolProfileAccess(ctx.user.id, input.userId, input.orgId, input.product, input.mode)),
};
