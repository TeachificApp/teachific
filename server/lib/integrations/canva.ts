/**
 * Each school connects its own Canva account (Canva Connect API, OAuth with PKCE)
 * and imports Canva designs as Course360 courses.
 *
 * Platform setup (once): create a Canva Connect integration at canva.com/developers,
 * add the redirect URL `${COURSE360_PUBLIC_URL}/api/integrations/canva/callback`, enable the
 * scopes below, and set CANVA_CLIENT_ID and CANVA_CLIENT_SECRET on the server.
 */
import { createHash } from "crypto";
import { and, eq, lt } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { integrationOauthStates, orgCanvaConnections, orgSubscriptions } from "../../../drizzle/schema";
import { decryptOrgKey, encryptOrgKey } from "../../sendgrid";
import { storagePut } from "../../storage";
import { canUseAiCourseGenerator } from "../aiCourseGeneratorEntitlement";
import { addLesson, addSection, blockId, createDraftCourse, imageBlock, type LessonBlock } from "./schoolData";
import { appBaseUrl, randomToken, type Database } from "./scope";

const AUTHORIZE_URL = "https://www.canva.com/api/oauth/authorize";
const API = "https://api.canva.com/rest/v1";
export const CANVA_SCOPES = ["design:meta:read", "design:content:read", "profile:read"];
const MAX_PAGES = 100;

export function canvaConfigured() {
  return !!(process.env.CANVA_CLIENT_ID?.trim() && process.env.CANVA_CLIENT_SECRET?.trim());
}
export const canvaRedirectUri = () => process.env.CANVA_REDIRECT_URI?.trim() || `${appBaseUrl()}/api/integrations/canva/callback`;

function basicAuth() {
  return `Basic ${Buffer.from(`${process.env.CANVA_CLIENT_ID!.trim()}:${process.env.CANVA_CLIENT_SECRET!.trim()}`).toString("base64")}`;
}

/** Only return the admin to a Course360 page (main domain or a school subdomain / custom domain path). */
function safeReturnUrl(value: string | undefined) {
  try {
    const url = new URL(value ?? "");
    if (url.protocol !== "https:" && !/^(localhost|127\.0\.0\.1)$/.test(url.hostname)) return null;
    if (!url.pathname.startsWith("/integrations")) return null;
    return url.toString();
  } catch { return null; }
}

export async function startCanvaConnect(db: Database, orgId: number, userId: number, returnUrl?: string) {
  if (!canvaConfigured()) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Canva isn't set up on this Course360 server yet (CANVA_CLIENT_ID / CANVA_CLIENT_SECRET)." });
  await db.delete(integrationOauthStates).where(lt(integrationOauthStates.expiresAt, new Date())).catch(() => {});
  const state = randomToken(24);
  const verifier = randomToken(48);
  await db.insert(integrationOauthStates).values({
    state, provider: "canva", orgId, userId, codeVerifier: verifier,
    returnUrl: safeReturnUrl(returnUrl), expiresAt: new Date(Date.now() + 15 * 60 * 1000),
  });
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set("code_challenge", createHash("sha256").update(verifier).digest("base64url"));
  url.searchParams.set("code_challenge_method", "s256");
  url.searchParams.set("scope", CANVA_SCOPES.join(" "));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", process.env.CANVA_CLIENT_ID!.trim());
  url.searchParams.set("state", state);
  url.searchParams.set("redirect_uri", canvaRedirectUri());
  return { url: url.toString() };
}

async function tokenRequest(params: Record<string, string>) {
  const response = await fetch(`${API}/oauth/token`, {
    method: "POST",
    headers: { Authorization: basicAuth(), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params).toString(),
    signal: AbortSignal.timeout(20_000),
  });
  const body = await response.json().catch(() => ({})) as any;
  if (!response.ok || !body?.access_token) throw new Error(body?.error_description || body?.message || `Canva token request failed (${response.status})`);
  return body as { access_token: string; refresh_token?: string; expires_in?: number; scope?: string };
}

async function saveTokens(db: Database, orgId: number, tokens: Awaited<ReturnType<typeof tokenRequest>>, extra: Partial<typeof orgCanvaConnections.$inferInsert> = {}) {
  const values = {
    accessTokenEncrypted: encryptOrgKey(tokens.access_token),
    refreshTokenEncrypted: tokens.refresh_token ? encryptOrgKey(tokens.refresh_token) : null,
    expiresAt: new Date(Date.now() + (tokens.expires_in ?? 3600) * 1000 - 60_000),
    scope: tokens.scope ?? CANVA_SCOPES.join(" "),
    ...extra,
  };
  await db.insert(orgCanvaConnections).values({ orgId, ...values }).onDuplicateKeyUpdate({ set: values });
}

