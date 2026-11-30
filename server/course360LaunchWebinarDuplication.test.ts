import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { getTableName } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
const m = vi.hoisted(() => ({ db: null as any, getDb: vi.fn(), randomBytes: vi.fn() }));
vi.mock("./db", () => ({ getDb: m.getDb }));
vi.mock("node:crypto", async (original) => ({ ...await original<typeof import("node:crypto")>(), randomBytes: m.randomBytes }));
import { webinars, webinarFunnelSteps, users, organizations, orgMembers, userActiveOrg, lmsCourses, digitalProducts, webinarRegistrations, webinarSessions, cmeActivityForms } from "../drizzle/schema";
import { webinarDuplicationRouter, duplicateWebinarProcedure } from "./routers/webinarDuplicationRouter";
import { webinarAdminRouter } from "./routers/webinarAdminRouter";
import { course360WebinarDuplicateInput, duplicateCourse360Webinar } from "./lib/course360WebinarDuplication";

/** Generated SQL is evaluated, not mocked away. Unknown SQL/operations fail.
 * This adapter models current-read interleavings and rollback, NOT actual MySQL
 * isolation or deployment acceptance. No connections, customer reads or secrets. */
function syntheticDb() {
  const dialect = new MySqlDialect();
  let data = new Map<any, any[]>(), sequence = Promise.resolve();
  const reads: any[] = [], writes: any[] = [];
  let inside = false, transactions = 0;
  let beforeTransaction: (() => void) | undefined;
  let beforeRead: ((table: any) => void) | undefined;
  let failInsert: ((table: any, count: number) => void) | undefined;
  let tuple = true, badId: unknown, insertCount = 0;
  const rows = (table: any) => data.get(table) ?? [];
  const columnKey = (column: any) => Object.keys(column.table).find(key => column.table[key] === column)!;
  function matches(condition: any, env: Map<any, any>) {
    if (!condition) return true;
    const { sql, params } = dialect.sqlToQuery(condition);
    const tokenPattern = /`[^`]+`\.`[^`]+`|\?|\(|\)|\band\b|\bor\b|=/gi;
    if (sql.replace(tokenPattern, "").trim()) throw new Error(`Unsupported generated SQL: ${sql}`);
    const tokens = sql.match(tokenPattern)!; let cursor = 0, param = 0;
    function operand(): any {
      const token = tokens[cursor++];
      if (token === "?") return params[param++];
      const [, tableName, name] = /^`([^`]+)`\.`([^`]+)`$/.exec(token) ?? [];
      const table = [...env.keys()].find(table => getTableName(table) === tableName);
      if (!table) throw new Error(`Unscoped SQL table: ${token}`);
      const key = Object.keys(table).find(key => table[key]?.name === name);
      if (!key) throw new Error(`Unknown SQL column: ${token}`);
      return env.get(table)?.[key];
    }
    function atom(): boolean {
      if (tokens[cursor] === "(") { cursor++; const result = disjunction(); if (tokens[cursor++] !== ")") throw new Error("Invalid SQL group"); return result; }
      const left = operand(); if (tokens[cursor++] !== "=") throw new Error("Invalid SQL comparison"); return left === operand();
    }
    function conjunction(): boolean { let value = atom(); while (tokens[cursor]?.toLowerCase() === "and") { cursor++; const next = atom(); value = value && next; } return value; }
    function disjunction(): boolean { let value = conjunction(); while (tokens[cursor]?.toLowerCase() === "or") { cursor++; const next = conjunction(); value = value || next; } return value; }
    const result = disjunction();
    if (cursor !== tokens.length || param !== params.length) throw new Error(`Incomplete SQL evaluation: ${sql}`);
    return result;
  }
  const db: any = {
    rows, reads, writes,
    seed(table: any, values: any[]) { data.set(table, structuredClone(values)); },
    get transactions() { return transactions; },
    get inside() { return inside; },
    set beforeTransaction(work: any) { beforeTransaction = work; },
    set beforeRead(work: any) { beforeRead = work; },
    set failInsert(work: any) { failInsert = work; },
    set tuple(value: boolean) { tuple = value; },
    set badId(value: any) { badId = value; },
    async transaction(work: any) {
      const previous = sequence; let release!: () => void; sequence = new Promise<void>(resolve => { release = resolve; }); await previous;
      const hook = beforeTransaction; beforeTransaction = undefined; hook?.();
      const backup = new Map([...data].map(([table, values]) => [table, structuredClone(values)])); inside = true; transactions++;
      try { return await work(db); } catch (error) { data = backup; throw error; } finally { inside = false; release(); }
    },
    select(projection?: any) {
      let table: any, condition: any, limit = Infinity, locking = false; const joins: any[] = []; let orders: any[] = [];
      const query: any = {
        from(value: any) { table = value; return query; }, where(value: any) { condition = value; return query; },
        limit(value: number) { limit = value; return query; },
        innerJoin(value: any, predicate: any) { joins.push({ table: value, predicate }); return query; },
        orderBy(...values: any[]) { orders = values; return query; },
        for(mode: string) { if (mode !== "update") throw new Error("Unrecognized lock"); locking = true; return query; },
        then(resolve: any, reject: any) { return Promise.resolve().then(() => {
          if (!inside) throw new Error("Read escaped transaction");
          beforeRead?.(table);
          let envs = rows(table).map(row => new Map([[table, row]]));
          for (const join of joins) envs = envs.flatMap(env => rows(join.table).map(row => new Map([...env, [join.table, row]])).filter(env => matches(join.predicate, env)));
          envs = envs.filter(env => matches(condition, env));
          for (const order of [...orders].reverse()) {
            const sql = dialect.sqlToQuery(order).sql; const [, tableName, name] = /^`([^`]+)`\.`([^`]+)` asc$/.exec(sql) ?? [];
            if (!name) throw new Error(`Unsupported ordering ${sql}`);
            const sortTable = [table, ...joins.map(join => join.table)].find(table => getTableName(table) === tableName);
            const key = Object.keys(sortTable).find(key => sortTable[key]?.name === name)!;
            envs.sort((a, b) => (a.get(sortTable)?.[key] ?? 0) - (b.get(sortTable)?.[key] ?? 0));
          }
          envs = envs.slice(0, limit);
          reads.push({ table, locking, limit, sql: condition ? dialect.sqlToQuery(condition) : null, joins, ids: envs.map(env => env.get(table)?.id ?? env.get(table)?.userId) });
          return envs.map(env => structuredClone(projection ? Object.fromEntries(Object.entries(projection).map(([key, column]: any) => [key, env.get(column.table)?.[columnKey(column)]])) : env.get(table)));
        }).then(resolve, reject); },
      };
      return query;
    },
    insert(table: any) { return { values: async (value: any) => {
      if (!inside) throw new Error("Write escaped transaction");
      failInsert?.(table, ++insertCount);
      if (Array.isArray(value)) throw new Error("Unexpected batch insert");
      const id = Math.max(0, ...rows(table).map(row => row.id ?? 0)) + 1;
      writes.push({ table, value: structuredClone(value) });
      data.set(table, [...rows(table), structuredClone({ ...value, id })]);
      const header = { insertId: badId === undefined ? id : badId, affectedRows: 1 };
      return tuple ? [header, []] : header;
    } }; },
    update() { throw new Error("Original mutation forbidden"); }, delete() { throw new Error("Original deletion forbidden"); },
  };
  return db;
}
const context = (role = "member", id = 1) => ({ user: { id, role }, req: { headers: {} }, res: {} }) as any;
const duplicate = (input: any = { webinarId: 40 }, role = "member") => webinarDuplicationRouter.createCaller(context(role)).duplicate(input);
const source = () => m.db.rows(webinars)[0];
const member = () => m.db.rows(orgMembers)[0];
const currentUser = () => m.db.rows(users)[0];
const steps = () => m.db.rows(webinarFunnelSteps).filter((step: any) => step.webinarId === 40);
beforeEach(async () => {
  m.db = syntheticDb(); m.getDb.mockReset(); m.getDb.mockResolvedValue(m.db);
  let nonce = 0; m.randomBytes.mockReset(); m.randomBytes.mockImplementation((size: number) => Buffer.alloc(size, ++nonce));
  m.db.seed(users, [{ id: 1, role: "member", email: "synthetic@example.invalid" }, { id: 2, role: "site_owner" }]);
  m.db.seed(userActiveOrg, [{ userId: 1, orgId: 10 }, { userId: 2, orgId: 20 }]);
  m.db.seed(organizations, [{ id: 10, isActive: true, ownerId: 1 }, { id: 20, isActive: true, ownerId: 2 }]);
  m.db.seed(orgMembers, [{ id: 1, userId: 1, orgId: 10, role: "org_admin" }, { id: 2, userId: 1, orgId: 20, role: "member" }, { id: 3, userId: 3, orgId: 10, role: "org_admin" }]);
  m.db.seed(lmsCourses, [{ id: 70, orgId: 10 }, { id: 71, orgId: 20 }]);
  m.db.seed(digitalProducts, [{ id: 80, orgId: 10 }, { id: 81, orgId: 20 }]);
  m.db.seed(webinars, [{ id: 40, orgId: 10, title: "Original", slug: "original", description: "Keep exact description", type: "live", durationMinutes: 90, timezone: "Europe/London", videoSource: "youtube", videoUrl: "https://youtube.com/watch?v=synthetic", videoFileUrl: "https://synthetic.invalid/video", videoFileKey: "school-10/video", meetingId: "old-meeting", meetingUrl: "https://synthetic.invalid/live", scheduledAt: new Date("2026-11-20T00:00:00Z"), isPublished: true, price: "1234.56", currency: "usd", pricingType: "subscription", stripePriceId: "price_synthetic", stripeProductId: "prod_synthetic", stripePaymentLinkUrl: "https://synthetic.invalid/charge", replayDelayMinutes: 5, aiViewersEnabled: true, aiViewersMin: 10, aiViewersMax: 30, aiViewersPeakAt: 5, salesPageBlocksJson: [{ id: "content-block", config: { text: "Keep page" } }], thumbnailUrl: "https://synthetic.invalid/cover", requireRegistration: true, registrationFormFields: [{ name: "company", required: true }], linkedCourseId: 70, postWebinarProductId: 80, postWebinarAction: "product", postWebinarUrl: "https://synthetic.invalid/offer", postWebinarMessage: "Keep message", postWebinarDelaySeconds: 8, purchaseTermsAgreement: "Original terms", purchaseTermsLink1Label: "Privacy", purchaseTermsLink1Url: "https://synthetic.invalid/privacy", purchaseTermsLink2Label: "Terms", purchaseTermsLink2Url: "https://synthetic.invalid/terms", enrollmentClosed: true, createdAt: new Date("2020-01-01Z"), updatedAt: new Date("2020-01-02Z"), providerBindingId: 900, providerAccessToken: "synthetic-secret-not-copied", customerId: 901 }, { id: 41, orgId: 20, title: "Foreign", slug: "foreign", isPublished: true }]);
  m.db.seed(webinarFunnelSteps, [
    { id: 10, webinarId: 40, stepOrder: 0, stepType: "registration", title: "Page", pageBlocksJson: [{ content: { text: "Hello" } }], emailSubject: null, emailBody: null, triggerType: "immediate", triggerDelayMinutes: 0, isActive: true },
    { id: 11, webinarId: 40, stepOrder: 1, stepType: "reminder", title: "Reminder", pageBlocksJson: null, emailSubject: "Reminder subject", emailBody: "Reminder body", triggerType: "immediate", triggerDelayMinutes: 10, isActive: true },
    { id: 12, webinarId: 40, stepOrder: 2, stepType: "offer", title: "Scheduled", pageBlocksJson: [], emailSubject: "Offer", emailBody: "Body", triggerType: "scheduled", triggerDelayMinutes: 20, isActive: true },
    { id: 13, webinarId: 40, stepOrder: 3, stepType: "confirmation", title: "Delayed", pageBlocksJson: [], emailSubject: "Confirm", emailBody: "Body", triggerType: "delay", triggerDelayMinutes: 30, isActive: true },
    { id: 14, webinarId: 40, stepOrder: 4, stepType: "thankyou", title: "Inactive", pageBlocksJson: [], emailSubject: null, emailBody: null, triggerType: "immediate", triggerDelayMinutes: 0, isActive: false },
    { id: 20, webinarId: 41, stepOrder: 0, stepType: "watch", title: "Foreign child", pageBlocksJson: [], triggerType: "immediate", isActive: true },
  ]);
  for (const table of [webinarRegistrations, webinarSessions, cmeActivityForms]) m.db.seed(table, [{ id: 1, webinarId: 40, orgId: 10, email: "no-read@example.invalid" }]);
});

