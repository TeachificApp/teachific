import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getTableColumns, getTableName } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import {
  lmsCourses, lmsSections, lmsLessons, lmsQuizzes, lmsQuizQuestions,
  organizations, orgMembers, orgSubscriptions, users, userActiveOrg, quizzes,
} from "../drizzle/schema";

// No production database, source extractor, provider, storage or email module executes.
const mocks = vi.hoisted(() => ({
  db: null as any,
  provider: vi.fn(),
  admin: vi.fn(),
  forbidden: vi.fn(() => { throw new Error("Unexpected external IO"); }),
}));
vi.mock("./db", () => ({
  getDb: async () => mocks.db,
  requireOrgAdmin: (...args: any[]) => mocks.admin(...args),
  getOrCreateAccessToken: mocks.forbidden,
  getOrgIdForUser: mocks.forbidden,
  getOrgIdForUserWithFallback: mocks.forbidden,
  getPrimaryOrgId: mocks.forbidden,
}));
vi.mock("./routers/lmsHelpers", () => ({
  generateSlug: mocks.forbidden, uniqueSlug: mocks.forbidden,
  recalcProgress: mocks.forbidden, issueCertificateIfEnabled: mocks.forbidden,
}));
vi.mock("./_core/llm", () => ({ invokeLLM: mocks.provider }));
vi.mock("./_core/imageGeneration", () => ({ generateImage: mocks.forbidden }));
vi.mock("./storage", () => ({ storagePut: mocks.forbidden, storagePresignedPut: mocks.forbidden }));
vi.mock("./lib/certificateGenerator", () => ({ generateCertificatePdf: mocks.forbidden }));
vi.mock("./lib/certificateEmail", () => ({ sendCertificateEmail: mocks.forbidden }));
vi.mock("./lib/enrollmentEmail", () => ({ sendEnrollmentEmail: mocks.forbidden }));
vi.mock("./lib/emailListHelper", () => ({ addToAllContacts: mocks.forbidden }));
vi.mock("./_core/email", () => ({ sendEmail: mocks.forbidden, buildFreePreviewConfirmationEmail: mocks.forbidden }));
vi.mock("./lib/stripeClient", () => ({ getStripeClient: mocks.forbidden }));
vi.mock("./lib/course360AiCourseSource", () => ({ buildCourseSourceContext: mocks.forbidden }));
vi.mock("./lib/course360AiCourseSourceMessage", () => ({ buildCourse360SourceMessage: mocks.forbidden }));
vi.mock("./lib/course360AiSourceProvider", () => ({ invokeCourse360SourceLLM: mocks.forbidden }));
import { lmsCourseBuilderRouter } from "./routers/lmsCourseBuilderRouter";

const dialect = new MySqlDialect();
const tables = [lmsCourses, lmsSections, lmsLessons, lmsQuizzes, lmsQuizQuestions, organizations, orgMembers, orgSubscriptions, users, userActiveOrg, quizzes];
const tableName = (table: any) => getTableName(table);
const tableByName = new Map(tables.map(table => [tableName(table), table]));
const keyOf = (column: any) => Object.entries(getTableColumns(column.table)).find(([, value]) => value === column)?.[0] || column.name;
const columnValue = (column: any, context: any) => context[tableName(column.table)]?.[keyOf(column)];
function namedValue(table: string, sqlColumn: string, context: any) {
  const source = tableByName.get(table);
  if (!source) throw new Error(`Unknown fixture table: ${table}`);
  const column = Object.values(getTableColumns(source)).find((value: any) => value.name === sqlColumn);
  if (!column) throw new Error(`Unknown fixture column: ${table}.${sqlColumn}`);
  return columnValue(column, context);
}

/** Evaluate actual Drizzle AND/equality/IS NULL predicates, including joins.
 * Returning canned rows regardless of WHERE would hide tenant/actor defects. */
