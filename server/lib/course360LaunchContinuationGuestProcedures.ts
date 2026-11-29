import { and,eq } from "drizzle-orm";
import { course360GuestPurchases } from "./course360LaunchContinuationGuestTables";
import { guestEmail } from "./course360LaunchContinuationGuestCheckout";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { getDb } from "../db";
import { publicProcedure, protectedProcedure } from "../_core/trpc";
import { enforceCourse360AuthLimit } from "./course360LaunchAuthSecurity";
import { createCourse360GuestCheckout } from "./course360LaunchContinuationGuestCheckout";
import { acceptCourse360GuestPurchase, reviewCourse360GuestPurchase, requestCourse360GuestRecovery, runCourse360GuestJob } from "./course360LaunchContinuationGuest";
import { deliverCourse360GuestDownload, listCourse360GuestDownloads } from "./course360LaunchContinuationGuestDownload";
import { assertCourse360GuestMutationRequest } from "./course360LaunchContinuationGuestRequest";
const token = z.string().regex(/^c360gp1\.[a-f0-9]{64}$/);
const purchaseId = z.string().uuid();
async function database() { const db = await getDb(); if (!db) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "School purchase recovery is temporarily unavailable." }); return db; }
export async function guestCheckoutProcedure(input: Parameters<typeof createCourse360GuestCheckout>[2], req: any) {
  assertCourse360GuestMutationRequest(req);
  await enforceCourse360AuthLimit(req, "guest_checkout", input.email);
  const db = await database(), result = await createCourse360GuestCheckout(db, req, input);
  if (result.type === "free") await runCourse360GuestJob(db, `${result.purchaseId}:proof`);
  return result;
}
/** Spread into the ALREADY-mounted learner router, not a detached unmounted router. */
export const course360GuestProcedures = {
  course360GuestCheckout: publicProcedure.input(z.object({ contentType: z.enum(["course", "download"]), slug: z.string().min(1).max(255), name: z.string().min(1).max(255), email: z.string().email().max(255), pricingOptionId: z.number().int().positive().optional(), selectedBumpIds: z.array(z.number().int().positive()).max(20).optional(), promoCode: z.string().max(64).optional(), termsAccepted: z.boolean() })).mutation(({ input, ctx }) => guestCheckoutProcedure(input, ctx.req)),
  course360GuestReview: publicProcedure.input(z.object({ token })).mutation(async ({ input, ctx }) => {
    assertCourse360GuestMutationRequest(ctx.req);
    ctx.res.setHeader("Cache-Control", "private, no-store");
    await enforceCourse360AuthLimit(ctx.req, "guest_review");
    return reviewCourse360GuestPurchase(await database(), ctx.req, input.token, ctx.user?.id);
  }),
  course360GuestSetupAndAccept: publicProcedure.input(z.object({ token, name: z.string().min(1).max(255), password: z.string().min(12).max(72), acceptPurchase: z.literal(true) })).mutation(async ({ input, ctx }) => {
    assertCourse360GuestMutationRequest(ctx.req);
    await enforceCourse360AuthLimit(ctx.req, "guest_setup");
    if (ctx.user) throw new TRPCError({ code: "CONFLICT", message: "Use the explicit signed-in purchase acceptance action; account setup never changes existing credentials." });
    const db = await database(), result = await acceptCourse360GuestPurchase(db, ctx.req, input);
    const job = await runCourse360GuestJob(db, `${result.purchaseId}:grant`);
    return { ...result, fulfillmentPending: !job.completed };
  }),
  course360GuestAccept: protectedProcedure.input(z.object({ token, acceptPurchase: z.literal(true) })).mutation(async ({ input, ctx }) => {
    assertCourse360GuestMutationRequest(ctx.req);
    await enforceCourse360AuthLimit(ctx.req, "guest_accept");
    const db = await database(), result = await acceptCourse360GuestPurchase(db, ctx.req, { ...input, actorId: ctx.user.id });
    const job = await runCourse360GuestJob(db, `${result.purchaseId}:grant`);
    return { ...result, fulfillmentPending: !job.completed && result.state !== "fulfilled" };
  }),
  course360GuestRecovery: publicProcedure.input(z.object({ email: z.string().email().max(255), orgId: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
    assertCourse360GuestMutationRequest(ctx.req);
    await enforceCourse360AuthLimit(ctx.req, "guest_recovery", input.email);
    const db=await database(), result=await requestCourse360GuestRecovery(db, ctx.req, input);
    const ready=await db.select().from(course360GuestPurchases).where(and(eq(course360GuestPurchases.orgId,input.orgId),eq(course360GuestPurchases.recipientEmail,guestEmail(input.email)),eq(course360GuestPurchases.state,"paid_pending_proof"))).limit(20);
    for(const purchase of ready)await runCourse360GuestJob(db,`${purchase.id}:proof`);
    return result;
  }),
  course360GuestDownloads: protectedProcedure.input(z.object({ purchaseId })).query(async ({ input, ctx }) => listCourse360GuestDownloads(await database(), ctx.req, ctx.user.id, input.purchaseId)),
  course360GuestDownload: protectedProcedure.input(z.object({ purchaseId, fileId: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
    assertCourse360GuestMutationRequest(ctx.req);
    await enforceCourse360AuthLimit(ctx.req, "guest_download");
    return deliverCourse360GuestDownload(await database(), ctx.req, ctx.user.id, input.purchaseId, input.fileId);
  }),
};