/** OAuth callback: returns where to send the browser. */
export async function finishCanvaConnect(db: Database, query: Record<string, unknown>) {
  const state = String(query.state ?? "");
  const [row] = state ? await db.select().from(integrationOauthStates).where(and(eq(integrationOauthStates.state, state), eq(integrationOauthStates.provider, "canva"))).limit(1) : [];
  if (row) await db.delete(integrationOauthStates).where(eq(integrationOauthStates.state, state));
  const back = (status: string) => {
    const url = new URL(row?.returnUrl || `${appBaseUrl()}/integrations/canva`);
    url.searchParams.set("canva", status);
    return url.toString();
  };
  if (!row || row.expiresAt.getTime() < Date.now()) return back("expired");
  if (query.error || !query.code) return back("cancelled");
  try {
    const tokens = await tokenRequest({ grant_type: "authorization_code", code: String(query.code), code_verifier: row.codeVerifier, redirect_uri: canvaRedirectUri() });
    let displayName: string | null = null;
    let canvaUserId: string | null = null;
    try {
      const profile = await fetch(`${API}/users/me/profile`, { headers: { Authorization: `Bearer ${tokens.access_token}` }, signal: AbortSignal.timeout(10_000) }).then(r => r.json()) as any;
      displayName = profile?.profile?.display_name ?? null;
      const me = await fetch(`${API}/users/me`, { headers: { Authorization: `Bearer ${tokens.access_token}` }, signal: AbortSignal.timeout(10_000) }).then(r => r.json()) as any;
      canvaUserId = me?.team_user?.user_id ?? null;
    } catch { /* profile is optional */ }
    await saveTokens(db, row.orgId, tokens, { displayName, canvaUserId, connectedByUserId: row.userId });
    return back("connected");
  } catch (e) {
    console.warn("[Canva] connect failed:", e instanceof Error ? e.message : e);
    return back("failed");
  }
}

export async function canvaStatus(db: Database, orgId: number) {
  const [row] = await db.select({ displayName: orgCanvaConnections.displayName, updatedAt: orgCanvaConnections.updatedAt, createdAt: orgCanvaConnections.createdAt }).from(orgCanvaConnections).where(eq(orgCanvaConnections.orgId, orgId)).limit(1);
  return { configured: canvaConfigured(), connected: !!row, displayName: row?.displayName ?? null, connectedAt: row?.createdAt ?? null, redirectUri: canvaRedirectUri() };
}

export async function disconnectCanva(db: Database, orgId: number) {
  const [row] = await db.select().from(orgCanvaConnections).where(eq(orgCanvaConnections.orgId, orgId)).limit(1);
  if (row && canvaConfigured()) {
    // Best effort: tell Canva to revoke the school's refresh token.
    try {
      const token = row.refreshTokenEncrypted ? decryptOrgKey(row.refreshTokenEncrypted) : decryptOrgKey(row.accessTokenEncrypted);
      await fetch(`${API}/oauth/revoke`, { method: "POST", headers: { Authorization: basicAuth(), "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token }).toString(), signal: AbortSignal.timeout(10_000) });
    } catch { /* ignore */ }
  }
  await db.delete(orgCanvaConnections).where(eq(orgCanvaConnections.orgId, orgId));
  return { success: true as const };
}

async function accessToken(db: Database, orgId: number) {
  const [row] = await db.select().from(orgCanvaConnections).where(eq(orgCanvaConnections.orgId, orgId)).limit(1);
  if (!row) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Connect your school's Canva account first." });
  if (row.expiresAt && row.expiresAt.getTime() > Date.now()) return decryptOrgKey(row.accessTokenEncrypted);
  if (!row.refreshTokenEncrypted || !canvaConfigured()) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "The Canva connection expired. Connect Canva again." });
  try {
    const tokens = await tokenRequest({ grant_type: "refresh_token", refresh_token: decryptOrgKey(row.refreshTokenEncrypted) });
    await saveTokens(db, orgId, tokens);
    return tokens.access_token;
  } catch {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: "The Canva connection expired. Connect Canva again." });
  }
}

async function canvaGet(token: string, path: string) {
  const response = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
  const body = await response.json().catch(() => ({})) as any;
  if (response.status === 401) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Canva rejected the connection. Connect Canva again." });
  if (!response.ok) throw new TRPCError({ code: "BAD_GATEWAY", message: body?.message || `Canva request failed (${response.status})` });
  return body;
}

export async function listCanvaDesigns(db: Database, orgId: number, opts: { query?: string; continuation?: string }) {
  const token = await accessToken(db, orgId);
  const params = new URLSearchParams({ limit: "24", sort_by: opts.query ? "relevance" : "modified_descending" });
  if (opts.query?.trim()) params.set("query", opts.query.trim().slice(0, 255));
  if (opts.continuation) params.set("continuation", opts.continuation);
  const body = await canvaGet(token, `/designs?${params}`);
  return {
    designs: (body.items ?? []).map((d: any) => ({ id: String(d.id), title: d.title || "Untitled design", thumbnailUrl: d.thumbnail?.url ?? null, pageCount: d.page_count ?? null, updatedAt: d.updated_at ? new Date(d.updated_at * 1000) : null, viewUrl: d.urls?.view_url ?? null })),
    continuation: body.continuation ?? null,
  };
}

