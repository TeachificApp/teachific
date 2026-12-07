import { timingSafeEqual } from "node:crypto";
import type { Request } from "express";

/**
 * Authenticates calls to /api/scheduled/* from an external cron (for example a
 * Railway cron service) using a shared secret:
 *   Authorization: Bearer <COURSE360_CRON_SECRET>
 * Returns false when the secret is unset, so the routes stay closed by default.
 */
export function isAuthorizedCronRequest(req: Pick<Request, "headers">, env: Record<string, string | undefined> = process.env): boolean {
  const secret = env.COURSE360_CRON_SECRET?.trim();
  if (!secret || secret.length < 24) return false;
  const header = req.headers.authorization;
  if (typeof header !== "string" || !header.startsWith("Bearer ")) return false;
  const given = Buffer.from(header.slice(7).trim());
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
