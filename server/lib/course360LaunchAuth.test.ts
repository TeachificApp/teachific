import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { users, magicLinkTokens } from "../../drizzle/schema";
import { course360AuthSessions as sessions, course360AuthState as state, course360AuthTokens as tokens, course360AuthEvents as events, course360AuthLimits as limits } from "./course360LaunchAuthTables";
import { course360LaunchAuthTestDb } from "./course360LaunchAuthTestDb";
import { completeCourse360MailboxProof, consumeCourse360AuthToken, course360AuthHash, course360CredentialTag, createCourse360Session, isCourse360MailboxPending, issueCourse360AuthToken, markCourse360MailboxPending, revokeCourse360SessionToken, revokeCourse360UserSessions, safeCourse360AuthRedirect, validateCourse360Session } from "./course360LaunchAuth";
import { course360AuthLimitKeys, enforceCourse360AuthLimit, observeCourse360AuthDelivery, recordCourse360AuthEvent } from "./course360LaunchAuthSecurity";
import { verifySessionToken, signSessionToken, course360SessionCookieValues, resolveTeachificSession, createContext } from "../_core/context";
import { clearCourse360SessionCookies } from "../_core/cookies";
const dependencies = vi.hoisted(() => ({ db: null as any }));
vi.mock("../db", () => ({ getDb: async () => dependencies.db, getUserByOpenId: async (id: string) => dependencies.db?.rows(users).find((u: any) => u.openId === id) }));
vi.mock("../_core/sdk", () => ({ sdk: { authenticateRequest: vi.fn(async () => { throw new Error("no scaffold"); }), verifySession: vi.fn(async () => null) } }));
const req = { hostname: "school.course360.app", protocol: "https", ip: "192.0.2.1", socket: { remoteAddress: "192.0.2.1" }, headers: { "user-agent": "Synthetic auth test" } } as any;
let db: ReturnType<typeof course360LaunchAuthTestDb>;
const fixture = (id = 7) => ({ id, openId: `fixture_${id}`, email: `person${id}@example.test`, passwordHash: "synthetic-hash", role: "user", emailVerified: true, emailVerificationToken: null, resetToken: null });
beforeEach(() => { vi.stubEnv("JWT_SECRET", "synthetic-test-signing-key-not-a-secret"); db = course360LaunchAuthTestDb(); dependencies.db = db; db.seed(users, [fixture(), fixture(8)]); });
afterEach(() => { vi.unstubAllEnvs(); });
const redeem = (raw: string, purpose: any) => consumeCourse360AuthToken(raw, purpose, async (_tx, user) => user.id);

