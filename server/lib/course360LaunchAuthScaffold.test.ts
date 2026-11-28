import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { SignJWT } from "jose";
import { users } from "../../drizzle/schema";
import { course360LaunchAuthTestDb } from "./course360LaunchAuthTestDb";
import { course360AuthSessions as sessions } from "./course360LaunchAuthTables";
import { sdk } from "../_core/sdk";
import { ENV } from "../_core/env";
import { registerOAuthRoutes } from "../_core/oauth";
import { revokeCourse360UserSessions } from "./course360LaunchAuth";
const dependencies = vi.hoisted(() => ({ db: null as any, provider: vi.fn(), upsert: vi.fn(), createOrg: vi.fn(), member: vi.fn() }));
vi.mock("axios", () => ({ default: { create: () => ({ post: dependencies.provider }) } }));
vi.mock("../db", () => ({ getDb: async () => dependencies.db,
  getUserByOpenId: async (id: string) => dependencies.db?.rows(users).find((row: any) => row.openId === id), upsertUser: dependencies.upsert, createOrg: dependencies.createOrg, addOrgMember: dependencies.member }));
let db: ReturnType<typeof course360LaunchAuthTestDb>;
const original = { appId: ENV.appId, cookieSecret: ENV.cookieSecret, ownerOpenId: ENV.ownerOpenId };
const fixture = (id = 7, role = "user") => ({ id, openId: `fixture_${id}`, name: "Synthetic owner", email: `user${id}@example.test`, role, passwordHash: "synthetic", emailVerified: true });
const req = (cookie: string) => ({ headers: { cookie: `app_session_id=${cookie}` } } as any);
async function legacy(openId: string, extra = {}) { return new SignJWT({ openId, appId: "fixture-app", name: "Legacy fixture", ...extra }).setProtectedHeader({ alg: "HS256" }).setExpirationTime(Math.floor(Date.now() / 1000) + 3600).sign(new TextEncoder().encode("synthetic-scaffold-test-key")); }
beforeEach(() => { vi.stubEnv("JWT_SECRET", "synthetic-scaffold-test-key"); Object.assign(ENV, { appId: "fixture-app", cookieSecret: "synthetic-scaffold-test-key", ownerOpenId: "fixture_7" }); db = course360LaunchAuthTestDb(); dependencies.db = db; db.seed(users, [fixture(7, "site_owner"), fixture(8)]); vi.clearAllMocks(); });
afterEach(() => { vi.unstubAllEnvs(); Object.assign(ENV, original); });

describe("Course360 launch isolated residual scaffold sessions", () => {
  it("locally issued SDK cookies are hashed, revocable and rotate even in one second", async () => {
    const a = await sdk.createSessionToken("fixture_8", { name: "Fixture" }), b = await sdk.createSessionToken("fixture_8", { name: "Fixture" });
    expect(a).not.toBe(b); expect(JSON.stringify(db.rows(sessions))).not.toContain(a);
    expect(await sdk.authenticateRequest(req(a))).toMatchObject({ id: 8 });
    await revokeCourse360UserSessions(8); await expect(sdk.authenticateRequest(req(a))).rejects.toThrow("Session revoked");
  });
  it("valid pre-repair known SDK session survives with no backfill until exact identity recovery", async () => {
    const token = await legacy("fixture_8"); expect(await sdk.authenticateRequest(req(token))).toMatchObject({ id: 8 });
    expect(db.rows(sessions)).toHaveLength(0); expect(dependencies.provider).not.toHaveBeenCalled(); expect(dependencies.upsert).not.toHaveBeenCalled();
    await revokeCourse360UserSessions(8); await expect(sdk.authenticateRequest(req(token))).rejects.toThrow("Session revoked");
  });
  it("unknown customer OAuth identity is never fetched or provisioned by context", async () => {
    await expect(sdk.authenticateRequest(req(await legacy("unknown-customer")))).rejects.toThrow("User not found");
    expect(dependencies.provider).not.toHaveBeenCalled(); expect(dependencies.upsert).not.toHaveBeenCalled();
  });
  it("approved cron JWT still goes through dedicated provider JWT/task verification without DB provisioning", async () => {
    dependencies.provider.mockResolvedValue({ data: { openId: "cron_fixture", taskUid: "approved-task", name: "Scheduled fixture" } });
    const user = await sdk.authenticateRequest(req(await legacy("cron_fixture")));
    expect(user).toMatchObject({ id: -1, isCron: true, taskUid: "approved-task" }); expect(dependencies.provider).toHaveBeenCalledTimes(1); expect(dependencies.upsert).not.toHaveBeenCalled();
  });
  it("cron JWT without task authority fails", async () => {
    dependencies.provider.mockResolvedValue({ data: { openId: "cron_fixture" } });
    await expect(sdk.authenticateRequest(req(await legacy("cron_fixture")))).rejects.toThrow("task_uid");
  });
  it("impersonation is retained only with current platform authority", async () => {
    const token = await sdk.createImpersonationToken("fixture_8", "Fixture", "fixture_7");
    expect(await sdk.authenticateRequest(req(token))).toMatchObject({ id: 8, impersonatedBy: "fixture_7" });
    db.rows(users)[0].role = "user"; await expect(sdk.authenticateRequest(req(token))).rejects.toThrow();
  });
  it("administrator all-device recovery revokes both new and legacy impersonation credentials", async () => {
    const current = await sdk.createImpersonationToken("fixture_8", "Fixture", "fixture_7");
    const old = await legacy("fixture_8", { impersonatedBy: "fixture_7" });
    expect(await sdk.authenticateRequest(req(current))).toMatchObject({ id: 8 });
    expect(await sdk.authenticateRequest(req(old))).toMatchObject({ id: 8 });
    await revokeCourse360UserSessions(7);
    await expect(sdk.authenticateRequest(req(current))).rejects.toThrow();
    await expect(sdk.authenticateRequest(req(old))).rejects.toThrow();
    const next = await sdk.createImpersonationToken("fixture_8", "Fixture", "fixture_7");
    expect(await sdk.authenticateRequest(req(next))).toMatchObject({ id: 8 });
  });
  it("JWT for a different app is rejected before identity lookup", async () => {
    expect(await sdk.verifySession(await legacy("fixture_8", { appId: "different-app" }))).toBeNull();
  });
});

