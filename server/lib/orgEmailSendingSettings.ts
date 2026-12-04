import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { organizations, orgEmailSendingSettings, users, userActiveOrg, orgMembers, orgSubscriptions } from "../../drizzle/schema";
import { getDb } from "../db";
import { requireCurrentMarketingSchool } from "./marketingAccess";
import { canAdministerMarketingSchool } from "../../shared/marketingAccess";
import { decryptOrgKey, encryptOrgKey } from "../sendgrid";
import { decryptSmtpComKey, encryptSmtpComKey } from "./orgEmailProviderCrypto";
import { course360LaunchPaidToolsMarketingEntitled } from "./course360LaunchPaidToolsMarketing";
import type { OrgEmailProvider, SchoolEmailTransport } from "./orgEmailProviderTransport";

type Actor = { id: number; role: string };
type Database = NonNullable<Awaited<ReturnType<typeof getDb>>>;
export const sendingScopeSchema = z.object({ orgId: z.number().int().positive() });
export const sendingUpdateSchema = sendingScopeSchema.extend({
  provider: z.enum(["sendgrid", "smtp_com"]),
  whiteLabelTransactional: z.boolean().optional(),
  customSenderName: z.string().trim().max(255).optional(),
  customSenderEmail: z.union([z.literal(""), z.string().trim().email().max(320)]).optional(),
  ownSendGridKey: z.string().trim().max(4096).optional(),
  smtpComApiKey: z.string().trim().max(4096).optional(),
  smtpComChannel: z.string().trim().max(255).refine(value => !/[\r\n\x00]/.test(value), "Invalid channel name").optional(),
});

function unavailable() { return new TRPCError({ code: "PRECONDITION_FAILED", message: "School email settings are unavailable. Please retry or contact support." }); }
export function schoolEmailConfigurationRequired() { return new TRPCError({ code: "PRECONDITION_FAILED", message: "Configure the selected school email provider, sender email, and channel (for SMTP.com) before sending or scheduling." }); }

/** Only a missing ROW defaults to SendGrid. Query/schema failures fail closed. */
export async function loadSchoolEmailSettings(orgId: number, existingDb?: Database) {
  const db = existingDb ?? await getDb();
  if (!db) throw unavailable();
  try {
    const [org] = await db.select({ id: organizations.id, name: organizations.name, ownSendGridKeyEncrypted: organizations.ownSendGridKeyEncrypted, customSenderName: organizations.customSenderName, customSenderEmail: organizations.customSenderEmail }).from(organizations).where(eq(organizations.id, orgId)).limit(1);
    if (!org) throw new TRPCError({ code: "NOT_FOUND", message: "School not found." });
    const [settings] = await db.select().from(orgEmailSendingSettings).where(eq(orgEmailSendingSettings.orgId, orgId)).limit(1);
    const provider: OrgEmailProvider = settings?.provider ?? "sendgrid";
    if (provider !== "sendgrid" && provider !== "smtp_com") throw unavailable();
    const [subscription] = await db.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, orgId)).limit(1);
    return { org, settings, provider, whiteLabelEligible: course360LaunchPaidToolsMarketingEntitled(subscription) };
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw unavailable();
  }
}
export type SchoolEmailSettings = Awaited<ReturnType<typeof loadSchoolEmailSettings>>;
function decryptAvailable(encrypted: string | null | undefined, decrypt: (value: string) => string) {
  if (!encrypted) return null;
  try { return decrypt(encrypted).trim() || null; } catch { return null; }
}
export function schoolEmailTransport(state: SchoolEmailSettings): SchoolEmailTransport | null {
  const apiKey = state.provider === "smtp_com"
    ? decryptAvailable(state.settings?.smtpComApiKeyEncrypted, value => decryptSmtpComKey(value, state.org.id))
    : decryptAvailable(state.org.ownSendGridKeyEncrypted, decryptOrgKey);
  const fromEmail = state.org.customSenderEmail?.trim() ?? "";
  const channel = state.settings?.smtpComChannel?.trim() ?? "";
  if (!apiKey || !z.string().email().safeParse(fromEmail).success || (state.provider === "smtp_com" && !channel)) return null;
  return { provider: state.provider, apiKey, fromName: state.org.customSenderName || state.org.name || "Course360™", fromEmail, smtpComChannel: channel };
}
export async function requireSchoolEmailTransport(orgId: number, db?: Database) {
  const transport = schoolEmailTransport(await loadSchoolEmailSettings(orgId, db));
  if (!transport) throw schoolEmailConfigurationRequired();
  return transport;
}
export function safeSendingDto(actorId: number, state: SchoolEmailSettings) {
  return {
    actorId, orgId: state.org.id, provider: state.provider,
    whiteLabelTransactional: state.settings?.whiteLabelTransactional ?? false,
    whiteLabelEligible: state.whiteLabelEligible,
    whiteLabelActive: !!state.settings?.whiteLabelTransactional && state.whiteLabelEligible && !!schoolEmailTransport(state),
    isConfigured: !!schoolEmailTransport(state),
    hasOwnSendGridKey: !!state.org.ownSendGridKeyEncrypted,
    hasSmtpComKey: !!state.settings?.smtpComApiKeyEncrypted,
    smtpComChannel: state.settings?.smtpComChannel ?? "",
    customSenderName: state.org.customSenderName ?? "",
    customSenderEmail: state.org.customSenderEmail ?? "",
  };
}
export async function getSendingSettings(actor: Actor, orgId: number) {
  const { db } = await requireCurrentMarketingSchool(actor, orgId);
  const state = await loadSchoolEmailSettings(orgId, db);
  await requireCurrentMarketingSchool(actor, orgId);
  return safeSendingDto(actor.id, state);
}

