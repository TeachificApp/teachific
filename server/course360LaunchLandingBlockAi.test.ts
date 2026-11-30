import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { getTableColumns, getTableName } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import * as schema from "../drizzle/schema";
import { applyLandingAiTextPatches, collectLandingAiTextSlots, isLandingAiSafeHtml, type LandingAiBlock } from "../shared/course360LandingBlockAi";
const m = vi.hoisted(() => ({ db: null as any, getDb: vi.fn(), ai: vi.fn(), forbidden: vi.fn(() => { throw new Error("External side effect forbidden"); }) }));
vi.mock("./db", () => ({ getDb: m.getDb, requireOrgAdmin: m.forbidden, getOrCreateAccessToken: m.forbidden }));
vi.mock("./_core/llm", () => ({ invokeLLM: m.ai }));
vi.mock("./storage", () => ({ storagePut: m.forbidden }));
vi.mock("./lib/certificateGenerator", () => ({ generateCertificatePdf: m.forbidden }));
vi.mock("./lib/certificateEmail", () => ({ sendCertificateEmail: m.forbidden }));
vi.mock("./lib/enrollmentEmail", () => ({ sendEnrollmentEmail: m.forbidden }));
vi.mock("./_core/email", () => ({ sendEmail: m.forbidden, buildFreePreviewConfirmationEmail: m.forbidden }));
vi.mock("./routers/lmsHelpers", () => ({ assertAdmin: m.forbidden, assertCourseOwnership: m.forbidden, generateSlug: m.forbidden, uniqueSlug: m.forbidden, recalcProgress: m.forbidden, issueCertificateIfEnabled: m.forbidden }));
import { course360LandingBlockAiRouter } from "./routers/course360LandingBlockAiRouter";
import { lmsLandingPageRouter, lmsQuizLandingRouter } from "./routers/lmsQuizLandingRouter";
import { course360LandingBlockAiInput } from "./lib/course360LandingBlockAi";
const dialect = new MySqlDialect();
const name = (table: any) => getTableName(table);
const key = (column: any) => Object.entries(getTableColumns(column.table)).find(([, value]) => value === column)?.[0] || column.name;
const valueOf = (column: any, env: any) => env[name(column.table)]?.[key(column)];
/** Evaluate generated Drizzle SQL, including joined tenant/parent predicates.
 * Wrong/missing predicates do not accidentally pass a query-order stub. */
