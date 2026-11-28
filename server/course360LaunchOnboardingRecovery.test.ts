import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { users, userActivityLogs } from "../drizzle/schema";
import { course360LaunchOnboardingTestDb } from "./course360LaunchOnboardingTestDb";
import { configureCourse360PaymentLedger } from "./lib/course360PaymentLedger";
import { course360PaymentCheckouts, course360PaymentSlots, course360PaymentTrialHistory } from "./lib/course360PaymentTables";
import { expireCourse360LaunchOnboardingReservation, inspectCourse360LaunchOnboardingRecovery, retryCourse360LaunchOnboardingRecovery, retrieveCourse360LaunchOnboardingRecoveryEvent } from "./lib/course360LaunchOnboardingRecovery";
const delivery = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("./lib/course360LaunchOnboarding", () => ({ deliverCourse360LaunchOnboardingSession: delivery.send }));
let db: ReturnType<typeof course360LaunchOnboardingTestDb>, provider: any, session: any;
const input = { actorUserId: 9, reservationId: "reservation_local", sessionId: "cs_local" };
beforeEach(() => {
  vi.clearAllMocks(); db = course360LaunchOnboardingTestDb();
  configureCourse360PaymentLedger({ getDb: async () => db, accountId: "acct_fixture", livemode: false });
  db.seed(users, [{ id: 9, role: "site_admin" }, { id: 10, role: "org_super_admin" }]);
  db.seed(course360PaymentSlots, [{ id: "slot_local", reservationId: input.reservationId }]);
  db.seed(course360PaymentCheckouts, [{ id: input.reservationId, accountId: "acct_fixture", livemode: false, slotId: "slot_local", state: "reserved", sessionId: null, subscriptionId: null,
    interval: "monthly", product: "signup", spec: JSON.stringify({ metadata: { type: "platform_trial_signup" } }) }]);
  db.seed(course360PaymentTrialHistory, [{ id: "trial_history", reservationId: input.reservationId }]);
  session = { id: input.sessionId, livemode: false, mode: "subscription", status: "expired", subscription: null,
    metadata: { type: "platform_trial_signup", interval: "monthly", payment_reservation_id: input.reservationId } };
  provider = { accounts: { retrieve: vi.fn().mockResolvedValue({ id: "acct_fixture" }) }, checkout: { sessions: { retrieve: vi.fn(async () => session) } },
    events: { retrieve: vi.fn().mockResolvedValue({ id: "evt_local", livemode: false, data: { object: { id: "sub_local" } } }) } };
});
afterEach(() => vi.unstubAllEnvs());
describe("launch authenticated exact-provider recovery hooks are not automatic replay", () => {
  it("requires persisted platform authority before any provider read", async () => {
    for (const actorUserId of [0, -1, 10, 99]) await expect(inspectCourse360LaunchOnboardingRecovery({ ...input, actorUserId }, provider)).rejects.toThrow(/actor|administrator/);
    expect(provider.accounts.retrieve).not.toHaveBeenCalled(); expect(delivery.send).not.toHaveBeenCalled();
  });
  it("diagnoses exact current provider status without writes and keeps unknown provider reservation protected", async () => {
    expect(await inspectCourse360LaunchOnboardingRecovery(input, provider)).toMatchObject({ providerStatus: "expired", nextAction: "confirm_expiration" });
    expect(db.journal).toHaveLength(0); expect(db.rows(course360PaymentCheckouts)[0].state).toBe("reserved");
    provider.checkout.sessions.retrieve.mockRejectedValueOnce(new Error("provider unavailable"));
    await expect(expireCourse360LaunchOnboardingReservation(input, provider)).rejects.toThrow("unavailable");
    expect(db.rows(course360PaymentCheckouts)[0].state).toBe("reserved");
  });
  it.each(["account", "mode", "reservation", "type", "interval", "session"])("refuses changed %s binding", async field => {
    if (field === "account") provider.accounts.retrieve.mockResolvedValue({ id: "acct_foreign" });
    if (field === "mode") session.livemode = true;
    if (field === "reservation") session.metadata.payment_reservation_id = "foreign";
    if (field === "type") session.metadata.type = "foreign";
    if (field === "interval") session.metadata.interval = "annual";
    if (field === "session") session.id = "cs_foreign";
    await expect(expireCourse360LaunchOnboardingReservation(input, provider)).rejects.toThrow("mismatch");
    expect(db.rows(course360PaymentCheckouts)[0].state).toBe("reserved"); expect(db.rows(userActivityLogs)).toHaveLength(0);
  });
  it("only marks provider-confirmed expired exact reservation and audits without resetting trial history", async () => {
    await expireCourse360LaunchOnboardingReservation(input, provider);
    expect(db.rows(course360PaymentCheckouts)[0]).toMatchObject({ state: "expired", sessionId: "cs_local" });
    expect(db.rows(course360PaymentSlots)[0].reservationId).toBe(input.reservationId);
    expect(db.rows(course360PaymentTrialHistory)).toEqual([{ id: "trial_history", reservationId: input.reservationId }]);
    expect(db.rows(userActivityLogs)).toHaveLength(1); expect(delivery.send).not.toHaveBeenCalled();
  });
  it.each(["complete", "open", "paid", "new-slot", "new-role"]) ("never expires %s or changed authority", async change => {
    if (change === "complete" || change === "open") session.status = change;
    if (change === "paid") session.subscription = "sub_local";
    if (change === "new-slot") db.rows(course360PaymentSlots)[0].reservationId = "newer";
    if (change === "new-role") provider.checkout.sessions.retrieve.mockImplementation(async () => { db.rows(users)[0].role = "member"; return session; });
    await expect(expireCourse360LaunchOnboardingReservation(input, provider)).rejects.toThrow();
    expect(db.rows(course360PaymentCheckouts)[0].state).toBe("reserved"); expect(db.rows(userActivityLogs)).toHaveLength(0);
  });
  it("retry needs already-committed exact subscription and records intent before sending", async () => {
    await expect(retryCourse360LaunchOnboardingRecovery(input, provider)).rejects.toThrow("committed");
    Object.assign(db.rows(course360PaymentCheckouts)[0], { state: "completed", sessionId: "cs_local", subscriptionId: "sub_local", customerId: "cus_local" });
    Object.assign(session, { status: "complete", subscription: "sub_local", customer: "cus_local" });
    delivery.send.mockImplementationOnce(async () => { expect(db.rows(userActivityLogs)).toHaveLength(1); });
    await retryCourse360LaunchOnboardingRecovery(input, provider); expect(delivery.send).toHaveBeenCalledWith("cs_local");
  });
  it("event retrieval stays read-only and rejects foreign account/mode instead of blind replay", async () => {
    expect((await retrieveCourse360LaunchOnboardingRecoveryEvent({ actorUserId: 9, eventId: "evt_local" }, provider)).id).toBe("evt_local");
    for (const extra of [{ account: "acct_foreign" }, { livemode: true }, { id: "evt_foreign" }]) {
      provider.events.retrieve.mockResolvedValueOnce({ id: "evt_local", livemode: false, ...extra });
      await expect(retrieveCourse360LaunchOnboardingRecoveryEvent({ actorUserId: 9, eventId: "evt_local" }, provider)).rejects.toThrow("identity mismatch");
    }
    expect(db.journal).toHaveLength(0); expect(delivery.send).not.toHaveBeenCalled();
  });
});
