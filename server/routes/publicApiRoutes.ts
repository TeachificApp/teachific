/**
 * Course360 public REST API (v1), authenticated with a school API key.
 *
 * This is what the Course360 Zapier app talks to, so every school connects its
 * own Zapier account by pasting one of its own API keys. Everything is scoped to
 * the school that owns the key.
 *
 *   GET    /api/v1/me                      who am I (Zapier connection test + label)
 *   POST   /api/v1/hooks                   subscribe a Zapier REST hook  { target_url, event }
 *   DELETE /api/v1/hooks/:id               unsubscribe
 *   GET    /api/v1/triggers/:event         recent items for a trigger (Zapier sample / polling)
 *   GET    /api/v1/courses                 courses (dynamic dropdown)
 *   POST   /api/v1/enrollments             enroll a student by email     { course_id, email, name? }
 *   GET    /api/v1/members                 search students/members       ?q=
 */
import { Router, type Request, type Response, type NextFunction } from "express";
import crypto from "crypto";
import { and, eq, sql } from "drizzle-orm";
import { zapierWebhooks } from "../../drizzle/schema";
import { getDb } from "../db";
import { verifySchoolApiKey } from "../lib/integrations/apiKeys";
import { enrollStudentByEmail, listCourses, listEnrollments, schoolSummary, searchMembers } from "../lib/integrations/schoolData";
import { ZAPIER_EVENT_TYPES, getTestPayloadForEvent, zapierAllowedForTier, zapierTierForSchool, type ZapierEventType } from "../zapierRouter";

type School = { orgId: number; keyId: number; orgName: string };
type AuthedRequest = Request & { school?: School };

const router = Router();

router.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, X-API-Key, Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  if (req.method === "OPTIONS") return res.status(204).end();
  next();
});

function presentedKey(req: Request) {
  const auth = req.headers.authorization ?? "";
  if (/^bearer\s+/i.test(auth)) return auth.replace(/^bearer\s+/i, "").trim();
  return String(req.headers["x-api-key"] ?? "").trim();
}

async function requireApiKey(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const school = await verifySchoolApiKey(presentedKey(req));
    if (!school) return res.status(401).json({ error: "invalid_api_key", message: "Use an API key from Course360 → Integrations → API Keys." });
    req.school = school;
    next();
  } catch (e) { next(e); }
}

async function requireZapierPlan(req: AuthedRequest, res: Response, next: NextFunction) {
  const tier = await zapierTierForSchool(req.school!.orgId);
  if (!zapierAllowedForTier(tier)) return res.status(403).json({ error: "plan_required", message: "Zapier requires the Builder plan or above." });
  next();
}

const handle = (fn: (req: AuthedRequest, res: Response) => Promise<unknown>) =>
  (req: Request, res: Response) => fn(req as AuthedRequest, res).catch(e => {
    const message = e instanceof Error ? e.message : "Request failed";
    res.status(/not found|not part of|valid email|required/i.test(message) ? 400 : 500).json({ error: "request_failed", message });
  });

router.use(requireApiKey);

router.get("/me", handle(async (req, res) => {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const summary = await schoolSummary(db, req.school!.orgId);
  res.json({ ...summary, school_name: summary.name });
}));

router.post("/hooks", requireZapierPlan, handle(async (req, res) => {
  const { target_url: targetUrl, event } = req.body ?? {};
  if (typeof targetUrl !== "string" || !/^https:\/\//i.test(targetUrl) || targetUrl.length > 2000) return void res.status(400).json({ error: "invalid_target_url" });
  if (!ZAPIER_EVENT_TYPES.includes(event)) return void res.status(400).json({ error: "invalid_event", events: ZAPIER_EVENT_TYPES });
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const [count] = await db.select({ n: sql<number>`COUNT(*)` }).from(zapierWebhooks).where(eq(zapierWebhooks.orgId, req.school!.orgId));
  if (Number(count?.n ?? 0) >= 100) return void res.status(400).json({ error: "too_many_hooks", message: "This school has 100 Zapier subscriptions. Turn off some Zaps first." });
  const [created] = await db.insert(zapierWebhooks).values({
    orgId: req.school!.orgId, name: "Zapier (Course360 app)", webhookUrl: targetUrl, eventType: event,
    secret: crypto.randomBytes(32).toString("hex"), isActive: true,
  }).$returningId();
  res.status(201).json({ id: created.id, event });
}));

router.delete("/hooks/:id", handle(async (req, res) => {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const id = Number(req.params.id);
  await db.delete(zapierWebhooks).where(and(eq(zapierWebhooks.id, id), eq(zapierWebhooks.orgId, req.school!.orgId)));
  res.json({ id, deleted: true });
}));

router.get("/triggers/:event", handle(async (req, res) => {
  const event = req.params.event as ZapierEventType;
  if (!ZAPIER_EVENT_TYPES.includes(event)) return void res.status(400).json({ error: "invalid_event" });
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const orgId = req.school!.orgId;
  let items: Record<string, unknown>[] = [];
  if (event === "new_enrollment") items = await listEnrollments(db, orgId, { limit: 10 });
  else if (event === "course_completed") items = await listEnrollments(db, orgId, { completedOnly: true, limit: 10 });
  else if (event === "new_member") items = (await searchMembers(db, orgId, { limit: 10 })).map(m => ({ ...m, member_id: m.id }));
  if (!items.length) items = [{ id: `sample-${event}`, ...getTestPayloadForEvent(event) }];
  res.json(items.map(item => ({ event, org_id: orgId, ...item })));
}));

router.get("/courses", handle(async (req, res) => {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  res.json(await listCourses(db, req.school!.orgId, { query: String(req.query.q ?? ""), limit: 200 }));
}));

router.get("/members", handle(async (req, res) => {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  res.json(await searchMembers(db, req.school!.orgId, { query: String(req.query.q ?? ""), limit: 50 }));
}));

router.post("/enrollments", handle(async (req, res) => {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const { course_id: courseId, email, name, send_email: sendEmail } = req.body ?? {};
  if (!Number.isInteger(Number(courseId)) || typeof email !== "string") return void res.status(400).json({ error: "course_id and email are required" });
  const result = await enrollStudentByEmail(db, req.school!.orgId, {
    courseId: Number(courseId), email, name: typeof name === "string" ? name : undefined,
    source: "api", sendEmail: sendEmail !== false && sendEmail !== "false",
  });
  res.status(result.already_enrolled ? 200 : 201).json({ id: result.enrollment_id, ...result });
}));

export default router;
