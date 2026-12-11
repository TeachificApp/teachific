/**
 * OAuth 2.1 authorization server for the Course360 Claude connector.
 * Claude registers itself (RFC 7591), a school admin signs in to Course360 and
 * picks which school Claude may use, and the tokens are bound to that school.
 */
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { createHash } from "crypto";
import { TRPCError } from "@trpc/server";
import { mcpOauthClients, mcpOauthRequests, mcpOauthTokens, organizations } from "../../../drizzle/schema";
import { getDb, requireOrgAdmin } from "../../db";
import { randomToken, sha256, type Database } from "./scope";

export const ACCESS_TOKEN_TTL_S = 60 * 60;
export const REFRESH_TOKEN_TTL_S = 90 * 24 * 60 * 60;
const REQUEST_TTL_MS = 15 * 60 * 1000;
const CODE_TTL_MS = 5 * 60 * 1000;

export class OAuthError extends Error {
  constructor(public code: string, message: string, public status = 400) { super(message); }
}

function isLoopback(url: URL) {
  return url.protocol === "http:" && (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]");
}

export function validRedirectUri(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2000) return false;
  try {
    const url = new URL(value);
    if (url.hash) return false;
    return url.protocol === "https:" || isLoopback(url);
  } catch { return false; }
}

/** Exact match, or a loopback redirect on any port (Claude Code, RFC 8252 §7.3). */
export function redirectMatches(registered: string[], presented: string) {
  if (registered.includes(presented)) return true;
  try {
    const p = new URL(presented);
    if (!isLoopback(p)) return false;
    return registered.some(r => {
      try {
        const u = new URL(r);
        return isLoopback(u) && u.hostname === p.hostname && u.pathname === p.pathname;
      } catch { return false; }
    });
  } catch { return false; }
}

async function db(): Promise<Database> {
  const d = await getDb();
  if (!d) throw new OAuthError("server_error", "Database unavailable", 503);
  return d;
}

export async function registerClient(body: any) {
  const redirectUris: unknown[] = Array.isArray(body?.redirect_uris) ? body.redirect_uris : [];
  if (!redirectUris.length || redirectUris.length > 10 || !redirectUris.every(validRedirectUri)) {
    throw new OAuthError("invalid_redirect_uri", "redirect_uris must be https URLs or loopback http URLs.");
  }
  const clientId = `c360_client_${randomToken(18)}`;
  const clientName = typeof body?.client_name === "string" ? body.client_name.slice(0, 255) : null;
  await (await db()).insert(mcpOauthClients).values({ clientId, clientName, redirectUris: JSON.stringify(redirectUris) });
  return {
    client_id: clientId,
    client_id_issued_at: Math.floor(Date.now() / 1000),
    client_name: clientName ?? undefined,
    redirect_uris: redirectUris,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
  };
}

async function getClient(clientId: string) {
  const [client] = await (await db()).select().from(mcpOauthClients).where(eq(mcpOauthClients.clientId, clientId)).limit(1);
  if (!client) return null;
  let uris: string[] = [];
  try { uris = JSON.parse(client.redirectUris); } catch { /* none */ }
  return { ...client, uris };
}

/** Validates /oauth/authorize and stores the pending request; returns its id. */
export async function startAuthorization(q: Record<string, unknown>) {
  const clientId = String(q.client_id ?? "");
  const redirectUri = String(q.redirect_uri ?? "");
  const client = clientId ? await getClient(clientId) : null;
  if (!client) throw new OAuthError("invalid_client", "Unknown client. Remove the connector in Claude and add it again.");
  if (!redirectMatches(client.uris, redirectUri)) throw new OAuthError("invalid_request", "redirect_uri does not match the registered client.");
  // From here on errors can be returned to the client's redirect URI.
  const redirectError = (error: string, description: string) => {
    const url = new URL(redirectUri);
    url.searchParams.set("error", error);
    url.searchParams.set("error_description", description);
    if (q.state) url.searchParams.set("state", String(q.state));
    return { redirect: url.toString() };
  };
  if (q.response_type !== "code") return redirectError("unsupported_response_type", "Only response_type=code is supported.");
  const challenge = String(q.code_challenge ?? "");
  if (q.code_challenge_method !== "S256" || !/^[A-Za-z0-9_-]{43,128}$/.test(challenge)) return redirectError("invalid_request", "PKCE with S256 is required.");
  const id = randomToken(24);
  await (await db()).insert(mcpOauthRequests).values({
    id, clientId, redirectUri, codeChallenge: challenge,
    state: q.state ? String(q.state).slice(0, 2000) : null,
    scope: q.scope ? String(q.scope).slice(0, 255) : "course360",
    resource: q.resource ? String(q.resource).slice(0, 2000) : null,
    expiresAt: new Date(Date.now() + REQUEST_TTL_MS),
  });
  return { requestId: id };
}

