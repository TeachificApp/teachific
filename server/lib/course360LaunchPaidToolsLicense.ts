import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { int, mysqlTable, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";
import { TRPCError } from "@trpc/server";
import { protectedProcedure } from "../_core/trpc";
import { getDb } from "../db";
import { requireCourse360AppCapability, requireCourse360AppOrganization } from "./course360AppCapabilities";

/** No schema application or backfill. Existing file keys remain usable for local recovery. */
import { course360LaunchPaidToolsQuizKeys } from "./course360LaunchRepairTables";
export { course360LaunchPaidToolsQuizKeys } from "./course360LaunchRepairTables";

function masterKey(secret = process.env.JWT_SECRET) {
  if (!secret || secret.length < 32) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Quiz file-key protection is unavailable. Contact the owner; do not replace an existing encryption secret." });
  return createHash("sha256").update("course360-quiz-file-key-v1\0").update(secret).digest();
}
export function course360LaunchPaidToolsSealKey(raw: string, orgId: number, userId: number, secret?: string) {
  const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", masterKey(secret), iv);
  cipher.setAAD(Buffer.from(`course360-quiz-file-key-v1:${orgId}:${userId}`));
  const ciphertext = Buffer.concat([cipher.update(raw, "utf8"), cipher.final()]);
  return `v1:${iv.toString("base64url")}:${cipher.getAuthTag().toString("base64url")}:${ciphertext.toString("base64url")}`;
}
export function course360LaunchPaidToolsOpenKey(sealed: string, orgId: number, userId: number, secret?: string) {
  const [version, iv, tag, ciphertext] = sealed.split(":");
  if (version !== "v1" || !iv || !tag || !ciphertext) throw new Error("Quiz file-key recovery requires owner assistance.");
  const decipher = createDecipheriv("aes-256-gcm", masterKey(secret), Buffer.from(iv, "base64url"));
  decipher.setAAD(Buffer.from(`course360-quiz-file-key-v1:${orgId}:${userId}`));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8");
}
/** Payment identity, exact school, Web mode, current expiry and author permission are independent of a file key. */
export async function getCourse360LaunchPaidToolsQuizLicense(userId: number) {
  const capability = await requireCourse360AppCapability(userId, "quiz_creator", "web");
  const db = await getDb(); if (!db) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Quiz file-key storage is unavailable." });
  const orgId = capability.orgId;
  // Concurrent issuance is protected by the new unique exact-user/school key, not by prefix parsing.
  const raw = `C360-QF1-${randomBytes(32).toString("base64url")}`;
  await db.insert(course360LaunchPaidToolsQuizKeys).values({ orgId, userId, encryptedKey: course360LaunchPaidToolsSealKey(raw, orgId, userId) }).onDuplicateKeyUpdate({ set: { userId } });
  const [saved] = await db.select().from(course360LaunchPaidToolsQuizKeys).where(and(eq(course360LaunchPaidToolsQuizKeys.orgId, orgId), eq(course360LaunchPaidToolsQuizKeys.userId, userId))).limit(1);
  if (!saved) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Quiz file-key issuance was not confirmed. Retry without replacing your old file key." });
  return { orgId, userId, licenseKey: course360LaunchPaidToolsOpenKey(saved.encryptedKey, orgId, userId), questionLimit: capability.access.tier === "web" ? 20 : null, role: capability.access.tier, isActive: true as const };
}
/** Read-only recovery of an existing key remains reachable after payment expiry. Never issues a paid capability. */
export async function recoverCourse360LaunchPaidToolsQuizFileKey(userId: number) {
  const { orgId } = await requireCourse360AppOrganization(userId);
  const db = await getDb(); if (!db) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Quiz file-key recovery is unavailable." });
  const [saved] = await db.select().from(course360LaunchPaidToolsQuizKeys).where(and(eq(course360LaunchPaidToolsQuizKeys.orgId, orgId), eq(course360LaunchPaidToolsQuizKeys.userId, userId))).limit(1);
  if (!saved) throw new TRPCError({ code: "NOT_FOUND", message: "No server file key has been issued for this school and identity. Use your original local file key or ask the owner for recovery." });
  return { orgId, licenseKey: course360LaunchPaidToolsOpenKey(saved.encryptedKey, orgId, userId), grantsPaidAccess: false as const };
}
/** Parent integrator mounts these under quizCreator without altering existing procedures. */
export const course360LaunchPaidToolsQuizLicenseProcedures = {
  course360LaunchPaidToolsLicense: protectedProcedure.mutation(({ ctx }) => getCourse360LaunchPaidToolsQuizLicense(ctx.user.id)),
  course360LaunchPaidToolsRecoverFileKey: protectedProcedure.query(({ ctx }) => recoverCourse360LaunchPaidToolsQuizFileKey(ctx.user.id)),
};