describe("actual webinar duplication procedure and transaction", () => {
  it("mounts the same protected duplication procedure within the retained webinar admin router", async () => {
    expect(webinarAdminRouter._def.record.duplicate).toBe(duplicateWebinarProcedure);
    const result = await webinarAdminRouter.createCaller(context()).duplicate({ webinarId: 40 });
    expect(result).toMatchObject({ id: 42, title: "Original (copy)", isPublished: false });
    expect(m.db.transactions).toBe(1);
    expect(m.db.rows(webinars)[0].isPublished).toBe(true);
  });
  it("the actual webinar admin duplicate mount rejects unsigned callers before storage", async () => {
    await expect(webinarAdminRouter.createCaller({ user: null } as any).duplicate({ webinarId: 40 })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(m.getDb).not.toHaveBeenCalled();
    expect(m.db.writes).toEqual([]);
  });
  it("the actual webinar admin duplicate mount denies a foreign source despite an elevated stale session", async () => {
    await expect(webinarAdminRouter.createCaller(context("site_owner")).duplicate({ webinarId: 41 })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(m.db.writes).toEqual([]);
  });
  it("copies supported content, decimal dollar price and exact-school references into a new typed draft", async () => {
    const before = structuredClone(source()); const beforeSteps = structuredClone(m.db.rows(webinarFunnelSteps));
    const result = await duplicate();
    expect(result).toEqual({ id: 42, title: "Original (copy)", slug: expect.stringMatching(/^original-copy-copy-[a-f0-9]{24}$/), isPublished: false });
    const draft = m.db.rows(webinars).find((row: any) => row.id === result.id);
    expect(draft).toMatchObject({ orgId: 10, description: before.description, price: "1234.56", pricingType: "subscription", linkedCourseId: 70, postWebinarProductId: 80, salesPageBlocksJson: before.salesPageBlocksJson, registrationFormFields: before.registrationFormFields, purchaseTermsAgreement: before.purchaseTermsAgreement, enrollmentClosed: true, aiViewersEnabled: true, videoUrl: before.videoUrl });
    expect(source()).toEqual(before); expect(m.db.rows(webinarFunnelSteps).filter((row: any) => row.webinarId !== result.id)).toEqual(beforeSteps);
    expect(draft.createdAt.getTime()).toBeGreaterThan(before.createdAt.getTime()); expect(draft.updatedAt).toEqual(draft.createdAt);
    expect(m.db.transactions).toBe(1);
  });
  it("preserves every supported reusable scalar/JSON setting and all excluded original child rows byte-for-value", async () => {
    const reusable = ["description", "type", "durationMinutes", "timezone", "replayDelayMinutes", "aiViewersEnabled", "aiViewersMin", "aiViewersMax", "aiViewersPeakAt", "salesPageBlocksJson", "thumbnailUrl", "requireRegistration", "registrationFormFields", "postWebinarAction", "postWebinarUrl", "postWebinarMessage", "postWebinarDelaySeconds", "price", "currency", "pricingType", "purchaseTermsAgreement", "purchaseTermsLink1Label", "purchaseTermsLink1Url", "purchaseTermsLink2Label", "purchaseTermsLink2Url", "enrollmentClosed"];
    const original = structuredClone(source());
    const excluded = [webinarRegistrations, webinarSessions, cmeActivityForms].map(table => ({ table, rows: structuredClone(m.db.rows(table)) }));
    const { id } = await duplicate(); const draft = m.db.rows(webinars).find((row: any) => row.id === id);
    for (const key of reusable) expect(draft[key], key).toEqual(original[key]);
    expect(source()).toEqual(original);
    for (const { table, rows } of excluded) expect(m.db.rows(table)).toEqual(rows);
    expect(m.db.rows(webinars).find((row: any) => row.id === 41)).toEqual({ id: 41, orgId: 20, title: "Foreign", slug: "foreign", isPublished: true });
  });
  it("clears runtime/payment identities and never inherits unknown future provider credentials", async () => {
    const { id } = await duplicate(); const draft = m.db.rows(webinars).find((row: any) => row.id === id);
    for (const key of ["meetingId", "meetingUrl", "scheduledAt", "stripePriceId", "stripeProductId", "stripePaymentLinkUrl"]) expect(draft[key]).toBeNull();
    for (const key of ["providerBindingId", "providerAccessToken", "customerId"]) expect(draft).not.toHaveProperty(key);
    expect(m.db.reads.every((read: any) => ![webinarRegistrations, webinarSessions, cmeActivityForms].includes(read.table))).toBe(true);
    expect(m.db.writes.every((write: any) => [webinars, webinarFunnelSteps].includes(write.table))).toBe(true);
  });
  it("copies exact-parent steps with new IDs, preserving pages/templates but pausing automatic triggers", async () => {
    const { id } = await duplicate(); const copies = m.db.rows(webinarFunnelSteps).filter((row: any) => row.webinarId === id);
    expect(copies).toHaveLength(5); expect(copies.map((row: any) => row.isActive)).toEqual([true, false, false, false, false]);
    copies.forEach((copy: any, index: number) => { expect(copy.id).not.toBe(steps()[index].id); expect(copy).toMatchObject({ title: steps()[index].title, pageBlocksJson: steps()[index].pageBlocksJson, emailSubject: steps()[index].emailSubject, emailBody: steps()[index].emailBody, triggerType: steps()[index].triggerType, triggerDelayMinutes: steps()[index].triggerDelayMinutes }); });
    expect(copies.some((row: any) => row.title === "Foreign child")).toBe(false);
  });
  it("uses current FOR UPDATE reads and exact school/source predicates for parent, children and references", async () => {
    await duplicate();
    for (const table of [users, userActiveOrg, organizations, orgMembers, lmsCourses, digitalProducts, webinarFunnelSteps]) expect(m.db.reads.filter((read: any) => read.table === table).every((read: any) => read.locking)).toBe(true);
    const parent = m.db.reads.find((read: any) => read.table === webinars && read.locking);
    expect(parent.ids).toEqual([40]); expect(parent.sql.params).toEqual([40, 10]); expect(parent.limit).toBe(1);
    const children = m.db.reads.find((read: any) => read.table === webinarFunnelSteps);
    expect(children.sql.params).toEqual([40, 40, 10]); expect(children.joins).toHaveLength(1);
    expect(m.db.reads.find((read: any) => read.table === orgMembers)).toMatchObject({ limit: 2, ids: [1] });
  });
  it("deep-clones content JSON in both parent and funnel insert values", async () => {
    await duplicate(); const parent = m.db.writes.find((write: any) => write.table === webinars).value;
    parent.salesPageBlocksJson[0].config.text = "changed"; parent.registrationFormFields[0].name = "changed";
    const step = m.db.writes.find((write: any) => write.table === webinarFunnelSteps).value; step.pageBlocksJson[0].content.text = "changed";
    expect(source().salesPageBlocksJson[0].config.text).toBe("Keep page"); expect(source().registrationFormFields[0].name).toBe("company"); expect(steps()[0].pageBlocksJson[0].content.text).toBe("Hello");
  });
  it("rolls back parent and all preceding copied children if a later child write fails", async () => {
    const parents = structuredClone(m.db.rows(webinars)); const children = structuredClone(m.db.rows(webinarFunnelSteps));
    m.db.failInsert = (table: any, count: number) => { if (table === webinarFunnelSteps && count === 4) throw new Error("synthetic child failure"); };
    await expect(duplicate()).rejects.toThrow("synthetic child failure");
    expect(m.db.rows(webinars)).toEqual(parents); expect(m.db.rows(webinarFunnelSteps)).toEqual(children);
  });
  it("rolls back on parent insertion failure", async () => {
    m.db.failInsert = () => { throw new Error("synthetic parent failure"); };
    await expect(duplicate()).rejects.toThrow("synthetic parent failure"); expect(m.db.rows(webinars)).toHaveLength(2); expect(m.db.rows(webinarFunnelSteps)).toHaveLength(6);
  });
  it("supports a direct MySQL header in addition to its standard insert tuple", async () => {
    m.db.tuple = false; expect(await duplicate()).toMatchObject({ id: 42, isPublished: false });
  });
  for (const id of [0, -1, NaN, "bad", 40, Number.MAX_SAFE_INTEGER + 1]) it(`rejects unusable insert identity ${String(id)} with full rollback`, async () => {
    m.db.badId = id; await expect(duplicate()).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" }); expect(m.db.rows(webinars)).toHaveLength(2); expect(m.db.rows(webinarFunnelSteps)).toHaveLength(6);
  });
  it("copies a webinar without funnel rows", async () => {
    m.db.seed(webinarFunnelSteps, []); expect(await duplicate()).toMatchObject({ id: 42 }); expect(m.db.writes).toHaveLength(1);
  });
  for (const videoSource of ["upload", "youtube", "vimeo", "embed"]) it(`retains same-school ${videoSource} reusable video content`, async () => {
    source().videoSource = videoSource; const { id } = await duplicate(); expect(m.db.rows(webinars).find((row: any) => row.id === id)).toMatchObject({ videoSource, videoUrl: source().videoUrl, videoFileKey: source().videoFileKey });
  });
  for (const videoSource of ["zoom", "teams", null]) it(`retains ${videoSource} selection without copying live provider video bindings`, async () => {
    source().videoSource = videoSource; const { id } = await duplicate(); expect(m.db.rows(webinars).find((row: any) => row.id === id)).toMatchObject({ videoSource, videoUrl: null, videoFileUrl: null, videoFileKey: null });
  });
  it("clears stale or foreign course/product references rather than copying cross-school identities", async () => {
    source().linkedCourseId = 71; source().postWebinarProductId = 81;
    const { id } = await duplicate(); expect(m.db.rows(webinars).find((row: any) => row.id === id)).toMatchObject({ linkedCourseId: null, postWebinarProductId: null });
  });
  it("retains exact-school course offer references as supported by existing editors", async () => {
    source().postWebinarProductId = 70; const { id } = await duplicate(); expect(m.db.rows(webinars).find((row: any) => row.id === id).postWebinarProductId).toBe(70);
  });
  it("rechecks reference ownership after entering the transaction", async () => {
    m.db.beforeTransaction = () => { m.db.rows(lmsCourses)[0].orgId = 20; m.db.rows(digitalProducts)[0].orgId = 20; };
    const { id } = await duplicate(); expect(m.db.rows(webinars).find((row: any) => row.id === id)).toMatchObject({ linkedCourseId: null, postWebinarProductId: null });
  });
});

describe("persisted exact-school authority, never session claims", () => {
  for (const role of ["org_super_admin", "org_admin", "sub_admin"]) it(`allows current exact-school ${role} even when session is ordinary member`, async () => {
    member().role = role; expect(await duplicate()).toMatchObject({ id: 42 });
  });
  for (const role of ["site_owner", "site_admin", "admin"]) it(`retains selected-school persisted global ${role} with no membership`, async () => {
    currentUser().role = role; m.db.seed(orgMembers, []); expect(await duplicate()).toMatchObject({ id: 42 });
  });
  it("allows a platform administrator's exact selected foreign-to-membership school", async () => {
    expect(await webinarDuplicationRouter.createCaller(context("member", 2)).duplicate({ webinarId: 41 })).toMatchObject({ id: 42, title: "Foreign (copy)" });
  });
  for (const role of ["member", "user", "instructor"]) it(`denies ordinary school ${role} even with elevated session claim and school ownership`, async () => {
    member().role = role; member().memberSubRole = "instructor";
    await expect(duplicate({ webinarId: 40 }, "site_owner")).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(m.db.writes).toEqual([]);
  });
  it("denies foreign source before any insert", async () => {
    await expect(duplicate({ webinarId: 41 })).rejects.toMatchObject({ code: "NOT_FOUND" }); expect(m.db.writes).toEqual([]);
  });
  it("denies missing source before any insert", async () => {
    await expect(duplicate({ webinarId: 999 })).rejects.toMatchObject({ code: "NOT_FOUND" }); expect(m.db.writes).toEqual([]);
  });
  for (const change of ["selection removed", "inactive school", "school removed", "membership removed", "membership demoted", "platform role revoked", "selection changed"]) it(`denies ${change} committed before transaction current reads`, async () => {
    if (change === "platform role revoked") { currentUser().role = "site_owner"; member().role = "member"; }
    m.db.beforeTransaction = () => {
      if (change === "selection removed") m.db.seed(userActiveOrg, []);
      if (change === "inactive school") m.db.rows(organizations)[0].isActive = false;
      if (change === "school removed") m.db.seed(organizations, []);
      if (change === "membership removed") m.db.seed(orgMembers, []);
      if (change === "membership demoted") member().role = "member";
      if (change === "platform role revoked") currentUser().role = "member";
      if (change === "selection changed") m.db.rows(userActiveOrg)[0].orgId = 20;
    };
    await expect(duplicate({ webinarId: 40 }, "site_owner")).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(m.db.writes).toEqual([]);
  });
  it("denies duplicate ambiguous exact-school memberships", async () => {
    m.db.rows(orgMembers).push({ id: 9, orgId: 10, userId: 1, role: "org_admin" });
    await expect(duplicate()).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(m.db.writes).toEqual([]);
  });
  it("denies a stale deleted authenticated user before writes", async () => {
    m.db.seed(users, []); await expect(duplicate()).rejects.toMatchObject({ code: "UNAUTHORIZED" }); expect(m.db.writes).toEqual([]);
  });
  it("denies unsigned callers using actual protectedProcedure middleware", async () => {
    await expect(webinarDuplicationRouter.createCaller({ user: null } as any).duplicate({ webinarId: 40 })).rejects.toMatchObject({ code: "UNAUTHORIZED" }); expect(m.getDb).not.toHaveBeenCalled();
  });
  it("fails closed when existing database service is unavailable", async () => {
    m.getDb.mockResolvedValue(null); await expect(duplicate()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(m.db.writes).toEqual([]);
  });
});

describe("strict input, title bounds, unique new slugs and UI preservation", () => {
  for (const input of [{ webinarId: 0 }, { webinarId: -1 }, { webinarId: 1.5 }, { webinarId: "40" }, { webinarId: 40, orgId: 20 }, { webinarId: 40, targetOrgId: 20 }, { webinarId: 40, rows: [] }, { webinarId: 40, title: "   " }, { webinarId: 40, title: "x".repeat(256) }, { webinarId: 40, isPublished: true }]) it(`rejects strict invalid input ${JSON.stringify(input).slice(0, 90)} before transaction`, async () => {
    await expect(duplicate(input)).rejects.toMatchObject({ code: "BAD_REQUEST" }); expect(m.db.transactions).toBe(0); expect(m.db.writes).toEqual([]);
  });
  it("validates strict input at the helper boundary too", async () => {
    expect(course360WebinarDuplicateInput.safeParse({ webinarId: 40, rows: [{}] }).success).toBe(false);
    await expect(duplicateCourse360Webinar(m.db, 1, { webinarId: 40, orgId: 20 } as any)).rejects.toThrow(); expect(m.db.transactions).toBe(0);
  });
  it("trims explicit titles and allows exactly 255 characters", async () => {
    expect(await duplicate({ webinarId: 40, title: ` ${"a".repeat(255)} ` })).toMatchObject({ title: "a".repeat(255) });
  });
  it("keeps default copy suffix and generated slug within 255 characters for long source titles", async () => {
    source().title = "x".repeat(255); const result = await duplicate(); expect(result.title).toHaveLength(255); expect(result.title.endsWith(" (copy)")).toBe(true); expect(result.slug.length).toBeLessThanOrEqual(255);
  });
  it("uses a safe nonempty slug for Unicode-only titles", async () => {
    const result = await duplicate({ webinarId: 40, title: "超声教育" }); expect(result.slug).toMatch(/^webinar-copy-[a-f0-9]{24}$/);
  });
  it("checks generated slug collisions and retries without modifying any existing webinar", async () => {
    const collision = `original-copy-copy-${Buffer.alloc(12, 1).toString("hex")}`; m.db.rows(webinars).push({ id: 43, orgId: 10, slug: collision, title: "Existing" });
    const result = await duplicate(); expect(result.slug).not.toBe(collision); expect(m.randomBytes).toHaveBeenCalledTimes(2); expect(m.db.rows(webinars).find((row: any) => row.id === 43).slug).toBe(collision);
  });
  it("fails closed after eight collisions with no writes", async () => {
    m.randomBytes.mockImplementation((size: number) => Buffer.alloc(size, 1)); m.db.rows(webinars).push({ id: 43, orgId: 10, slug: `original-copy-copy-${Buffer.alloc(12, 1).toString("hex")}` });
    await expect(duplicate()).rejects.toMatchObject({ code: "CONFLICT" }); expect(m.randomBytes).toHaveBeenCalledTimes(8); expect(m.db.writes).toEqual([]);
  });
  it("two serialized copies generate separate IDs/slugs and preserve all original child rows", async () => {
    const before = structuredClone(steps()); const results = await Promise.all([duplicate(), duplicate()]); expect(new Set(results.map(row => row.id)).size).toBe(2); expect(new Set(results.map(row => row.slug)).size).toBe(2); expect(steps()).toEqual(before);
  });
  it("retains both primary desktop/mobile Duplicate actions and separate old destructive dialogs", () => {
    const page = readFileSync(new URL("../client/src/pages/admin/WebinarsPage.tsx", import.meta.url), "utf8");
    expect(page.match(/duplication\.requestDuplicate\(w\)/g)).toHaveLength(2); expect(page).toContain("{duplication.dialog}"); expect(page).toContain("Delete Webinar?"); expect(page).toContain("Create New Webinar"); expect(page).toContain("?orgId=${schoolHint}");
    const alternate = readFileSync(new URL("../client/src/pages/admin/WebinarsAdmin.tsx", import.meta.url), "utf8");
    expect(alternate.match(/duplication\.requestDuplicate\(w\)/g)).toHaveLength(2); expect(alternate).toContain('confirm("Delete this webinar?")'); expect(alternate).toContain("onEdit(draft.id)");
  });
  it("shared UI sends only strict ID/title and includes pending prevention, cache invalidation and reset disclosures", () => {
    const ui = readFileSync(new URL("../client/src/components/admin/Course360WebinarDuplicateDialog.tsx", import.meta.url), "utf8");
    expect(ui).toContain("mutation.mutate({ webinarId: source.id, title: title.trim() })"); expect(ui).toContain("pending.current = true"); expect(ui).toContain("utils.lms.webinars.list.invalidate()"); expect(ui).toContain("utils.webinarAdmin.list.invalidate()"); expect(ui).toContain("No attendees, registrations, payments, sessions or CME approvals are copied"); expect(ui).toContain("schoolChanged"); expect(ui).toContain("toast.error(error.message)");
  });
});
