/**
 * Custom Teachific Authentication Router
 * Handles email/password registration, login, logout, email verification,
 * and password reset — completely independent of Manus OAuth.
 */
import { z } from "zod";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { router, publicProcedure, protectedProcedure } from "./_core/trpc";
import { TRPCError } from "@trpc/server";
import { getDb } from "./db";
import { users, orgMembers, organizations } from "../drizzle/schema";
import { eq } from "drizzle-orm";
import { sendEmail } from "./sendgrid";
import * as dbHelpers from "./db";
import { verifyEmailHtml, resetPasswordHtml, magicLinkEmailHtml } from "./emailTemplates";
import { completeCourse360MailboxProof, consumeCourse360AuthToken, createCourse360Session, createCourse360SessionInTransaction, course360CredentialTag, Course360InvalidAuthToken, isCourse360MailboxPending, issueCourse360AuthToken, issueCourse360AuthTokenInTransaction, lockCourse360AuthUser, markCourse360MailboxPending, revokeCourse360UserSessions, revokeCourse360UserSessionsInTransaction, type Course360AuthDb } from "./lib/course360LaunchAuth";
import { enforceCourse360AuthLimit, observeCourse360AuthDelivery, recordCourse360AuthEvent } from "./lib/course360LaunchAuthSecurity";
import { getOrgBaseUrl } from "./lib/orgUrl";
import { clearCourse360SessionCookies, getSessionCookieOptions } from "./_core/cookies";
import { getCourse360PlatformAppUrl } from "../shared/brands";
import { resolvePublicOrganizationScope } from "./lib/publicOrgRequestScope";

const COOKIE_NAME = "teachific_session";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const BCRYPT_ROUNDS = 12;
const SESSION_COOKIE_VARIANTS = [
  COOKIE_NAME,
  `${COOKIE_NAME}_lax`,
  `${COOKIE_NAME}_host`,
] as const;
function getSiteUrl() {
  return getCourse360PlatformAppUrl().replace(/\/$/, "");
}

function generateOpenId(): string {
  return `local_${crypto.randomUUID().replace(/-/g, "")}`;
}

export function serializeCookie(
  name: string,
  value: string,
  maxAge: number,
  req: Parameters<typeof getSessionCookieOptions>[0],
  sameSite: "none" | "lax" = process.env.NODE_ENV === "production" ? "none" : "lax",
  includePlatformDomain = true,
): string {
  const options = getSessionCookieOptions(req);
  let str = `${name}=${encodeURIComponent(value)}; HttpOnly; Path=/; Max-Age=${maxAge}`;
  if (options.secure) str += "; Secure";
  str += sameSite === "none" ? "; SameSite=None" : "; SameSite=Lax";
  if (includePlatformDomain && options.domain) str += `; Domain=${options.domain}`;
  return str;
}

/**
 * Issue direct-auth cookies that survive an email-client handoff and an
 * organization-subdomain redirect. Host-only copies take precedence on the
 * host that completed sign-in, while domain copies preserve Course360 SSO.
 * Clear the old host-only variants first so a stale same-named cookie cannot
 * win due to browser cookie header ordering.
 */
export function serializeAuthSessionCookies(
  sessionToken: string,
  req: Parameters<typeof getSessionCookieOptions>[0],
): string[] {
  const clearHostOnly = SESSION_COOKIE_VARIANTS.map((name) =>
    serializeCookie(name, "", 0, req, "lax", false),
  );

  return [
    ...clearHostOnly,
    serializeCookie(COOKIE_NAME, sessionToken, COOKIE_MAX_AGE, req),
    serializeCookie(`${COOKIE_NAME}_lax`, sessionToken, COOKIE_MAX_AGE, req, "lax"),
    serializeCookie(`${COOKIE_NAME}_host`, sessionToken, COOKIE_MAX_AGE, req, "lax", false),
  ];
}