async function pendingRequest(id: string) {
  const [request] = await (await db()).select().from(mcpOauthRequests).where(eq(mcpOauthRequests.id, id)).limit(1);
  if (!request || request.usedAt || request.codeHash || request.expiresAt.getTime() < Date.now()) {
    throw new TRPCError({ code: "NOT_FOUND", message: "This sign-in request has expired. Go back to Claude and connect again." });
  }
  return request;
}

export async function describeAuthorization(id: string) {
  const request = await pendingRequest(id);
  const client = await getClient(request.clientId);
  return { clientName: client?.clientName || "Claude", redirectHost: new URL(request.redirectUri).host };
}

function callbackUrl(redirectUri: string, params: Record<string, string | null | undefined>) {
  const url = new URL(redirectUri);
  for (const [k, v] of Object.entries(params)) if (v) url.searchParams.set(k, v);
  return url.toString();
}

export async function approveAuthorization(id: string, user: { id: number; role: string }, orgId: number, issuer: string) {
  const request = await pendingRequest(id);
  await requireOrgAdmin(user.id, user.role, orgId);
  const code = randomToken(32);
  await (await db()).update(mcpOauthRequests).set({ userId: user.id, orgId, codeHash: sha256(code), expiresAt: new Date(Date.now() + CODE_TTL_MS) })
    .where(and(eq(mcpOauthRequests.id, id), isNull(mcpOauthRequests.codeHash)));
  return { redirectUrl: callbackUrl(request.redirectUri, { code, state: request.state, iss: issuer }) };
}

export async function denyAuthorization(id: string) {
  const request = await pendingRequest(id);
  await (await db()).update(mcpOauthRequests).set({ usedAt: new Date() }).where(eq(mcpOauthRequests.id, id));
  return { redirectUrl: callbackUrl(request.redirectUri, { error: "access_denied", error_description: "The school administrator declined.", state: request.state }) };
}

async function issueTokens(d: Database, grant: { grantId: string; clientId: string; orgId: number; userId: number; scope: string | null }) {
  const accessToken = `c360_at_${randomToken(32)}`;
  const refreshToken = `c360_rt_${randomToken(32)}`;
  const now = Date.now();
  await d.insert(mcpOauthTokens).values([
    { tokenHash: sha256(accessToken), kind: "access", ...grant, expiresAt: new Date(now + ACCESS_TOKEN_TTL_S * 1000) },
    { tokenHash: sha256(refreshToken), kind: "refresh", ...grant, expiresAt: new Date(now + REFRESH_TOKEN_TTL_S * 1000) },
  ]);
  return { access_token: accessToken, token_type: "Bearer", expires_in: ACCESS_TOKEN_TTL_S, refresh_token: refreshToken, scope: grant.scope ?? "course360" };
}

export async function exchangeToken(body: Record<string, unknown>) {
  const d = await db();
  const clientId = String(body.client_id ?? "");
  if (body.grant_type === "authorization_code") {
    const code = String(body.code ?? "");
    const [request] = await d.select().from(mcpOauthRequests).where(eq(mcpOauthRequests.codeHash, sha256(code))).limit(1);
    if (!request || request.usedAt || request.expiresAt.getTime() < Date.now() || !request.orgId || !request.userId) throw new OAuthError("invalid_grant", "The authorization code is invalid or expired.");
    if (clientId && clientId !== request.clientId) throw new OAuthError("invalid_grant", "The code was issued to another client.");
    if (body.redirect_uri && body.redirect_uri !== request.redirectUri) throw new OAuthError("invalid_grant", "redirect_uri does not match.");
    const verifier = String(body.code_verifier ?? "");
    const expected = createHash("sha256").update(verifier).digest("base64url");
    if (!verifier || expected !== request.codeChallenge) throw new OAuthError("invalid_grant", "PKCE verification failed.");
    const [marked] = await d.update(mcpOauthRequests).set({ usedAt: new Date() }).where(and(eq(mcpOauthRequests.id, request.id), isNull(mcpOauthRequests.usedAt))) as any;
    if (marked?.affectedRows === 0) throw new OAuthError("invalid_grant", "The authorization code was already used.");
    return issueTokens(d, { grantId: randomToken(18), clientId: request.clientId, orgId: request.orgId, userId: request.userId, scope: request.scope });
  }
  if (body.grant_type === "refresh_token") {
    const presented = String(body.refresh_token ?? "");
    const [token] = await d.select().from(mcpOauthTokens).where(and(eq(mcpOauthTokens.tokenHash, sha256(presented)), eq(mcpOauthTokens.kind, "refresh"))).limit(1);
    if (!token || token.revokedAt || token.expiresAt.getTime() < Date.now()) throw new OAuthError("invalid_grant", "The refresh token is invalid or expired.");
    if (clientId && clientId !== token.clientId) throw new OAuthError("invalid_grant", "The refresh token was issued to another client.");
    const [org] = await d.select({ isActive: organizations.isActive }).from(organizations).where(eq(organizations.id, token.orgId)).limit(1);
    if (!org?.isActive) throw new OAuthError("invalid_grant", "The school is no longer active.");
    // Rotate: the presented refresh token stops working once the new pair is issued.
    await d.update(mcpOauthTokens).set({ revokedAt: new Date() }).where(eq(mcpOauthTokens.id, token.id));
    return issueTokens(d, { grantId: token.grantId, clientId: token.clientId, orgId: token.orgId, userId: token.userId, scope: token.scope });
  }
  throw new OAuthError("unsupported_grant_type", "Use authorization_code or refresh_token.");
}

