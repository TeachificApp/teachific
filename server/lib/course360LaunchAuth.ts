import { createHash, createHmac, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, or, sql } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import { getDb } from "../db";
import { users, magicLinkTokens, type User } from "../../drizzle/schema";
import { course360AuthSessions as sessions, course360AuthState as state, course360AuthTokens as tokens } from "./course360LaunchAuthTables";

export type Course360AuthDb = MySql2Database<any>;
export type Course360AuthPurpose = "verify_email" | "magic_login" | "reset_password" | "setup_password";
const SESSION_MS = 30 * 86400000;
const MAX_TOKEN_MS: Record<Course360AuthPurpose, number> = { verify_email: 86400000, magic_login: 900000, reset_password: 3600000, setup_password: 7 * 86400000 };
export const course360AuthHash = (value: string) => createHash("sha256").update(value).digest("hex");
function secret(): string {
  const value = process.env.JWT_SECRET;
  if (!value) throw new Error("Authentication signing configuration unavailable");
  return value;
}
export function course360CredentialTag(user: Pick<User, "id" | "passwordHash" | "email" | "role">): string {
  return createHmac("sha256", secret()).update(JSON.stringify([user.id, user.passwordHash, user.email?.toLowerCase(), user.role])).digest("hex");
}
async function database(): Promise<Course360AuthDb> {
  const db = await getDb();
  if (!db) throw new Error("Authentication database unavailable");
  return db as Course360AuthDb;
}
export function course360AuthAffected(result: unknown): number {
  const value = result as any;
  return Number(value?.[0]?.affectedRows ?? value?.affectedRows ?? 0);
}
export async function lockCourse360AuthUser(db: Course360AuthDb, userId: number): Promise<User> {
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1).for("update");
  if (!user) throw new Error("Authentication identity unavailable");
  return user;
}
async function authState(db: Course360AuthDb, userId: number) {
  // Current read, not a repeatable-read snapshot taken before waiting on user lock.
  const [row] = await db.select().from(state).where(eq(state.userId, userId)).limit(1).for("update");
  return row;
}
export async function markCourse360MailboxPending(db: Course360AuthDb, userId: number): Promise<void> {
  await db.insert(state).values({ userId, mailboxPending: true }).onDuplicateKeyUpdate({ set: { mailboxPending: true } });
}
export async function isCourse360MailboxPending(userId: number, db?: Course360AuthDb): Promise<boolean> {
  return !!(await authState(db ?? await database(), userId))?.mailboxPending;
}

