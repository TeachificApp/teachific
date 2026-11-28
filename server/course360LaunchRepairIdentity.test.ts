import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
const m = vi.hoisted(() => ({ db: null as any }));
vi.mock("./db", () => ({ getDb: async () => m.db }));
import { eq } from "drizzle-orm";
import { users } from "../drizzle/schema";
import { course360LaunchAuthTestDb } from "./lib/course360LaunchAuthTestDb";
import { createCourse360Session, validateCourse360Session, lockCourse360AuthUser, revokeCourse360UserSessionsInTransaction } from "./lib/course360LaunchAuth";
import { course360LaunchTenantFunction } from "./course360LaunchTenantTestHarness";
const writer = (name: string) => course360LaunchTenantFunction(name, { getDb: async () => m.db, users, eq, lockCourse360AuthUser, revokeCourse360UserSessionsInTransaction });
beforeEach(() => {
  vi.stubEnv("JWT_SECRET", "synthetic-integration-test-only-signing-secret");
  m.db = course360LaunchAuthTestDb();
  m.db.seed(users, [
    { id: 1, email: "one@example.invalid", role: "user", passwordHash: "one", emailVerified: true },
    { id: 2, email: "two@example.invalid", role: "user", passwordHash: "two", emailVerified: true },
  ]);
});
afterEach(() => vi.unstubAllEnvs());
describe("final actual identity mutation integration", () => {
  it("global role mutation revokes only changed identity and preserved compatibility sessions", async () => {
    const first = await createCourse360Session(1), second = await createCourse360Session(2);
    await writer("updateUserRole")(1, "site_admin");
    expect(await validateCourse360Session(first)).toBeNull();
    expect(await validateCourse360Session("synthetic-old-cookie", { userId: 1, ts: 1 })).toBeNull();
    expect((await validateCourse360Session(second))?.id).toBe(2);
  });
  it("same global role and noncredential profile edits retain active sessions", async () => {
    const token = await createCourse360Session(1);
    await writer("updateUserRole")(1, "user");
    await writer("updateUser")(1, { name: "Preserved learner" });
    expect((await validateCourse360Session(token))?.id).toBe(1);
  });
  it("email replacement revokes sessions and resets proof without affecting another identity", async () => {
    const token = await createCourse360Session(1), other = await createCourse360Session(2);
    await writer("updateUser")(1, { email: "replacement@example.invalid" });
    expect(await validateCourse360Session(token)).toBeNull();
    expect((await m.db.select().from(users).where(eq(users.id, 1)).limit(1))[0]).toMatchObject({ emailVerified: false, email: "replacement@example.invalid" });
    expect((await validateCourse360Session(other))?.id).toBe(2);
  });
  it("missing auth schema prevents credential mutation transaction", async () => {
    const original = m.db.transaction;
    m.db.transaction = (work: any) => original(async (tx: any) => { tx.insert = () => { throw new Error("auth schema unavailable"); }; return work(tx); });
    await expect(writer("updateUserRole")(1, "site_admin")).rejects.toThrow("auth schema unavailable");
    expect((await m.db.select().from(users).where(eq(users.id, 1)).limit(1))[0].role).toBe("user");
  });
});
