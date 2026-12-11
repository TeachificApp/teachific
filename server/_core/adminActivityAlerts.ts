/**
 * Admin activity alerts.
 *
 * Every scheduler tick this watches the platform's activity tables for new rows
 * (signups, free trials, new schools, orders, subscriptions, enrollments,
 * certificates, leads, sign-ins …) and emails the owner and the platform admin
 * (see resolveAlertRecipients in ./notification).
 *
 * It reads the database rather than hooking every code path, so a signup is
 * reported whichever route created it (email signup, OAuth, checkout, import,
 * invite). Progress is stored in site_settings under SETTING_KEY as
 * { "<table>": lastSeenId, ... }; a table seen for the first time starts at its
 * current newest row, so history is never emailed. Plan/status changes to
 * existing school subscriptions are tracked by updatedAt.
 *
 * Env:
 *   ADMIN_ACTIVITY_ALERTS=off              turn the whole feature off
 *   ADMIN_ACTIVITY_ALERTS_SKIP=logins,...   skip some sources by key (see SOURCES)
 *   ADMIN_ACTIVITY_ALERTS_GROUP_AFTER=5     more than this many events of one kind
 *                                           in a tick are sent as one summary email
 */
import { sql } from "drizzle-orm";
import { getDb } from "../db";
import { sendAdminAlertEmail } from "./notification";

const SETTING_KEY = "admin_activity_alerts_cursor";
const MAX_ROWS_PER_SOURCE = 200;

type Row = Record<string, unknown>;

export type ActivitySource = {
  /** Short key used in the cursor and in ADMIN_ACTIVITY_ALERTS_SKIP. */
  key: string;
  table: string;
  /** Email subject / heading for one event. */
  title: (row: Row, ctx: Enrichment) => string;
  /** Course title lookup table for course id columns. */
  courseTable?: "lms_courses" | "courses";
};

type Enrichment = {
  users: Map<number, { name: string | null; email: string | null }>;
  orgs: Map<number, { name: string; slug: string | null }>;
  courses: Map<number, string>;
  /** Extra lines for signups: schools owned/joined and their plan. */
  signupDetails: Map<number, string[]>;
};

const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const who = (row: Row, ctx: Enrichment) => {
  const id = num(row.userId ?? row.user_id ?? row.buyer_user_id ?? row.adminUserId);
  const u = id ? ctx.users.get(id) : undefined;
  const email = s(row.email ?? row.customerEmail ?? row.buyerEmail ?? row.buyer_email) || u?.email || "";
  const name = s(row.name ?? row.customerName ?? row.buyerName ?? row.buyer_name) || u?.name || "";
  return [name, email && `<${email}>`].filter(Boolean).join(" ") || (id ? `user #${id}` : "someone");
};
const orgName = (row: Row, ctx: Enrichment) => {
  const id = num(row.orgId ?? row.org_id ?? row.buyer_org_id);
  return id ? ctx.orgs.get(id)?.name ?? `school #${id}` : "";
};
const inOrg = (row: Row, ctx: Enrichment) => (orgName(row, ctx) ? ` (${orgName(row, ctx)})` : "");
const statusOf = (row: Row) => (row.status ? ` [${s(row.status)}]` : "");