export function serializeAuthSessionCookieClears(
  req: Parameters<typeof getSessionCookieOptions>[0],
): string[] {
  return [
    ...SESSION_COOKIE_VARIANTS.map((name) => serializeCookie(name, "", 0, req, "lax", false)),
    ...SESSION_COOKIE_VARIANTS.map((name) => serializeCookie(name, "", 0, req, "lax", true)),
  ];
}

/** Rotate the presented browser session while retaining required cookie variants. */
async function installCourse360Session(ctx: { req: Parameters<typeof getSessionCookieOptions>[0]; res: import("express").Response }, token: string): Promise<void> {
  await clearCourse360SessionCookies(ctx.req, ctx.res);
  const existing = ctx.res.getHeader?.("Set-Cookie");
  const clears = Array.isArray(existing) ? existing.map(String) : typeof existing === "string" ? [existing] : [];
  ctx.res.setHeader("Set-Cookie", [...clears, ...serializeAuthSessionCookies(token, ctx.req)]);
}

function normalizeAccountAccessOrigin(origin?: string | null): string | null {
  if (!origin) return null;
  try {
    const url = new URL(origin);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.origin.replace(/\/$/, "");
  } catch {
    return null;
  }
}

/**
 * A client-provided origin must correspond to an organization that the
 * recipient belongs to. This avoids sending account links to arbitrary URLs
 * while keeping organization subdomains and verified custom domains intact.
 */
async function resolveAccountAccessBaseUrl(
  db: NonNullable<Awaited<ReturnType<typeof getDb>>>,
  userId: number,
  requestedOrigin?: string | null,
): Promise<string> {
  // Platform administrators manage Course360 itself. Always issue their
  // account-access links on the canonical platform domain so an org custom
  // domain cannot create a host-only session then strand them at sign-in.
  const [account] = await db
    .select({ role: users.role })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (account?.role === "site_owner" || account?.role === "site_admin") {
    return getSiteUrl();
  }

  const normalizedOrigin = normalizeAccountAccessOrigin(requestedOrigin);
  if (!normalizedOrigin) return getSiteUrl();

  const memberships = await db
    .select({
      slug: organizations.slug,
      customDomain: organizations.customDomain,
      domainVerificationStatus: organizations.domainVerificationStatus,
    })
    .from(orgMembers)
    .innerJoin(organizations, eq(orgMembers.orgId, organizations.id))
    .where(eq(orgMembers.userId, userId));

  const matchingOrganization = memberships.find((organization) =>
    getOrgBaseUrl(
      organization.slug,
      organization.customDomain,
      organization.domainVerificationStatus,
    ).toLowerCase() === normalizedOrigin.toLowerCase(),
  );

  return matchingOrganization
    ? getOrgBaseUrl(
        matchingOrganization.slug,
        matchingOrganization.customDomain,
        matchingOrganization.domainVerificationStatus,
      )
    : getSiteUrl();
}