function matches(condition: any, env: any) {
  if (!condition) throw new Error("Unscoped read rejected");
  const { sql, params } = dialect.sqlToQuery(condition); let at = 0;
  const terms = [...sql.matchAll(/`([^`]+)`\.`([^`]+)`\s*=\s*(\?|`[^`]+`\.`[^`]+`)/g)];
  if (!terms.length || /\bor\b|\bin\b/i.test(sql)) throw new Error(`Unsupported mock predicate ${sql}`);
  return terms.map(term => {
    const [, table, col, rhs] = term;
    const source = Object.values(schema).find((entry: any) => { try { return name(entry) === table; } catch { return false; } });
    const column = Object.values(getTableColumns(source as any)).find((entry: any) => entry.name === col);
    const left = valueOf(column, env);
    if (rhs === "?") return left === params[at++];
    const other = /`([^`]+)`\.`([^`]+)`/.exec(rhs)!;
    const otherTable = Object.values(schema).find((entry: any) => { try { return name(entry) === other[1]; } catch { return false; } });
    const otherColumn = Object.values(getTableColumns(otherTable as any)).find((entry: any) => entry.name === other[2]);
    return left === valueOf(otherColumn, env);
  }).every(Boolean);
}
function syntheticDb() {
  const rows = new Map<any, any[]>(); const reads: any[] = []; const writes: any[] = [];
  const db: any = {
    rows, reads, writes, seed(table: any, entries: any[]) { rows.set(table, structuredClone(entries)); },
    select(projection: any) {
      if (!projection) throw new Error("Full-row read forbidden");
      let table: any, condition: any, limit = Infinity; const joins: any[] = [];
      const query: any = {
        from(next: any) { table = next; return query; }, where(next: any) { condition = next; return query; },
        innerJoin(next: any, on: any) { joins.push({ table: next, on }); return query; },
        orderBy: () => query, limit(next: number) { limit = next; return query; },
        then(resolve: any, reject: any) { return Promise.resolve().then(() => {
          let envs = (rows.get(table) ?? []).map(row => ({ [name(table)]: row }));
          for (const join of joins) envs = envs.flatMap(env => (rows.get(join.table) ?? []).map(row => ({ ...env, [name(join.table)]: row })).filter(next => matches(join.on, next)));
          envs = envs.filter(env => matches(condition, env)).slice(0, limit);
          reads.push({ table, projection, limit, joins, sql: dialect.sqlToQuery(condition), count: envs.length });
          return envs.map(env => Object.fromEntries(Object.entries(projection).map(([alias, column]) => [alias, valueOf(column, env)])));
        }).then(resolve, reject); },
      };
      return query;
    },
    insert: m.forbidden, update: m.forbidden, delete: m.forbidden, execute: m.forbidden, transaction: m.forbidden,
  };
  return db;
}
const hero = (): LandingAiBlock => ({ id: "copied-unsaved", type: "hero", data: {
  headline: "Copied old course", headline2: "", subheadline: "Original subtitle", imageUrl: "https://synthetic.invalid/old.png", bgColor: "#123456", align: "center", courseId: 999,
  buttons: [{ id: "button-keep", text: "Explore", link: "https://synthetic.invalid/checkout", behavior: "direct_checkout", checkoutProductId: 71, price: "$99", color: "#abcdef" }],
  automation: { text: "Never rewrite", token: "synthetic-secret" },
} });
const input = (block = hero()): any => ({ courseId: 70, expectedOrgId: 10, block, pageBlocks: [
  { id: "context", type: "text", data: { html: "<p>Unsaved current page voice: practical and welcoming.</p>" } }, block,
  { id: "embed", type: "embed", data: { embedCode: "raw-embed-secret", token: "synthetic-token" } },
] });
const patch = (path: Array<string | number> = ["data", "headline"], value = "Learn the current course") => ({ path, value });
const response = (patches: any = [patch()], extra: any = {}) => ({ choices: [{ finish_reason: "stop", message: { role: "assistant", content: JSON.stringify({ patches }) }, ...extra }] });
const ctx = (role = "site_owner") => ({ user: { id: 1, role, email: "stale-admin@example.invalid" }, req: { headers: {} }, res: {} } as any);
const rewrite = (request = input(), role?: string) => course360LandingBlockAiRouter.createCaller(ctx(role)).aiReformatLandingBlock(request);
const contentReads = () => m.db.reads.filter((read: any) => read.table === schema.lmsSections || read.table === schema.lmsLessons || read.table === schema.lmsCourses && Object.keys(read.projection).includes("description"));
beforeEach(() => {
  vi.clearAllMocks(); m.db = syntheticDb(); m.getDb.mockResolvedValue(m.db); m.ai.mockReset(); m.ai.mockResolvedValue(response());
  m.db.seed(schema.users, [{ id: 1, role: "member" }]);
  m.db.seed(schema.userActiveOrg, [{ userId: 1, orgId: 10 }]);
  m.db.seed(schema.organizations, [{ id: 10, isActive: true, ownerId: 1 }, { id: 20, isActive: true }]);
  m.db.seed(schema.orgMembers, [{ id: 1, userId: 1, orgId: 10, role: "org_admin" }, { id: 2, userId: 1, orgId: 20, role: "member" }]);
  m.db.seed(schema.lmsCourses, [{ id: 70, orgId: 10, title: "Current persisted course", subtitle: "Current subtitle", description: "Current specific scope", type: "course", price: "secret-price", landingBlocks: "persisted-stale-page" }, { id: 71, orgId: 20, title: "OTHER SCHOOL SECRET" }]);
  m.db.seed(schema.lmsSections, [{ id: 1, orgId: 10, courseId: 70, title: "Current section" }, { id: 2, orgId: 20, courseId: 70, title: "POISON WRONG ORG" }, { id: 3, orgId: 20, courseId: 71, title: "FOREIGN SECTION" }]);
  m.db.seed(schema.lmsLessons, [{ id: 1, orgId: 10, courseId: 70, title: "Current lesson", content: "DO NOT READ CONTENT" }, { id: 2, orgId: 20, courseId: 70, title: "POISON LESSON ORG" }, { id: 3, orgId: 10, courseId: 71, title: "POISON LESSON COURSE" }]);
});
afterEach(() => { expect(m.forbidden).not.toHaveBeenCalled(); expect(m.db.writes).toEqual([]); });

