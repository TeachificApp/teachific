import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { and, eq, or, sql } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { organizations, orgMembers, orgLinks, userActiveOrg } from "../drizzle/schema";
import { protectedProcedure, router } from "./_core/trpc";
import { getSessionCookieOptions } from "./_core/cookies";
import { TRPCClientError } from "@trpc/client";
import { UNAUTHED_ERR_MSG } from "../shared/const";
import { course360PlatformOrgSwitchDestination, course360PlatformOrgSwitchLoginRedirect } from "../client/src/lib/course360PlatformOrgSwitchNavigation";

// Execute production expressions/functions, not rewritten copies of their policy.
function expression(file: string, name: string, bindings: Record<string, unknown>, ancestor?: string) {
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  let text: string | undefined;
  function visit(node: ts.Node) {
    if (ts.isPropertyAssignment(node) && node.name.getText(ast) === name) {
      let parent: ts.Node | undefined = node.parent;
      let matches = !ancestor;
      while (parent) { if ((ts.isPropertyAssignment(parent) || ts.isVariableDeclaration(parent)) && parent.name.getText(ast) === ancestor) matches = true; parent = parent.parent; }
      if (matches) text = `(${node.initializer.getText(ast)})`;
    }
    if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name && node.initializer) text = `(${node.initializer.getText(ast)})`;
    if (ts.isFunctionDeclaration(node) && node.name?.text === name) text = `(${node.getText(ast).replace(/^export\s+/, "")})`;
    ts.forEachChild(node, visit);
  }
  visit(ast);
  if (!text) throw new Error(`Production expression unavailable: ${name}`);
  const emitted = ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  return vm.runInNewContext(emitted, bindings);
}
const schools = new Map([[7, { id: 7, slug: "school-a", isActive: true, ownerId: 20, cmeEnabled: false }], [8, { id: 8, slug: "school-b", isActive: true, ownerId: 30, cmeEnabled: true }], [9, { id: 9, slug: "inactive", isActive: false, ownerId: 40, cmeEnabled: false }]]);
const m = { getDb: vi.fn(), getOrgById: vi.fn(), getOrgBySlug: vi.fn(), getOrgSubscription: vi.fn(), selected: vi.fn(), insert: vi.fn(), values: vi.fn(), update: vi.fn(), select: vi.fn() };
let actor = { id: 20, role: "org_admin" };
let requestedSchool = 7;
let persistedSchool = 7;
let membershipRole: string | null = "org_admin";
let directRows: unknown[] = [];
let queryParams: unknown[][] = [];
function db() {
  return {
    select: (...args: unknown[]) => {
      m.select(...args);
      const chain = {
        from: () => chain, innerJoin: () => chain,
        where: (predicate: Parameters<MySqlDialect["sqlToQuery"]>[0]) => {
          queryParams.push(new MySqlDialect().sqlToQuery(predicate).params);
          return chain;
        },
        limit: async () => membershipRole ? [{ role: membershipRole }] : [],
        then: (resolve: (rows: unknown[]) => unknown) => Promise.resolve(directRows).then(resolve),
      };
      return chain;
    },
    insert: (table: unknown) => { m.insert(table); return { values: (value: { userId: number; orgId: number }) => { m.values(value); return { onDuplicateKeyUpdate: async (change: unknown) => { m.update(change); persistedSchool = value.orgId; } }; } }; },
  };
}
function bindings() {
  const base = { z, TRPCError, protectedProcedure, eq, and, or, sql, organizations, orgMembers, orgLinks, userActiveOrg, getDb: m.getDb,
    getOrgById: m.getOrgById, getOrgBySlug: m.getOrgBySlug, getOrgSubscription: m.getOrgSubscription,
    getOrgIdForUserWithFallback: m.selected,
    require: (name: string) => { if (name === "@trpc/server") return { TRPCError }; throw new Error(`Unexpected test import: ${name}`); },
    course360LaunchTenantOrgDto: (org: unknown) => org,
    course360LaunchTenantSubscriptionDto: (subscription: unknown) => subscription,
    getEffectiveSubscriptionPlan: (plan: string) => plan,
    cmePlanAllowed: (subscription: { plan?: string } | null) => subscription?.plan === "pro" || subscription?.plan === "enterprise",
  };
  const requireOrgAdmin = expression("./db.ts", "requireOrgAdmin", base);
  const exactAdmin = expression("./lib/course360LaunchTenantSecurity.ts", "course360LaunchTenantExactAdmin", { ...base, requireOrgAdmin });
  return { ...base, course360LaunchTenantExactAdmin: exactAdmin };
}
function caller() {
  const b = bindings();
  const procedures = { setActiveOrg: expression("./routers.ts", "setActiveOrg", b, "orgs"), myContext: expression("./routers.ts", "myContext", b, "orgs") };
  return router(procedures).createCaller({ user: actor, req: { headers: {} }, res: {} } as never);
}
beforeEach(() => {
  vi.clearAllMocks(); actor = { id: 20, role: "org_admin" }; requestedSchool = 7; persistedSchool = 7; membershipRole = "org_admin"; directRows = []; queryParams = [];
  m.getDb.mockImplementation(async () => db());
  m.getOrgById.mockImplementation(async (id: number) => schools.get(id));
  m.getOrgBySlug.mockImplementation(async (slug: string) => [...schools.values()].find(org => org.slug === slug));
  m.getOrgSubscription.mockImplementation(async (id: number) => ({ orgId: id, plan: id === 7 ? "starter" : "pro", status: "active" }));
  m.selected.mockImplementation(async () => persistedSchool);
});

