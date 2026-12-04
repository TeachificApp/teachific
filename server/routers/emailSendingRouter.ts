import { TRPCError } from "@trpc/server";
import { protectedProcedure, router } from "../_core/trpc";
import { requireCurrentMarketingSchool } from "../lib/marketingAccess";
import { getSendingSettings, sendingScopeSchema, sendingUpdateSchema, updateSendingSettings, requireSchoolEmailTransport } from "../lib/orgEmailSendingSettings";
import { validateSchoolEmailTransport } from "../lib/orgEmailProviderTransport";

export const emailSendingRouter = router({
  get: protectedProcedure.input(sendingScopeSchema).query(({ ctx, input }) => getSendingSettings(ctx.user, input.orgId)),
  update: protectedProcedure.input(sendingUpdateSchema).mutation(({ ctx, input }) => updateSendingSettings(ctx.user, input)),
  validate: protectedProcedure.input(sendingScopeSchema).mutation(async ({ ctx, input }) => {
    const { db } = await requireCurrentMarketingSchool(ctx.user, input.orgId);
    const transport = await requireSchoolEmailTransport(input.orgId, db);
    const success = await validateSchoolEmailTransport(transport);
    // The selection/actor may change while the provider is responding.
    await requireCurrentMarketingSchool(ctx.user, input.orgId);
    if (!success) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "The provider configuration check failed. Check the saved API key, sender and active channel. No delivery was attempted." });
    return { success: true as const, message: transport.provider === "sendgrid" ? "SendGrid accepted a sandbox payload. No email was delivered; sender domain and inbox delivery are not verified." : "SMTP.com API access and the selected active channel were checked. No email was sent; sender domain and inbox delivery are not verified." };
  }),
});