function matches(condition: any, context: any) {
  if (!condition) throw new Error("Unscoped query rejected by fixture");
  const { sql, params } = dialect.sqlToQuery(condition);
  if (/\bor\b|\bin\s*\(/i.test(sql)) throw new Error(`Unsupported fixture predicate: ${sql}`);
  const terms = [...sql.matchAll(/`([^`]+)`\.`([^`]+)`\s*(is null|=)\s*(\?|`[^`]+`\.`[^`]+`)?/gi)];
  if (!terms.length) throw new Error(`Unsupported fixture predicate: ${sql}`);
  let paramAt = 0;
  const results = terms.map(([, table, column, operator, rhs]) => {
    const left = namedValue(table, column, context);
    if (operator.toLowerCase() === "is null") return left == null;
    if (rhs === "?") return left === params[paramAt++];
    const other = /`([^`]+)`\.`([^`]+)`/.exec(rhs || "");
    if (!other) throw new Error(`Unsupported equality: ${sql}`);
    return left === namedValue(other[1], other[2], context);
  });
  if (paramAt !== params.length) throw new Error(`Unconsumed fixture parameters: ${sql}`);
  return results.every(Boolean);
}

type QueryRecord = { table: string; sql: string; params: unknown[]; projection: any; locked: boolean; inTransaction: boolean };
type Write = { kind: string; table: string; values: any; inTransaction: boolean };
class MemoryDb {
  data = new Map<string, any[]>();
  queries: QueryRecord[] = [];
  writes: Write[] = [];
  attempts: Write[] = [];
  transactions = 0;
  rollbacks = 0;
  inTransaction = false;
  failAfterInsert: any = null;
  beforeTransaction: (() => void) | null = null;
  set(table: any, rows: any[]) { this.data.set(tableName(table), structuredClone(rows)); return this; }
  rows(table: any) { return this.data.get(tableName(table)) || []; }
  select(projection?: any) {
    let table: any, condition: any, limit: number | undefined, locked = false;
    const joins: { table: any; condition: any }[] = [];
    const query: any = {
      from: (value: any) => { table = value; return query; },
      where: (value: any) => { condition = value; return query; },
      innerJoin: (value: any, on: any) => { joins.push({ table: value, condition: on }); return query; },
      orderBy: () => query,
      limit: (value: number) => { limit = value; return query; },
      for: (strength: string) => { if (strength !== "update") throw new Error("Unexpected lock"); locked = true; return query; },
      then: (resolve: any, reject: any) => Promise.resolve().then(() => {
        if (!condition) throw new Error(`Unscoped select on ${tableName(table)}`);
        const compiled = dialect.sqlToQuery(condition);
        this.queries.push({ table: tableName(table), ...compiled, projection, locked, inTransaction: this.inTransaction });
        let contexts = this.rows(table).map(row => ({ [tableName(table)]: row }));
        for (const join of joins) contexts = contexts.flatMap(context => this.rows(join.table)
          .map(row => ({ ...context, [tableName(join.table)]: row })).filter(next => matches(join.condition, next)));
        contexts = contexts.filter(context => matches(condition, context));
        if (projection && Object.keys(projection).length === 1 && "maxPos" in projection) {
          const aggregate = dialect.sqlToQuery(projection.maxPos);
          const match = /max\(`([^`]+)`\.`([^`]+)`\)/i.exec(aggregate.sql);
          if (!match) throw new Error(`Unsupported aggregate: ${aggregate.sql}`);
          const values = contexts.map(context => namedValue(match[1], match[2], context)).filter(value => value != null);
          return [{ maxPos: values.length ? Math.max(...values) : null }];
        }
        if (limit !== undefined) contexts = contexts.slice(0, limit);
        return structuredClone(contexts.map(context => projection
          ? Object.fromEntries(Object.entries(projection).map(([key, column]) => [key, columnValue(column, context)]))
          : context[tableName(table)]));
      }).then(resolve, reject),
    };
    return query;
  }
  insert(table: any) {
    let values: any, execution: Promise<any> | undefined;
    // A thenable insert executes once, even when the caller uses $returningId.
    const execute = () => execution ??= Promise.resolve().then(() => {
      const list = Array.isArray(values) ? values : [values];
      return list.map(value => {
        const record = { kind: "insert", table: tableName(table), values: structuredClone(value), inTransaction: this.inTransaction };
        this.attempts.push(record);
        const id = Math.max(0, ...this.rows(table).map(row => row.id || 0)) + 1;
        const defaults = table === lmsLessons ? { lessonStatus: getTableColumns(lmsLessons).lessonStatus.default } : {};
        this.data.set(tableName(table), [...this.rows(table), { ...defaults, ...structuredClone(value), id }]);
        this.writes.push(record);
        if (this.failAfterInsert === table) throw new Error(`Mock insertion failed after staging ${tableName(table)}`);
        return { id };
      });
    });
    const query: any = {
      values: (value: any) => { values = value; return query; },
      $returningId: execute,
      then: (resolve: any, reject: any) => execute().then(resolve, reject),
    };
    return query;
  }
  update() { throw new Error("Unexpected update: create/generate must not modify existing rows"); }
  delete() { throw new Error("Unexpected delete: create/generate must not remove existing rows"); }
  async transaction(callback: any) {
    if (this.inTransaction) throw new Error("Unexpected nested transaction");
    this.transactions++;
    this.beforeTransaction?.();
    const tx = new MemoryDb();
    tx.data = structuredClone(this.data);
    tx.inTransaction = true;
    tx.queries = this.queries;
    tx.attempts = this.attempts;
    tx.failAfterInsert = this.failAfterInsert;
    try {
      const result = await callback(tx);
      this.data = tx.data;
      this.writes.push(...tx.writes);
      return result;
    } catch (error) {
      this.rollbacks++;
      throw error;
    }
  }
}

const target = { orgId: 17, courseId: 10, sectionId: 30 };
const html = (words: number) => `<p>${Array.from({ length: words }, (_, i) => `word${i}`).join(" ")}</p>`;
const fullHtml = html(1500);
const reviewedHtml = '<h2>Author reviewed title</h2><p>Edited &amp; approved <strong>learner content</strong>.</p>';
const providerResponse = (content: any) => ({ choices: [{ message: { content }, finish_reason: "stop" }] });
const caller = (role = "org_admin", id = 8) => lmsCourseBuilderRouter.createCaller({ user: { id, role }, req: {}, res: {} } as any);
const generate = (newLessonTarget: any = target, extra: any = {}, role?: string) => caller(role).generateLessonContent({ prompt: "Explain the reviewed lesson topic", contentType: "lesson", newLessonTarget, ...extra });
const create = (extra: any = {}, role?: string) => caller(role).createLesson({ courseId: 10, sectionId: 30, title: "Reviewed new lesson", aiDraft: { orgId: 17, html: reviewedHtml }, ...extra });
let db: MemoryDb;
function expectReadOnly() {
  expect(db.writes).toEqual([]);
  expect(db.attempts).toEqual([]);
  expect(db.transactions).toBe(0);
}
function expectNoInsert() { expect(db.writes).toEqual([]); expect(db.attempts).toEqual([]); }
function setMember(role: string) { db.rows(orgMembers)[0].role = role; }
function setPlan(plan: string) { db.rows(orgSubscriptions)[0].plan = plan; }

beforeEach(() => {
  vi.resetAllMocks();
  db = new MemoryDb()
    .set(users, [{ id: 8, role: "user", updatedAt: "2026-01-01" }, { id: 99, role: "site_admin", updatedAt: "2026-01-01" }])
    .set(userActiveOrg, [{ userId: 8, orgId: 17, updatedAt: "2026-01-01" }, { userId: 99, orgId: 29, updatedAt: "2026-01-01" }])
    .set(organizations, [{ id: 17, isActive: true }, { id: 29, isActive: true }])
    .set(orgMembers, [{ id: 80, userId: 8, orgId: 17, role: "org_admin" }, { id: 81, userId: 99, orgId: 29, role: "org_admin" }])
    .set(orgSubscriptions, [
      { id: 70, orgId: 17, plan: "pro", status: "active", assignedByUserId: 99, currentPeriodEnd: null },
      { id: 71, orgId: 29, plan: "enterprise", status: "active", assignedByUserId: 99, currentPeriodEnd: null },
    ])
    .set(lmsCourses, [
      { id: 10, orgId: 17, title: "Saved course title", description: "<p>Saved <strong>course description</strong></p>", type: "course" },
      { id: 11, orgId: 17, title: "Second same-school course", description: "Other course context", type: "cohort" },
      { id: 20, orgId: 29, title: "FOREIGN COURSE SECRET", description: "FOREIGN DESCRIPTION SECRET", type: "quiz" },
    ])
    .set(lmsSections, [{ id: 30, courseId: 10, title: "Destination section" }, { id: 31, courseId: 11, title: "Wrong same-school section" }, { id: 40, courseId: 20, title: "Foreign section" }])
    .set(lmsLessons, [
      { id: 50, orgId: 17, courseId: 10, sectionId: null, title: "Existing root", position: 7, content: "Keep root", contentBlocks: "[]", lessonStatus: "published" },
      { id: 51, orgId: 17, courseId: 10, sectionId: 30, title: "Existing section", position: 3, content: "Keep section", contentBlocks: "[]", lessonStatus: "published" },
      { id: 52, orgId: 17, courseId: 11, sectionId: null, title: "Other course root", position: 900, contentBlocks: "[]", lessonStatus: "published" },
      { id: 60, orgId: 29, courseId: 20, sectionId: 40, title: "Foreign lesson", position: 999, content: "SECRET", contentBlocks: "[]", lessonStatus: "published" },
    ])
    .set(lmsQuizzes, []).set(lmsQuizQuestions, [])
    .set(quizzes, [{ id: 90, orgId: 17, isPublished: true, config: "{}" }]);
  mocks.db = db;
  mocks.admin.mockImplementation(async (userId: number, role: string, orgId: number) => {
    if (["site_owner", "site_admin"].includes(role)) return orgId;
    const members = db.rows(orgMembers).filter(row => row.userId === userId && row.orgId === orgId);
    if (members.length !== 1 || !["org_admin", "org_super_admin"].includes(members[0].role)) throw new Error("Exact school administrator membership required");
    return orgId;
  });
  mocks.provider.mockResolvedValue(providerResponse(fullHtml));
  mocks.forbidden.mockImplementation(() => { throw new Error("Unexpected external IO"); });
  vi.stubGlobal("fetch", mocks.forbidden);
});
afterEach(() => { expect(mocks.forbidden).not.toHaveBeenCalled(); vi.unstubAllGlobals(); });

describe("AI new lesson generation: actual router, no persistence", () => {
  it.each(["course", "quiz", "cohort"])("returns complete scoped HTML for %s product without any writes or transaction", async type => {
    db.rows(lmsCourses)[0].type = type;
    const prior = structuredClone(db.data);
    const result = await generate();
    expect(result).toEqual({ success: true, content: fullHtml, wordCount: 1500, minimumWordCount: 1500 });
    expect(mocks.provider).toHaveBeenCalledTimes(1);
    expect(db.data).toEqual(prior);
    expectReadOnly();
    expect(db.queries.filter(query => query.table === "users")).toHaveLength(2);
    expect(db.queries.filter(query => query.table === "org_subscriptions").every(query => query.params.includes(17))).toBe(true);
    expect(db.queries.filter(query => query.table === "org_members").every(query => query.params.includes(8) && query.params.includes(17))).toBe(true);
  });
  it("uses server-saved course title/description as bounded reference context, not foreign context", async () => {
    await generate();
    const messages = mocks.provider.mock.calls[0][0].messages;
    expect(messages[0]).toMatchObject({ role: "system" });
    expect(messages[1]).toMatchObject({ role: "user", content: expect.stringContaining("Course context (reference only)") });
    expect(messages[1].content).toContain("Title: Saved course title");
    expect(messages[1].content).toContain("Saved  course description");
    expect(messages[1].content).not.toContain("<strong>");
    expect(JSON.stringify(messages)).not.toContain("FOREIGN");
    expect(messages.at(-1).content).toContain("at least 1500 words");
    expect(messages.at(-1).content).toContain("Explain the reviewed lesson topic");
    expectReadOnly();
  });
  it("accepts a top-level course destination without a section", async () => {
    await generate({ orgId: 17, courseId: 10 });
    expect(db.queries.some(query => query.table === "lms_sections")).toBe(false);
    expectReadOnly();
  });
  it("retains one expansion, cleans code fences, and returns the entire expanded body", async () => {
    mocks.provider.mockResolvedValueOnce(providerResponse("<p>Short initial draft</p>"))
      .mockResolvedValueOnce(providerResponse(`\`\`\`html\n${fullHtml}\n\`\`\``));
    const result = await generate();
    expect(result.content).toBe(fullHtml);
    expect(result.wordCount).toBe(1500);
    expect(result.minimumWordCount).toBe(1500);
    expect(mocks.provider).toHaveBeenCalledTimes(2);
    const expansion = mocks.provider.mock.calls[1][0].messages.at(-1).content;
    expect(expansion).toContain("at least 1500 words");
    expect(expansion).toContain("Short initial draft");
    expectReadOnly();
  });
  it("rejects a still-short expansion, never performs a third provider call or writes", async () => {
    mocks.provider.mockResolvedValue(providerResponse(html(1499)));
    await expect(generate()).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR", message: expect.stringContaining("1,500-word") });
    expect(mocks.provider).toHaveBeenCalledTimes(2);
    expectReadOnly();
  });
  it("does not count HTML tags/entities toward the 1500 word requirement", async () => {
    mocks.provider.mockResolvedValueOnce(providerResponse(`<section>${"<p>&nbsp;</p>".repeat(1600)}${html(1499)}</section>`))
      .mockResolvedValueOnce(providerResponse(fullHtml));
    expect((await generate()).wordCount).toBe(1500);
    expect(mocks.provider).toHaveBeenCalledTimes(2);
    expectReadOnly();
  });
  it("fails closed on non-string or missing provider content", async () => {
    mocks.provider.mockResolvedValueOnce(providerResponse([{ text: "not HTML" }])).mockResolvedValueOnce({ choices: [] });
    await expect(generate()).rejects.toThrow("1,500-word");
    expect(mocks.provider).toHaveBeenCalledTimes(2);
    expectReadOnly();
  });
  it("wraps provider errors without creating or modifying a lesson", async () => {
    mocks.provider.mockRejectedValue(new Error("Mock provider unavailable"));
    await expect(generate()).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR", message: "AI generation failed: Mock provider unavailable" });
    expect(mocks.provider).toHaveBeenCalledTimes(1);
    expectReadOnly();
  });
  it("preserves shorter legacy content modes without forced expansion", async () => {
    mocks.provider.mockResolvedValue(providerResponse("<p>Concise summary</p>"));
    expect(await generate(target, { contentType: "summary" })).toEqual({ success: true, content: "<p>Concise summary</p>", wordCount: 2, minimumWordCount: null });
    expect(mocks.provider).toHaveBeenCalledTimes(1);
    expectReadOnly();
  });
  it("keeps existing content-block generation optional and separate from the new target guard", async () => {
    db.set(users, []).set(orgSubscriptions, []);
    const result = await caller().generateLessonContent({ prompt: "Improve this existing lesson", existingContent: "<p>Original</p>" });
    expect(result.content).toBe(fullHtml);
    expect(mocks.provider.mock.calls[0][0].messages).toHaveLength(2);
    expect(mocks.provider.mock.calls[0][0].messages[1].content).toContain("Original");
    expect(db.queries.some(query => ["users", "org_subscriptions"].includes(query.table))).toBe(false);
    expectReadOnly();
  });
});

describe("New target input and exact persisted authorization", () => {
  it.each([
    { orgId: 0, courseId: 10 }, { orgId: 17, courseId: -1 }, { orgId: 17, courseId: 10, sectionId: 0 },
    { orgId: 17.5, courseId: 10 }, { orgId: 17, courseId: 10, sectionId: null },
    { orgId: 17, courseId: Number.MAX_SAFE_INTEGER + 1 }, { orgId: "17", courseId: 10 },
    { orgId: 17, courseId: 10, spoofed: true },
  ])("rejects malformed scoped target before provider/write: %j", async bad => {
    await expect(generate(bad)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(mocks.provider).not.toHaveBeenCalled(); expectReadOnly();
  });
  const invalidScopes: [string, () => void, any?][] = [
    ["no active selection", () => { db.set(userActiveOrg, []); }],
    ["inactive exact school", () => { db.rows(organizations)[0].isActive = false; }],
    ["target school differs from selected school", () => {}, { ...target, orgId: 29 }],
    ["another-school course", () => {}, { ...target, courseId: 20, sectionId: 40 }],
    ["same-school section in a different course", () => {}, { ...target, sectionId: 31 }],
    ["foreign section", () => {}, { ...target, sectionId: 40 }],
    ["missing course", () => {}, { ...target, courseId: 999 }],
    ["missing section", () => {}, { ...target, sectionId: 999 }],
    ["missing persisted actor", () => { db.set(users, []); }],
    ["membership for a different actor only", () => { db.rows(orgMembers)[0].userId = 99; }],
    ["membership for a different school only", () => { db.rows(orgMembers)[0].orgId = 29; }],
    ["ambiguous duplicate membership", () => { db.rows(orgMembers).push({ ...db.rows(orgMembers)[0], id: 82 }); }],
  ];
  it.each(invalidScopes)("rejects %s before provider and before writes", async (_label, change, selectedTarget) => {
    change();
    await expect(generate(selectedTarget || target, {}, "site_admin")).rejects.toThrow();
    expect(mocks.provider).not.toHaveBeenCalled(); expectReadOnly();
  });
  it.each(["member", "user", "sub_admin", "org_admin_extra", "admin"])("rejects non-exact persisted membership %s despite stale support session", async role => {
    setMember(role);
    await expect(generate(target, {}, "site_admin")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.provider).not.toHaveBeenCalled(); expectReadOnly();
  });
  it.each(["org_admin", "org_super_admin"])("accepts exact %s school membership despite stale ordinary session role", async role => {
    setMember(role);
    await expect(generate(target, {}, "user")).resolves.toMatchObject({ success: true });
    expect(mocks.admin).toHaveBeenCalledWith(8, "user", 17);
    expectReadOnly();
  });
  it.each(["site_admin", "site_owner"])("honors current persisted %s support override but still enforces target school/course", async role => {
    db.rows(users)[0].role = role;
    db.set(orgMembers, []).set(orgSubscriptions, []);
    await expect(generate(target, {}, role)).resolves.toMatchObject({ success: true });
    mocks.provider.mockClear();
    await expect(generate({ ...target, courseId: 20, sectionId: 40 }, {}, role)).rejects.toThrow();
    expect(mocks.provider).not.toHaveBeenCalled(); expectReadOnly();
  });
  it("does not borrow another persisted user's support role", async () => {
    db.set(orgMembers, []);
    await expect(generate(target, {}, "site_owner")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.provider).not.toHaveBeenCalled(); expectReadOnly();
  });
  it("rejects an unauthenticated caller before database/provider access", async () => {
    const guest = lmsCourseBuilderRouter.createCaller({ user: null, req: {}, res: {} } as any);
    await expect(guest.generateLessonContent({ prompt: "Lesson topic", newLessonTarget: target })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(db.queries).toEqual([]); expect(mocks.provider).not.toHaveBeenCalled(); expectReadOnly();
  });
  it.each(["starter", "builder", "pro", "enterprise"])("allows genuinely active paid %s plan", async plan => {
    setPlan(plan);
    await expect(generate()).resolves.toMatchObject({ success: true }); expectReadOnly();
  });
  it("allows an unexpired Starter trial", async () => {
    db.set(orgSubscriptions, [{ orgId: 17, plan: "starter", status: "trialing", trialEndsAt: "2099-01-01", currentPeriodEnd: "2099-01-01" }]);
    await expect(generate()).resolves.toMatchObject({ success: true }); expectReadOnly();
  });
  const invalidPlans: [string, () => void][] = [
    ["free", () => setPlan("free")], ["unknown tier", () => setPlan("premium")],
    ["missing exact-school subscription", () => db.set(orgSubscriptions, db.rows(orgSubscriptions).filter(row => row.orgId !== 17))],
    ["canceled", () => { db.rows(orgSubscriptions)[0].status = "canceled"; }],
    ["past_due", () => { db.rows(orgSubscriptions)[0].status = "past_due"; }],
    ["unpaid", () => { db.rows(orgSubscriptions)[0].status = "unpaid"; }],
    ["raw Stripe cancellation", () => { db.rows(orgSubscriptions)[0].rawStripeStatus = "canceled"; }],
    ["paid label without provenance", () => { db.rows(orgSubscriptions)[0].assignedByUserId = null; }],
    ["expired assigned grant", () => { db.rows(orgSubscriptions)[0].currentPeriodEnd = "2000-01-01"; }],
    ["expired Stripe period", () => { Object.assign(db.rows(orgSubscriptions)[0], { stripeSubscriptionId: "sub_fixture", currentPeriodEnd: "2000-01-01" }); }],
    ["Stripe subscription with missing period", () => { db.rows(orgSubscriptions)[0].stripeSubscriptionId = "sub_fixture"; }],
    ["expired trial", () => { Object.assign(db.rows(orgSubscriptions)[0], { status: "trialing", trialEndsAt: "2000-01-01" }); }],
  ];
  it.each(invalidPlans)("rejects %s even if session falsely claims site_admin", async (_label, change) => {
    change();
    await expect(generate(target, {}, "site_admin")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(mocks.provider).not.toHaveBeenCalled(); expectReadOnly();
  });
});

describe("Fresh post-provider scope and revision checks", () => {
  const mutations: [string, () => void][] = [
    ["active school switched", () => { db.rows(userActiveOrg)[0].orgId = 29; }],
    ["selection removed", () => { db.set(userActiveOrg, []); }],
    ["selection switched away and back", () => { db.rows(userActiveOrg)[0].updatedAt = "2026-02-01"; }],
    ["membership removed", () => { db.set(orgMembers, []); }],
    ["membership downgraded", () => setMember("member")],
    ["membership changed to another valid admin role", () => setMember("org_super_admin")],
    ["plan revoked", () => setPlan("free")],
    ["subscription canceled", () => { db.rows(orgSubscriptions)[0].status = "canceled"; }],
    ["subscription removed", () => { db.set(orgSubscriptions, []); }],
    ["subscription replaced by a different valid plan", () => setPlan("enterprise")],
    ["school deactivated", () => { db.rows(organizations)[0].isActive = false; }],
    ["course moved to another school", () => { db.rows(lmsCourses)[0].orgId = 29; }],
    ["course removed", () => { db.set(lmsCourses, db.rows(lmsCourses).filter(row => row.id !== 10)); }],
    ["section moved to another course", () => { db.rows(lmsSections)[0].courseId = 11; }],
    ["section removed", () => { db.set(lmsSections, db.rows(lmsSections).filter(row => row.id !== 30)); }],
    ["course title revised", () => { db.rows(lmsCourses)[0].title = "Revised title"; }],
    ["course description revised", () => { db.rows(lmsCourses)[0].description = "Revised description"; }],
    ["persisted actor removed", () => { db.set(users, []); }],
    ["persisted actor revision changed", () => { db.rows(users)[0].updatedAt = "2026-02-01"; }],
    ["persisted actor role changed", () => { db.rows(users)[0].role = "org_admin"; }],
  ];
  it.each(mutations)("rejects generated response when %s while provider is pending", async (_label, change) => {
    mocks.provider.mockImplementationOnce(async () => { change(); return providerResponse(fullHtml); });
    await expect(generate()).rejects.toThrow();
    expect(mocks.provider).toHaveBeenCalledTimes(1); expectReadOnly();
  });
  it("also rechecks scope after the expansion provider call", async () => {
    mocks.provider.mockResolvedValueOnce(providerResponse("<p>Short draft</p>"))
      .mockImplementationOnce(async () => { db.set(orgMembers, []); return providerResponse(fullHtml); });
    await expect(generate()).rejects.toThrow();
    expect(mocks.provider).toHaveBeenCalledTimes(2); expectReadOnly();
  });
});

describe("Opt-in reviewed AI creation is one atomic new draft lesson", () => {
  it.each(["course", "quiz", "cohort"])("inserts one reviewed draft in %s, with hero and text, never a quiz shell", async type => {
    db.rows(lmsCourses)[0].type = type;
    const originalLessons = structuredClone(db.rows(lmsLessons));
    const result = await create({ content: "Old content must not overwrite the reviewed draft" });
    expect(db.transactions).toBe(1); expect(db.rollbacks).toBe(0);
    expect(db.writes).toHaveLength(1); expect(db.attempts).toHaveLength(1);
    expect(db.writes[0]).toMatchObject({ kind: "insert", table: "lms_lessons", inTransaction: true });
    const saved = db.rows(lmsLessons).find(row => row.id === result.id)!;
    expect(saved).toMatchObject({ orgId: 17, courseId: 10, sectionId: 30, title: "Reviewed new lesson", type: "text", position: 4, content: reviewedHtml, lessonStatus: "draft" });
    const blocks = JSON.parse(saved.contentBlocks);
    expect(blocks.map((block: any) => block.type)).toEqual(["hero", "text"]);
    expect(new Set(blocks.map((block: any) => block.id)).size).toBe(2);
    expect(blocks[0].data).toMatchObject({ headline: "Reviewed new lesson", hideButtons: true, buttons: [], bgColor: "#149096" });
    expect(blocks[1].data.html).toBe(reviewedHtml);
    expect(result).toEqual({ id: saved.id, content: reviewedHtml, contentBlocks: saved.contentBlocks, lessonStatus: "draft" });
    expect(db.rows(lmsLessons).filter(row => row.id !== result.id)).toEqual(originalLessons);
    expect(db.rows(lmsQuizzes)).toEqual([]); expect(db.rows(lmsQuizQuestions)).toEqual([]);
    expect(mocks.provider).not.toHaveBeenCalled();
    for (const table of [users, userActiveOrg, organizations, orgMembers, orgSubscriptions, lmsCourses, lmsSections]) {
      expect(db.queries.some(query => query.table === tableName(table) && query.locked && query.inTransaction)).toBe(true);
    }
  });
  it.each([undefined, 30])("appends only in the chosen destination %s and preserves existing settings", async sectionId => {
    const result = await create({ sectionId, position: 9999, isPreview: true, dripDays: 5, durationMinutes: 37, requireManualComplete: true, requireVideoCompletion: true, videoContent: "Kept video metadata", embedUrl: "https://example.invalid/embed", mediaAssetId: 123 });
    const saved = db.rows(lmsLessons).find(row => row.id === result.id)!;
    expect(saved).toMatchObject({ sectionId: sectionId ?? null, position: sectionId ? 4 : 8, isPreview: true, dripDays: 5, durationMinutes: 37, requireManualComplete: 1, requireVideoCompletion: 1, mediaAssetId: 123, videoContent: "Kept video metadata", embedUrl: "https://example.invalid/embed", lessonStatus: "draft" });
    expect(db.writes).toHaveLength(1); expect(mocks.provider).not.toHaveBeenCalled();
  });
  it("allows reviewed content below generation minimum rather than re-generating author edits", async () => {
    await expect(create({ aiDraft: { orgId: 17, html: "<p>Short, reviewed author edit.</p>" } })).resolves.toMatchObject({ lessonStatus: "draft" });
    expect(db.writes).toHaveLength(1); expect(mocks.provider).not.toHaveBeenCalled();
  });
  it.each(["video", "quiz", "download", "embed", "video_text"])("rejects AI draft for non-text %s without any insert", async type => {
    await expect(create({ type })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expectNoInsert(); expect(db.rows(lmsQuizzes)).toEqual([]);
  });
  it.each(["", "   ", "<p></p>", "<p>&nbsp;</p>"])("rejects empty reviewed HTML %j", async body => {
    await expect(create({ aiDraft: { orgId: 17, html: body } })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expectNoInsert();
  });
  it.each([
    { orgId: 0, html: reviewedHtml }, { orgId: "17", html: reviewedHtml }, { orgId: 17, html: "x".repeat(200001) },
    { orgId: 17, html: reviewedHtml, extra: true }, { html: reviewedHtml },
  ])("rejects invalid aiDraft schema before insert", async aiDraft => {
    await expect(create({ aiDraft })).rejects.toMatchObject({ code: "BAD_REQUEST" }); expectNoInsert();
  });
  it.each([
    ["other school", { aiDraft: { orgId: 29, html: reviewedHtml } }],
    ["other-school course", { courseId: 20, sectionId: 40 }],
    ["different-course same-school section", { sectionId: 31 }],
    ["foreign section", { sectionId: 40 }],
    ["missing section", { sectionId: 999 }],
  ])("rejects %s destination before any insertion", async (_label, extra) => {
    await expect(create(extra)).rejects.toThrow(); expectNoInsert();
  });
  const revoked: [string, () => void][] = [
    ["school selection switches", () => { db.rows(userActiveOrg)[0].orgId = 29; }],
    ["school selection disappears", () => { db.set(userActiveOrg, []); }],
    ["membership disappears", () => { db.set(orgMembers, []); }],
    ["membership becomes non-admin", () => setMember("member")],
    ["paid plan is revoked", () => setPlan("free")],
    ["subscription is canceled", () => { db.rows(orgSubscriptions)[0].status = "canceled"; }],
    ["persisted actor disappears", () => { db.set(users, []); }],
    ["course is moved", () => { db.rows(lmsCourses)[0].orgId = 29; }],
    ["section is moved", () => { db.rows(lmsSections)[0].courseId = 11; }],
    ["organization is deactivated", () => { db.rows(organizations)[0].isActive = false; }],
  ];
  it.each(revoked)("freshly rejects insert when %s after the initial request guard", async (_label, change) => {
    db.beforeTransaction = change;
    await expect(create()).rejects.toThrow();
    expect(db.transactions).toBe(1); expect(db.rollbacks).toBe(1); expectNoInsert();
  });
  it("uses current persisted actor, not stale session site_admin authority, during creation", async () => {
    db.set(orgMembers, []);
    await expect(create({}, "site_admin")).rejects.toMatchObject({ code: "FORBIDDEN" }); expectNoInsert();
  });
  it("rolls back a staged lesson on insertion failure and a retry inserts exactly one lesson", async () => {
    const before = structuredClone(db.data);
    db.failAfterInsert = lmsLessons;
    await expect(create()).rejects.toThrow("Mock insertion failed");
    expect(db.data).toEqual(before); expect(db.writes).toEqual([]);
    expect(db.attempts).toHaveLength(1); expect(db.rollbacks).toBe(1);
    db.failAfterInsert = null;
    const result = await create();
    expect(db.rows(lmsLessons)).toHaveLength(before.get("lms_lessons")!.length + 1);
    expect(db.rows(lmsLessons).filter(row => row.id === result.id)).toHaveLength(1);
    expect(db.writes).toHaveLength(1); expect(db.attempts).toHaveLength(2);
    expect(db.rows(lmsQuizzes)).toHaveLength(0);
  });
});

describe("Legacy manual, quiz, and copy behavior remains opt-out by default", () => {
  it("manual text remains one published hero-only lesson and returns only id, without paid AI gates", async () => {
    db.set(users, []).set(orgSubscriptions, []);
    const result = await caller().createLesson({ courseId: 10, title: "Manual lesson", content: "Manual body" });
    expect(Object.keys(result)).toEqual(["id"]);
    expect(db.writes).toHaveLength(1);
    const saved = db.rows(lmsLessons).find(row => row.id === result.id)!;
    expect(saved).toMatchObject({ type: "text", sectionId: null, content: "Manual body", lessonStatus: "published", position: 8, isPreview: false, dripDays: 0, durationMinutes: null, requireVideoCompletion: 0, requireManualComplete: 0 });
    expect(db.writes[0].values).not.toHaveProperty("lessonStatus");
    expect(JSON.parse(saved.contentBlocks).map((block: any) => block.type)).toEqual(["hero"]);
    expect(db.queries.some(query => ["users", "org_subscriptions"].includes(query.table))).toBe(false);
    expect(mocks.provider).not.toHaveBeenCalled();
  });
  it("ordinary quiz creates one published hero lesson and one legacy quiz row atomically, returning id only", async () => {
    db.set(users, []).set(orgSubscriptions, []);
    const result = await caller().createLesson({ courseId: 10, sectionId: 30, title: "Manual quiz", type: "quiz" });
    expect(Object.keys(result)).toEqual(["id"]);
    expect(db.transactions).toBe(1);
    expect(db.writes.map(write => write.table)).toEqual(["lms_lessons", "lms_quizzes"]);
    expect(db.writes.every(write => write.inTransaction)).toBe(true);
    const saved = db.rows(lmsLessons).find(row => row.id === result.id)!;
    expect(saved).toMatchObject({ type: "quiz", lessonStatus: "published" });
    expect(JSON.parse(saved.contentBlocks).map((block: any) => block.type)).toEqual(["hero"]);
    expect(db.rows(lmsQuizzes)).toEqual([expect.objectContaining({ orgId: 17, courseId: 10, lessonId: result.id, title: "Manual quiz" })]);
    expect(db.rows(lmsQuizQuestions)).toHaveLength(0);
    expect(mocks.provider).not.toHaveBeenCalled();
  });
  it("rolls back the ordinary lesson if its legacy quiz insertion fails", async () => {
    const before = structuredClone(db.data);
    db.failAfterInsert = lmsQuizzes;
    await expect(caller().createLesson({ courseId: 10, title: "Quiz rollback", type: "quiz" })).rejects.toThrow("Mock insertion failed");
    expect(db.data).toEqual(before); expect(db.writes).toEqual([]); expect(db.rollbacks).toBe(1);
    expect(db.attempts.map(write => write.table)).toEqual(["lms_lessons", "lms_quizzes"]);
  });
  it("standalone quiz selection retains its reference without inserting a duplicate legacy quiz", async () => {
    const result = await caller().createLesson({ courseId: 10, title: "Attached quiz", type: "quiz", standaloneQuizId: 90 });
    expect(Object.keys(result)).toEqual(["id"]);
    expect(db.writes.map(write => write.table)).toEqual(["lms_lessons"]);
    expect(db.rows(lmsLessons).find(row => row.id === result.id)).toMatchObject({ standaloneQuizId: 90, lessonStatus: "published" });
    expect(db.rows(lmsQuizzes)).toHaveLength(0);
  });
  it("copyLesson still copies existing content/status/quiz/questions without AI authority checks", async () => {
    db.set(users, []).set(orgSubscriptions, []);
    const source = db.rows(lmsLessons).find(row => row.id === 51)!;
    Object.assign(source, { content: "Reviewed existing copy", contentBlocks: '[{"id":"existing-text","type":"text","data":{"html":"Keep copied HTML"}}]', lessonStatus: "draft", dripDays: 6 });
    db.set(lmsQuizzes, [{ id: 70, orgId: 17, courseId: 10, lessonId: 51, title: "Copied assessment" }]);
    db.set(lmsQuizQuestions, [{ id: 80, quizId: 70, question: "Copied question", options: '["A","B"]', correctAnswer: "A" }]);
    const result = await caller().copyLesson({ lessonId: 51, targetCourseId: 11, targetSectionId: 31 });
    expect(Object.keys(result)).toEqual(["id"]);
    expect(db.rows(lmsLessons).find(row => row.id === result.id)).toMatchObject({ courseId: 11, sectionId: 31, position: 0, content: source.content, contentBlocks: source.contentBlocks, lessonStatus: "draft", dripDays: 6 });
    expect(db.writes.map(write => write.table)).toEqual(["lms_lessons", "lms_quizzes", "lms_quiz_questions"]);
    const copiedQuiz = db.rows(lmsQuizzes).find(row => row.lessonId === result.id)!;
    expect(db.rows(lmsQuizQuestions).filter(row => row.quizId === copiedQuiz.id)).toEqual([expect.objectContaining({ question: "Copied question", correctAnswer: "A" })]);
    expect(db.queries.some(query => ["users", "org_subscriptions"].includes(query.table))).toBe(false);
    expect(mocks.provider).not.toHaveBeenCalled();
  });
});