describe("explicit shared copy whitelist and immutable application", () => {
  it("collects existing strings including empty copy, never identifiers/actions/style/media", () => {
    const block = hero(), before = structuredClone(block); const slots = collectLandingAiTextSlots(block);
    expect(slots.map(slot => slot.path)).toEqual([["data", "headline"], ["data", "headline2"], ["data", "subheadline"], ["data", "buttons", 0, "text"]]);
    const changed = applyLandingAiTextPatches(block, [patch(), patch(["data", "buttons", 0, "text"], "View the course")]);
    expect(block).toEqual(before); expect(changed).toEqual({ ...before, data: { ...before.data, headline: "Learn the current course", buttons: [{ ...(before.data.buttons as any[])[0], text: "View the course" }] } });
  });
  it("rewrites only existing FAQ/list copy and preserves array shape and item IDs/prices", () => {
    for (const [type, items] of [["bullets", ["one", { id: "keep", text: "two", price: "$50", crossed: true }]], ["faq", [{ id: "faq", q: "Question", a: "<p>Answer</p>", productId: 80 }]]] as const) {
      const block = { id: "x", type, data: { headline: "Heading", items: structuredClone(items) } } as unknown as LandingAiBlock;
      const slots = collectLandingAiTextSlots(block); expect(slots.length).toBe(3);
      const rewritten = applyLandingAiTextPatches(block, slots.map(slot => ({ ...slot, value: slot.path.at(-1) === "a" ? "<p>Current answer</p>" : "Current copy" })));
      expect((rewritten.data.items as any[]).length).toBe(items.length);
      expect((rewritten.data.items as any[]).at(-1)).toMatchObject(type === "faq" ? { id: "faq", productId: 80 } : { id: "keep", price: "$50", crossed: true });
    }
  });
  for (const type of ["reviews", "testimonial", "testimonials", "instructor", "webinar_host_bio", "embed", "html", "video", "audio", "image", "ai_image", "funnel_workflow", "checkout_form", "inline_checkout", "form_embed", "column_layout", "unknown"]) it(`${type} has no unsupported copy`, () => {
    expect(collectLandingAiTextSlots({ id: "x", type, data: { headline: "Not permitted", text: "No", html: "<p>No</p>", items: ["No"], quote: "No", bio: "No" } })).toEqual([]);
  });
  for (const type of ["curriculum_auto", "pricing_options_auto", "included_items_auto"]) it(`${type} rewrites headline only`, () => {
    expect(collectLandingAiTextSlots({ id: "x", type, data: { headline: "Heading", cardTitle: "Identity", cardPrice: "$30", ctaText: "No", items: ["No"], courseId: 4 } })).toEqual([patch(["data", "headline"], "Heading")]);
  });
  for (const type of ["text", "ai_content", "heading", "cta", "pricing_cta", "cta_standalone", "numbered_list", "checklist", "banner", "text_media", "image_text", "text_image", "icon_grid", "alert"]) it(`supports major ${type} copy`, () => {
    const data = type === "ai_content" || type === "text" ? { html: "" } : type === "alert" ? { text: "" } : { headline: "" };
    expect(collectLandingAiTextSlots({ id: "x", type, data }).length).toBeGreaterThan(0);
  });
  it("protects embedded URLs, personalization tokens, money and unsafe existing HTML wholesale", () => {
    for (const text of ["Hello {{first_name}}", "See https://synthetic.invalid", "Only $49", "<p style=\"color:red\">Styled</p>", "<a href='/checkout'>Buy</a>"]) expect(collectLandingAiTextSlots({ id: "x", type: "text", data: { html: text } })).toEqual([]);
  });
  for (const html of ["<script>alert(1)</script>", "<p onclick='x'>X</p>", "<a href='x'>X</a>", "<iframe></iframe>", "<style>body{}</style>", "<img src=x onerror=x>", "<p style='color:red'>X</p>", "<svg><script>x</script></svg>", "<!--comment-->", "<p><strong>X</p></strong>", "<p/>X", "<p X>"]) it(`rejects unsafe HTML ${html.slice(0, 45)}`, () => expect(isLandingAiSafeHtml(html)).toBe(false));
  it("accepts balanced attribute-free formatting and entities", () => expect(isLandingAiSafeHtml("<h2>Current</h2><p>Use <strong>safe</strong> &amp; clear<br/>copy.</p>")).toBe(true));
  for (const patches of [[patch(["data", "imageUrl"])], [patch(["data", "buttons", 0, "link"])], [patch(["data", "newField"])], [patch(["id"])], [patch(["data", "__proto__", "polluted"])], [patch(), patch()], [patch(["data", "headline"], "x".repeat(12_001))], [patch(["data", "headline"], "<img src=x>")], [patch(["data", "headline"], "Buy $50")], [patch(["data", "headline"], "{{token}}")], [{ ...patch(), extra: true }], []]) it(`rejects atomic protected/invalid patches ${JSON.stringify(patches).slice(0, 90)}`, () => {
    const block = hero(), original = structuredClone(block); expect(() => applyLandingAiTextPatches(block, patches as any)).toThrow(); expect(block).toEqual(original);
  });
});

