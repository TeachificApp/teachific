import { getDb } from "../db";
import { users } from "../../drizzle/schema";
import { eq } from "drizzle-orm";
import { course360AuthSessions as sessions, course360AuthState as state } from "./course360LaunchAuthTables";
import { course360AuthHash, course360CredentialTag, lockCourse360AuthUser, type Course360AuthDb } from "./course360LaunchAuth";

/** Keep local impersonation/approved legacy consumers, but never provision a new OAuth identity. */
export async function registerCourse360SignedSession(openId: string, token: string, expiresAt: number, actorOpenId?: string): Promise<void> {
  if (openId.startsWith("cron_")) return; // operational JWTs are verified by their dedicated authority
  const db = await getDb();
  if (!db) throw new Error("Authentication database unavailable");
  const [found] = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  if (!found) throw new Error("Authentication identity unavailable");
  await db.transaction(async transaction => {
    const tx = transaction as Course360AuthDb;
    let actorBinding = {};
    if (actorOpenId) {
      const [actor] = await tx.select().from(users).where(eq(users.openId, actorOpenId)).limit(1);
      if (!actor || !["site_admin", "site_owner"].includes(actor.role)) throw new Error("Impersonation authority unavailable");
      const [actorState] = await tx.select().from(state).where(eq(state.userId, actor.id)).limit(1);
      actorBinding = { actorUserId: actor.id, actorRevision: actorState?.revision ?? 0, actorCredentialTag: course360CredentialTag(actor) };
    }
    const user = await lockCourse360AuthUser(tx, found.id);
    const [current] = await tx.select().from(state).where(eq(state.userId, user.id)).limit(1).for("update");
    await tx.insert(sessions).values({ tokenHash: course360AuthHash(token), userId: user.id, revision: current?.revision ?? 0,
      credentialTag: course360CredentialTag(user), ...actorBinding, createdAt: new Date(), expiresAt: new Date(expiresAt) });
  });
}
