import { and, desc, eq, isNull } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { organizations, orgApiKeys } from "../../../drizzle/schema";
import { getDb } from "../../db";
import { randomToken, sha256, type Database } from "./scope";

export const API_KEY_PREFIX = "c360_sk_";
const MAX_KEYS_PER_SCHOOL = 25;

export function looksLikeSchoolApiKey(value: string) {
  return value.startsWith(API_KEY_PREFIX) && value.length > API_KEY_PREFIX.length + 20 && value.length < 200;
}

export async function listSchoolApiKeys(db: Database, orgId: number) {
  const rows = await db.select().from(orgApiKeys).where(and(eq(orgApiKeys.orgId, orgId), isNull(orgApiKeys.revokedAt))).orderBy(desc(orgApiKeys.createdAt));
  return rows.map(r => ({ id: r.id, name: r.name, keyPreview: `${r.keyPrefix}…`, createdAt: r.createdAt, lastUsedAt: r.lastUsedAt }));
}

/** Returns the full key once; only its hash is stored. */
export async function createSchoolApiKey(db: Database, orgId: number, name: string, userId: number) {
  const active = await db.select({ id: orgApiKeys.id }).from(orgApiKeys).where(and(eq(orgApiKeys.orgId, orgId), isNull(orgApiKeys.revokedAt)));
  if (active.length >= MAX_KEYS_PER_SCHOOL) throw new TRPCError({ code: "BAD_REQUEST", message: `A school can have at most ${MAX_KEYS_PER_SCHOOL} API keys. Revoke one first.` });
  const key = `${API_KEY_PREFIX}${randomToken(30)}`;
  await db.insert(orgApiKeys).values({ orgId, name: name.trim() || "API key", keyPrefix: key.slice(0, API_KEY_PREFIX.length + 6), keyHash: sha256(key), createdByUserId: userId });
  return { key };
}

export async function revokeSchoolApiKey(db: Database, orgId: number, id: number) {
  await db.update(orgApiKeys).set({ revokedAt: new Date() }).where(and(eq(orgApiKeys.id, id), eq(orgApiKeys.orgId, orgId)));
  return { success: true as const };
}

/** Resolve a presented key to its (active) school, or null. */
export async function verifySchoolApiKey(key: string): Promise<{ orgId: number; keyId: number; orgName: string } | null> {
  if (!looksLikeSchoolApiKey(key)) return null;
  const db = await getDb();
  if (!db) return null;
  const [row] = await db.select({ id: orgApiKeys.id, orgId: orgApiKeys.orgId, revokedAt: orgApiKeys.revokedAt, lastUsedAt: orgApiKeys.lastUsedAt, orgName: organizations.name, orgActive: organizations.isActive })
    .from(orgApiKeys).innerJoin(organizations, eq(organizations.id, orgApiKeys.orgId))
    .where(eq(orgApiKeys.keyHash, sha256(key))).limit(1);
  if (!row || row.revokedAt || !row.orgActive) return null;
  // Record use at most once a minute.
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) {
    db.update(orgApiKeys).set({ lastUsedAt: new Date() }).where(eq(orgApiKeys.id, row.id)).catch(() => {});
  }
  return { orgId: row.orgId, keyId: row.id, orgName: row.orgName };
}