async function exportDesign(token: string, designId: string, format: Record<string, unknown>) {
  const response = await fetch(`${API}/exports`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ design_id: designId, format }),
    signal: AbortSignal.timeout(20_000),
  });
  let body = await response.json().catch(() => ({})) as any;
  if (!response.ok) throw new TRPCError({ code: "BAD_GATEWAY", message: body?.message || `Canva export failed (${response.status})` });
  let job = body.job;
  const deadline = Date.now() + 120_000;
  while (job?.status === "in_progress" && Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 1500));
    body = await canvaGet(token, `/exports/${encodeURIComponent(job.id)}`);
    job = body.job;
  }
  if (job?.status !== "success" || !Array.isArray(job.urls) || !job.urls.length) {
    const reason = job?.error?.code === "license_required" ? "This design uses premium Canva content that your Canva plan can't export." : job?.error?.message;
    throw new TRPCError({ code: "BAD_GATEWAY", message: reason || "Canva couldn't export this design. Try again." });
  }
  return job.urls as string[];
}

async function download(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error(`Download failed (${response.status})`);
  return Buffer.from(await response.arrayBuffer());
}

async function canUseAi(db: Database, orgId: number, role: string) {
  if (role === "site_owner" || role === "site_admin") return true;
  const [sub] = await db.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, orgId)).limit(1);
  return canUseAiCourseGenerator(sub?.plan, sub?.status, sub ?? null);
}

/**
 * Import a Canva design as a new draft course.
 *  - "pages": every page becomes a lesson showing that page as a full-width image (exact look).
 *  - "single": one lesson with every page, top to bottom.
 *  - "editable": AI turns the design's PDF into editable lesson blocks (text, cards, images), one lesson.
 */
export async function importCanvaDesign(db: Database, orgId: number, actor: { id: number; role: string }, input: { designId: string; title: string; mode: "pages" | "single" | "editable" }) {
  const token = await accessToken(db, orgId);
  const title = input.title.trim().slice(0, 255) || "Canva course";
  if (input.mode === "editable") {
    if (!await canUseAi(db, orgId, actor.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Editable import uses the AI Course Generator, which is on Starter plans and above. Use “One lesson per page” instead." });
    const [pdfUrl] = await exportDesign(token, input.designId, { type: "pdf" });
    const pdfBytes = await download(pdfUrl);
    const { url: storedPdf } = await storagePut(`lms-media/${orgId}/canva/${Date.now()}-${randomToken(6)}.pdf`, pdfBytes, "application/pdf");
    const { convertPdfToLessonBlocks } = await import("../pdfLessonImport");
    const converted = await convertPdfToLessonBlocks({ pdfBytes, fileName: `${title}.pdf`, orgId, makeId: blockId });
    const course = await createDraftCourse(db, orgId, { title, createdByUserId: actor.id });
    const { id: sectionId } = await addSection(db, orgId, course.id, title);
    const blocks = [...converted.blocks as unknown as LessonBlock[], { id: blockId("download"), type: "text", data: { html: `<p><a href="${storedPdf}" target="_blank" rel="noopener">Download the original design (PDF)</a></p>`, align: "left" } }];
    await addLesson(db, orgId, { courseId: course.id, sectionId, title, blocks });
    return { courseId: course.id, lessons: 1, pages: converted.pageCount };
  }
  const urls = await exportDesign(token, input.designId, { type: "png", width: 1600 });
  if (urls.length > MAX_PAGES) throw new TRPCError({ code: "BAD_REQUEST", message: `This design has ${urls.length} pages. Canva imports are limited to ${MAX_PAGES} pages.` });
  const images: string[] = [];
  for (const [i, url] of urls.entries()) {
    const bytes = await download(url);
    const { url: stored } = await storagePut(`lms-media/${orgId}/canva/${Date.now()}-${i + 1}-${randomToken(6)}.png`, bytes, "image/png");
    images.push(stored);
  }
  const course = await createDraftCourse(db, orgId, { title, coverImageUrl: images[0], createdByUserId: actor.id });
  const { id: sectionId } = await addSection(db, orgId, course.id, title);
  if (input.mode === "single") {
    await addLesson(db, orgId, { courseId: course.id, sectionId, title, blocks: images.map((src, i) => imageBlock(src, `${title} – page ${i + 1}`)) });
    return { courseId: course.id, lessons: 1, pages: images.length };
  }
  for (const [i, src] of images.entries()) {
    const lessonTitle = images.length === 1 ? title : `${title} – Page ${i + 1}`;
    await addLesson(db, orgId, { courseId: course.id, sectionId, title: lessonTitle, blocks: [imageBlock(src, lessonTitle)] });
  }
  return { courseId: course.id, lessons: images.length, pages: images.length };
}
