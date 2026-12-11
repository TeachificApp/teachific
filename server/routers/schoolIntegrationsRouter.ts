/** Per-school integrations: API keys (Zapier app / REST), Claude connector, Canva, email test. */
import { TRPCError } from "@trpc/server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { users, zapierWebhooks } from "../../drizzle/schema";
import { protectedProcedure, router } from "../_core/trpc";
import { createSchoolApiKey, listSchoolApiKeys, revokeSchoolApiKey } from "../lib/integrations/apiKeys";
import { approveAuthorization, denyAuthorization, describeAuthorization, listSchoolConnections, revokeSchoolConnection } from "../lib/integrations/claudeOauth";
import { canvaStatus, disconnectCanva, importCanvaDesign, listCanvaDesigns, startCanvaConnect } from "../lib/integrations/canva";
import { listAdminSchools, publicOrigin, requireIntegrationSchool } from "../lib/integrations/scope";
import { loadSchoolEmailSettings, schoolEmailTransport } from "../lib/orgEmailSendingSettings";
import { submitSchoolEmail } from "../lib/orgEmailProviderTransport";
import { zapierAllowedForTier, zapierTierForSchool } from "../zapierRouter";

const scope = z.object({ orgId: z.number().int().positive().optional() }).optional();

export const schoolIntegrationsRouter = router({
  /** Connection status of every integration for the selected school. */
  overview: protectedProcedure.input(scope).query(async ({ ctx, input }) => {
    const { db, orgId, org } = await requireIntegrationSchool(ctx.user, input?.orgId);
    const [hooks] = await db.select({ n: sql<number>`COUNT(*)` }).from(zapierWebhooks).where(eq(zapierWebhooks.orgId, orgId));
    const keys = await listSchoolApiKeys(db, orgId);
    const claude = await listSchoolConnections(db, orgId);
    const canva = await canvaStatus(db, orgId);
    const email = await loadSchoolEmailSettings(orgId, db).then(state => ({ provider: state.provider, configured: !!schoolEmailTransport(state) })).catch(() => ({ provider: "sendgrid" as const, configured: false }));
    const tier = await zapierTierForSchool(orgId);
    return {
      orgId, schoolName: org.name,
      zapier: { allowed: zapierAllowedForTier(tier) || ctx.user.role === "site_owner" || ctx.user.role === "site_admin", subscriptions: Number(hooks?.n ?? 0), apiKeys: keys.length },
      claude: { connections: claude.length, apiKeys: keys.length },
      canva: { configured: canva.configured, connected: canva.connected, displayName: canva.displayName },
      email,
    };
  }),

  apiKeys: router({
    list: protectedProcedure.input(scope).query(async ({ ctx, input }) => {
      const { db, orgId } = await requireIntegrationSchool(ctx.user, input?.orgId);
      return listSchoolApiKeys(db, orgId);
    }),
    create: protectedProcedure.input(z.object({ orgId: z.number().int().positive().optional(), name: z.string().trim().min(1).max(255) })).mutation(async ({ ctx, input }) => {
      const { db, orgId } = await requireIntegrationSchool(ctx.user, input.orgId);
      return createSchoolApiKey(db, orgId, input.name, ctx.user.id);
    }),
    revoke: protectedProcedure.input(z.object({ orgId: z.number().int().positive().optional(), id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      const { db, orgId } = await requireIntegrationSchool(ctx.user, input.orgId);
      return revokeSchoolApiKey(db, orgId, input.id);
    }),
  }),

  claude: router({
    status: protectedProcedure.input(scope).query(async ({ ctx, input }) => {
      const { db, orgId } = await requireIntegrationSchool(ctx.user, input?.orgId);
      const origin = publicOrigin(ctx.req as any);
      return { mcpUrl: `${origin}/mcp`, connections: await listSchoolConnections(db, orgId) };
    }),
    disconnect: protectedProcedure.input(z.object({ orgId: z.number().int().positive().optional(), grantId: z.string().min(1).max(64) })).mutation(async ({ ctx, input }) => {
      const { db, orgId } = await requireIntegrationSchool(ctx.user, input.orgId);
      return revokeSchoolConnection(db, orgId, input.grantId);
    }),
    /** Consent screen data: who is asking and which schools this user can connect. */
    authRequest: protectedProcedure.input(z.object({ requestId: z.string().min(1).max(64) })).query(async ({ ctx, input }) => {
      const request = await describeAuthorization(input.requestId);
      return { ...request, schools: await listAdminSchools(ctx.user) };
    }),
    approve: protectedProcedure.input(z.object({ requestId: z.string().min(1).max(64), orgId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
      await requireIntegrationSchool(ctx.user, input.orgId);
      return approveAuthorization(input.requestId, ctx.user, input.orgId, publicOrigin(ctx.req as any));
    }),
    deny: protectedProcedure.input(z.object({ requestId: z.string().min(1).max(64) })).mutation(async ({ input }) => denyAuthorization(input.requestId)),
  }),

  canva: router({
    status: protectedProcedure.input(scope).query(async ({ ctx, input }) => {
      const { db, orgId } = await requireIntegrationSchool(ctx.user, input?.orgId);
      return canvaStatus(db, orgId);
    }),
    connect: protectedProcedure.input(z.object({ orgId: z.number().int().positive().optional(), returnUrl: z.string().max(2000).optional() })).mutation(async ({ ctx, input }) => {
      const { db, orgId } = await requireIntegrationSchool(ctx.user, input.orgId);
      return startCanvaConnect(db, orgId, ctx.user.id, input.returnUrl);
    }),
    disconnect: protectedProcedure.input(scope).mutation(async ({ ctx, input }) => {
      const { db, orgId } = await requireIntegrationSchool(ctx.user, input?.orgId);
      return disconnectCanva(db, orgId);
    }),
    designs: protectedProcedure.input(z.object({ orgId: z.number().int().positive().optional(), query: z.string().max(255).optional(), continuation: z.string().max(2000).optional() })).query(async ({ ctx, input }) => {
      const { db, orgId } = await requireIntegrationSchool(ctx.user, input.orgId);
      return listCanvaDesigns(db, orgId, input);
    }),
    importDesign: protectedProcedure.input(z.object({
      orgId: z.number().int().positive().optional(),
      designId: z.string().min(1).max(128),
      title: z.string().trim().min(1).max(255),
      mode: z.enum(["pages", "single", "editable"]).default("pages"),
    })).mutation(async ({ ctx, input }) => {
      const { db, orgId } = await requireIntegrationSchool(ctx.user, input.orgId);
      return importCanvaDesign(db, orgId, ctx.user, input);
    }),
  }),

  email: router({
    /** Really sends one email through the school's own SendGrid / SMTP.com account to the signed-in admin. */
    sendTest: protectedProcedure.input(scope).mutation(async ({ ctx, input }) => {
      const { db, orgId, org } = await requireIntegrationSchool(ctx.user, input?.orgId);
      const [me] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, ctx.user.id)).limit(1);
      if (!me?.email) throw new TRPCError({ code: "BAD_REQUEST", message: "Your account has no email address." });
      const state = await loadSchoolEmailSettings(orgId, db);
      const transport = schoolEmailTransport(state);
      if (!transport) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Save an API key and sender email (and channel for SMTP.com) for the selected provider first." });
      const provider = transport.provider === "smtp_com" ? "SMTP.com" : "SendGrid";
      const accepted = await submitSchoolEmail({
        to: { name: me.name || me.email, email: me.email },
        subject: `Test email from ${org.name} (${provider})`,
        htmlBody: `<p>This is a test email sent through <strong>${org.name}</strong>'s own ${provider} account from Course360.</p><p>Sender: ${transport.fromName} &lt;${transport.fromEmail}&gt;</p><p>If you received this, your school's email sending works.</p>`,
      }, transport);
      if (!accepted) throw new TRPCError({ code: "PRECONDITION_FAILED", message: `${provider} did not accept the test email. Check the API key, that the sender email/domain is verified in ${provider}${transport.provider === "smtp_com" ? ", and that the channel is active" : ""}.` });
      return { sentTo: me.email, provider };
    }),
  }),
});
