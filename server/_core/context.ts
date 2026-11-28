import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { User } from "../../drizzle/schema";
import { sdk } from "./sdk";
import { createHmac, timingSafeEqual } from "crypto";
import { validateCourse360Session } from "../lib/course360LaunchAuth";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: (User & { impersonatedBy?: string }) | null;
};
const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/** Compatibility signer only; new mounted direct auth uses createCourse360Session. */
export function signSessionToken(payload: { userId: number; ts: number }): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("Authentication signing configuration unavailable");
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${data}.${createHmac("sha256", secret).update(data).digest("base64url")}`;
}
export function verifySessionToken(token: string): { userId: number; ts: number } | null {
  const secret = process.env.JWT_SECRET;
  if (!secret || token.length > 4096) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expected = createHmac("sha256", secret).update(data).digest("base64url");
  if (sig.length !== expected.length) return null;
  try {
    if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
    const payload = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (!Number.isSafeInteger(payload?.userId) || payload.userId <= 0 || !Number.isSafeInteger(payload.ts)) return null;
    if (payload.ts > Date.now() + 60000 || payload.ts <= Date.now() - SESSION_MAX_AGE_MS) return null;
    return { userId: payload.userId, ts: payload.ts };
  } catch { return null; }
}
export function course360SessionCookieValues(cookieHeader: string | undefined): string[] {
  if (!cookieHeader) return [];
  const names = new Set(["teachific_session", "teachific_session_lax", "teachific_session_host"]);
  const values: string[] = [];
  for (const part of cookieHeader.split(";")) {
    const index = part.indexOf("=");
    if (index < 0 || !names.has(part.slice(0, index).trim())) continue;
    try { values.push(decodeURIComponent(part.slice(index + 1).trim())); } catch { /* malformed cookie is not an auth error */ }
  }
  return [...new Set(values)];
}
export async function resolveTeachificSession(cookieHeader: string | undefined): Promise<User | null> {
  for (const raw of course360SessionCookieValues(cookieHeader)) {
    try {
      const legacy = raw.startsWith("c360s1.") ? undefined : verifySessionToken(raw) ?? undefined;
      if (!raw.startsWith("c360s1.") && !legacy) continue;
      const user = await validateCourse360Session(raw, legacy);
      if (user) return user;
    } catch { /* unavailable revocation store fails closed */ }
  }
  return null;
}
export async function createContext(opts: CreateExpressContextOptions): Promise<TrpcContext> {
  // Custom customer authentication first. SDK retains known legacy/impersonation
  // cookies for compatibility and cryptographically verified operational cron auth.
  let user: TrpcContext["user"] = await resolveTeachificSession(opts.req.headers.cookie);
  if (!user) {
    try { user = await sdk.authenticateRequest(opts.req); } catch { /* unauthenticated */ }
  }
  return { req: opts.req, res: opts.res, user };
}
