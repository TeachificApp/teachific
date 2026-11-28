import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { issueCourse360AuthTokenInTransaction, lockCourse360AuthUser, course360AuthHash, course360CredentialTag, type Course360AuthDb } from "./course360LaunchAuth";
import { course360AuthState, course360AuthTokens } from "./course360LaunchAuthTables";

/** ONLY the committed-new-account pending delivery path may call this helper.
 * The caller has checked immutable purchase identity and holds its delivery lease.
 * Never rotates a previously delivered link merely because email acknowledgement
 * was lost. Existing valid legacy raw links remain atomic-compatible; no NEW raw
 * value is persisted. Choosing a password still revokes all links via auth core.
 */
export async function issueCourse360LaunchOnboardingSetupToken(tx: Course360AuthDb, userId: number): Promise<string | null> {
  const user = await lockCourse360AuthUser(tx, userId);
  if (user.passwordHash) return null;
  const prior = await tx.select().from(course360AuthTokens).where(eq(course360AuthTokens.userId, user.id));
  if (!user.resetToken && !prior.some(token => ["setup_password", "reset_password"].includes(token.purpose) && !token.revokedAt && !token.usedAt && token.expiresAt > new Date())) {
    return issueCourse360AuthTokenInTransaction(tx, { userId, purpose: "setup_password", ttlMs: 7 * 86400000 });
  }
  // Reuse the auth core's purpose/hash/credential/revision binding without its
  // explicit-user-request rotation semantics; retries are not reset requests.
  const [state] = await tx.select().from(course360AuthState).where(eq(course360AuthState.userId, user.id)).for("update").limit(1);
  if (!user.email) throw new Error("Onboarding mailbox unavailable");
  const raw = `c360t1.setup_password.${randomBytes(32).toString("hex")}`;
  const now = new Date();
  await tx.insert(course360AuthTokens).values({ tokenHash: course360AuthHash(`setup_password:${raw}`), userId: user.id,
    purpose: "setup_password", revision: state?.revision ?? 0, credentialTag: course360CredentialTag(user), email: user.email.toLowerCase(),
    redirectTo: null, createdAt: now, expiresAt: new Date(now.getTime() + 7 * 86400000) });
  return raw;
}