/** Lock authority rows before rechecking fresh saved selection and exact identity. */
export async function withSendingSettingsAuthority<T>(actor: Actor, orgId: number, action: (tx: Database) => Promise<T>): Promise<T> {
  const { db } = await requireCurrentMarketingSchool(actor, orgId);
  return db.transaction(async tx => {
    const [identity] = await tx.select().from(users).where(eq(users.id, actor.id)).limit(1).for("update");
    const [selected] = await tx.select().from(userActiveOrg).where(eq(userActiveOrg.userId, actor.id)).limit(1).for("update");
    const [membership] = await tx.select().from(orgMembers).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, actor.id))).limit(1).for("update");
    const [school] = await tx.select({ isActive: organizations.isActive }).from(organizations).where(eq(organizations.id, orgId)).limit(1).for("update");
    // Keep paid eligibility stable through this save, without modifying billing state.
    await tx.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, orgId)).limit(1).for("update");
    if ((selected && selected.orgId !== orgId) || !school?.isActive || !canAdministerMarketingSchool(actor.id, orgId, identity, membership)) throw new TRPCError({ code: "FORBIDDEN", message: "Administrator access to the current school is required." });
    await requireCurrentMarketingSchool(actor, orgId);
    return action(tx as unknown as Database);
  });
}

export async function updateSendingSettings(actor: Actor, input: z.infer<typeof sendingUpdateSchema>) {
  await withSendingSettingsAuthority(actor, input.orgId, async tx => {
    const orgUpdates: Partial<typeof organizations.$inferInsert> = {};
    if (input.customSenderName !== undefined) orgUpdates.customSenderName = input.customSenderName || null;
    if (input.customSenderEmail !== undefined) orgUpdates.customSenderEmail = input.customSenderEmail || null;
    if (input.ownSendGridKey?.trim()) orgUpdates.ownSendGridKeyEncrypted = encryptOrgKey(input.ownSendGridKey.trim());
    // Encrypt before any write; missing JWT_SECRET or malformed credentials cannot partially save.
    const settingsUpdates: Partial<typeof orgEmailSendingSettings.$inferInsert> = { provider: input.provider, updatedAt: new Date() };
    if (input.smtpComApiKey?.trim()) settingsUpdates.smtpComApiKeyEncrypted = encryptSmtpComKey(input.smtpComApiKey.trim(), input.orgId);
    if (input.smtpComChannel !== undefined) settingsUpdates.smtpComChannel = input.smtpComChannel || null;
    if (input.whiteLabelTransactional !== undefined) settingsUpdates.whiteLabelTransactional = input.whiteLabelTransactional;
    // Validate the merged proposed state before either table is written.
    const current = await loadSchoolEmailSettings(input.orgId, tx);
    const proposed = { ...current, provider: input.provider, org: { ...current.org, ...orgUpdates }, settings: { ...current.settings, ...settingsUpdates, orgId: input.orgId } } as SchoolEmailSettings;
    if (proposed.settings?.whiteLabelTransactional && (!proposed.whiteLabelEligible || !schoolEmailTransport(proposed))) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "White-label transactional email requires an active Pro or Enterprise school plan and a configured selected email provider." });
    if (Object.keys(orgUpdates).length) await tx.update(organizations).set({ ...orgUpdates, updatedAt: new Date() }).where(eq(organizations.id, input.orgId));
    await tx.insert(orgEmailSendingSettings).values({ orgId: input.orgId, ...settingsUpdates }).onDuplicateKeyUpdate({ set: settingsUpdates });
    await requireCurrentMarketingSchool(actor, input.orgId);
  });
  return getSendingSettings(actor, input.orgId);
}