describe("Course360 launch OAuth callback isolation", () => {
  function callback() { let handler: any; registerOAuthRoutes({ get: (_path: string, value: any) => { handler = value; } } as any); return handler; }
  function response() { const res: any = { status: vi.fn(() => res), json: vi.fn(), redirect: vi.fn(), cookie: vi.fn() }; return res; }
  const request = () => ({ hostname: "course360.app", protocol: "https", headers: {}, query: { code: "synthetic-code", state: Buffer.from("https://course360.app/api/oauth/callback").toString("base64") } } as any);
  it("alternate customer callback cannot upsert or create a free personal workspace", async () => {
    dependencies.provider.mockResolvedValueOnce({ data: { accessToken: "synthetic-only" } }).mockResolvedValueOnce({ data: { openId: "new-customer", name: "Synthetic", email: "new@example.test" } });
    const res = response(); await callback()(request(), res);
    expect(res.redirect).toHaveBeenCalledWith(302, "/login?error=use_course360_signin"); expect(res.cookie).not.toHaveBeenCalled(); expect(dependencies.upsert).not.toHaveBeenCalled(); expect(dependencies.createOrg).not.toHaveBeenCalled(); expect(dependencies.member).not.toHaveBeenCalled();
  });
  it("existing configured platform owner retains operational callback without identity mutation", async () => {
    dependencies.provider.mockResolvedValueOnce({ data: { accessToken: "synthetic-only" } }).mockResolvedValueOnce({ data: { openId: "fixture_7", name: "Changed provider name", email: "changed@example.test" } });
    const res = response(); await callback()(request(), res);
    expect(res.cookie).toHaveBeenCalledWith("app_session_id", expect.any(String), expect.objectContaining({ httpOnly: true, secure: true })); expect(res.redirect).toHaveBeenCalledWith(302, "/");
    expect(db.rows(users)[0].email).toBe("user7@example.test"); expect(dependencies.upsert).not.toHaveBeenCalled();
  });
  it("configured owner identifier without an existing platform owner cannot bootstrap privilege", async () => {
    db.rows(users)[0].role = "user";
    dependencies.provider.mockResolvedValueOnce({ data: { accessToken: "synthetic-only" } }).mockResolvedValueOnce({ data: { openId: "fixture_7" } });
    const res = response(); await callback()(request(), res); expect(res.status).toHaveBeenCalledWith(403); expect(res.cookie).not.toHaveBeenCalled();
  });
  it("foreign callback state fails before provider exchange", async () => {
    const requestValue = request(); requestValue.query.state = Buffer.from("https://evil.example/api/oauth/callback").toString("base64");
    const res = response(); await callback()(requestValue, res); expect(res.status).toHaveBeenCalledWith(400); expect(dependencies.provider).not.toHaveBeenCalled();
  });
});