describe("actual organization switch and context handlers", () => {
  it.each(["site_owner", "site_admin"])("%s switches to an active school without membership or login and context becomes exactly that school", async role => {
    actor = { id: 1, role }; membershipRole = null;
    const c = caller();
    expect(await c.setActiveOrg({ orgId: 8 })).toEqual({ ok: true });
    expect(m.values).toHaveBeenCalledWith({ userId: 1, orgId: 8 });
    expect(m.update).toHaveBeenCalledWith({ set: { orgId: 8 } });
    const context = await c.myContext();
    expect(context).toMatchObject({ org: { id: 8, slug: "school-b", ownerId: 30 }, role, cmeEnabled: true, subscription: { orgId: 8, plan: "pro" } });
    expect(m.getOrgSubscription).toHaveBeenCalledWith(8);
    expect(m.select).not.toHaveBeenCalled();
    expect(actor).toEqual({ id: 1, role });
  });
  it.each(["org_admin", "org_super_admin"])("%s may switch only with an exact target administrator membership", async role => {
    actor = { id: 20, role }; membershipRole = role;
    expect(await caller().setActiveOrg({ orgId: 7 })).toEqual({ ok: true });
    expect(queryParams).toEqual(expect.arrayContaining([expect.arrayContaining([20, 7, true]), expect.arrayContaining([7, 20])]));
    m.values.mockClear(); membershipRole = null; requestedSchool = 8;
    await expect(caller().setActiveOrg({ orgId: requestedSchool })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.values).not.toHaveBeenCalled(); expect(persistedSchool).toBe(7);
  });
  it.each(["member", "user", "sub_admin"])("%s cannot switch, even with a learner/sub-admin membership", async role => {
    actor = { id: 20, role }; membershipRole = role;
    await expect(caller().setActiveOrg({ orgId: 8 })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.values).not.toHaveBeenCalled(); expect(persistedSchool).toBe(7);
  });
  it.each(["site_owner", "site_admin", "org_admin"])("%s cannot switch to an inactive or nonexistent school", async role => {
    actor = { id: 20, role };
    for (const orgId of [9, 999]) await expect(caller().setActiveOrg({ orgId })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(m.values).not.toHaveBeenCalled();
  });
  it("unauthenticated switch is denied by the actual protected-procedure middleware", async () => {
    const b = bindings(); const c = router({ switch: expression("./routers.ts", "setActiveOrg", b, "orgs") }).createCaller({ user: null, req: { headers: {} }, res: {} } as never);
    await expect(c.switch({ orgId: 8 })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(m.getDb).not.toHaveBeenCalled();
  });
  it("platform support explicit host context never falls back to its saved or member school", async () => {
    actor = { id: 1, role: "site_owner" }; persistedSchool = 7;
    expect(await caller().myContext({ subdomain: "school-b" })).toMatchObject({ org: { id: 8 }, subscription: { orgId: 8 } });
    expect(m.selected).not.toHaveBeenCalled(); expect(m.getOrgById).not.toHaveBeenCalled();
    expect(await caller().myContext({ subdomain: "missing" })).toBeNull();
    expect(await caller().myContext({ subdomain: "inactive" })).toBeNull();
  });
  it("ordinary member explicit foreign host context remains null, not another school or support access", async () => {
    actor = { id: 20, role: "member" }; directRows = [{ org: schools.get(7), role: "member" }];
    // No accepted links are returned by the single-row lookup.
    membershipRole = null;
    expect(await caller().myContext({ subdomain: "school-b" })).toBeNull();
    expect(m.getOrgSubscription).not.toHaveBeenCalled();
  });
});

function request(hostname: string, headers: Record<string, string | undefined> = {}) {
  return { hostname, protocol: "https", headers } as never;
}
describe("actual session-cookie host policy", () => {
  it("validated Course360 Worker school requests get shared Course360 cookie options", () => {
    expect(getSessionCookieOptions(request("scormhost-fjxmsdmk.manus.space", { "cf-worker": "course360.app", "x-course360-original-host": "school-a.course360.app" }))).toMatchObject({ domain: ".course360.app", secure: true, httpOnly: true, path: "/" });
  });
  it("actual direct-auth serializer emits Course360 domain + Lax cookies on the validated Worker route, and a separate host-only cookie", () => {
    const b = { getSessionCookieOptions, process: { env: { NODE_ENV: "production" } }, COOKIE_NAME: "teachific_session", COOKIE_MAX_AGE: 2592000, SESSION_COOKIE_VARIANTS: ["teachific_session", "teachific_session_lax", "teachific_session_host"] };
    const serializeCookie = expression("./customAuthRouter.ts", "serializeCookie", b);
    const serialize = expression("./customAuthRouter.ts", "serializeAuthSessionCookies", { ...b, serializeCookie });
    const cookies = serialize("synthetic-test-session", request("scormhost-fjxmsdmk.manus.space", { "cf-worker": "course360.app", "x-course360-original-host": "school-a.course360.app" })) as string[];
    const issued = cookies.filter(cookie => cookie.includes("Max-Age=2592000"));
    expect(issued).toHaveLength(3);
    expect(issued[0]).toContain("Domain=.course360.app"); expect(issued[0]).toContain("Secure");
    expect(issued[1]).toContain("SameSite=Lax"); expect(issued[1]).toContain("Domain=.course360.app");
    expect(issued[2]).not.toContain("Domain=");
    expect(cookies.filter(cookie => cookie.includes("Max-Age=0"))).toHaveLength(3);
  });
  it.each([
    ["scormhost-fjxmsdmk.manus.space", { "x-course360-original-host": "school-a.course360.app" }],
    ["scormhost-fjxmsdmk.manus.space", { "cf-worker": "evil.example", "x-course360-original-host": "school-a.course360.app" }],
    ["other.manus.space", { "cf-worker": "course360.app", "x-course360-original-host": "school-a.course360.app" }],
    ["scormhost-fjxmsdmk.manus.space", { "cf-worker": "course360.app", "x-course360-original-host": "nested.school-a.course360.app" }],
    ["custom.example", { "x-forwarded-host": "course360.app", "cf-worker": "course360.app", "x-course360-original-host": "school-a.course360.app" }],
    ["school-a.course360.app.evil.example", {}], ["teachific.app", {}],
  ])("untrusted or unrelated host %s remains host-only", (hostname, headers) => {
    expect(getSessionCookieOptions(request(hostname, headers)).domain).toBeUndefined();
  });
  it("direct platform domain sharing and custom host isolation are unchanged", () => {
    expect(getSessionCookieOptions(request("course360.app")).domain).toBe(".course360.app");
    expect(getSessionCookieOptions(request("school-a.course360.app")).domain).toBe(".course360.app");
    expect(getSessionCookieOptions(request("learn.customer.example")).domain).toBeUndefined();
  });
});

describe("actual session boundary", () => {
  it("actual session validator returns the same persisted identity before and after an organization preference change", async () => {
    const identity = { id: 1, role: "site_admin" };
    const record = { userId: 1, revision: 2, credentialTag: "synthetic-credential-tag", expiresAt: new Date(Date.now() + 60000), revokedAt: null };
    const sessionsTable = { tokenHash: "hash" };
    const usersTable = { id: "user-id" };
    const db = { select: () => {
      let table: unknown;
      const chain = { from: (value: unknown) => { table = value; return chain; }, where: () => chain, for: () => chain, limit: async () => table === sessionsTable ? [record] : [identity] };
      return chain;
    } };
    const validate = expression("./lib/course360LaunchAuth.ts", "validateCourse360Session", { database: async () => db, sessions: sessionsTable, users: usersTable, eq: () => true, course360AuthHash: () => "synthetic-hash", authState: async () => ({ revision: 2 }), course360CredentialTag: () => "synthetic-credential-tag" });
    expect(await validate("c360s1.synthetic")).toEqual(identity);
    persistedSchool = 8;
    expect(await validate("c360s1.synthetic")).toEqual(identity);
    expect(record.revokedAt).toBeNull(); expect(record.revision).toBe(2);
  });
});

describe("switch destination and login-loop policy", () => {
  it.each(["site_owner", "site_admin"])("%s on the platform root keeps its existing session and selects context through a full same-host reload", role => {
    expect(course360PlatformOrgSwitchDestination(role, "school-b", { hostname: "course360.app", protocol: "https:" })).toBe("/lms");
  });
  it.each(["preview.manus.space", "preview.manus.computer", "preview.up.railway.app", "learn.customer.example", "localhost"])("host-only login at %s never navigates support to another registrable domain", hostname => {
    expect(course360PlatformOrgSwitchDestination("site_owner", "school-b", { hostname, protocol: "https:" })).toBe("/lms");
  });
  it("approved platform school switches still change the exact host for support and authorized school admins", () => {
    expect(course360PlatformOrgSwitchDestination("site_owner", "school-b", { hostname: "school-a.course360.app", protocol: "https:" })).toBe("https://school-b.course360.app/lms");
    expect(course360PlatformOrgSwitchDestination("org_admin", "school-b", { hostname: "course360.app", protocol: "https:" })).toBe("https://school-b.course360.app/lms");
  });
  it("invalid slugs cannot inject a destination hostname", () => {
    expect(() => course360PlatformOrgSwitchDestination("org_admin", "evil.example/path", { hostname: "course360.app", protocol: "https:" })).toThrow("Invalid organization hostname");
  });
  it.each(["/login", "/login/", "/register", "/account-setup", "/forgot-password", "/reset-password", "/verify-email", "/magic-link/verify"])("unauthorized background errors never reload active auth/recovery page %s", pathname => {
    expect(course360PlatformOrgSwitchLoginRedirect(pathname, "?returnPath=%2Flms")).toBeNull();
  });
  it("a protected-page failure goes to login once and retains only a safe internal destination", () => {
    expect(course360PlatformOrgSwitchLoginRedirect("/lms/courses", "?page=2")).toBe("/login?returnPath=%2Flms%2Fcourses%3Fpage%3D2");
    expect(course360PlatformOrgSwitchLoginRedirect("//evil.example")).toBe("/login");
  });
  it("actual bootstrap unauthorized callback does not reload login on repeated stale protected-query failures", () => {
    const location = { pathname: "/login", search: "?returnPath=%2Flms", href: "unchanged" };
    const callback = expression("../client/src/AppBootstrap.tsx", "redirectToLoginIfUnauthorized", { TRPCClientError, UNAUTHED_ERR_MSG, window: { location }, course360PlatformOrgSwitchLoginRedirect });
    callback(new TRPCClientError(UNAUTHED_ERR_MSG)); callback(new TRPCClientError(UNAUTHED_ERR_MSG));
    expect(location.href).toBe("unchanged");
    location.pathname = "/lms/courses"; location.search = "?page=2";
    callback(new TRPCClientError(UNAUTHED_ERR_MSG));
    expect(location.href).toBe("/login?returnPath=%2Flms%2Fcourses%3Fpage%3D2");
  });
  it.each(["site_owner", "site_admin"])("actual %s login-success callback seeds identity and returns from school to shared-cookie platform root without selecting another tenant", role => {
    const location = { hostname: "school-b.course360.app", protocol: "https:", port: "", origin: "https://school-b.course360.app", href: "" };
    const setData = vi.fn(); const store = vi.fn(); const navigate = vi.fn();
    const b = { window: { location }, utils: { auth: { me: { setData } } }, localStorage: { setItem: store }, CACHE_KEY: "synthetic-auth-cache", returnTo: "/lms", getCourse360MainAppReturnUrl: () => null, getSubdomain: () => "school-b", navigate };
    const rootUrl = expression("../client/src/pages/auth/LoginPage.tsx", "getRootAppUrl", b);
    const success = expression("../client/src/pages/auth/LoginPage.tsx", "onSuccess", { ...b, getRootAppUrl: rootUrl }, "login");
    const user = { id: 1, role };
    success({ user, orgSlug: "other-school" });
    expect(setData).toHaveBeenCalledWith(undefined, user); expect(location.href).toBe("https://course360.app/lms");
    expect(navigate).not.toHaveBeenCalled(); expect(m.values).not.toHaveBeenCalled();
  });
});
