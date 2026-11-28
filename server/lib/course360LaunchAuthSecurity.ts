import { createHmac, randomUUID } from "node:crypto";
import type { Request } from "express";
import { eq, sql } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { getDb } from "../db";
import { course360AuthEvents as events, course360AuthLimits as limits } from "./course360LaunchAuthTables";

function privateHash(value: string): string {
  if (!process.env.JWT_SECRET) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Authentication temporarily unavailable." });
  return createHmac("sha256", process.env.JWT_SECRET).update(value).digest("hex");
}
function clientIp(req: Request): string { return req.ip || req.socket?.remoteAddress || "unknown"; }
export async function recordCourse360AuthEvent(req: Request, input: {
  method: string; outcome: "success" | "failure" | "limited"; reason: string; userId?: number; email?: string;
}): Promise<void> {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Authentication temporarily unavailable." });
  const now = new Date();
  await db.insert(events).values({ id: randomUUID(), userId: input.userId ?? null, method: input.method.slice(0, 40), outcome: input.outcome,
    reason: input.reason.slice(0, 40), identityHash: input.email ? privateHash(`email:${input.email.trim().toLowerCase()}`) : null,
    ipHash: privateHash(`ip:${clientIp(req)}`), userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"].replace(/[\r\n\x00-\x1f]/g, "").slice(0, 255) : null,
    createdAt: now, retainUntil: new Date(now.getTime() + 90 * 86400000) });
}
const AUTH_WINDOW_MS = 15 * 60000;
export function course360AuthLimitKeys(req: Request, method: string, identity?: string, now = Date.now()): { bucket: string; limit: number }[] {
  const window = Math.floor(now / AUTH_WINDOW_MS);
  const keys = [{ bucket: privateHash(`auth:${window}:${method}:ip:${clientIp(req)}`), limit: method === "login" ? 60 : 30 }];
  if (identity) keys.push({ bucket: privateHash(`auth:${window}:${method}:identity:${identity.trim().toLowerCase()}`), limit: method === "login" ? 15 : 8 });
  return keys;
}
/** Counters are committed even when rejecting; fixed windows survive restart and multiple instances. */
export async function enforceCourse360AuthLimit(req: Request, method: string, identity?: string): Promise<void> {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Authentication temporarily unavailable." });
  const now = Date.now();
  const keys = course360AuthLimitKeys(req, method, identity, now);
  const exceeded = await db.transaction(async tx => {
    let rejected = false;
    for (const key of [...keys].sort((a, b) => a.bucket.localeCompare(b.bucket))) {
      await tx.insert(limits).values({ bucket: key.bucket, count: 1, expiresAt: new Date((Math.floor(now / AUTH_WINDOW_MS) + 1) * AUTH_WINDOW_MS) })
        .onDuplicateKeyUpdate({ set: { count: sql`${limits.count} + 1` } });
      const [row] = await tx.select().from(limits).where(eq(limits.bucket, key.bucket)).limit(1).for("update");
      if (!row || row.count > key.limit) rejected = true;
    }
    return rejected;
  });
  if (exceeded) {
    await recordCourse360AuthEvent(req, { method, outcome: "limited", reason: "rate_limit" });
    throw new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Too many account requests. Please wait and try again." });
  }
}
/** Do not send/log provider payloads; false/throw is observable to operations but not account discovery. */
export async function observeCourse360AuthDelivery(req: Request, method: string, userId: number, send: () => Promise<boolean>): Promise<void> {
  let delivered = false;
  try { delivered = await send(); } catch { /* provider details intentionally excluded */ }
  await recordCourse360AuthEvent(req, { method, userId, outcome: delivered ? "success" : "failure", reason: delivered ? "transport_accepted" : "transport_failed" });
}