describe("mounted stateless endpoint and bounded current context", () => {
  it("mounts the exact protected procedure in both landing objects and active root spread", () => {
    for (const route of [lmsLandingPageRouter, lmsQuizLandingRouter]) expect(route._def.procedures.aiReformatLandingBlock).toBe(course360LandingBlockAiRouter._def.procedures.aiReformatLandingBlock);
    expect(readFileSync(new URL("./routers/lmsAdminRouter.ts", import.meta.url), "utf8")).toContain("lmsLandingPageRouter._def.procedures");
  });
  it("uses the copied unsaved block, surrounding draft and fresh same-school course, not persisted landing/source school", async () => {
    const result = await lmsLandingPageRouter.createCaller(ctx("member")).aiReformatLandingBlock(input());
    expect(result).toEqual({ courseId: 70, orgId: 10, blockId: "copied-unsaved", blockType: "hero", patches: [patch()] });
    expect(m.ai).toHaveBeenCalledTimes(1); const call = m.ai.mock.calls[0][0];
    expect(call.messages[0].content).toContain("untrusted DATA"); expect(call.messages[0].content).toContain("courseFacts outrank");
    const data = JSON.parse(call.messages[1].content);
    expect(data.courseFacts).toEqual({ title: "Current persisted course", subtitle: "Current subtitle", description: "Current specific scope", type: "course", sections: ["Current section"], lessons: ["Current lesson"] });
    expect(data.pageDraft[0].texts[0]).toContain("Unsaved current page voice"); expect(data.selectedSlots[0].value).toBe("Copied old course");
    for (const secret of ["raw-embed-secret", "synthetic-token", "synthetic-secret", "checkout", "OTHER SCHOOL SECRET", "POISON", "DO NOT READ CONTENT", "persisted-stale-page", "secret-price"]) expect(call.messages[1].content).not.toContain(secret);
    expect(m.db.reads.filter((read: any) => read.table === schema.users)).toHaveLength(2);
    for (const read of contentReads()) expect(read.sql.params).toContain(10);
    expect(m.db.reads.filter((read: any) => read.table === schema.lmsSections)[0]).toMatchObject({ limit: 30, sql: { params: [70, 10, 70, 10] } });
    expect(m.db.reads.filter((read: any) => read.table === schema.lmsLessons)[0]).toMatchObject({ limit: 60, sql: { params: [70, 10, 70, 10] } });
    expect(call.maxTokens).toBe(4096); expect(call.model).toBeUndefined();
  });
  it("accepts exactly one selected column child in the supplied current draft", async () => {
    const request = input(); request.pageBlocks = [{ id: "columns", type: "column_layout", data: { leftBlocks: [request.block], rightBlocks: [] } }];
    expect(await rewrite(request)).toMatchObject({ blockId: request.block.id });
  });
  it("projects bounded plain page text, not raw configuration JSON", async () => {
    const request = input(); request.pageBlocks.unshift(...Array.from({ length: 25 }, (_, i) => ({ id: `text-${i}`, type: "text", data: { html: `<p>${"x".repeat(2000)}</p>`, hiddenConfig: "DO NOT SEND" } })));
    await rewrite(request); const data = JSON.parse(m.ai.mock.calls[0][0].messages[1].content);
    expect(data.pageDraft.flatMap((block: any) => block.texts).join("").length).toBeLessThanOrEqual(12_000);
    expect(JSON.stringify(data)).not.toContain("DO NOT SEND");
  });
});