export const SOURCES: ActivitySource[] = [
  { key: "signups", table: "users", title: (r, c) => `New signup${(c.signupDetails.get(num(r.id) ?? -1) ?? []).some(l => l.includes("FREE TRIAL")) ? " (free trial)" : ""}: ${[s(r.name), s(r.email) && `<${s(r.email)}>`].filter(Boolean).join(" ") || `user #${s(r.id)}`}` },
  { key: "trial_signups", table: "platform_trial_signup_fulfillments", title: (r, c) => `Free trial checkout: ${who(r, c)}${inOrg(r, c)}${statusOf(r)}` },
  { key: "schools", table: "organizations", title: (r, c) => `New school created: ${s(r.name)} (owner ${c.users.get(num(r.ownerId) ?? -1)?.email ?? `#${s(r.ownerId)}`})` },
  { key: "school_subscriptions", table: "org_subscriptions", title: (r, c) => `School plan: ${orgName(r, c)} is on ${s(r.plan)} (${s(r.status)})` },
  { key: "school_members", table: "org_members", title: (r, c) => `New school member: ${who(r, c)} joined ${orgName(r, c)} as ${s(r.role)}` },
  { key: "lms_orders", table: "lms_orders", courseTable: "lms_courses", title: (r, c) => `Course order${statusOf(r)}: ${who(r, c)}${inOrg(r, c)}` },
  { key: "course_orders", table: "course_orders", courseTable: "courses", title: (r, c) => `Order${statusOf(r)}: ${s(r.productName) || "course"} by ${who(r, c)}${inOrg(r, c)}` },
  { key: "digital_orders", table: "digital_orders", title: (r, c) => `Digital product order${statusOf(r)}: ${who(r, c)}${inOrg(r, c)}` },
  { key: "digital_purchases", table: "digital_purchases", title: (r, c) => `Digital product purchase: ${who(r, c)}` },
  { key: "digital_bundle_purchases", table: "digital_bundle_purchases", title: (r, c) => `Bundle purchase: ${who(r, c)}` },
  { key: "funnel_purchases", table: "funnel_purchases", title: (r, c) => `Purchase: ${s(r.product_name) || "product"} by ${who(r, c)}${inOrg(r, c)}` },
  { key: "physical_orders", table: "physical_product_orders", title: (r, c) => `Physical product order: ${who(r, c)}` },
  { key: "blueprint_purchases", table: "blueprint_purchases", title: (r, c) => `Blueprint purchase: ${who(r, c)}${inOrg(r, c)}` },
  { key: "memberships", table: "membership_subscriptions", title: (r, c) => `New membership${statusOf(r)}: ${who(r, c)}${inOrg(r, c)}` },
  { key: "lab_subscriptions", table: "labSubscriptions", title: (r, c) => `Lab subscription${statusOf(r)}: ${s(r.labName)} (${who(r, c)})` },
  { key: "enrollments", table: "lms_enrollments", courseTable: "lms_courses", title: (r, c) => `New enrollment: ${who(r, c)} in ${c.courses.get(num(r.course_id) ?? -1) ?? `course #${s(r.course_id)}`}${inOrg(r, c)}` },
  { key: "course_enrollments", table: "course_enrollments", courseTable: "courses", title: (r, c) => `New enrollment: ${who(r, c)} in ${c.courses.get(num(r.courseId) ?? -1) ?? `course #${s(r.courseId)}`}${inOrg(r, c)}` },
  { key: "free_previews", table: "free_preview_enrollments", courseTable: "lms_courses", title: (r, c) => `Free preview signup: ${s(r.email) || who(r, c)}` },
  { key: "workshop_enrollments", table: "workshop_enrollments", title: (r, c) => `Workshop registration: ${who(r, c)}` },
  { key: "bundle_enrollments", table: "bundle_enrollments", title: (r, c) => `Bundle enrollment: ${who(r, c)}` },
  { key: "certificates", table: "lms_certificates", courseTable: "lms_courses", title: (r, c) => `Certificate issued: ${who(r, c)} for ${c.courses.get(num(r.course_id) ?? -1) ?? `course #${s(r.course_id)}`}` },
  { key: "course_certificates", table: "certificates", courseTable: "courses", title: (r, c) => `Certificate issued: ${who(r, c)}` },
  { key: "leads", table: "funnel_leads", title: (r, c) => `New lead: ${who(r, c)}${inOrg(r, c)}` },
  { key: "newsletter", table: "newsletter_subscribers", title: (r, c) => `Newsletter signup: ${s(r.email)}${inOrg(r, c)}` },
  { key: "contacts", table: "contacts", title: (r, c) => `New contact: ${who(r, c)}${inOrg(r, c)}` },
  { key: "logins", table: "user_login_events", title: (r, c) => `Sign-in: ${who(r, c)}` },
];

/** Columns never put in an email. */
const SECRET_COLUMN = /^openId$|password|token|secret|hash|key|encrypted|certdata|lead_data|custom_fields|attribution|order_bumps|interests/i;

function num(v: unknown): number | undefined {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : undefined;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c));

function formatValue(v: unknown): string {
  if (v instanceof Date) return v.toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");
  if (typeof v === "object" && v !== null) return JSON.stringify(v).slice(0, 300);
  return String(v).slice(0, 300);
}

function rowDetails(source: ActivitySource, row: Row, ctx: Enrichment): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const userId = num(row.userId ?? row.user_id ?? row.buyer_user_id ?? row.adminUserId ?? (source.table === "organizations" ? row.ownerId : undefined));
  const u = userId ? ctx.users.get(userId) : undefined;
  if (u) out.push(["User", [u.name, u.email && `<${u.email}>`].filter(Boolean).join(" ")]);
  const orgLabel = orgName(row, ctx);
  if (orgLabel) out.push(["School", orgLabel]);
  const courseId = num(row.course_id ?? row.courseId);
  if (courseId && ctx.courses.has(courseId)) out.push(["Course", ctx.courses.get(courseId)!]);
  if (source.table === "users") for (const line of ctx.signupDetails.get(num(row.id) ?? -1) ?? []) out.push(["Account", line]);
  for (const [col, value] of Object.entries(row)) {
    if (value === null || value === undefined || value === "" || SECRET_COLUMN.test(col)) continue;
    // Leave out off/zero flags (isDemo 0, cmeEnabled 0 …) unless it is a money/count column.
    if ((value === 0 || value === false || value === "0") && !/amount|price|seat|progress|count|paid/i.test(col)) continue;
    out.push([col, formatValue(value)]);
  }
  return out;
}

function eventHtml(title: string, details: Array<[string, string]>): string {
  const rows = details
    .map(([k, v]) => `<tr><td style="padding:3px 12px 3px 0;color:#64748b;vertical-align:top;white-space:nowrap">${escapeHtml(k)}</td><td style="padding:3px 0">${escapeHtml(v)}</td></tr>`)
    .join("");
  return `<h3 style="margin:0 0 8px">${escapeHtml(title)}</h3><table style="border-collapse:collapse;font-size:13px;margin-bottom:20px">${rows}</table>`;
}

async function rows(db: any, query: ReturnType<typeof sql>): Promise<Row[]> {
  const result = await db.execute(query);
  const list = Array.isArray(result) ? result[0] : (result as any)?.rows;
  return Array.isArray(list) ? (list as Row[]) : [];
}

async function readCursor(db: any): Promise<{ raw: string | null; cursor: Record<string, number | string> }> {
  const [row] = await rows(db, sql`SELECT setting_value AS v FROM site_settings WHERE setting_key = ${SETTING_KEY} LIMIT 1`);
  const raw = row ? s(row.v) : null;
  try { return { raw, cursor: raw ? JSON.parse(raw) : {} }; } catch { return { raw, cursor: {} }; }
}

/** Saves the cursor only if no other replica moved it since we read it. */
async function claimCursor(db: any, previous: string | null, next: Record<string, number | string>): Promise<boolean> {
  const value = JSON.stringify(next);
  const now = Date.now();
  if (previous === null) {
    const result: any = await db.execute(sql`INSERT IGNORE INTO site_settings (setting_key, setting_value, updated_at) VALUES (${SETTING_KEY}, ${value}, ${now})`);
    return (Array.isArray(result) ? result[0]?.affectedRows : result?.affectedRows) === 1;
  }
  const result: any = await db.execute(sql`UPDATE site_settings SET setting_value = ${value}, updated_at = ${now} WHERE setting_key = ${SETTING_KEY} AND setting_value = ${previous}`);
  return (Array.isArray(result) ? result[0]?.affectedRows : result?.affectedRows) === 1;
}

function idList(ids: Iterable<number>) {
  return sql.join([...new Set(ids)].map(id => sql`${id}`), sql`, `);
}

async function enrich(db: any, found: Array<{ source: ActivitySource; row: Row }>): Promise<Enrichment> {
  const ctx: Enrichment = { users: new Map(), orgs: new Map(), courses: new Map(), signupDetails: new Map() };
  const userIds = new Set<number>(), orgIds = new Set<number>();
  const courseIds: Record<string, Set<number>> = { lms_courses: new Set(), courses: new Set() };
  const signupIds: number[] = [];
  for (const { source, row } of found) {
    for (const v of [row.userId, row.user_id, row.buyer_user_id, row.adminUserId, source.table === "organizations" ? row.ownerId : undefined]) {
      const id = num(v); if (id) userIds.add(id);
    }
    for (const v of [row.orgId, row.org_id, row.buyer_org_id, source.table === "organizations" ? row.id : undefined]) {
      const id = num(v); if (id) orgIds.add(id);
    }
    const courseId = num(row.course_id ?? row.courseId);
    if (courseId && source.courseTable) courseIds[source.courseTable].add(courseId);
    if (source.table === "users") { const id = num(row.id); if (id) signupIds.push(id); }
  }
  const safe = async (fn: () => Promise<void>) => { try { await fn(); } catch { /* best effort */ } };
  await safe(async () => {
    if (!userIds.size) return;
    for (const r of await rows(db, sql`SELECT id, name, email FROM users WHERE id IN (${idList(userIds)})`))
      ctx.users.set(Number(r.id), { name: r.name ? s(r.name) : null, email: r.email ? s(r.email) : null });
  });
  await safe(async () => {
    if (!orgIds.size) return;
    for (const r of await rows(db, sql`SELECT id, name, slug FROM organizations WHERE id IN (${idList(orgIds)})`))
      ctx.orgs.set(Number(r.id), { name: s(r.name), slug: r.slug ? s(r.slug) : null });
  });
  for (const table of ["lms_courses", "courses"] as const) {
    await safe(async () => {
      if (!courseIds[table].size) return;
      for (const r of await rows(db, sql`SELECT id, title FROM ${sql.raw(table)} WHERE id IN (${idList(courseIds[table])})`))
        ctx.courses.set(Number(r.id), s(r.title));
    });
  }
  await safe(async () => {
    if (!signupIds.length) return;
    const owned = await rows(db, sql`
      SELECT o.ownerId AS userId, o.name, s.plan, s.status, s.trialEndsAt
      FROM organizations o LEFT JOIN org_subscriptions s ON s.orgId = o.id
      WHERE o.ownerId IN (${idList(signupIds)})`);
    for (const r of owned) {
      const trial = s(r.status) === "trialing" ? `, FREE TRIAL${r.trialEndsAt ? ` until ${formatValue(r.trialEndsAt)}` : ""}` : "";
      const line = `Owns school "${s(r.name)}" on ${s(r.plan) || "free"} plan (${s(r.status) || "active"}${trial})`;
      ctx.signupDetails.set(Number(r.userId), [...(ctx.signupDetails.get(Number(r.userId)) ?? []), line]);
    }
    const joined = await rows(db, sql`
      SELECT m.userId, m.role, o.name FROM org_members m JOIN organizations o ON o.id = m.orgId
      WHERE m.userId IN (${idList(signupIds)}) AND o.ownerId <> m.userId`);
    for (const r of joined) {
      const line = `Joined school "${s(r.name)}" as ${s(r.role)}`;
      ctx.signupDetails.set(Number(r.userId), [...(ctx.signupDetails.get(Number(r.userId)) ?? []), line]);
    }
  });
  return ctx;
}

function skippedKeys(): Set<string> {
  return new Set((process.env.ADMIN_ACTIVITY_ALERTS_SKIP ?? "").split(",").map(k => k.trim()).filter(Boolean));
}

/**
 * One pass: finds new activity since the stored cursor, moves the cursor, then
 * emails it. Returns the number of events found.
 */
export async function runAdminActivityAlerts(): Promise<{ events: number; emails: number }> {
  const off = (process.env.ADMIN_ACTIVITY_ALERTS ?? "").trim().toLowerCase();
  if (off === "off" || off === "false" || off === "0") return { events: 0, emails: 0 };
  const db = await getDb();
  if (!db) return { events: 0, emails: 0 };

  const { raw, cursor } = await readCursor(db);
  const next: Record<string, number | string> = { ...cursor };
  const skip = skippedKeys();
  const found: Array<{ source: ActivitySource; row: Row }> = [];

  for (const source of SOURCES) {
    if (skip.has(source.key)) continue;
    try {
      const last = num(cursor[source.key]);
      if (last === undefined) {
        // First time this table is watched: start from now, don't email history.
        const [r] = await rows(db, sql`SELECT COALESCE(MAX(id), 0) AS maxId FROM ${sql.raw(source.table)}`);
        next[source.key] = Number(r?.maxId ?? 0);
        continue;
      }
      const newRows = await rows(db, sql`SELECT * FROM ${sql.raw(source.table)} WHERE id > ${last} ORDER BY id ASC LIMIT ${MAX_ROWS_PER_SOURCE}`);
      for (const row of newRows) found.push({ source, row });
      if (newRows.length) next[source.key] = Number(newRows[newRows.length - 1].id);
    } catch {
      // Table not present in this database; ignore it.
    }
  }

  // Plan / status / trial changes on existing school subscriptions.
  const subsKey = "school_subscriptions";
  if (!skip.has(subsKey)) {
    try {
      const updatedKey = `${subsKey}_updatedAt`;
      const since = typeof cursor[updatedKey] === "string" ? (cursor[updatedKey] as string) : null;
      if (!since) {
        const [r] = await rows(db, sql`SELECT DATE_FORMAT(COALESCE(MAX(updatedAt), NOW()), '%Y-%m-%d %H:%i:%s') AS t FROM org_subscriptions`);
        next[updatedKey] = s(r?.t);
      } else {
        const lastNewId = num(cursor[subsKey]) ?? 0;
        const changed = await rows(db, sql`
          SELECT *, DATE_FORMAT(updatedAt, '%Y-%m-%d %H:%i:%s') AS _updatedAtKey FROM org_subscriptions
          WHERE updatedAt > ${since} AND updatedAt < NOW() - INTERVAL 2 SECOND AND id <= ${lastNewId}
          ORDER BY updatedAt ASC LIMIT ${MAX_ROWS_PER_SOURCE}`);
        const changeSource: ActivitySource = {
          key: "school_subscription_changes",
          table: "org_subscriptions",
          title: (r, c) => `School plan changed: ${orgName(r, c)} is now ${s(r.plan)} (${s(r.status)}${r.cancelAtPeriodEnd ? ", cancels at period end" : ""})`,
        };
        for (const row of changed) {
          next[updatedKey] = s(row._updatedAtKey);
          delete row._updatedAtKey;
          found.push({ source: changeSource, row });
        }
      }
    } catch {
      // ignore
    }
  }

  if (JSON.stringify(next) === JSON.stringify(cursor)) return { events: 0, emails: 0 };
  // Another replica already handled this batch.
  if (!(await claimCursor(db, raw, next))) return { events: 0, emails: 0 };
  if (!found.length) return { events: 0, emails: 0 };

  const ctx = await enrich(db, found);
  const groupAfter = Math.max(1, num(process.env.ADMIN_ACTIVITY_ALERTS_GROUP_AFTER) ?? 5);
  const bySource = new Map<string, Array<{ source: ActivitySource; row: Row }>>();
  for (const item of found) bySource.set(item.source.key, [...(bySource.get(item.source.key) ?? []), item]);

  let emails = 0;
  for (const [key, items] of bySource) {
    // Signups are always emailed one by one.
    if (key === "signups" || items.length <= groupAfter) {
      for (const { source, row } of items) {
        const title = source.title(row, ctx);
        if (await sendAdminAlertEmail(title, eventHtml(title, rowDetails(source, row, ctx)))) emails++;
      }
    } else {
      const heading = `${items.length} new events: ${items[0].source.title(items[0].row, ctx).split(":")[0]}`;
      const body = items.map(({ source, row }) => eventHtml(source.title(row, ctx), rowDetails(source, row, ctx))).join("");
      if (await sendAdminAlertEmail(heading, `<h2 style="margin:0 0 16px">${escapeHtml(heading)}</h2>${body}`)) emails++;
    }
  }
  return { events: found.length, emails };
}