/** Call with the SAME transaction that changes a credential/role. No global logout/backfill. */
export async function revokeCourse360UserSessionsInTransaction(db: Course360AuthDb, userId: number): Promise<void> {
  const user = await lockCourse360AuthUser(db, userId);
  const now = new Date();
  if (!user.emailVerified && user.emailVerificationToken) await markCourse360MailboxPending(db, userId);
  await db.insert(state).values({ userId, revision: 1, revokedBefore: now }).onDuplicateKeyUpdate({ set: { revision: sql`${state.revision} + 1`, revokedBefore: now } });
  await db.update(sessions).set({ revokedAt: now }).where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
  await db.update(tokens).set({ revokedAt: now }).where(and(eq(tokens.userId, userId), isNull(tokens.revokedAt)));
  // Only this identity's outstanding compatibility links are revoked; never bulk-delete tokens.
  await db.update(users).set({ resetToken: null, resetTokenExpiry: null, emailVerificationToken: null, emailVerificationExpiry: null }).where(eq(users.id, userId));
  await db.update(magicLinkTokens).set({ usedAt: now }).where(and(isNull(magicLinkTokens.usedAt), or(eq(magicLinkTokens.userId, userId), and(isNull(magicLinkTokens.userId), eq(magicLinkTokens.email, user.email ?? "")))));
}
export async function revokeCourse360UserSessions(userId: number): Promise<void> {
  const db = await database();
  await db.transaction(tx => revokeCourse360UserSessionsInTransaction(tx as Course360AuthDb, userId));
}
export async function createCourse360SessionInTransaction(tx: Course360AuthDb, userId: number, expectedCredentialTag?: string): Promise<string> {
    const user = await lockCourse360AuthUser(tx, userId);
    if (expectedCredentialTag && expectedCredentialTag !== course360CredentialTag(user)) throw new Error("Credentials changed. Please sign in again.");
    const current = await authState(tx, userId);
    const token = `c360s1.${randomBytes(32).toString("hex")}`;
    const now = new Date();
    await tx.insert(sessions).values({ tokenHash: course360AuthHash(token), userId, revision: current?.revision ?? 0,
      credentialTag: course360CredentialTag(user), createdAt: now, expiresAt: new Date(now.getTime() + SESSION_MS) });
    return token;
}
export async function createCourse360Session(userId: number, expectedCredentialTag?: string): Promise<string> {
  const db = await database();
  return db.transaction(tx => createCourse360SessionInTransaction(tx as Course360AuthDb, userId, expectedCredentialTag));
}
/** Legacy signatures are verified by the caller BEFORE entering this DB compatibility boundary. */
export async function validateCourse360Session(token: string, legacy?: { userId: number; ts?: number; expiresAt?: number }): Promise<User | null> {
  const db = await database();
  const [record] = await db.select().from(sessions).where(eq(sessions.tokenHash, course360AuthHash(token))).limit(1);
  if (token.startsWith("c360s1.") && !record) return null;
  const userId = record?.userId ?? legacy?.userId;
  if (!userId) return null;
  const [user] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!user) return null;
  const current = await authState(db, userId);
  const now = Date.now();
  if (record) {
    if (record.revokedAt || record.expiresAt.getTime() <= now || record.revision !== (current?.revision ?? 0) || record.credentialTag !== course360CredentialTag(user)) return null;
    if (record.actorUserId) {
      const [actor] = await db.select().from(users).where(eq(users.id, record.actorUserId)).limit(1);
      const actorState = await authState(db, record.actorUserId);
      if (!actor || !["site_owner", "site_admin"].includes(actor.role) || record.actorRevision !== (actorState?.revision ?? 0) || record.actorCredentialTag !== course360CredentialTag(actor)) return null;
    }
  } else {
    if (!legacy) return null;
    // Preserve valid pre-repair sessions until THIS identity undergoes an authorized revocation.
    if (current?.revokedBefore && (!legacy.ts || legacy.ts <= current.revokedBefore.getTime())) return null;
  }
  return user;
}
export async function validateCourse360LegacyActor(userId: number, issuedAt?: number, validatedToken?: string): Promise<boolean> {
  const db = await database();
  if (validatedToken) {
    const [record] = await db.select().from(sessions).where(eq(sessions.tokenHash, course360AuthHash(validatedToken))).limit(1);
    // Caller has already verified this record's actor credential/revision binding.
    if (record?.actorUserId === userId) return true;
  }
  const current = await authState(db, userId);
  return !current?.revokedBefore || !!issuedAt && issuedAt > current.revokedBefore.getTime();
}
export async function revokeCourse360SessionToken(token: string, legacy?: { userId: number; ts?: number; expiresAt?: number }): Promise<void> {
  const db = await database();
  const hash = course360AuthHash(token);
  const now = new Date();
  const [record] = await db.select().from(sessions).where(eq(sessions.tokenHash, hash)).limit(1);
  if (record) { await db.update(sessions).set({ revokedAt: now }).where(eq(sessions.tokenHash, hash)); return; }
  if (!legacy) return;
  const [user] = await db.select().from(users).where(eq(users.id, legacy.userId)).limit(1);
  if (!user) return;
  await db.insert(sessions).values({ tokenHash: hash, userId: user.id, revision: 0, credentialTag: course360CredentialTag(user),
    createdAt: new Date(legacy.ts ?? now.getTime()), expiresAt: new Date(legacy.expiresAt ?? now.getTime() + SESSION_MS), revokedAt: now })
    .onDuplicateKeyUpdate({ set: { revokedAt: now } });
}

