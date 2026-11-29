// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Course360CrossToolCheckout } from "../client/src/components/Course360CrossToolCheckout";
import { Course360AppSkuSelector } from "../client/src/components/Course360AppSkuSelector";
import RegisterPage from "../client/src/pages/auth/RegisterPage";
import StudioLandingPage from "../client/src/pages/StudioLandingPage";
import CreatorLandingPage from "../client/src/pages/CreatorLandingPage";
import { createCourse360CheckoutConsentService } from "./lib/course360CheckoutConsent";
import { COURSE360_CROSS_TOOL_OFFERS } from "../shared/course360CrossToolOffers";
import { COURSE360_PRICES, course360StripeCents, type Course360PriceKey } from "../shared/course360Pricing";
import type { Course360CheckoutDisclosureRequest } from "../shared/course360CheckoutConsent";
const state = vi.hoisted(() => ({ query: {} as any, quote: vi.fn(), checkout: vi.fn(), refetch: vi.fn(), user: null as any, trial: true }));
vi.mock("@/lib/trpc", () => ({ trpc: { billing: {
  getCrossToolOffers: { useQuery: () => ({ ...state.query, refetch: state.refetch }) },
  getCheckoutDisclosure: { useMutation: () => ({ mutateAsync: state.quote }) },
  createCrossToolCheckout: { useMutation: () => ({ mutateAsync: state.checkout }) },
  createStudioSingleCheckout: { useMutation: () => ({ mutateAsync: state.checkout }) },
  createCreatorSingleCheckout: { useMutation: () => ({ mutateAsync: state.checkout }) },
  createQuizCreatorCheckout: { useMutation: () => ({ mutateAsync: state.checkout }) },
  createPlatformTrialCheckout: { useMutation: () => ({ mutateAsync: state.checkout }) },
}, useUtils: () => ({}), blueprintReferrals: { claimPendingInstall: { useMutation: () => ({}) } }, customAuth: { register: { useMutation: () => ({}) } } } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: state.user }) }));
vi.mock("@/hooks/useOrgAuthBranding", () => ({ useOrgAuthBranding: () => ({ branding: null, primary: "#24abbc", buttonText: "white", displayName: "Course360" }) }));
vi.mock("../client/src/components/Course360AppBillingRecovery", () => ({ Course360AppBillingRecovery: () => null }));
const service = createCourse360CheckoutConsentService({ signingKey: Buffer.alloc(32, 8) });
function quoteFor(request: Course360CheckoutDisclosureRequest) {
  const entry = request.product === "package" ? COURSE360_CROSS_TOOL_OFFERS[request.selection as keyof typeof COURSE360_CROSS_TOOL_OFFERS] : COURSE360_PRICES[(request.product === "platform" ? request.selection : `${request.product}_${request.selection}`) as Course360PriceKey];
  return service.issue(request, { actorBinding: "synthetic", schoolBinding: "synthetic", accountId: "acct_synthetic", livemode: false, priceId: "price_synthetic", recurringAmountCents: course360StripeCents(entry[request.interval]), currency: "usd", interval: request.interval, trialEligible: state.trial });
}
const dialog = () => screen.getByRole("dialog");
const submit = () => within(dialog()).getByRole("button", { name: /Continue to secure Stripe Checkout|Retry secure checkout|Opening secure checkout/ }) as HTMLButtonElement;
async function openPackage(annual = false) {
  if (annual) fireEvent.click(screen.getByRole("button", { name: "Annual" }));
  fireEvent.click(screen.getByRole("button", { name: "Continue with Course360™ Builder + Creator Web" }));
  fireEvent.change(within(dialog()).getByRole("textbox", { name: "Your name" }), { target: { value: "Synthetic owner" } });
  fireEvent.change(within(dialog()).getByRole("textbox", { name: "Email address" }), { target: { value: "synthetic@example.invalid" } });
}
async function loadTerms(root = document.body) { fireEvent.click(within(root).getByRole("button", { name: "Load billing terms" })); await waitFor(() => expect(within(root).getByText(/I explicitly accept/)).toBeTruthy()); }
function acceptTerms(root = document.body) { fireEvent.click(within(root).getByRole("checkbox", { name: /I explicitly accept/ })); }
beforeEach(() => { vi.clearAllMocks(); state.user = null; state.trial = true; state.query = { data: { offers: COURSE360_CROSS_TOOL_OFFERS, ready: true, catalogReady: true, provisioningReady: true }, error: null, isLoading: false, isFetching: false }; state.refetch.mockImplementation(async () => ({ data: state.query.data })); state.quote.mockImplementation(async request => quoteFor(request)); state.checkout.mockRejectedValue(new Error("Synthetic provider boundary: no checkout executed")); window.history.replaceState({}, "", "/"); });
afterEach(cleanup);
describe("root new-school signup and original app public CTA paths", () => {
  it("root registration preserves plan controls, does not create account, and submits exact consent only after review", async () => {
    render(React.createElement(RegisterPage));
    const button = screen.getByRole("button", { name: "Continue to secure checkout" }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.change(screen.getByRole("textbox", { name: "Full name" }), { target: { value: "Synthetic owner" } });
    fireEvent.change(screen.getByRole("textbox", { name: "Email address" }), { target: { value: "owner@example.invalid" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Choose your plan" }), { target: { value: "pro" } });
    await loadTerms(); expect(screen.getByRole("region", { name: "Current server billing terms" }).textContent).toContain("$199.97 USD / month");
    expect(button.disabled).toBe(true); acceptTerms(); fireEvent.click(button);
    await waitFor(() => expect(state.checkout).toHaveBeenCalledTimes(1));
    expect(state.checkout.mock.calls[0][0]).toMatchObject({ name: "Synthetic owner", email: "owner@example.invalid", plan: "pro", interval: "monthly", billingAcknowledgement: { accepted: true } });
    expect(state.quote.mock.calls[0][0]).toMatchObject({ target: "new_school", product: "platform", selection: "pro" });
  });
  it.each([["studio", StudioLandingPage], ["creator", CreatorLandingPage]] as const)("%s original Subscribe Now opens real pre-redirect review and keeps prior copy", async (app, Page) => {
    state.user = { id: 11 }; render(React.createElement(Page));
    fireEvent.click(screen.getByRole("button", { name: "Subscribe Now" }));
    expect(dialog().textContent).toContain("Review app Checkout"); expect(state.checkout).not.toHaveBeenCalled();
    await loadTerms(dialog()); acceptTerms(dialog());
    fireEvent.click(within(dialog()).getByRole("button", { name: "Continue to reviewed app Checkout" }));
    await waitFor(() => expect(state.checkout).toHaveBeenCalledTimes(1));
    expect(state.quote.mock.calls[0][0]).toMatchObject({ target: "standalone", product: app, selection: "desktop" });
    expect(state.checkout.mock.calls[0][0]).toMatchObject({ accessTier: "desktop", billingAcknowledgement: { accepted: true } });
    await waitFor(() => expect(dialog().textContent).toContain("Synthetic provider boundary"));
  });
});
describe("rendered mounted public package consent", () => {
  it("does not send checkout for a decorative original checkbox or forced form submit", async () => { render(React.createElement(Course360CrossToolCheckout)); await openPackage(); fireEvent.click(within(dialog()).getByRole("checkbox")); expect(submit().disabled).toBe(true); fireEvent.submit(within(dialog()).getByRole("textbox", { name: "Your name" }).closest("form")!); await waitFor(() => expect(within(dialog()).getByText(/Review current billing terms and explicitly accept/)).toBeTruthy()); expect(state.checkout).not.toHaveBeenCalled(); });
  it("renders annual server terms, requires deliberate consent and sends fresh exact acknowledgement", async () => { render(React.createElement(Course360CrossToolCheckout)); await openPackage(true); await loadTerms(dialog()); expect(dialog().textContent).toContain("$1,599.97 USD / year"); expect(dialog().textContent).toContain("First recurring charge"); expect(dialog().textContent).toContain("each year, billed all at once"); expect(submit().disabled).toBe(true); fireEvent.click(within(dialog()).getByRole("checkbox", { name: /I agree to create/ })); acceptTerms(dialog()); fireEvent.click(submit()); await waitFor(() => expect(state.checkout).toHaveBeenCalledTimes(1)); expect(state.quote).toHaveBeenCalledTimes(2); expect(state.checkout.mock.calls[0][0]).toMatchObject({ target: "new_school", offer: "builder_creator_web", interval: "annual", billingAcknowledgement: { version: 1, accepted: true } }); expect(state.checkout.mock.calls[0][0].billingAcknowledgement.quoteToken).toBeTruthy(); await waitFor(() => expect(dialog().textContent).toContain("Synthetic provider boundary")); });
  it("fresh trial/price snapshot drift refuses checkout, refreshes display and clears approval", async () => { render(React.createElement(Course360CrossToolCheckout)); await openPackage(); await loadTerms(dialog()); fireEvent.click(within(dialog()).getByRole("checkbox", { name: /I agree to create/ })); acceptTerms(dialog()); state.trial = false; fireEvent.click(submit()); await waitFor(() => expect(dialog().textContent).toContain("Billing price or trial eligibility changed")); expect(dialog().textContent).toContain("No introductory trial is available"); expect(dialog().textContent).toContain("First base charge: $169.97 USD at Checkout"); expect((within(dialog()).getByRole("checkbox", { name: /I explicitly accept/ }) as HTMLInputElement).checked).toBe(false); expect(state.checkout).not.toHaveBeenCalled(); });
  it("shows loading, server errors and bounded mobile scroll without silent fallback", async () => { let reject!: (reason: Error) => void; state.quote.mockImplementation(() => new Promise((_resolve, fail) => { reject = fail; })); render(React.createElement(Course360CrossToolCheckout)); await openPackage(); fireEvent.click(within(dialog()).getByRole("button", { name: "Load billing terms" })); expect(dialog().textContent).toContain("Checking current billing terms"); expect(dialog().className).toContain("max-h-[90dvh]"); expect(dialog().className).toContain("overflow-y-auto"); await act(async () => reject(new Error("Synthetic terms unavailable"))); expect(dialog().textContent).toContain("Synthetic terms unavailable"); expect(state.checkout).not.toHaveBeenCalled(); expect(submit().disabled).toBe(true); });
  it("identity edit invalidates exact accepted terms and cancellation sends no Checkout", async () => { render(React.createElement(Course360CrossToolCheckout)); await openPackage(); await loadTerms(dialog()); acceptTerms(dialog()); fireEvent.change(within(dialog()).getByRole("textbox", { name: "Email address" }), { target: { value: "changed@example.invalid" } }); expect(within(dialog()).queryByText(/I explicitly accept/)).toBeNull(); expect(submit().disabled).toBe(true); fireEvent.click(within(dialog()).getByRole("button", { name: "Cancel / back to packages" })); expect(screen.queryByRole("dialog")).toBeNull(); expect(state.checkout).not.toHaveBeenCalled(); });
});
describe("rendered standalone app consent", () => {
  it.each(["studio", "creator", "quiz_creator"] as const)("preserves %s SKU controls and submits acknowledgement only after exact review", async app => { state.user = { id: 11 }; render(React.createElement(Course360AppSkuSelector, { app })); const button = screen.getByRole("button", { name: "Continue with selected app access" }) as HTMLButtonElement; expect(button.disabled).toBe(true); fireEvent.change(screen.getByRole("combobox", { name: "App access" }), { target: { value: "web" } }); fireEvent.change(screen.getByRole("combobox", { name: "Billing interval" }), { target: { value: "annual" } }); await loadTerms(); expect(state.quote.mock.calls[0][0]).toMatchObject({ target: "standalone", product: app, selection: "web", interval: "annual" }); acceptTerms(); expect(button.disabled).toBe(false); fireEvent.click(button); await waitFor(() => expect(state.checkout).toHaveBeenCalledTimes(1)); expect(state.checkout.mock.calls[0][0]).toMatchObject({ accessTier: "web", interval: "annual", billingAcknowledgement: { accepted: true } }); await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Synthetic provider boundary")); });
  it("changing SKU clears prior reviewed acknowledgement", async () => { state.user = { id: 11 }; render(React.createElement(Course360AppSkuSelector, { app: "creator" })); await loadTerms(); acceptTerms(); fireEvent.change(screen.getByRole("combobox", { name: "App access" }), { target: { value: "bundle" } }); expect((screen.getByRole("button", { name: "Continue with selected app access" }) as HTMLButtonElement).disabled).toBe(true); expect(screen.queryByText(/I explicitly accept/)).toBeNull(); expect(state.checkout).not.toHaveBeenCalled(); });
});