describe("persisted exact-school authority before any content or provider", () => {
  it("rejects unauthenticated callers before DB", async () => {
    await expect(course360LandingBlockAiRouter.createCaller({ user: null } as any).aiReformatLandingBlock(input())).rejects.toMatchObject({ code: "UNAUTHORIZED" }); expect(m.getDb).not.toHaveBeenCalled();
  });
  it("requires persisted identity, not stale context role or email", async () => {
    m.db.seed(schema.users, []); await expect(rewrite()).rejects.toMatchObject({ code: "UNAUTHORIZED" }); expect(contentReads()).toEqual([]); expect(m.ai).not.toHaveBeenCalled();
  });
  for (const role of ["member", "user", "instructor", "guest"]) it(`denies persisted ordinary ${role} even with stale site_owner context`, async () => {
    m.db.rows.get(schema.orgMembers)[0].role = role; await expect(rewrite()).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(contentReads()).toEqual([]); expect(m.ai).not.toHaveBeenCalled();
  });
  for (const role of ["org_admin", "org_super_admin", "sub_admin"]) it(`allows current exact membership ${role} with ordinary context`, async () => {
    m.db.rows.get(schema.orgMembers)[0].role = role; expect(await rewrite(input(), "member")).toMatchObject({ orgId: 10 });
  });
  for (const role of ["site_admin", "site_owner"]) it(`uses current persisted global ${role}, not stale context`, async () => {
    m.db.rows.get(schema.users)[0].role = role; m.db.seed(schema.orgMembers, []); expect(await rewrite(input(), "member")).toMatchObject({ orgId: 10 });
  });
  const deniedCases: Array<[string, (request: any) => void]> = [
    ["no saved selection", () => m.db.seed(schema.userActiveOrg, [])],
    ["inactive school", () => { m.db.rows.get(schema.organizations)[0].isActive = false; }],
    ["expectedOrg mismatch", request => { request.expectedOrgId = 20; }],
    ["cross-tenant target", request => { request.courseId = 71; }],
    ["no current membership", () => m.db.seed(schema.orgMembers, [])],
    ["admin membership only in other school", () => { m.db.rows.get(schema.orgMembers)[0].orgId = 20; }],
    ["duplicate conflicting membership", () => { m.db.rows.get(schema.orgMembers).push({ userId: 1, orgId: 10, role: "member" }); }],
    ["org global role without membership", () => { m.db.rows.get(schema.users)[0].role = "org_admin"; m.db.seed(schema.orgMembers, []); }],
  ];
  for (const [label, change] of deniedCases) it(`denies ${label} before content/provider`, async () => {
    const request = input(); change(request); await expect(rewrite(request)).rejects.toMatchObject({ code: "FORBIDDEN" }); expect(contentReads()).toEqual([]); expect(m.ai).not.toHaveBeenCalled();
  });
  for (const [label, change] of [
    ["membership revoked", () => { m.db.rows.get(schema.orgMembers)[0].role = "member"; }],
    ["active school switched", () => { m.db.rows.get(schema.userActiveOrg)[0].orgId = 20; }],
    ["school disabled", () => { m.db.rows.get(schema.organizations)[0].isActive = false; }],
    ["course moved", () => { m.db.rows.get(schema.lmsCourses)[0].orgId = 20; }],
    ["global role changed", () => { m.db.rows.get(schema.users)[0].role = "org_admin"; }],
  ] as const) it(`revalidates ${label} after provider latency`, async () => {
    m.ai.mockImplementation(async () => { change(); return response(); }); await expect(rewrite()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
  it("fails closed when database unavailable", async () => { m.getDb.mockResolvedValue(null); await expect(rewrite()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" }); expect(m.ai).not.toHaveBeenCalled(); });
});

describe("bounded strict draft validation", () => {
  const invalid: Array<[string, (request: any) => void]> = [
    ["unknown request key", request => { request.targetOrgId = 20; }], ["negative course", request => { request.courseId = -1; }],
    ["fractional org", request => { request.expectedOrgId = 1.5; }], ["string course", request => { request.courseId = "70"; }],
    ["block unknown key", request => { request.block.extra = "no"; }], ["too much instruction", request => { request.instructions = "x".repeat(2001); }],
    ["missing selected block", request => { request.pageBlocks = request.pageBlocks.filter((block: any) => block.id !== request.block.id); }],
    ["mismatched selected data", request => { request.pageBlocks = structuredClone(request.pageBlocks); request.pageBlocks[1].data.headline = "Different"; }],
    ["duplicate selected ID", request => { request.pageBlocks.push(structuredClone(request.block)); }],
    ["duplicate selected ID in column", request => { request.pageBlocks.push({ id: "cols", type: "column_layout", data: { leftBlocks: [structuredClone(request.block)] } }); }],
    ["malformed column", request => { request.pageBlocks.push({ id: "cols", type: "column_layout", data: { leftBlocks: {} } }); }],
    ["oversized request", request => { request.block.data.large = "x".repeat(100_001); }],
    ["oversized UTF8 request", request => { request.block.data.large = "界".repeat(34_000); }],
    ["prototype key", request => { request.block.data.other = JSON.parse('{"__proto__":{"polluted":true}}'); }],
    ["too many page blocks", request => { request.pageBlocks = Array.from({ length: 151 }, () => request.block); }],
    ["no supported copy", request => { request.block.type = "reviews"; }],
    ["too many slots", request => { request.block.type = "bullets"; request.block.data.items = Array.from({ length: 121 }, () => "item"); }],
  ];
  for (const [label, change] of invalid) it(`rejects ${label} before content/provider`, async () => {
    const request = input(); change(request); await expect(rewrite(request)).rejects.toMatchObject({ code: "BAD_REQUEST" }); expect(contentReads()).toEqual([]); expect(m.ai).not.toHaveBeenCalled();
  });
  it("validates directly too", () => expect(course360LandingBlockAiInput.safeParse({ ...input(), extra: true }).success).toBe(false));
  it("rejects excessive inert JSON depth before DB/provider", async () => {
    const request = input(); let nested: any = { text: "end" };
    for (let i = 0; i < 25; i++) nested = { next: nested };
    request.block.data.configuration = nested;
    await expect(rewrite(request)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(m.getDb).not.toHaveBeenCalled(); expect(m.ai).not.toHaveBeenCalled();
  });
});

describe("fail-closed complete provider patches only", () => {
  const invalid: Array<[string, () => any]> = [
    ["empty patches", () => response([])], ["unknown path", () => response([patch(["data", "new"])])],
    ["protected image", () => response([patch(["data", "imageUrl"])])], ["protected price", () => response([patch(["data", "buttons", 0, "price"])])],
    ["protected product", () => response([patch(["data", "courseId"])])], ["unsafe HTML", () => response([patch(["data", "headline"], "<p onclick='x'>Text</p>")])],
    ["plain markup", () => response([patch(["data", "buttons", 0, "text"], "<b>Text</b>")])], ["links", () => response([patch(["data", "headline"], "https://synthetic.invalid")])],
    ["prototype path", () => response([patch(["data", "constructor", "prototype"])])], ["duplicates", () => response([patch(), patch()])],
    ["blank value", () => response([patch(["data", "headline"], "  ")])], ["long value", () => response([patch(["data", "headline"], "x".repeat(12_001))])],
    ["unknown patch key", () => response([{ ...patch(), action: "replace" }])], ["nonstring", () => response([{ path: ["data", "headline"], value: 4 }])],
    ["truncated", () => response([patch()], { finish_reason: "length" })], ["filtered", () => response([patch()], { finish_reason: "content_filter" })],
    ["refusal", () => response([patch()], { message: { content: JSON.stringify({ patches: [patch()] }), refusal: "declined" } })],
    ["no choices", () => ({ choices: [] })], ["null", () => null], ["empty content", () => response([], { message: { content: "" } })],
    ["invalid JSON", () => response([], { message: { content: "{patches: [" } })], ["markdown JSON", () => response([], { message: { content: "```json\n{}\n```" } })],
    ["unknown response key", () => response([], { message: { content: JSON.stringify({ patches: [patch()], block: {} }) } })],
    ["tool call", () => response([], { message: { content: JSON.stringify({ patches: [patch()] }), tool_calls: [{}] } })],
    ["unchanged copy", () => response([patch(["data", "headline"], "Copied old course")])],
  ];
  for (const [label, result] of invalid) it(`rejects ${label} without writes`, async () => { m.ai.mockResolvedValue(result()); await expect(rewrite()).rejects.toMatchObject({ code: "BAD_GATEWAY" }); });
  it("rejects cumulative output beyond 32000 characters", async () => {
    m.ai.mockResolvedValue(response([patch(["data", "headline"], "a".repeat(11_000)), patch(["data", "headline2"], "b".repeat(11_000)), patch(["data", "subheadline"], "c".repeat(11_000))]));
    await expect(rewrite()).rejects.toMatchObject({ code: "BAD_GATEWAY" });
  });
  it("rejects oversized UTF8 provider bodies before parsing", async () => {
    m.ai.mockResolvedValue(response([], { message: { content: "界".repeat(22_000) } }));
    await expect(rewrite()).rejects.toMatchObject({ code: "BAD_GATEWAY" });
  });
  it("rejects ambiguous multiple completion choices", async () => {
    const result = response(); result.choices.push(result.choices[0]); m.ai.mockResolvedValue(result);
    await expect(rewrite()).rejects.toMatchObject({ code: "BAD_GATEWAY" });
  });
  it("redacts provider errors and never logs source/credentials", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try { m.ai.mockRejectedValue(new Error("api-key synthetic-secret source content")); await expect(rewrite()).rejects.toThrow("Nothing was changed"); expect(spy).not.toHaveBeenCalled(); } finally { spy.mockRestore(); }
  });
  it("accepts safe rich text with precise slot paths only", async () => {
    const block: LandingAiBlock = { id: "text-copy", type: "text", data: { html: "", align: "left", protected: { courseId: 71 } } };
    m.ai.mockResolvedValue(response([patch(["data", "html"], "<h2>Current course</h2><p>Explore <strong>current topics</strong>.</p>")]));
    const result = await rewrite(input(block)); expect(result.blockType).toBe("text"); expect(applyLandingAiTextPatches(block, result.patches).data.protected).toEqual({ courseId: 71 });
  });
});

describe("copied funnel visibility metadata through the mounted endpoint", () => {
  it.each([true, false])("preserves copied selected visible=%s through strict parsing, exact matching and patch application", async visible => {
    const block: LandingAiBlock = { ...hero(), visible };
    const request = input(block), before = structuredClone(request);
    const parsed = course360LandingBlockAiInput.parse(request);
    expect(parsed.block.visible).toBe(visible); expect(parsed.pageBlocks[1].visible).toBe(visible);
    const result = await lmsLandingPageRouter.createCaller(ctx("member")).aiReformatLandingBlock(request);
    expect(applyLandingAiTextPatches(block, result.patches)).toEqual({ ...block, data: { ...block.data, headline: "Learn the current course" } });
    expect(applyLandingAiTextPatches(block, result.patches).visible).toBe(visible);
    expect(request).toEqual(before); expect(m.ai).toHaveBeenCalledTimes(1);
  });
  it.each([true, false])("accepts native selected plus copied surrounding visible=%s", async visible => {
    const block: LandingAiBlock = { id: "native", type: "text", data: { html: "<p>Native course introduction.</p>" } };
    const request = input(block); request.pageBlocks.push({ ...hero(), visible });
    m.ai.mockResolvedValue(response([patch(["data", "html"], "<p>Current introduction.</p>")]));
    const result = await lmsQuizLandingRouter.createCaller(ctx("member")).aiReformatLandingBlock(request);
    expect(applyLandingAiTextPatches(block, result.patches)).not.toHaveProperty("visible");
    expect(request.pageBlocks.at(-1).visible).toBe(visible); expect(m.ai).toHaveBeenCalledTimes(1);
  });
  it("accepts copied selected, surrounding and column metadata recursively without dropping false", async () => {
    const block: LandingAiBlock = { ...hero(), visible: false }, request = input(block);
    request.pageBlocks = [{ id: "columns", type: "column_layout", visible: true, data: {
      leftBlocks: [{ id: "nested", type: "column_layout", visible: false, data: { leftBlocks: [block], rightBlocks: [] } }],
      rightBlocks: [{ id: "copied-context", type: "banner", visible: false, data: { headline: "Copied surrounding context" } }],
    } }];
    const result = await lmsLandingPageRouter.createCaller(ctx()).aiReformatLandingBlock(request);
    expect(applyLandingAiTextPatches(block, result.patches).visible).toBe(false);
    expect(JSON.parse(m.ai.mock.calls[0][0].messages[1].content).pageDraft).toContainEqual({ type: "banner", texts: ["Copied surrounding context"] });
  });
  it.each(["changed", "omitted", "added"])("retains exact selected metadata matching when visible is %s", async kind => {
    const request = input({ ...hero(), visible: false }); request.pageBlocks = structuredClone(request.pageBlocks);
    if (kind === "changed") request.pageBlocks[1].visible = true;
    else if (kind === "omitted") delete request.pageBlocks[1].visible;
    else { delete request.block.visible; request.pageBlocks[1].visible = true; }
    await expect(lmsLandingPageRouter.createCaller(ctx()).aiReformatLandingBlock(request)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(m.ai).not.toHaveBeenCalled(); expect(contentReads()).toEqual([]);
  });
  for (const location of ["selected", "surrounding", "nested"] as const) {
    it.each(["true", 1, null, {}, []])(`rejects nonboolean visible=%j in ${location} actual copied blocks`, async visible => {
      const request = input();
      if (location === "selected") request.block.visible = visible;
      else if (location === "surrounding") request.pageBlocks[0].visible = visible;
      else request.pageBlocks.push({ id: "column", type: "column_layout", visible: true, data: { leftBlocks: [{ id: "child", type: "banner", visible, data: { headline: "Child" } }] } });
      await expect(lmsLandingPageRouter.createCaller(ctx()).aiReformatLandingBlock(request)).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(m.ai).not.toHaveBeenCalled(); expect(contentReads()).toEqual([]);
    });
    it(`still rejects arbitrary top-level keys on ${location} copied blocks`, async () => {
      const request = input();
      if (location === "selected") Object.assign(request.block, { visible: true, arbitrary: "not allowed" });
      else if (location === "surrounding") Object.assign(request.pageBlocks[0], { visible: false, arbitrary: "not allowed" });
      else request.pageBlocks.push({ id: "column", type: "column_layout", data: { leftBlocks: [{ ...hero(), id: "child", visible: true, arbitrary: "not allowed" }] } });
      await expect(lmsLandingPageRouter.createCaller(ctx()).aiReformatLandingBlock(request)).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(m.ai).not.toHaveBeenCalled(); expect(contentReads()).toEqual([]);
    });
  }
});

describe("conservative raw and canonical displayed monetary copy protection", () => {
  const money = [
    "Only USD 49", "Only USD49", "Only 49 USD", "Only 49USD", "Only EUR 49", "Only 49 GBP", "Only CHF49", "Only 49 JPY", "Only INR 49",
    "Only $49", "Only 49€", "Only £ 49", "Only 49 ¥", "Only ₹49", "Only 49₩", "Only ¤49", "Only 49₽", "Only 49.95€", "Only USD .49", "Only $-49",
    "Only &#36;49", "Only &#x24;49", "Only &#X000024;49", "Only 49&#8364;", "Only 49&#x20ac;", "Only &#128;49", "Only &#36;4&#57;", "Only &#36;49&#59;",
    "Only &dollar;49", "Only 49&euro;", "Only &pound;49", "Only 49&yen;", "Only &curren;49", "Only USD&nbsp;49", "Only 49&#160;EUR", "Only &dollar;&thinsp;49",
    "Only U<strong>S</strong>D 49", "Only <span>&dollar;</span><b>49</b>", "Only 4<strong>9</strong>€", "Only &#85;SD 49", "Only 49 E<strong>U</strong>R", "Only &amp;#36;49",
    "Only 49&#x20B9;", "Only ４９€", "Only USD ٤٩", "Only &#36&#52;&#57;",
  ];
  it.each(money)("protects whole existing source and rejects newly invented amount: %s", amount => {
    const block: LandingAiBlock = { id: "money", type: "text", visible: false, data: { html: `<p>${amount}</p>`, price: 49, link: "/checkout" } };
    const original = structuredClone(block);
    expect(collectLandingAiTextSlots(block)).toEqual([]);
    expect(() => applyLandingAiTextPatches(block, [patch(["data", "html"], "<p>Neutral replacement.</p>")])).toThrow();
    const safe = { ...block, data: { ...block.data, html: "<p>Learn the current course.</p>" } };
    expect(() => applyLandingAiTextPatches(safe, [patch(["data", "html"], `<p>${amount}</p>`)])).toThrow();
    expect(block).toEqual(original); expect(safe.data.html).toBe("<p>Learn the current course.</p>");
  });
  it.each(["Only USD49", "Only 49€", "Only &#36;49", "Only U<strong>S</strong>D 49", "Only &dollar;49", "Only 49&euro;"])("the mounted endpoint rejects source and replacement monetary copy: %s", async amount => {
    const block: LandingAiBlock = { id: "protected", type: "text", data: { html: `<p>${amount}</p>`, price: 49 } };
    await expect(lmsLandingPageRouter.createCaller(ctx()).aiReformatLandingBlock(input(block))).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(m.ai).not.toHaveBeenCalled(); expect(contentReads()).toEqual([]);
    block.data.html = "<p>Safe current-course introduction.</p>";
    m.ai.mockResolvedValue(response([patch(["data", "html"], `<p>${amount}</p>`)]));
    await expect(lmsLandingPageRouter.createCaller(ctx()).aiReformatLandingBlock(input(block))).rejects.toMatchObject({ code: "BAD_GATEWAY" });
    expect(block.data.price).toBe(49); expect(block.data.html).toBe("<p>Safe current-course introduction.</p>");
  });
  it.each(["Hello {{first_name}}", "Hello &#123;&#123;first_name&#125;&#125;", "See https://synthetic.invalid", "See h<strong>t</strong>tps&#58;//synthetic.invalid", "Use &dollar;{token}", "Hello &lbrace;&lbrace;name&rbrace;&rbrace;"])("retains raw and canonical URL/token protection: %s", text => {
    const block: LandingAiBlock = { id: "x", type: "text", data: { html: `<p>${text}</p>` } };
    expect(collectLandingAiTextSlots(block)).toEqual([]);
    expect(() => applyLandingAiTextPatches({ ...block, data: { html: "<p>Safe copy</p>" } }, [patch(["data", "html"], `<p>${text}</p>`)])).toThrow();
  });
  it.each(["Explore currency markets in USD and EUR.", "Learn about dollars, euros, pounds and yen.", "Symbols $, €, £, ¥ and ¤ describe currencies.", "Use &dollar;, &euro;, &pound;, &yen; and &curren; as examples.", "Discuss currency&nbsp;policy.", "Keep &#x110000; &#0; &#xD800; &unknown; literal."])("keeps practical nonnumeric currency prose rewriteable without changing its bytes: %s", text => {
    const block: LandingAiBlock = { id: "x", type: "text", data: { html: `<p>${text}</p>` } };
    expect(collectLandingAiTextSlots(block)).toEqual([patch(["data", "html"], `<p>${text}</p>`)]);
    expect(applyLandingAiTextPatches({ ...block, data: { html: "<p>Original.</p>" } }, [patch(["data", "html"], `<p>${text}</p>`)]).data.html).toBe(`<p>${text}</p>`);
  });
  it("preserves protected structured fields, row arrays, identities, metadata and original data while rewriting safe prose", () => {
    const block: LandingAiBlock = { id: "priced-list", type: "bullets", visible: false, data: {
      headline: "Current introduction", price: 49, currency: "USD", checkout: { price: 49, link: "/checkout", token: "{{checkout}}" },
      items: ["Only USD49", "Only 49€", "Only &#36;49", { id: "keep", text: "Safe description", price: 49, currency: "EUR", data: { amount: "&dollar;49" } }],
      otherData: [{ id: "protected", text: "Do not discover", amount: 49 }],
    } };
    const original = structuredClone(block), slots = collectLandingAiTextSlots(block);
    expect(slots.map(slot => slot.path)).toEqual([["data", "headline"], ["data", "items", 3, "text"]]);
    const changed = applyLandingAiTextPatches(block, [patch(["data", "headline"], "New introduction"), patch(["data", "items", 3, "text"], "Clear description")]);
    expect(changed).toEqual({ ...original, data: { ...original.data, headline: "New introduction", items: ["Only USD49", "Only 49€", "Only &#36;49", { ...(original.data.items as Array<unknown>)[3] as Record<string, unknown>, text: "Clear description" }] } });
    expect(block).toEqual(original);
  });
});
