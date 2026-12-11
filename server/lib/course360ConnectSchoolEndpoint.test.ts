import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ account: { id: "acct_school7", charges_enabled: true } as any }));
vi.mock("stripe", () => ({ default: vi.fn().mockImplementation(() => ({ accounts: { retrieve: vi.fn(async () => mocks.account) }, webhooks: {} })) }));

import { memoryHostedDb } from "./course360HostedCheckoutTestDb";
import { course360SchoolStripeEndpoints as endpoints } from "./course360HostedCheckoutTables";
import { configureCourse360SchoolStripeGateway, ensureCourse360ConnectSchoolEndpoint, resolveProtectedCourse360CheckoutGateway } from "./course360SchoolStripeGateway";

const org = { id: 7, isActive: true, paymentGateway: "teachific_pay", stripeConnectStatus: "active", stripeConnectAccountId: "acct_school7" };

describe("Connect school registration", () => {
  beforeEach(() => {
    configureCourse360SchoolStripeGateway({ encryptionKey: Buffer.alloc(32, 3), connectApiKey: "sk_test_platform" });
    process.env.COURSE360_CONNECT_WEBHOOK_SECRET = "whsec_sharedconnect";
    mocks.account = { id: "acct_school7", charges_enabled: true };
  });

  it("registers an active Connect school automatically so checkout can open", async () => {
    const db = memoryHostedDb([[endpoints, []]]);
    const gateway = await resolveProtectedCourse360CheckoutGateway(db, org);
    expect(gateway).toMatchObject({ gateway: "connect", accountId: "acct_school7", requestOptions: { stripeAccount: "acct_school7" } });
    expect(db.rows(endpoints)).toHaveLength(1);
    expect(db.rows(endpoints)[0]).toMatchObject({ orgId: 7, gateway: "connect", accountId: "acct_school7", livemode: 0, active: 1 });
    // A second checkout reuses the same row.
    await resolveProtectedCourse360CheckoutGateway(db, org);
    expect(db.rows(endpoints)).toHaveLength(1);
  });

  it("keeps checkout closed when Stripe says the account cannot take charges", async () => {
    mocks.account = { id: "acct_school7", charges_enabled: false };
    const db = memoryHostedDb([[endpoints, []]]);
    expect(await resolveProtectedCourse360CheckoutGateway(db, org)).toBeNull();
    expect(db.rows(endpoints)).toHaveLength(0);
  });

  it("does nothing without the platform Connect webhook secret or for schools not on Connect", async () => {
    const db = memoryHostedDb([[endpoints, []]]);
    delete process.env.COURSE360_CONNECT_WEBHOOK_SECRET;
    expect(await ensureCourse360ConnectSchoolEndpoint(db, org)).toBeNull();
    process.env.COURSE360_CONNECT_WEBHOOK_SECRET = "whsec_sharedconnect";
    expect(await ensureCourse360ConnectSchoolEndpoint(db, { ...org, stripeConnectStatus: "pending" })).toBeNull();
    expect(await ensureCourse360ConnectSchoolEndpoint(db, { ...org, paymentGateway: "own_gateway" })).toBeNull();
    expect(db.rows(endpoints)).toHaveLength(0);
  });
});