export function safeCourse360AuthRedirect(value?: string | null): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || /[\\\r\n]/.test(value)) return null;
  return value.slice(0, 512);
}
/** Also accepts the onboarding writer's existing transaction. Raw token is returned ONLY for delivery. */
export async function issueCourse360AuthTokenInTransaction(db: Course360AuthDb, input: {
  userId: number; purpose: Course360AuthPurpose; ttlMs?: number; redirectTo?: string | null;
}): Promise<string> {
  const user = await lockCourse360AuthUser(db, input.userId);
  if (!user.email) throw new Error("Authentication mailbox unavailable");
  const current = await authState(db, user.id);
  const ttl = input.ttlMs ?? MAX_TOKEN_MS[input.purpose];
  if (!Number.isFinite(ttl) || ttl <= 0 || ttl > MAX_TOKEN_MS[input.purpose]) throw new Error("Invalid authentication token lifetime");
  const raw = `c360t1.${input.purpose}.${randomBytes(32).toString("hex")}`;
  const now = new Date();
  // Rotate only this identity/purpose, preserving unrelated useful flows.
  const purposePredicate = ["reset_password", "setup_password"].includes(input.purpose)
    ? or(eq(tokens.purpose, "reset_password"), eq(tokens.purpose, "setup_password")) : eq(tokens.purpose, input.purpose);
  await db.update(tokens).set({ revokedAt: now }).where(and(eq(tokens.userId, user.id), purposePredicate, isNull(tokens.usedAt), isNull(tokens.revokedAt)));
  if (input.purpose === "verify_email") {
    if (!user.emailVerified) await markCourse360MailboxPending(db, user.id);
    await db.update(users).set({ emailVerificationToken: null, emailVerificationExpiry: null }).where(eq(users.id, user.id));
  }
  if (["reset_password", "setup_password"].includes(input.purpose)) await db.update(users).set({ resetToken: null, resetTokenExpiry: null }).where(eq(users.id, user.id));
  if (input.purpose === "magic_login") await db.update(magicLinkTokens).set({ usedAt: now }).where(and(isNull(magicLinkTokens.usedAt), or(eq(magicLinkTokens.userId, user.id), and(isNull(magicLinkTokens.userId), eq(magicLinkTokens.email, user.email)))));
  await db.insert(tokens).values({ tokenHash: course360AuthHash(`${input.purpose}:${raw}`), userId: user.id, purpose: input.purpose,
    revision: current?.revision ?? 0, credentialTag: course360CredentialTag(user), email: user.email.toLowerCase(),
    redirectTo: safeCourse360AuthRedirect(input.redirectTo), createdAt: now, expiresAt: new Date(now.getTime() + ttl) });
  return raw;
}
export async function issueCourse360AuthToken(input: Parameters<typeof issueCourse360AuthTokenInTransaction>[1]): Promise<string> {
  const db = await database();
  return db.transaction(tx => issueCourse360AuthTokenInTransaction(tx as Course360AuthDb, input));
}
export class Course360InvalidAuthToken extends Error { constructor() { super("Invalid or expired account link."); } }

