import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { users } from "../../drizzle/schema";
import { course360AuthSessions as sessions, course360AuthTokens as tokens, course360AuthEvents as events } from "./course360LaunchAuthTables";
import { course360LaunchAuthTestDb } from "./course360LaunchAuthTestDb";
import { customAuthRouter } from "../customAuthRouter";
import { createCourse360Session, issueCourse360AuthToken, markCourse360MailboxPending, validateCourse360Session } from "./course360LaunchAuth";
const dependencies = vi.hoisted(() => ({ db: null as any, sendEmail: vi.fn(async () => true), orgMember: vi.fn(async () => {}), scope: { id: 33, slug: "school", source: "course360_subdomain" } as any }));
vi.mock("../db", () => ({ getDb: async () => dependencies.db, getUserByOpenId: async (id: string) => dependencies.db?.rows(users).find((u: any) => u.openId === id), getPlatformSettings: async () => ({ allowPublicRegistration: true }), addOrgMember: dependencies.orgMember }));
vi.mock("../sendgrid", () => ({ sendEmail: dependencies.sendEmail }));
vi.mock("../_core/sdk", () => ({ sdk: { verifySession: vi.fn(async () => null), authenticateRequest: vi.fn(async () => null) } }));
vi.mock("bcryptjs", () => ({ default: { hash: vi.fn(async (value: string) => `fixture:${value}`), compare: vi.fn(async (value: string, hash: string) => hash === `fixture:${value}`) } }));
vi.mock("./publicOrgRequestScope", () => ({ resolvePublicOrganizationScope: async () => dependencies.scope }));
let db: ReturnType<typeof course360LaunchAuthTestDb>;
let res: any;
const identity = (id = 7) => ({ id, openId: `fixture_${id}`, email: `user${id}@example.test`, name: "Synthetic learner", role: "user", passwordHash: "fixture:existing-password", emailVerified: true, emailVerificationToken: null, resetToken: null });
const req = { hostname: "school.course360.app", protocol: "https", ip: "192.0.2.22", headers: {}, socket: { remoteAddress: "192.0.2.22" } } as any;
const caller = (user: any = null, request = req) => customAuthRouter.createCaller({ req: request, res, user } as any);
beforeEach(() => { vi.stubEnv("JWT_SECRET", "synthetic-auth-route-test-key"); db = course360LaunchAuthTestDb(); dependencies.db = db; db.seed(users, [identity(), identity(8)]); dependencies.scope = { id: 33, slug: "school", source: "course360_subdomain" }; res = { setHeader: vi.fn(), clearCookie: vi.fn() }; dependencies.sendEmail.mockReset().mockResolvedValue(true); });
afterEach(() => vi.unstubAllEnvs());

