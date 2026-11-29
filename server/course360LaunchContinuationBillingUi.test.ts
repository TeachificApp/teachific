// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import BillingPage from "../client/src/pages/profile/BillingPage";
import { createCourse360CheckoutConsentService } from "./lib/course360CheckoutConsent";
import { COURSE360_PRICES } from "../shared/course360Pricing";
const state = vi.hoisted(() => ({ checkout: vi.fn(), quote: vi.fn(), subscription: {} as any }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: 11 } }) }));
vi.mock("@/lib/trpc", () => ({ trpc: { billing: {
 getSubscription: { useQuery: () => ({ data: state.subscription, isLoading: false }) },
 getCheckoutDisclosure: { useMutation: () => ({ mutateAsync: state.quote }) },
 createCheckoutSession: { useMutation: () => ({ mutateAsync: state.checkout }) },
 createPortalSession: { useMutation: () => ({}) }, contactEnterprise: { useMutation: () => ({}) }, changePlan: { useMutation: () => ({}) }, cancelSubscription: { useMutation: () => ({}) }, reactivateSubscription: { useMutation: () => ({}) },
 }, useUtils: () => ({ billing: { getSubscription: { invalidate: vi.fn() } } }) } }));
const service = createCourse360CheckoutConsentService({ signingKey: Buffer.alloc(32, 9) });
beforeEach(() => { vi.clearAllMocks(); window.history.replaceState({}, "", "/billing"); state.subscription = { orgId: 5, orgName: "Synthetic school", plan: "free", status: "active", canManageBilling: true, canChangeExistingSubscription: false, introductoryTrialAvailable: true, limits: { maxAdmins: 1, maxMembers: 1, maxCourses: 1, maxStorageGb: 0.1 } }; state.quote.mockImplementation(async request => service.issue(request, { actorBinding: "user:11", schoolBinding: "school:5", accountId: "acct_synthetic", priceId: "price_synthetic", livemode: false, recurringAmountCents: Math.round(COURSE360_PRICES[request.selection as "starter"][request.interval as "monthly"] * 100), currency: "usd", interval: request.interval, trialEligible: true })); state.checkout.mockRejectedValue(new Error("Synthetic Checkout boundary")); });
afterEach(cleanup);
async function open() { render(React.createElement(BillingPage)); const choices = screen.getAllByRole("button", { name: /Start.*Trial|Upgrade/i }); fireEvent.click(choices[0]); await waitFor(() => expect(screen.getByRole("dialog", { name: "Review your school subscription Checkout" })).toBeTruthy()); }
describe("real billing first-subscription pre-redirect review", () => {
 it("opens review instead of immediate Checkout and cancel leaves billing untouched", async () => { await open(); expect(state.checkout).not.toHaveBeenCalled(); expect(state.quote).not.toHaveBeenCalled(); const dialog = screen.getByRole("dialog"); expect((within(dialog).getByRole("button", { name: "Continue to reviewed Stripe Checkout" }) as HTMLButtonElement).disabled).toBe(true); fireEvent.click(within(dialog).getByRole("button", { name: "Cancel / retain current billing" })); expect(screen.queryByRole("dialog")).toBeNull(); expect(state.checkout).not.toHaveBeenCalled(); });
 it("requires server price and explicit fresh acknowledgement, then shows actionable provider-boundary error", async () => { await open(); const dialog = screen.getByRole("dialog"); fireEvent.click(within(dialog).getByRole("button", { name: "Load billing terms" })); await waitFor(() => expect(within(dialog).getByRole("checkbox", { name: /I explicitly accept/ })).toBeTruthy()); expect(state.quote.mock.calls[0][0]).toMatchObject({ target: "school", product: "platform", selection: "starter" }); fireEvent.click(within(dialog).getByRole("checkbox", { name: /I explicitly accept/ })); fireEvent.click(within(dialog).getByRole("button", { name: "Continue to reviewed Stripe Checkout" })); await waitFor(() => expect(state.checkout).toHaveBeenCalledTimes(1)); expect(state.checkout.mock.calls[0][0]).toMatchObject({ plan: "starter", interval: "monthly", billingAcknowledgement: { accepted: true } }); expect(state.quote).toHaveBeenCalledTimes(2); await waitFor(() => expect(within(dialog).getByRole("alert").textContent).toContain("Synthetic Checkout boundary")); });
});