/** Transaction/user lock + conditional consumption makes both new and existing links genuinely one-use. */
export async function consumeCourse360AuthToken<T>(raw: string, purpose: Course360AuthPurpose | "password", work: (
  db: Course360AuthDb, user: User, record: { redirectTo: string | null; purpose: Course360AuthPurpose }
) => Promise<T>): Promise<T> {
  if (!raw || raw.length > 256) throw new Course360InvalidAuthToken();
  const db = await database();
  return db.transaction(async transaction => {
    const tx = transaction as Course360AuthDb;
    if (raw.startsWith("c360t1.")) {
      const actual = raw.split(".")[1] as Course360AuthPurpose;
      if (!(actual in MAX_TOKEN_MS) || (purpose === "password" ? !["reset_password", "setup_password"].includes(actual) : actual !== purpose)) throw new Course360InvalidAuthToken();
      const hash = course360AuthHash(`${actual}:${raw}`);
      const [candidate] = await tx.select().from(tokens).where(eq(tokens.tokenHash, hash)).limit(1);
      if (!candidate) throw new Course360InvalidAuthToken();
      const user = await lockCourse360AuthUser(tx, candidate.userId);
      const [record] = await tx.select().from(tokens).where(eq(tokens.tokenHash, hash)).limit(1).for("update");
      const current = await authState(tx, user.id);
      const now = new Date();
      if (!record || record.purpose !== actual || record.usedAt || record.revokedAt || record.expiresAt <= now || record.revision !== (current?.revision ?? 0) || record.credentialTag !== course360CredentialTag(user) || record.email !== user.email?.toLowerCase()) throw new Course360InvalidAuthToken();
      const result = await tx.update(tokens).set({ usedAt: now }).where(and(eq(tokens.tokenHash, hash), isNull(tokens.usedAt), isNull(tokens.revokedAt), gt(tokens.expiresAt, now)));
      if (course360AuthAffected(result) !== 1) throw new Course360InvalidAuthToken();
      return work(tx, user, { redirectTo: safeCourse360AuthRedirect(record.redirectTo), purpose: actual });
    }
    if (purpose === "magic_login") {
      const [candidate] = await tx.select().from(magicLinkTokens).where(eq(magicLinkTokens.token, raw)).limit(1);
      if (!candidate) throw new Course360InvalidAuthToken();
      const [found] = candidate.userId ? await tx.select().from(users).where(eq(users.id, candidate.userId)).limit(1) : await tx.select().from(users).where(eq(users.email, candidate.email)).limit(1);
      if (!found) throw new Course360InvalidAuthToken();
      const user = await lockCourse360AuthUser(tx, found.id);
      const current = await authState(tx, user.id);
      const now = new Date();
      if (candidate.email.toLowerCase() !== user.email?.toLowerCase() || (current?.revokedBefore && candidate.createdAt <= current.revokedBefore)) throw new Course360InvalidAuthToken();
      const result = await tx.update(magicLinkTokens).set({ usedAt: now }).where(and(eq(magicLinkTokens.id, candidate.id), eq(magicLinkTokens.token, raw), isNull(magicLinkTokens.usedAt), gt(magicLinkTokens.expiresAt, now)));
      if (course360AuthAffected(result) !== 1) throw new Course360InvalidAuthToken();
      return work(tx, user, { redirectTo: safeCourse360AuthRedirect(candidate.redirectTo), purpose: "magic_login" });
    }
    const verify = purpose === "verify_email";
    if (!verify && purpose !== "password" && purpose !== "reset_password" && purpose !== "setup_password") throw new Course360InvalidAuthToken();
    const column = verify ? users.emailVerificationToken : users.resetToken;
    const expiry = verify ? users.emailVerificationExpiry : users.resetTokenExpiry;
    const [candidate] = await tx.select().from(users).where(eq(column, raw)).limit(1);
    if (!candidate) throw new Course360InvalidAuthToken();
    const user = await lockCourse360AuthUser(tx, candidate.id);
    const now = new Date();
    const result = await tx.update(users).set(verify ? { emailVerificationToken: null, emailVerificationExpiry: null } : { resetToken: null, resetTokenExpiry: null })
      .where(and(eq(users.id, user.id), eq(column, raw), gt(expiry, now)));
    if (course360AuthAffected(result) !== 1) throw new Course360InvalidAuthToken();
    return work(tx, user, { redirectTo: null, purpose: verify ? "verify_email" : "reset_password" });
  });
}
export async function completeCourse360MailboxProof(db: Course360AuthDb, userId: number): Promise<void> {
  await db.update(users).set({ emailVerified: true, emailVerificationToken: null, emailVerificationExpiry: null }).where(eq(users.id, userId));
  await db.update(state).set({ mailboxPending: false }).where(eq(state.userId, userId));
}
