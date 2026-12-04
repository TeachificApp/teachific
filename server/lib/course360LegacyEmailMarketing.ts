import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { emailCampaigns, emailCampaignRecipients } from "../../drizzle/schema";
import { course360LaunchPaidToolsDeliveries } from "./course360LaunchRepairTables";
import { requireCurrentMarketingSchool } from "./marketingAccess";
import { withSendingSettingsAuthority } from "./orgEmailSendingSettings";
import { course360LaunchPaidToolsClaimOwned } from "./course360LaunchPaidToolsMarketing";

type Actor = { id: number; role: string };
type DraftFields = { name?: string; subject?: string; htmlBody?: string; textBody?: string; status?: string; scheduledAt?: Date | null };

/** This compatibility endpoint saves drafts only. Scheduling has a dedicated, provider-gated scheduler. */
export function requireLegacyDraftInput(input: DraftFields) {
  if ((input.status !== undefined && input.status !== "draft") || input.scheduledAt != null) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Save a draft here. Use emailCampaigns.campaigns.schedule with a future date to schedule it; delivery status is managed by the sender." });
  }
}

/** Resolve the saved current school before reading any campaign content, never from a client actor role. */
export async function requireLegacyMarketingCampaign(actor: Actor, id: number) {
  const { orgId, db } = await requireCurrentMarketingSchool(actor);
  const [campaign] = await db.select().from(emailCampaigns).where(and(eq(emailCampaigns.id, id), eq(emailCampaigns.orgId, orgId))).limit(1);
  if (!campaign) throw new TRPCError({ code: "NOT_FOUND", message: "Campaign not found for the current school." });
  return { orgId, db, campaign };
}

export async function createLegacyMarketingDraft(actor: Actor, input: DraftFields & { orgId: number; name: string; subject: string; htmlBody: string; templateId?: number }) {
  await requireCurrentMarketingSchool(actor, input.orgId);
  requireLegacyDraftInput(input);
  return withSendingSettingsAuthority(actor, input.orgId, async tx => {
    const [result] = await tx.insert(emailCampaigns).values({ orgId: input.orgId, name: input.name, templateId: input.templateId, subject: input.subject, htmlBody: input.htmlBody, textBody: input.textBody, status: "draft", createdBy: actor.id });
    const [saved] = await tx.select().from(emailCampaigns).where(and(eq(emailCampaigns.id, Number(result.insertId)), eq(emailCampaigns.orgId, input.orgId))).limit(1);
    return saved;
  });
}

/** A stale draft must never overwrite an in-flight dispatch, or erase tracking/recipient claims. */
export async function changeLegacyMarketingDraft(actor: Actor, id: number, input: DraftFields | null) {
  const { orgId } = await requireCurrentMarketingSchool(actor);
  if (input) requireLegacyDraftInput(input);
  return withSendingSettingsAuthority(actor, orgId, async tx => {
    const [campaign] = await tx.select().from(emailCampaigns).where(and(eq(emailCampaigns.id, id), eq(emailCampaigns.orgId, orgId))).limit(1).for("update");
    if (!campaign) throw new TRPCError({ code: "NOT_FOUND", message: "Campaign not found for the current school." });
    if (campaign.status !== "draft") throw new TRPCError({ code: "CONFLICT", message: "Only a pristine draft can be changed here. Use the scheduler to cancel or reschedule; duplicate a dispatched campaign for a new send." });
    const [recipients, claims] = await Promise.all([
      tx.select({ id: emailCampaignRecipients.id }).from(emailCampaignRecipients).where(eq(emailCampaignRecipients.campaignId, id)).limit(1),
      tx.select({ id: course360LaunchPaidToolsDeliveries.id }).from(course360LaunchPaidToolsDeliveries).where(and(eq(course360LaunchPaidToolsDeliveries.orgId, orgId), eq(course360LaunchPaidToolsDeliveries.campaignId, id))).limit(1),
    ]);
    if (recipients.length || claims.length || campaign.sentAt || campaign.scheduleCronTaskUid || (campaign.sentCount ?? 0) > 0 || (campaign.failedCount ?? 0) > 0) throw new TRPCError({ code: "CONFLICT", message: "This campaign has delivery or scheduling history. Saved content, tracking and claims are retained; duplicate it for a new draft." });
    if (input === null) {
      const removed = await tx.delete(emailCampaigns).where(and(eq(emailCampaigns.id, id), eq(emailCampaigns.orgId, orgId), eq(emailCampaigns.status, "draft")));
      if (!course360LaunchPaidToolsClaimOwned(removed)) throw new TRPCError({ code: "CONFLICT", message: "Campaign changed. Reload before retrying." });
      return campaign;
    }
    const { status: _status, scheduledAt: _scheduledAt, ...content } = input;
    const saved = await tx.update(emailCampaigns).set({ ...content, updatedAt: new Date() }).where(and(eq(emailCampaigns.id, id), eq(emailCampaigns.orgId, orgId), eq(emailCampaigns.status, "draft")));
    if (!course360LaunchPaidToolsClaimOwned(saved)) throw new TRPCError({ code: "CONFLICT", message: "Campaign changed. Reload before retrying." });
    const [updated] = await tx.select().from(emailCampaigns).where(and(eq(emailCampaigns.id, id), eq(emailCampaigns.orgId, orgId))).limit(1);
    return updated;
  });
}