// ─── Router ───────────────────────────────────────────────────────────────────
export const customAuthRouter = router({

  /** Register a new user with email + password — auto-signs in immediately */
  register: publicProcedure
    .input(z.object({
      name: z.string().min(1).max(100),
      email: z.string().email().max(320),
      password: z.string().min(8).max(128),
    }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable." });
      await enforceCourse360AuthLimit(ctx.req, "register", input.email);

      // School-owner accounts are created only after card-backed Stripe Checkout
      // succeeds. Direct registration is retained for learners joining an actual
      // organization domain; the request host, not a browser-supplied org ID,
      // determines that organization.
      const publicOrgScope = await resolvePublicOrganizationScope(
        db as unknown as Parameters<typeof resolvePublicOrganizationScope>[0],
        ctx.req,
      );
      if (!publicOrgScope || !["course360_subdomain", "custom_domain"].includes(publicOrgScope.source)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Start a new Course360™ school by choosing a paid plan and completing secure checkout first.",
        });
      }

      const settings = await dbHelpers.getPlatformSettings();
      if (!settings?.allowPublicRegistration) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Public registration is currently closed." });
      }

      const existing = await db.select({ id: users.id }).from(users)
        .where(eq(users.email, input.email.toLowerCase()))
        .limit(1);
      if (existing.length > 0) {
        return { success: true, autoSignedIn: false, orgSlug: publicOrgScope.slug, user: null,
          message: "If this address can be registered, your account is ready. Otherwise, sign in or use password recovery." };
      }

      const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
      const openId = generateOpenId();

      let verificationToken = "";
      await db.transaction(async transaction => {
      const tx = transaction as Course360AuthDb;
      await tx.insert(users).values({
        openId,
        name: input.name,
        email: input.email.toLowerCase(),
        loginMethod: "email",
        role: "user",
        passwordHash,
        // Preserve provisional learner access, never equate it with mailbox proof.
        emailVerified: false,
        lastSignedIn: new Date(),
      });
      const [identity] = await tx.select().from(users).where(eq(users.openId, openId)).limit(1);
      if (!identity) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await markCourse360MailboxPending(tx, identity.id);
      verificationToken = await issueCourse360AuthTokenInTransaction(tx, { userId: identity.id, purpose: "verify_email" });
      });

      const [newUser] = await db.select().from(users)
        .where(eq(users.email, input.email.toLowerCase()))
        .limit(1);

      let orgSlug: string | null = null;
      if (newUser) {
        try {
          await dbHelpers.addOrgMember(publicOrgScope.id, newUser.id, "member");
          orgSlug = publicOrgScope.slug;
        } catch {}

        // Send verification email in background (non-blocking)
        const verifyUrl = `${getSiteUrl()}/verify-email?token=${verificationToken}`;
        await observeCourse360AuthDelivery(ctx.req, "verification_delivery", newUser.id, () => sendEmail({
          to: input.email,
          subject: "Welcome to Course360™ — please verify your email",
          html: verifyEmailHtml(input.name, verifyUrl),
        }));

        // Auto sign-in: issue session cookie immediately
        const sessionToken = await createCourse360Session(newUser.id);
        await installCourse360Session(ctx, sessionToken);
        await recordCourse360AuthEvent(ctx.req, { method: "register", outcome: "success", reason: "provisional_learner", userId: newUser.id });
      }

      return {
        success: true,
        autoSignedIn: true,
        orgSlug,
        user: newUser ? { id: newUser.id, name: newUser.name, email: newUser.email, role: newUser.role } : null,
        message: "If this address can be registered, your account is ready. Otherwise, sign in or use password recovery.",
      };
    }),

  /** Login with email + password */
  login: publicProcedure
    .input(z.object({
      email: z.string().email(),
      password: z.string().min(1),
    }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await enforceCourse360AuthLimit(ctx.req, "login", input.email);

      const [user] = await db.select().from(users)
        .where(eq(users.email, input.email.toLowerCase()))
        .limit(1);

      if (!user || !user.passwordHash) {
        await recordCourse360AuthEvent(ctx.req, { method: "password", outcome: "failure", reason: "invalid_credentials", email: input.email });
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid email or password." });
      }

      const valid = await bcrypt.compare(input.password, user.passwordHash);
      if (!valid) {
        await recordCourse360AuthEvent(ctx.req, { method: "password", outcome: "failure", reason: "invalid_credentials", email: input.email, userId: user.id });
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Invalid email or password." });
      }

      if (!user.emailVerified) {
        // Retain admin-created/legacy exemption. Self-learners keep provisional
        // access but cannot become verified through password possession alone.
        if (!user.emailVerificationToken && !await isCourse360MailboxPending(user.id)) {
          await db.update(users).set({ emailVerified: true }).where(eq(users.id, user.id));
          user.emailVerified = true;
        }
      }
      await db.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, user.id));

      const sessionToken = await createCourse360Session(user.id, course360CredentialTag(user));
      await installCourse360Session(ctx, sessionToken);
      await recordCourse360AuthEvent(ctx.req, { method: "password", outcome: "success", reason: "authenticated", userId: user.id });

      // Resolve the user's primary org slug for immediate subdomain redirect
      const ROLE_PRIORITY: Record<string, number> = {
        org_super_admin: 100, org_admin: 90, sub_admin: 70,
        instructor: 60, group_manager: 50, group_member: 40, member: 20, user: 10,
      };
      const memberships = await db
        .select({ role: orgMembers.role, slug: organizations.slug })
        .from(orgMembers)
        .innerJoin(organizations, eq(orgMembers.orgId, organizations.id))
        .where(eq(orgMembers.userId, user.id));
      const bestMembership = memberships.sort((a, b) =>
        (ROLE_PRIORITY[b.role] ?? 0) - (ROLE_PRIORITY[a.role] ?? 0)
      )[0];

      return {
        success: true,
        user: { id: user.id, name: user.name, email: user.email, role: user.role, emailVerified: user.emailVerified },
        orgSlug: bestMembership?.slug ?? null,
        orgRole: bestMembership?.role ?? null,
      };
    }),

  /** Logout */
  logout: publicProcedure.mutation(async ({ ctx }) => {
    await clearCourse360SessionCookies(ctx.req, ctx.res);
    return { success: true };
  }),

  /** Explicit, authenticated all-device logout; never revoke other identities. */
  logoutAll: protectedProcedure.mutation(async ({ ctx }) => {
    await revokeCourse360UserSessions(ctx.user.id);
    await clearCourse360SessionCookies(ctx.req, ctx.res);
    await recordCourse360AuthEvent(ctx.req, { method: "logout_all", outcome: "success", reason: "user_requested", userId: ctx.user.id });
    return { success: true };
  }),

  /** Get current user from custom session cookie */
  me: publicProcedure.query(async ({ ctx }) => {
    try {
      // The shared context validates every direct-auth cookie variant. Keeping
      // this endpoint on that resolver prevents a valid Lax/host-only magic
      // link session being reported as logged out by older callers.
      const user = ctx.user;
      if (!user) return null;

      return { id: user.id, name: user.name, email: user.email, role: user.role, emailVerified: user.emailVerified, openId: user.openId };
    } catch {
      return null;
    }
  }),

  /** Verify email with token */
  verifyEmail: publicProcedure
    .input(z.object({ token: z.string() }))
    .mutation(async ({ input, ctx }) => {
      await enforceCourse360AuthLimit(ctx.req, "verify_email");
      try {
        await consumeCourse360AuthToken(input.token, "verify_email", async (tx, user) => {
          await completeCourse360MailboxProof(tx, user.id);
        });
      } catch (error) {
        if (!(error instanceof Course360InvalidAuthToken)) throw error;
        await recordCourse360AuthEvent(ctx.req, { method: "verify_email", outcome: "failure", reason: "invalid_link" });
        throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid or expired verification link. Please request a new one." });
      }
      await recordCourse360AuthEvent(ctx.req, { method: "verify_email", outcome: "success", reason: "mailbox_proved" });
      return { success: true, message: "Email verified! You can now log in." };
    }),

  /** Resend verification email */
  resendVerification: publicProcedure
    .input(z.object({ email: z.string().email(), origin: z.string().url().optional() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: true };
      await enforceCourse360AuthLimit(ctx.req, "resend_verification", input.email);

      const [user] = await db.select().from(users).where(eq(users.email, input.email.toLowerCase())).limit(1);
      if (!user || user.emailVerified) return { success: true };

      const verificationToken = await issueCourse360AuthToken({ userId: user.id, purpose: "verify_email" });

      const baseUrl = await resolveAccountAccessBaseUrl(
        db,
        user.id,
        input.origin ?? ctx.req.headers.origin ?? null,
      );
      const verifyUrl = `${baseUrl}/verify-email?token=${verificationToken}`;
      await observeCourse360AuthDelivery(ctx.req, "verification_delivery", user.id, () => sendEmail({ to: input.email, subject: "Verify your Course360™ email address", html: verifyEmailHtml(user.name || "", verifyUrl) }));
      return { success: true };
    }),

  /** Request password reset */
  forgotPassword: publicProcedure
    .input(z.object({ email: z.string().email(), origin: z.string().url().optional() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: true };
      await enforceCourse360AuthLimit(ctx.req, "forgot_password", input.email);

      const [user] = await db.select().from(users).where(eq(users.email, input.email.toLowerCase())).limit(1);
      // Return success even if user not found (prevents email enumeration)
      if (!user) return { success: true };
      // Allow reset even for OAuth accounts (no passwordHash) so they can set a password

      const resetToken = await issueCourse360AuthToken({ userId: user.id, purpose: "reset_password" });

      const baseUrl = await resolveAccountAccessBaseUrl(
        db,
        user.id,
        input.origin ?? ctx.req.headers.origin ?? null,
      );
      const resetUrl = `${baseUrl}/reset-password?token=${resetToken}`;
      await observeCourse360AuthDelivery(ctx.req, "reset_delivery", user.id, () => sendEmail({ to: input.email, subject: "Reset your Course360™ password", html: resetPasswordHtml(user.name || "", resetUrl) }));
      return { success: true };
    }),

  /** Reset password with token */
  resetPassword: publicProcedure
    .input(z.object({ token: z.string(), newPassword: z.string().min(8).max(128) }))
    .mutation(async ({ input, ctx }) => {
      await enforceCourse360AuthLimit(ctx.req, "reset_password");
      const passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
      try {
        await consumeCourse360AuthToken(input.token, "password", async (tx, user) => {
          await tx.update(users).set({ passwordHash }).where(eq(users.id, user.id));
          await revokeCourse360UserSessionsInTransaction(tx, user.id);
          await completeCourse360MailboxProof(tx, user.id);
        });
      } catch (error) {
        if (!(error instanceof Course360InvalidAuthToken)) throw error;
        await recordCourse360AuthEvent(ctx.req, { method: "reset_password", outcome: "failure", reason: "invalid_link" });
        throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid or expired reset link. Please request a new one." });
      }
      await clearCourse360SessionCookies(ctx.req, ctx.res);
      await recordCourse360AuthEvent(ctx.req, { method: "reset_password", outcome: "success", reason: "credentials_changed" });
      return { success: true, message: "Password updated! You can now log in." };
    }),

  /** Request a magic link (passwordless sign-in) */
  requestMagicLink: publicProcedure
    .input(z.object({ email: z.string().email(), redirectTo: z.string().optional(), origin: z.string().url().optional() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await enforceCourse360AuthLimit(ctx.req, "request_magic", input.email);
      const [user] = await db.select().from(users).where(eq(users.email, input.email.toLowerCase())).limit(1);
      // Magic links are sign-in only. New school-owner registration must begin
      // in the account-creation flow so it proceeds through Starter checkout.
      // Preserve a generic success response to avoid account enumeration.
      if (!user) {
        return { success: true, message: "If an account exists for this address, a sign-in link has been sent." };
      }
      const token = await issueCourse360AuthToken({ userId: user.id, purpose: "magic_login", redirectTo: input.redirectTo });
      // Only preserve a requested origin when it belongs to an organization
      // the recipient belongs to; otherwise use the canonical platform URL.
      const baseUrl = await resolveAccountAccessBaseUrl(db, user.id, input.origin ?? ctx.req.headers.origin ?? null);
      const magicUrl = `${baseUrl}/magic-link/verify?token=${token}`;
      await observeCourse360AuthDelivery(ctx.req, "magic_delivery", user.id, () => sendEmail({
        to: input.email,
        subject: "Your Course360™ sign-in link",
        html: magicLinkEmailHtml(user.name ?? "", magicUrl, 15),
      }));
      return { success: true, message: "If an account exists for this address, a sign-in link has been sent." };
    }),

  /** Verify a magic link token and create a session */
  verifyMagicLink: publicProcedure
    .input(z.object({ token: z.string() }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await enforceCourse360AuthLimit(ctx.req, "verify_magic");
      let result: { user: typeof users.$inferSelect; record: { redirectTo: string | null }; sessionToken: string };
      try {
        result = await consumeCourse360AuthToken(input.token, "magic_login", async (tx, user, record) => {
          await completeCourse360MailboxProof(tx, user.id);
          await tx.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, user.id));
          const sessionToken = await createCourse360SessionInTransaction(tx, user.id);
          return { user, record, sessionToken };
        });
      } catch (error) {
        if (!(error instanceof Course360InvalidAuthToken)) throw error;
        await recordCourse360AuthEvent(ctx.req, { method: "magic_link", outcome: "failure", reason: "invalid_link" });
        throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid or expired sign-in link. Please request a new one." });
      }
      const { user, record, sessionToken } = result;
      await installCourse360Session(ctx, sessionToken);
      await recordCourse360AuthEvent(ctx.req, { method: "magic_link", outcome: "success", reason: "authenticated", userId: user.id });
      const ROLE_PRIORITY: Record<string, number> = {
        org_super_admin: 100, org_admin: 90, sub_admin: 70,
        instructor: 60, group_manager: 50, group_member: 40, member: 20, user: 10,
      };
      const memberships = await db
        .select({ role: orgMembers.role, slug: organizations.slug })
        .from(orgMembers)
        .innerJoin(organizations, eq(orgMembers.orgId, organizations.id))
        .where(eq(orgMembers.userId, user.id));
      const bestMembership = memberships.sort((a, b) =>
        (ROLE_PRIORITY[b.role] ?? 0) - (ROLE_PRIORITY[a.role] ?? 0)
      )[0];
      return {
        success: true,
        redirectTo: record.redirectTo ?? null,
        user: { id: user.id, name: user.name, email: user.email, role: user.role, emailVerified: true },
        orgSlug: bestMembership?.slug ?? null,
        orgRole: bestMembership?.role ?? null,
      };
    }),

  /** Change password (authenticated) */
  changePassword: protectedProcedure
    .input(z.object({ currentPassword: z.string(), newPassword: z.string().min(8).max(128) }))
    .mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      await enforceCourse360AuthLimit(ctx.req, "change_password", String(ctx.user.id));

      const [user] = await db.select().from(users).where(eq(users.id, ctx.user.id)).limit(1);
      if (!user?.passwordHash) throw new TRPCError({ code: "BAD_REQUEST", message: "No password set on this account." });

      const valid = await bcrypt.compare(input.currentPassword, user.passwordHash);
      if (!valid) {
        await recordCourse360AuthEvent(ctx.req, { method: "change_password", outcome: "failure", reason: "invalid_credentials", userId: user.id });
        throw new TRPCError({ code: "UNAUTHORIZED", message: "Current password is incorrect." });
      }

      const passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);
      await db.transaction(async transaction => {
        const tx = transaction as Course360AuthDb;
        const current = await lockCourse360AuthUser(tx, user.id);
        if (current.passwordHash !== user.passwordHash) throw new TRPCError({ code: "UNAUTHORIZED", message: "Credentials changed. Please sign in again." });
        await tx.update(users).set({ passwordHash }).where(eq(users.id, user.id));
        await revokeCourse360UserSessionsInTransaction(tx, user.id);
      });
      await clearCourse360SessionCookies(ctx.req, ctx.res);
      await recordCourse360AuthEvent(ctx.req, { method: "change_password", outcome: "success", reason: "credentials_changed", userId: user.id });
      return { success: true };
    }),
});