describe("Course360 launch actual custom-auth handlers", () => {
  it("magic requests return exactly the same generic discovery response for existing and missing identities", async () => {
    const existing = await caller().requestMagicLink({ email: identity().email });
    const missing = await caller().requestMagicLink({ email: "missing@example.test" });
    expect(existing).toEqual(missing); expect(dependencies.sendEmail).toHaveBeenCalledTimes(1);
    expect(db.rows(tokens)[0].purpose).toBe("magic_login"); expect(db.rows(users)[0].resetToken).toBeNull();
  });
  it("forgot-password delivery failure remains generic while producing safe failure evidence", async () => {
    dependencies.sendEmail.mockResolvedValue(false);
    const existing = await caller().forgotPassword({ email: identity().email });
    const missing = await caller().forgotPassword({ email: "missing@example.test" });
    expect(existing).toEqual(missing); expect(db.rows(events)).toContainEqual(expect.objectContaining({ reason: "transport_failed", outcome: "failure", userId: 7 }));
    expect(db.rows(users)[0].resetToken).toBeNull();
  });
  it("actual reset handler changes credentials atomically and invalidates copied sessions/magic links", async () => {
    const oldSession = await createCourse360Session(7), otherSession = await createCourse360Session(8);
    const oldMagic = await issueCourse360AuthToken({ userId: 7, purpose: "magic_login" });
    const reset = await issueCourse360AuthToken({ userId: 7, purpose: "reset_password" });
    expect(await caller().resetPassword({ token: reset, newPassword: "replacement-password" })).toMatchObject({ success: true });
    expect(db.rows(users)[0].passwordHash).toBe("fixture:replacement-password");
    expect(await validateCourse360Session(oldSession)).toBeNull(); expect(await validateCourse360Session(otherSession)).toMatchObject({ id: 8 });
    await expect(caller().verifyMagicLink({ token: oldMagic })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller().resetPassword({ token: reset, newPassword: "another-password" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(res.clearCookie).toHaveBeenCalled();
  });
  it("actual password change requires current password and revokes only the authorized identity", async () => {
    const token = await createCourse360Session(7), other = await createCourse360Session(8);
    await expect(caller(identity()).changePassword({ currentPassword: "wrong", newPassword: "replacement-password" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(await validateCourse360Session(token)).toMatchObject({ id: 7 });
    await caller(identity()).changePassword({ currentPassword: "existing-password", newPassword: "replacement-password" });
    expect(await validateCourse360Session(token)).toBeNull(); expect(await validateCourse360Session(other)).toMatchObject({ id: 8 });
    expect(db.rows(users)[0].passwordHash).toBe("fixture:replacement-password");
  });
  it("actual logout endpoint revokes current session replay and retains another device", async () => {
    const current = await createCourse360Session(7), other = await createCourse360Session(7);
    await caller(null, { ...req, headers: { cookie: `teachific_session=${current}` } }).logout();
    expect(await validateCourse360Session(current)).toBeNull(); expect(await validateCourse360Session(other)).toMatchObject({ id: 7 });
  });
  it("logoutAll requires authentication and retains other users", async () => {
    await expect(caller().logoutAll()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    const token = await createCourse360Session(7), other = await createCourse360Session(8);
    await caller(identity()).logoutAll(); expect(await validateCourse360Session(token)).toBeNull(); expect(await validateCourse360Session(other)).toMatchObject({ id: 8 });
  });
  it("verification consumes the real route token once and changes mailbox state", async () => {
    db.rows(users)[0].emailVerified = false; await markCourse360MailboxPending(db, 7);
    const token = await issueCourse360AuthToken({ userId: 7, purpose: "verify_email" });
    await caller().verifyEmail({ token }); expect(db.rows(users)[0].emailVerified).toBe(true);
    await expect(caller().verifyEmail({ token })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
  it("wrong-purpose token is rejected by actual password reset route without altering password", async () => {
    const token = await issueCourse360AuthToken({ userId: 7, purpose: "verify_email" });
    await expect(caller().resetPassword({ token, newPassword: "replacement-password" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(db.rows(users)[0].passwordHash).toBe("fixture:existing-password");
  });
  it("login failure events contain no attempted password or raw identity", async () => {
    await expect(caller().login({ email: identity().email, password: "sensitive-invalid-password" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    expect(db.rows(events)[0]).toMatchObject({ method: "password", outcome: "failure", reason: "invalid_credentials" });
    expect(JSON.stringify(db.rows(events))).not.toContain("sensitive-invalid-password"); expect(JSON.stringify(db.rows(events))).not.toContain(identity().email);
  });
  it("self-registration on root remains blocked and creates no users or sessions", async () => {
    dependencies.scope = null;
    await expect(caller().register({ name: "New learner", email: "new@example.test", password: "new-password" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(db.rows(users)).toHaveLength(2); expect(db.rows(sessions)).toHaveLength(0);
  });
  it("self-learner registration preserves immediate session but never asserts mailbox ownership", async () => {
    const result = await caller().register({ name: "New learner", email: "new@example.test", password: "new-password" });
    expect(result.autoSignedIn).toBe(true); expect(result.user).toMatchObject({ role: "user", email: "new@example.test" });
    const created = db.rows(users).find((u: any) => u.email === "new@example.test");
    expect(created.emailVerified).toBe(false); expect(created.emailVerificationToken).toBeNull();
    expect(db.rows(tokens)).toContainEqual(expect.objectContaining({ userId: created.id, purpose: "verify_email" }));
    expect(db.rows(sessions)).toContainEqual(expect.objectContaining({ userId: created.id }));
    expect(dependencies.orgMember).toHaveBeenCalledWith(33, created.id, "member");
    const login = await caller().login({ email: created.email, password: "new-password" });
    expect(login.user.emailVerified).toBe(false); expect(db.rows(users).find((u: any) => u.id === created.id).emailVerified).toBe(false);
  });
  it("admin-created identity retains approved first-login verification exemption", async () => {
    db.rows(users)[0].emailVerified = false;
    const result = await caller().login({ email: identity().email, password: "existing-password" });
    expect(result.user.emailVerified).toBe(true); expect(db.rows(users)[0].emailVerified).toBe(true);
    expect(db.rows(events)).toContainEqual(expect.objectContaining({ method: "password", outcome: "success", userId: 7 }));
  });
  it("magic redemption proves self-learner mailbox and creates exactly one session on concurrent redemption", async () => {
    db.rows(users)[0].emailVerified = false; await markCourse360MailboxPending(db, 7);
    const raw = await issueCourse360AuthToken({ userId: 7, purpose: "magic_login", redirectTo: "https://evil.test" });
    const results = await Promise.allSettled([caller().verifyMagicLink({ token: raw }), caller().verifyMagicLink({ token: raw })]);
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1); expect(db.rows(sessions)).toHaveLength(1);
    expect(db.rows(users)[0].emailVerified).toBe(true);
    const result = (results.find(r => r.status === "fulfilled") as PromiseFulfilledResult<any>).value;
    expect(result.redirectTo).toBeNull(); expect(result.user.emailVerified).toBe(true);
  });
});
