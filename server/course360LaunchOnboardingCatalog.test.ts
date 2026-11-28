import { beforeEach, describe, expect, it, vi } from "vitest";
import { course360StripeCents, COURSE360_PRICES } from "../shared/course360Pricing";
const m = vi.hoisted(() => ({ transport: true, provisioning: true, bootstrap: "ready", ids: {} as Record<string, string>, identity: { accountId: "acct_fixture", livemode: false }, retrieve: vi.fn(), products: vi.fn(), run: 0 }));
vi.mock("./stripePlans", () => ({ STRIPE_PRICE_IDS: m.ids, getPlatformPaymentReadiness: () => ({ ready: m.provisioning }), getStripe: () => ({ prices: { retrieve: m.retrieve }, products: { retrieve: m.products } }) }));
vi.mock("./lib/course360PaymentLedger", () => ({ course360PaymentLedgerReady: () => m.provisioning, getCourse360PaymentVerifiedIdentity: () => m.identity }));
vi.mock("./lib/course360PaymentBootstrap", () => ({ getCourse360PaymentBootstrapStatus: () => ({ state: m.bootstrap }) }));
vi.mock("./lib/course360CrossToolOnboardingReadiness", () => ({ isCourse360LaunchOnboardingConfigured: () => m.transport }));
import { assertCourse360LaunchOnboardingSchoolPrice, getCourse360LaunchOnboardingSchoolReadiness } from "./lib/course360LaunchOnboardingCatalog";
function price(plan: "starter" | "builder" | "pro" = "starter", interval: "monthly" | "annual" = "monthly"): any {
  return { id: m.ids[`${plan}_${interval}`], active: true, product: "prod_local", livemode: false, currency: "usd", type: "recurring", unit_amount: course360StripeCents(COURSE360_PRICES[plan][interval]),
    billing_scheme: "per_unit", recurring: { interval: interval === "annual" ? "year" : "month", interval_count: 1, usage_type: "licensed" }, metadata: { teachific_tier: plan } };
}
beforeEach(() => {
  vi.clearAllMocks(); m.run++; m.transport = m.provisioning = true; m.bootstrap = "ready"; m.identity = { accountId: "acct_fixture", livemode: false };
  for (const key of Object.keys(m.ids)) delete m.ids[key];
  for (const plan of ["starter", "builder", "pro"]) for (const interval of ["monthly", "annual"]) m.ids[`${plan}_${interval}`] = `price_${plan}_${interval}_${m.run}`;
  m.retrieve.mockImplementation(async (id: string) => { const [_prefix, plan, interval] = id.split("_"); return price(plan as any, interval as any); });
  m.products.mockResolvedValue({ id: "prod_local", active: true });
});
describe("launch exact read-only six-school-price readiness", () => {
  it("validates all six exact prices and active products, then uses only an identity-scoped cache", async () => {
    expect(await getCourse360LaunchOnboardingSchoolReadiness()).toMatchObject({ ready: true, catalogReady: true, checkedSchoolPrices: 6 });
    expect(m.retrieve).toHaveBeenCalledTimes(6); expect(m.products).toHaveBeenCalledTimes(6);
    await getCourse360LaunchOnboardingSchoolReadiness(); expect(m.retrieve).toHaveBeenCalledTimes(6);
    m.identity = { accountId: "acct_other", livemode: false }; await getCourse360LaunchOnboardingSchoolReadiness(); expect(m.retrieve).toHaveBeenCalledTimes(12);
  });
  it.each(["transport", "provisioning", "bootstrap", "missing", "duplicate"])("fails clearly before provider reads for %s", async failure => {
    if (failure === "transport") m.transport = false;
    if (failure === "provisioning") m.provisioning = false;
    if (failure === "bootstrap") m.bootstrap = "blocked";
    if (failure === "missing") delete m.ids.pro_annual;
    if (failure === "duplicate") m.ids.pro_annual = m.ids.starter_monthly;
    expect(await getCourse360LaunchOnboardingSchoolReadiness()).toMatchObject({ ready: false, catalogReady: false }); expect(m.retrieve).not.toHaveBeenCalled();
  });
  it.each(["amount", "currency", "mode", "inactive", "one-off", "tier", "interval", "quantity", "usage", "billing", "transformation", "decimal"])("rejects unsafe %s price", async failure => {
    const candidate = price();
    if (failure === "amount") candidate.unit_amount++;
    if (failure === "currency") candidate.currency = "eur";
    if (failure === "mode") candidate.livemode = true;
    if (failure === "inactive") candidate.active = false;
    if (failure === "one-off") candidate.type = "one_time";
    if (failure === "tier") candidate.metadata.teachific_tier = "pro";
    if (failure === "interval") candidate.recurring.interval = "year";
    if (failure === "quantity") candidate.recurring.interval_count = 2;
    if (failure === "usage") candidate.recurring.usage_type = "metered";
    if (failure === "billing") candidate.billing_scheme = "tiered";
    if (failure === "transformation") candidate.transform_quantity = { divide_by: 2 };
    if (failure === "decimal") candidate.unit_amount_decimal = "1.1";
    expect(() => assertCourse360LaunchOnboardingSchoolPrice(candidate, m.ids.starter_monthly, "starter", "monthly", false)).toThrow("approved catalog");
  });
  it("provider failure/product archive returns only safe readiness, never remote payload", async () => {
    m.retrieve.mockRejectedValueOnce(new Error("synthetic remote body and secret must not escape"));
    expect(JSON.stringify(await getCourse360LaunchOnboardingSchoolReadiness())).not.toContain("secret");
    m.products.mockResolvedValue({ active: false });
    expect(await getCourse360LaunchOnboardingSchoolReadiness()).toMatchObject({ ready: false, catalogReady: false });
  });
});