describe("Course360 launch revocable sessions", () => {
  it("stores only a hash and resolves a newly issued opaque session", async () => {
    const token = await createCourse360Session(7);
    expect(token).toMatch(/^c360s1\.[0-9a-f]{64}$/);
    expect(JSON.stringify(db.rows(sessions))).not.toContain(token);
    expect(await validateCourse360Session(token)).toMatchObject({ id: 7 });
  });
  it("revokes one copied current-device token without logging out another device", async () => {
    const [a, b] = await Promise.all([createCourse360Session(7), createCourse360Session(7)]);
    await revokeCourse360SessionToken(a);
    expect(await validateCourse360Session(a)).toBeNull();
    expect(await validateCourse360Session(b)).toMatchObject({ id: 7 });
  });
  it("all-device revocation affects only the exact identity and prevents old legacy signatures", async () => {
    const [a, b] = await Promise.all([createCourse360Session(7), createCourse360Session(8)]);
    const legacy = signSessionToken({ userId: 7, ts: Date.now() - 1000 });
    expect(await validateCourse360Session(legacy, verifySessionToken(legacy)!)).toMatchObject({ id: 7 });
    await revokeCourse360UserSessions(7);
    expect(await validateCourse360Session(a)).toBeNull();
    expect(await validateCourse360Session(legacy, verifySessionToken(legacy)!)).toBeNull();
    expect(await validateCourse360Session(b)).toMatchObject({ id: 8 });
    expect(await validateCourse360Session(await createCourse360Session(7))).toMatchObject({ id: 7 });
  });
  it("preserves a valid untouched legacy signature with no state backfill", async () => {
    const token = signSessionToken({ userId: 7, ts: Date.now() - 1000 });
    expect(await resolveTeachificSession(`teachific_session_lax=${token}`)).toMatchObject({ id: 7 });
    expect(db.rows(state)).toHaveLength(0); expect(db.rows(sessions)).toHaveLength(0);
    await revokeCourse360SessionToken(token, verifySessionToken(token)!);
    expect(await resolveTeachificSession(`teachific_session=${token}`)).toBeNull();
  });
  it.each(["passwordHash", "email", "role"])("credential-tag invalidation catches changed %s", async field => {
    const token = await createCourse360Session(7); db.rows(users)[0][field] = "changed";
    expect(await validateCourse360Session(token)).toBeNull();
  });
  it("rejects sessions established from a stale verified credential snapshot", async () => {
    const tag = course360CredentialTag(fixture() as any); db.rows(users)[0].passwordHash = "changed";
    await expect(createCourse360Session(7, tag)).rejects.toThrow("Credentials changed"); expect(db.rows(sessions)).toHaveLength(0);
  });
  it("rejects expired, unknown, malformed and unavailable-revocation-store sessions", async () => {
    const token = await createCourse360Session(7); db.rows(sessions)[0].expiresAt = new Date(0);
    expect(await validateCourse360Session(token)).toBeNull(); expect(await validateCourse360Session("c360s1.unknown")).toBeNull();
    dependencies.db = null; expect(await resolveTeachificSession(`teachific_session=${token}`)).toBeNull();
  });
  it("parses duplicate variants safely and ignores malformed percent encoding", () => {
    expect(course360SessionCookieValues("teachific_session=%ZZ; teachific_session=a; teachific_session_host=a; teachific_session_lax=b")).toEqual(["a", "b"]);
  });
  it.each([undefined, "bad", NaN, Infinity, -1, Date.now() + 120000, Date.now() - 31 * 86400000])("rejects invalid legacy timestamp %s", ts => {
    const data = Buffer.from(JSON.stringify({ userId: 7, ts })).toString("base64url");
    const token = `${data}.${createHmac("sha256", process.env.JWT_SECRET!).update(data).digest("base64url")}`;
    expect(verifySessionToken(token)).toBeNull();
  });
  it("signing refuses empty configuration rather than using an empty key", () => {
    vi.stubEnv("JWT_SECRET", ""); expect(() => signSessionToken({ userId: 7, ts: Date.now() })).toThrow();
  });
  it("context prefers direct auth and does not call SDK for a valid direct session", async () => {
    const { sdk } = await import("../_core/sdk"); vi.mocked(sdk.authenticateRequest).mockClear();
    const token = await createCourse360Session(7);
    const context = await createContext({ req: { ...req, headers: { cookie: `teachific_session=${token}` } }, res: {} } as any);
    expect(context.user?.id).toBe(7); expect(sdk.authenticateRequest).not.toHaveBeenCalled();
  });
  it.each(["school.course360.app", "course360.app", "courses.example.test"])("clears supported cookies and revokes replay at %s", async hostname => {
    const token = await createCourse360Session(7), calls: any[] = [];
    await clearCourse360SessionCookies({ ...req, hostname, headers: { cookie: `teachific_session_host=${token}` } }, { clearCookie: (name: string, options: any) => calls.push({ name, options }) } as any);
    expect(new Set(calls.map(c => c.name))).toEqual(new Set(["teachific_session", "teachific_session_lax", "teachific_session_host", "app_session_id", "app_original_session_id"]));
    expect(calls.every(c => c.options.httpOnly && c.options.secure && c.options.path === "/")).toBe(true);
    expect(await validateCourse360Session(token)).toBeNull();
    if (hostname.endsWith("course360.app")) expect(calls.some(c => c.options.domain === ".course360.app")).toBe(true);
    else expect(calls.every(c => !c.options.domain)).toBe(true);
  });
  it("clears browser cookies even if durable revocation is unavailable", async () => {
    const token = await createCourse360Session(7); dependencies.db = null; const clearCookie = vi.fn();
    await expect(clearCourse360SessionCookies({ ...req, headers: { cookie: `teachific_session=${token}` } }, { clearCookie } as any)).rejects.toThrow();
    expect(clearCookie).toHaveBeenCalled();
  });
});