export async function revokeToken(token: string) {
  const d = await db();
  const [row] = await d.select({ grantId: mcpOauthTokens.grantId }).from(mcpOauthTokens).where(eq(mcpOauthTokens.tokenHash, sha256(token))).limit(1);
  if (row) await d.update(mcpOauthTokens).set({ revokedAt: new Date() }).where(eq(mcpOauthTokens.grantId, row.grantId));
}

/** Resolve a Claude access token to its school; null when invalid. */
export async function verifyAccessToken(token: string): Promise<{ orgId: number; userId: number; grantId: string } | null> {
  if (!token.startsWith("c360_at_")) return null;
  const d = await getDb();
  if (!d) return null;
  const [row] = await d.select().from(mcpOauthTokens).where(and(eq(mcpOauthTokens.tokenHash, sha256(token)), eq(mcpOauthTokens.kind, "access"))).limit(1);
  if (!row || row.revokedAt || row.expiresAt.getTime() < Date.now()) return null;
  try {
    const { users } = await import("../../../drizzle/schema");
    const [user] = await d.select({ role: users.role }).from(users).where(eq(users.id, row.userId)).limit(1);
    if (!user) return null;
    await requireOrgAdmin(row.userId, user.role, row.orgId);
  } catch { return null; }
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) {
    d.update(mcpOauthTokens).set({ lastUsedAt: new Date() }).where(eq(mcpOauthTokens.id, row.id)).catch(() => {});
  }
  return { orgId: row.orgId, userId: row.userId, grantId: row.grantId };
}

/** Claude connections for the school settings page (one per sign-in). */
export async function listSchoolConnections(d: Database, orgId: number) {
  const rows = await d.select({ grantId: mcpOauthTokens.grantId, clientId: mcpOauthTokens.clientId, userId: mcpOauthTokens.userId, createdAt: mcpOauthTokens.createdAt, lastUsedAt: mcpOauthTokens.lastUsedAt, clientName: mcpOauthClients.clientName })
    .from(mcpOauthTokens).leftJoin(mcpOauthClients, eq(mcpOauthClients.clientId, mcpOauthTokens.clientId))
    .where(and(eq(mcpOauthTokens.orgId, orgId), eq(mcpOauthTokens.kind, "refresh"), isNull(mcpOauthTokens.revokedAt), gt(mcpOauthTokens.expiresAt, new Date())))
    .orderBy(desc(mcpOauthTokens.createdAt));
  const { users } = await import("../../../drizzle/schema");
  const out = new Map<string, { grantId: string; clientName: string; connectedBy: string; connectedAt: Date; lastUsedAt: Date | null }>();
  for (const r of rows) {
    if (out.has(r.grantId)) continue;
    const [u] = await d.select({ name: users.name, email: users.email }).from(users).where(eq(users.id, r.userId)).limit(1);
    out.set(r.grantId, { grantId: r.grantId, clientName: r.clientName || "Claude", connectedBy: u?.name || u?.email || "", connectedAt: r.createdAt, lastUsedAt: r.lastUsedAt });
  }
  return [...out.values()];
}

export async function revokeSchoolConnection(d: Database, orgId: number, grantId: string) {
  await d.update(mcpOauthTokens).set({ revokedAt: new Date() }).where(and(eq(mcpOauthTokens.orgId, orgId), eq(mcpOauthTokens.grantId, grantId)));
  return { success: true as const };
}
