// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const m = vi.hoisted(() => ({ request: vi.fn(), studio: vi.fn(), creator: vi.fn(), prepare: vi.fn(), consent: {} as any }));
vi.mock("@/lib/trpc", () => ({ trpc: { billing: {
  createStudioSingleCheckout: { useMutation: () => ({ mutateAsync: m.studio }) },
  createCreatorSingleCheckout: { useMutation: () => ({ mutateAsync: m.creator }) },
} } }));
vi.mock("@/hooks/useCourse360CheckoutConsent", () => ({ useCourse360CheckoutConsent: (request: unknown) => { m.request(request); return m.consent; } }));
import { Course360PrivateToolPaymentRequest } from "../client/src/components/Course360PrivateToolPaymentRequest";
const ack = { version: 1, accepted: true, quoteToken: "q".repeat(40), disclosureHash: "d".repeat(64) };
const url = "https://checkout.stripe.com/c/pay/cs_fixture";
beforeEach(() => {
  vi.clearAllMocks();
  m.prepare.mockResolvedValue(ack); m.studio.mockResolvedValue({ checkoutUrl: url }); m.creator.mockResolvedValue({ checkoutUrl: url });
  m.consent = { quote: { label: "Approved Web access", trialDays: 0, recurringAmountCents: 3997, amountDueNowCents: 3997, interval: "monthly", firstChargeTiming: "at_checkout", expiresAt: Date.now() + 600000 }, accepted: true, prepare: m.prepare, setAccepted: vi.fn(), canLoad: true, reload: vi.fn(), loading: false, error: null };
});
afterEach(cleanup);
function pay() { return screen.getByRole("button", { name: "Pay to activate approved Web access" }); }

describe("private administrator-approved payment request", () => {
  it.each(["studio", "creator"] as const)("binds %s exact school and Web-only selection to disclosure and checkout", async app => {
    const navigate = vi.fn();
    render(<Course360PrivateToolPaymentRequest app={app} orgId={7} retry={vi.fn()} navigateToCheckout={navigate} />);
    expect(m.request).toHaveBeenLastCalledWith({ target: "standalone", product: app, selection: "web", interval: "monthly", origin: window.location.origin, orgId: 7 });
    fireEvent.click(pay());
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(url));
    expect(app === "studio" ? m.studio : m.creator).toHaveBeenCalledWith({ accessTier: "web", interval: "monthly", origin: window.location.origin, orgId: 7, billingAcknowledgement: ack });
    expect(app === "studio" ? m.creator : m.studio).not.toHaveBeenCalled();
    expect(screen.queryByText(/activated successfully/i)).toBeNull();
  });
  it("shows canonical monthly and annual approved prices without Desktop or Bundle selector", () => {
    render(<Course360PrivateToolPaymentRequest app="creator" orgId={7} retry={vi.fn()} />);
    expect(screen.getByText("$99.97 USD / month")).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "annual" } });
    expect(screen.getByText("$899.97 USD / year")).toBeTruthy();
    expect(m.request).toHaveBeenLastCalledWith(expect.objectContaining({ interval: "annual", selection: "web", orgId: 7 }));
    expect(screen.queryByRole("option", { name: /desktop|bundle/i })).toBeNull();
  });
  it.each(["unaccepted", "loading", "missing-quote", "trial"])("never submits %s consent", state => {
    if (state === "unaccepted") m.consent.accepted = false;
    if (state === "loading") m.consent.loading = true;
    if (state === "missing-quote") m.consent.quote = null;
    if (state === "trial") m.consent.quote.trialDays = 14;
    render(<Course360PrivateToolPaymentRequest app="studio" orgId={7} retry={vi.fn()} />);
    expect((pay() as HTMLButtonElement).disabled).toBe(true); fireEvent.click(pay());
    expect(m.prepare).not.toHaveBeenCalled(); expect(m.studio).not.toHaveBeenCalled();
  });
  it("stops before checkout when fresh terms differ or approval was revoked", async () => {
    m.prepare.mockRejectedValue(new Error("Current profile approval changed"));
    render(<Course360PrivateToolPaymentRequest app="studio" orgId={7} retry={vi.fn()} />);
    fireEvent.click(pay()); await waitFor(() => expect(screen.getAllByRole("alert").some(el => el.textContent?.includes("approval changed"))).toBe(true));
    expect(m.studio).not.toHaveBeenCalled();
  });
  it.each(["https://example.com/pay", "javascript:alert(1)", "https://checkout.stripe.com.evil.test/pay", "https://checkout.stripe.com@evil.test/pay", null])("never navigates an unsafe destination %j", async checkoutUrl => {
    m.studio.mockResolvedValue({ checkoutUrl }); const navigate = vi.fn();
    render(<Course360PrivateToolPaymentRequest app="studio" orgId={7} retry={vi.fn()} navigateToCheckout={navigate} />);
    fireEvent.click(pay()); await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("trusted Stripe"));
    expect(navigate).not.toHaveBeenCalled();
  });
  it("locks same-tick duplicate submission", async () => {
    let resolve!: (value: typeof ack) => void; m.prepare.mockImplementation(() => new Promise(done => { resolve = done; }));
    render(<Course360PrivateToolPaymentRequest app="creator" orgId={7} retry={vi.fn()} navigateToCheckout={vi.fn()} />);
    const button = pay(); fireEvent.click(button); fireEvent.click(button); expect(m.prepare).toHaveBeenCalledTimes(1);
    await act(async () => { resolve(ack); }); expect(m.creator).toHaveBeenCalledTimes(1);
  });
  it("does not submit old-school consent after school changes during preparation", async () => {
    let resolve!: (value: typeof ack) => void; m.prepare.mockImplementation(() => new Promise(done => { resolve = done; }));
    const props = { app: "studio" as const, orgId: 7, retry: vi.fn(), navigateToCheckout: vi.fn() };
    const result = render(<Course360PrivateToolPaymentRequest {...props} />); fireEvent.click(pay());
    result.rerender(<Course360PrivateToolPaymentRequest {...props} orgId={8} />);
    await act(async () => { resolve(ack); }); expect(m.studio).not.toHaveBeenCalled(); expect(props.navigateToCheckout).not.toHaveBeenCalled();
  });
  it("does not navigate after the approved panel is unmounted during checkout", async () => {
    let resolve!: (value: { checkoutUrl: string }) => void; m.studio.mockImplementation(() => new Promise(done => { resolve = done; }));
    const navigate = vi.fn(); const result = render(<Course360PrivateToolPaymentRequest app="studio" orgId={7} retry={vi.fn()} navigateToCheckout={navigate} />);
    fireEvent.click(pay()); await waitFor(() => expect(m.studio).toHaveBeenCalledOnce()); result.unmount();
    await act(async () => { resolve({ checkoutUrl: url }); }); expect(navigate).not.toHaveBeenCalled();
  });
  it("retains billing history recovery and explicit status recheck", () => {
    const retry = vi.fn(); render(<Course360PrivateToolPaymentRequest app="creator" orgId={7} retry={retry} />);
    expect(screen.getByRole("link", { name: "Existing billing and payment history" }).getAttribute("href")).toBe("/creator/billing");
    fireEvent.click(screen.getByRole("button", { name: "Check activation status" })); expect(retry).toHaveBeenCalledOnce();
  });
});