describe("Course360 launch purpose-bound one-time links", () => {
  it.each(["verify_email", "magic_login", "reset_password", "setup_password"] as const)("stores only digest and atomically consumes %s exactly once", async purpose => {
    const raw = await issueCourse360AuthToken({ userId: 7, purpose });
    expect(JSON.stringify(db.rows(tokens))).not.toContain(raw); expect(db.rows(tokens)[0].tokenHash).toBe(course360AuthHash(`${purpose}:${raw}`));
    const results = await Promise.allSettled([redeem(raw, purpose), redeem(raw, purpose)]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1); expect(results.filter(r => r.status === "rejected")).toHaveLength(1);
  });
  it("wrong-purpose redemption cannot consume the correct link", async () => {
    const raw = await issueCourse360AuthToken({ userId: 7, purpose: "verify_email" });
    await expect(redeem(raw, "magic_login")).rejects.toThrow(); expect(await redeem(raw, "verify_email")).toBe(7);
  });
  it("password endpoint accepts setup and reset links but never verification or sign-in links", async () => {
    for (const purpose of ["setup_password", "reset_password"] as const) expect(await redeem(await issueCourse360AuthToken({ userId: 7, purpose }), "password")).toBe(7);
    await expect(redeem(await issueCourse360AuthToken({ userId: 7, purpose: "magic_login" }), "password")).rejects.toThrow();
  });
  it.each(["expiresAt", "usedAt", "revokedAt"])("rejects %s without consuming", async field => {
    const raw = await issueCourse360AuthToken({ userId: 7, purpose: "magic_login" });
    db.rows(tokens)[0][field] = new Date(0); await expect(redeem(raw, "magic_login")).rejects.toThrow();
  });
  it("rotating one purpose rejects the old link, retains other purposes and exact other identity", async () => {
    const a = await issueCourse360AuthToken({ userId: 7, purpose: "reset_password" });
    const b = await issueCourse360AuthToken({ userId: 7, purpose: "verify_email" });
    const c = await issueCourse360AuthToken({ userId: 8, purpose: "reset_password" });
    const next = await issueCourse360AuthToken({ userId: 7, purpose: "reset_password" });
    await expect(redeem(a, "password")).rejects.toThrow(); expect(await redeem(next, "password")).toBe(7); expect(await redeem(b, "verify_email")).toBe(7); expect(await redeem(c, "password")).toBe(8);
  });
  it("authorized credential revocation invalidates outstanding links without deleting other users", async () => {
    const a = await issueCourse360AuthToken({ userId: 7, purpose: "magic_login" }); const b = await issueCourse360AuthToken({ userId: 8, purpose: "magic_login" });
    await revokeCourse360UserSessions(7); await expect(redeem(a, "magic_login")).rejects.toThrow(); expect(await redeem(b, "magic_login")).toBe(8);
    expect(db.rows(tokens)).toHaveLength(2);
  });
  it.each(["passwordHash", "email", "role"])("new links fail if bound %s changes", async field => {
    const raw = await issueCourse360AuthToken({ userId: 7, purpose: "magic_login" }); db.rows(users)[0][field] = "changed"; await expect(redeem(raw, "magic_login")).rejects.toThrow();
  });
  it("rolls back consumption when the security operation fails", async () => {
    const raw = await issueCourse360AuthToken({ userId: 7, purpose: "reset_password" });
    await expect(consumeCourse360AuthToken(raw, "password", async () => { throw new Error("synthetic failure"); })).rejects.toThrow("synthetic failure");
    expect(await redeem(raw, "password")).toBe(7);
  });
  it.each(["reset", "verify"])("existing valid raw %s link is atomic without backfill", async kind => {
    const raw = `legacy-${kind}`, tokenColumn = kind === "reset" ? "resetToken" : "emailVerificationToken", expiryColumn = kind === "reset" ? "resetTokenExpiry" : "emailVerificationExpiry";
    db.rows(users)[0][tokenColumn] = raw; db.rows(users)[0][expiryColumn] = new Date(Date.now() + 86400000);
    const purpose = kind === "reset" ? "password" : "verify_email";
    const results = await Promise.allSettled([redeem(raw, purpose), redeem(raw, purpose)]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1); expect(db.rows(tokens)).toHaveLength(0);
    expect(db.journal.some(j => j.sql.includes(`\`${tokenColumn}\` = ?`) && j.sql.includes(`\`${expiryColumn}\` > ?`))).toBe(true);
  });
  it.each([null, new Date(0)])("rejects legacy reset link without valid expiry %s", expiry => {
    db.rows(users)[0].resetToken = "legacy"; db.rows(users)[0].resetTokenExpiry = expiry; return expect(redeem("legacy", "password")).rejects.toThrow();
  });
  it("legacy magic token with null user binding resolves only existing matching identity once", async () => {
    db.seed(magicLinkTokens, [{ id: 1, token: "legacy-magic", email: fixture().email, userId: null, usedAt: null, createdAt: new Date(Date.now() - 1000), expiresAt: new Date(Date.now() + 60000) }]);
    const results = await Promise.allSettled([redeem("legacy-magic", "magic_login"), redeem("legacy-magic", "magic_login")]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
  });
  it("legacy magic is revoked for this identity only by all-device recovery", async () => {
    db.seed(magicLinkTokens, [7, 8].map(id => ({ id, token: `old-${id}`, email: fixture(id).email, userId: id, usedAt: null, createdAt: new Date(Date.now() - 1000), expiresAt: new Date(Date.now() + 60000) })));
    await revokeCourse360UserSessions(7); await expect(redeem("old-7", "magic_login")).rejects.toThrow(); expect(await redeem("old-8", "magic_login")).toBe(8); expect(db.rows(magicLinkTokens)).toHaveLength(2);
  });
  it("self-learner mailbox pending is durable and cleared only by mailbox proof", async () => {
    db.rows(users)[0].emailVerified = false; await markCourse360MailboxPending(db, 7); await revokeCourse360UserSessions(7);
    expect(await isCourse360MailboxPending(7)).toBe(true); expect(db.rows(users)[0].emailVerified).toBe(false);
    await completeCourse360MailboxProof(db, 7); expect(await isCourse360MailboxPending(7)).toBe(false); expect(db.rows(users)[0].emailVerified).toBe(true);
  });
  it("preserves legacy self pending marker when rotating away raw verification link", async () => {
    db.rows(users)[0].emailVerified = false; db.rows(users)[0].emailVerificationToken = "legacy";
    await issueCourse360AuthToken({ userId: 7, purpose: "verify_email" });
    expect(await isCourse360MailboxPending(7)).toBe(true); expect(db.rows(users)[0].emailVerificationToken).toBeNull();
    expect(await isCourse360MailboxPending(8)).toBe(false);
  });
  it.each(["https://evil.test", "//evil.test", "/\\evil.test", "/ok\nwrong"])("refuses external or unsafe redirect %s", value => { expect(safeCourse360AuthRedirect(value)).toBeNull(); });
  it("retains safe relative redirect", () => { expect(safeCourse360AuthRedirect("/learn/7?welcome=1")).toBe("/learn/7?welcome=1"); });
});

describe("Course360 launch shared throttles and safe events", () => {
  it("uses identity plus trusted Express IP, never raw identity/IP as durable keys", () => {
    const keys = course360AuthLimitKeys(req, "login", fixture().email, 1700000000000); expect(keys).toHaveLength(2); expect(keys.every(k => /^[a-f0-9]{64}$/.test(k.bucket))).toBe(true);
    expect(course360AuthLimitKeys({ ...req, headers: { "x-forwarded-for": "fake" } }, "login", fixture().email, 1700000000000)).toEqual(keys);
  });
  it("counters persist across calls/restarts and commit denied attempts", async () => {
    for (let i = 0; i < 8; i++) await enforceCourse360AuthLimit(req, "forgot_password", fixture().email);
    await expect(enforceCourse360AuthLimit(req, "forgot_password", fixture().email)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    await expect(enforceCourse360AuthLimit(req, "forgot_password", fixture().email)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    expect(db.rows(limits).map((r: any) => r.count)).toEqual([10, 10]); expect(db.rows(events)).toHaveLength(2);
  });
  it("multi-instance concurrent limiter admissions allow exactly the bounded count", async () => {
    const results = await Promise.allSettled(Array.from({ length: 12 }, () => enforceCourse360AuthLimit(req, "request_magic", fixture().email)));
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(8);
  });
  it("records safe hashed identity/IP metadata with bounded 90-day retention", async () => {
    await recordCourse360AuthEvent(req, { method: "password", outcome: "failure", reason: "invalid_credentials", email: fixture().email });
    const row = db.rows(events)[0]; expect(JSON.stringify(row)).not.toContain(fixture().email); expect(JSON.stringify(row)).not.toContain(req.ip); expect(row.retainUntil - row.createdAt).toBe(90 * 86400000);
  });
  it.each([false, "throw"])("delivery %s is failure evidence, not an account discovery error", async result => {
    await observeCourse360AuthDelivery(req, "reset_delivery", 7, async () => { if (result === "throw") throw new Error("provider-secret-payload"); return false; });
    expect(db.rows(events)[0]).toMatchObject({ outcome: "failure", reason: "transport_failed" }); expect(JSON.stringify(db.rows(events))).not.toContain("provider-secret");
  });
});
