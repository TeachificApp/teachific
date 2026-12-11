import { createHash, randomBytes } from "crypto";
import type { Request } from "express";
import { TRPCError } from "@trpc/server";
import { and, eq } from "drizzle-orm";
import { organizations, orgMembers } from "../../../drizzle/schema";
import { getDb, getOrgIdForUserWithFallback, requireOrgAdmin } from "../../db";

export type IntegrationActor = { id: number; role: string };
export type Database = NonNullable<Awaited<ReturnType<typeof getDb>>>;

export async function requireDb(): Promise<Database> {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database unavailable" });
  return db;
}

/**
 * The school an integration setting belongs to: the school selected in the app
 * (passed as orgId) or, when none is passed, the user's active school. The user
 * must be an administrator of that school (platform admins may manage any school).
 */
export async function requireIntegrationSchool(actor: IntegrationActor, orgIdHint?: number | null) {
  const db = await requireDb();
  const candidate = orgIdHint ?? await getOrgIdForUserWithFallback(actor.id, actor.role);
  if (!candidate) throw new TRPCError({ code: "FORBIDDEN", message: "Choose a school first." });
  const orgId = await requireOrgAdmin(actor.id, actor.role, candidate);
  const [org] = await db.select({ id: organizations.id, name: organizations.name, slug: organizations.slug, isActive: organizations.isActive })
    .from(organizations).where(eq(organizations.id, orgId)).limit(1);
  if (!org || !org.isActive) throw new TRPCError({ code: "FORBIDDEN", message: "This school is not active." });
  return { db, orgId, org };
}

/** Schools the user may connect (admin memberships; platform admins see the active one too). */
export async function listAdminSchools(actor: IntegrationActor) {
  const db = await requireDb();
  const rows = await db.select({ orgId: orgMembers.orgId, role: orgMembers.role, name: organizations.name, slug: organizations.slug })
    .from(orgMembers).innerJoin(organizations, eq(organizations.id, orgMembers.orgId))
    .where(and(eq(orgMembers.userId, actor.id), eq(organizations.isActive, true)));
  const schools = rows.filter(r => r.role === "org_admin" || r.role === "org_super_admin")
    .map(r => ({ orgId: r.orgId, name: r.name, slug: r.slug }));
  if (actor.role === "site_owner" || actor.role === "site_admin") {
    const active = await getOrgIdForUserWithFallback(actor.id, actor.role);
    if (active && !schools.some(s => s.orgId === active)) {
      const [org] = await db.select({ orgId: organizations.id, name: organizations.name, slug: organizations.slug }).from(organizations).where(eq(organizations.id, active)).limit(1);
      if (org) schools.unshift(org);
    }
  }
  return schools;
}

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");

/** Public https origin of this request (school subdomains arrive through the Cloudflare proxy). */
export function publicOrigin(req: Request): string {
  const forwardedHost = (req.headers["x-course360-original-host"] as string | undefined)?.split(",")[0]?.trim();
  const host = forwardedHost || (req.headers["x-forwarded-host"] as string | undefined)?.split(",")[0]?.trim() || req.headers.host || "course360.app";
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  return `${local ? "http" : "https"}://${host}`;
}

/** Main app origin for callbacks that must be registered in advance (Canva). */
export function appBaseUrl(): string {
  return (process.env.COURSE360_PUBLIC_URL || process.env.PUBLIC_APP_URL || "https://course360.app").replace(/\/+$/, "");
}
