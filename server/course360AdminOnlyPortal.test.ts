import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { TRPCError } from "@trpc/server";
import { course360RequireManagementOnlyPortalConfiguration } from "./lib/course360ManagementOnlyPortal";

// Execute the exact production mutation callbacks, not a rewritten handler. The
// route's external dependencies are injected so no real DB/customer/provider is
// touched. The actual portal configuration verifier above is never mocked.
const source = readFileSync(new URL("./stripeRouter.ts", import.meta.url), "utf8");
const ast = ts.createSourceFile("stripeRouter.ts", source, ts.ScriptTarget.Latest, true);
function productionHandler(name: string, dependencies: Record<string, unknown>) {
  let callback: ts.ArrowFunction | undefined;
  function visit(node: ts.Node) {
    if (ts.isPropertyAssignment(node) && node.name.getText(ast) === name &&
        ts.isCallExpression(node.initializer) &&
        ts.isPropertyAccessExpression(node.initializer.expression) &&
        node.initializer.expression.name.text === "mutation") {
      const first = node.initializer.arguments[0];
      if (first && ts.isArrowFunction(first)) callback = first;
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  if (!callback) throw new Error(`Production portal mutation not found: ${name}`);
  const javascript = ts.transpileModule(`const handler = ${callback.getText(ast)};`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  }).outputText;
  return new Function(...Object.keys(dependencies), `${javascript}\nreturn handler;`)(
    ...Object.values(dependencies)
  ) as (args: { ctx: typeof ctx; input: Record<string, unknown> }) => Promise<{ url: string }>;
}

const ctx = { user: { id: 10, role: "org_admin" } };
const origin = "https://course360.app";
const safeConfiguration = () => ({
  id: "bpc_verifiedExisting", object: "billing_portal.configuration", active: true, is_default: true,
  features: {
    subscription_update: { enabled: false },
    payment_method_update: { enabled: true },
    invoice_history: { enabled: true },
    subscription_cancel: { enabled: true, mode: "at_period_end" },
  },
});
const listResponse = (data: unknown[]) => ({ object: "list", has_more: false, data });
const m = {
  list: vi.fn(), configurationCreate: vi.fn(), configurationUpdate: vi.fn(),
  portal: vi.fn(), retrieve: vi.fn(), requireBillingOrg: vi.fn(), orgSubscription: vi.fn(),
  productOrigin: vi.fn(), appOrigin: vi.fn(), billing: vi.fn(), paymentDb: vi.fn(), packageRecovery: vi.fn(),
};
const stripe = {
  billingPortal: {
    configurations: { list: m.list, create: m.configurationCreate, update: m.configurationUpdate },
    sessions: { create: m.portal },
  },
  subscriptions: { retrieve: m.retrieve },
};
const verifierClient = stripe as unknown as Parameters<typeof course360RequireManagementOnlyPortalConfiguration>[0];
const dependencies = {
  TRPCError, getPlatformStripeSecretKey: () => "synthetic-configured", getStripe: () => stripe,
  course360RequireManagementOnlyPortalConfiguration,
  requireBillingOrg: m.requireBillingOrg, getOrgSubscription: m.orgSubscription,
  resolveProductCheckoutReturnOrigin: m.productOrigin, resolveAppCapabilityCheckoutOrigin: m.appOrigin,
  getCourse360AppBillingRecords: m.billing, getCourse360PaymentDb: m.paymentDb,
  COURSE360_CROSS_TOOL_FAMILY: "course360_cross_tool", assertCourse360CrossToolRecovery: m.packageRecovery,
};
const schoolPortal = productionHandler("createPortalSession", dependencies);
const appPortal = productionHandler("createAppPortalSession", dependencies);
const row = { subscriptionId: "sub_existing", customerId: "cus_existing", orgId: 7, livemode: false };
const liveSubscription = (product = "quiz_creator") => ({
  id: row.subscriptionId, customer: row.customerId, livemode: false,
  metadata: { product_type: product, org_id: "7", user_id: "10" },
});

beforeEach(() => {
  vi.resetAllMocks();
  m.list.mockResolvedValue(listResponse([safeConfiguration()]));
  m.portal.mockResolvedValue({ url: "https://billing.example.test/session" });
  m.requireBillingOrg.mockResolvedValue({ orgId: 7 });
  m.orgSubscription.mockResolvedValue({ stripeCustomerId: row.customerId });
  m.productOrigin.mockResolvedValue(origin);
  m.appOrigin.mockResolvedValue(origin);
  m.billing.mockResolvedValue([row]);
  m.retrieve.mockResolvedValue(liveSubscription());
});

function noConfigurationMutations() {
  expect(m.configurationCreate).not.toHaveBeenCalled();
  expect(m.configurationUpdate).not.toHaveBeenCalled();
}
function precondition() {
  return { code: "PRECONDITION_FAILED", message: expect.stringMatching(/management-only.*subscription updates disabled.*Contact support/) };
}

const invalidResponses: Array<[string, unknown]> = [
  ["subscription switching enabled", listResponse([{ ...safeConfiguration(), features: { subscription_update: { enabled: true } } }])],
  ["enabled even with empty product list", listResponse([{ ...safeConfiguration(), features: { subscription_update: { enabled: true, products: [], default_allowed_updates: [] } } }])],
  ["missing default configuration", listResponse([])],
  ["inactive configuration", listResponse([{ ...safeConfiguration(), active: false }])],
  ["non-default configuration", listResponse([{ ...safeConfiguration(), is_default: false }])],
  ["missing active status", listResponse([{ ...safeConfiguration(), active: undefined }])],
  ["missing default status", listResponse([{ ...safeConfiguration(), is_default: undefined }])],
  ["missing features", listResponse([{ ...safeConfiguration(), features: undefined }])],
  ["missing subscription-update feature", listResponse([{ ...safeConfiguration(), features: {} }])],
  ["missing enabled status", listResponse([{ ...safeConfiguration(), features: { subscription_update: {} } }])],
  ["null enabled status", listResponse([{ ...safeConfiguration(), features: { subscription_update: { enabled: null } } }])],
  ["truthy string enabled status", listResponse([{ ...safeConfiguration(), features: { subscription_update: { enabled: "false" } } }])],
  ["numeric false enabled status", listResponse([{ ...safeConfiguration(), features: { subscription_update: { enabled: 0 } } }])],
  ["missing configuration id", listResponse([{ ...safeConfiguration(), id: undefined }])],
  ["empty configuration id", listResponse([{ ...safeConfiguration(), id: "" }])],
  ["wrong provider object", listResponse([{ ...safeConfiguration(), object: "other" }])],
  ["multiple default configurations", listResponse([safeConfiguration(), { ...safeConfiguration(), id: "bpc_other" }])],
  ["incomplete list page", { ...listResponse([safeConfiguration()]), has_more: true }],
  ["unknown pagination status", { object: "list", data: [safeConfiguration()] }],
  ["unknown response shape", {}],
  ["missing response", undefined],
];

describe("read-only runtime management-only configuration verification", () => {
  it("returns the exact verified existing active default ID using installed Stripe list filters", async () => {
    await expect(course360RequireManagementOnlyPortalConfiguration(verifierClient)).resolves.toBe("bpc_verifiedExisting");
    expect(m.list).toHaveBeenCalledTimes(1);
    expect(m.list).toHaveBeenCalledWith({ active: true, is_default: true, limit: 2 });
    expect(m.portal).not.toHaveBeenCalled(); noConfigurationMutations();
  });
  it.each(invalidResponses)("fails closed for %s", async (_name, response) => {
    m.list.mockResolvedValue(response);
    await expect(course360RequireManagementOnlyPortalConfiguration(verifierClient)).rejects.toMatchObject(precondition());
    expect(m.portal).not.toHaveBeenCalled(); noConfigurationMutations();
  });
  it("turns provider read failure into an actionable precondition without leaking details", async () => {
    m.list.mockRejectedValue(new Error("synthetic sensitive provider diagnostic"));
    await expect(course360RequireManagementOnlyPortalConfiguration(verifierClient)).rejects.toMatchObject(precondition());
    await expect(course360RequireManagementOnlyPortalConfiguration(verifierClient)).rejects.not.toThrow(/sensitive provider/);
    expect(m.portal).not.toHaveBeenCalled(); noConfigurationMutations();
  });
  it("denies unknown SDK capability without configuration mutation", async () => {
    await expect(course360RequireManagementOnlyPortalConfiguration({ billingPortal: {} } as any)).rejects.toMatchObject(precondition());
    noConfigurationMutations();
  });
});

for (const route of ["school", "app"] as const) {
  const invoke = () => route === "school"
    ? schoolPortal({ ctx, input: { origin } })
    : appPortal({ ctx, input: { product: "quiz_creator", returnUrl: origin } });
  describe(`exact production ${route} portal handler`, () => {
    it("creates only a verified management-only session, preserving customer and return URL", async () => {
      await expect(invoke()).resolves.toEqual({ url: "https://billing.example.test/session" });
      expect(m.portal).toHaveBeenCalledTimes(1);
      expect(m.portal).toHaveBeenCalledWith({
        customer: row.customerId, configuration: "bpc_verifiedExisting",
        return_url: `${origin}${route === "school" ? "/billing" : "/quiz-creator-app/billing"}`,
      });
      expect(m.portal.mock.calls[0][0]).not.toHaveProperty("flow_data");
      expect(m.list.mock.invocationCallOrder[0]).toBeLessThan(m.portal.mock.invocationCallOrder[0]);
      if (route === "school") {
        expect(m.requireBillingOrg).toHaveBeenCalledWith(10, "org_admin");
        expect(m.orgSubscription).toHaveBeenCalledWith(7);
        expect(m.productOrigin).toHaveBeenCalledWith(origin, 10, "org_admin");
      } else {
        expect(m.billing).toHaveBeenCalledWith(10, "quiz_creator");
        expect(m.retrieve).toHaveBeenCalledWith("sub_existing");
        expect(m.appOrigin).toHaveBeenCalledWith(origin, 10);
      }
      noConfigurationMutations();
    });
    it.each(invalidResponses)("denies %s before portal session creation", async (_name, response) => {
      m.list.mockResolvedValue(response);
      await expect(invoke()).rejects.toMatchObject(precondition());
      expect(m.portal).not.toHaveBeenCalled(); noConfigurationMutations();
    });
    it("denies configuration read error before portal creation", async () => {
      m.list.mockRejectedValue(new Error("provider read unavailable"));
      await expect(invoke()).rejects.toMatchObject(precondition());
      expect(m.portal).not.toHaveBeenCalled(); noConfigurationMutations();
    });
    it("re-verifies on every opening and denies after provider policy becomes unsafe", async () => {
      await invoke();
      m.list.mockResolvedValue(listResponse([{ ...safeConfiguration(), features: { subscription_update: { enabled: true } } }]));
      await expect(invoke()).rejects.toMatchObject(precondition());
      expect(m.list).toHaveBeenCalledTimes(2); expect(m.portal).toHaveBeenCalledTimes(1); noConfigurationMutations();
    });
    it("preserves return-origin rejection before configuration read/session creation", async () => {
      (route === "school" ? m.productOrigin : m.appOrigin).mockRejectedValue(new TRPCError({ code: "BAD_REQUEST", message: "origin denied" }));
      await expect(invoke()).rejects.toMatchObject({ code: "BAD_REQUEST" });
      expect(m.list).not.toHaveBeenCalled(); expect(m.portal).not.toHaveBeenCalled(); noConfigurationMutations();
    });
  });
}

describe("preserved app and school ownership checks", () => {
  for (const product of ["studio", "creator", "quiz_creator"] as const) {
    it(`allows safe verified ${product} billing recovery without requiring purchase permission`, async () => {
      m.retrieve.mockResolvedValue(liveSubscription(product));
      await appPortal({ ctx, input: { product, subscriptionId: row.subscriptionId, returnUrl: origin } });
      expect(m.portal).toHaveBeenCalledWith({ customer: row.customerId, configuration: "bpc_verifiedExisting", return_url: `${origin}${product === "quiz_creator" ? "/quiz-creator-app" : `/${product}`}/billing` });
      noConfigurationMutations();
    });
  }
  for (const [name, change] of [
    ["customer", { customer: "cus_other" }], ["subscription", { id: "sub_other" }],
    ["mode", { livemode: true }], ["school", { metadata: { product_type: "quiz_creator", org_id: "8", user_id: "10" } }],
    ["profile", { metadata: { product_type: "quiz_creator", org_id: "7", user_id: "11" } }],
    ["product", { metadata: { product_type: "studio", org_id: "7", user_id: "10" } }],
  ] as const) it(`rejects mismatched app ${name} before configuration read/session creation`, async () => {
    m.retrieve.mockResolvedValue({ ...liveSubscription(), ...change });
    await expect(appPortal({ ctx, input: { product: "quiz_creator", returnUrl: origin } })).rejects.toMatchObject({ code: "PRECONDITION_FAILED", message: "App billing identity needs support reconciliation." });
    expect(m.list).not.toHaveBeenCalled(); expect(m.portal).not.toHaveBeenCalled(); noConfigurationMutations();
  });
  it("preserves expanded customer identity", async () => {
    m.retrieve.mockResolvedValue({ ...liveSubscription(), customer: { id: row.customerId } });
    await expect(appPortal({ ctx, input: { product: "quiz_creator", returnUrl: origin } })).resolves.toHaveProperty("url");
    noConfigurationMutations();
  });
  it("retains exact subscription selection and rejects ambiguity or an unknown requested subscription", async () => {
    m.billing.mockResolvedValue([row, { ...row, subscriptionId: "sub_second" }]);
    await expect(appPortal({ ctx, input: { product: "quiz_creator", returnUrl: origin } })).rejects.toMatchObject({ code: "PRECONDITION_FAILED", message: "Choose the app subscription to manage." });
    await expect(appPortal({ ctx, input: { product: "quiz_creator", subscriptionId: "sub_foreign", returnUrl: origin } })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(m.list).not.toHaveBeenCalled(); expect(m.portal).not.toHaveBeenCalled();
    await appPortal({ ctx, input: { product: "quiz_creator", subscriptionId: row.subscriptionId, returnUrl: origin } });
    expect(m.portal).toHaveBeenCalledTimes(1); noConfigurationMutations();
  });
  it("retains school billing authorization", async () => {
    m.requireBillingOrg.mockRejectedValue(new TRPCError({ code: "FORBIDDEN", message: "Only admins of the active school can manage billing" }));
    await expect(schoolPortal({ ctx, input: { origin } })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(m.orgSubscription).not.toHaveBeenCalled(); expect(m.list).not.toHaveBeenCalled(); expect(m.portal).not.toHaveBeenCalled();
  });
  it("retains the school missing-customer error", async () => {
    m.orgSubscription.mockResolvedValue(null);
    await expect(schoolPortal({ ctx, input: { origin } })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(m.list).not.toHaveBeenCalled(); expect(m.portal).not.toHaveBeenCalled(); noConfigurationMutations();
  });
});
