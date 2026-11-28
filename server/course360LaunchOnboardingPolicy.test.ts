import { describe, expect, it } from "vitest";
import { hasUsableSchoolSubscription, getEffectiveSchoolSubscriptionPlan, getEffectiveSubscriptionPlan } from "../shared/subscriptionEntitlement";
import { canUseHiddenPrivateCourseVisibility } from "./lib/courseVisibilityEntitlement";
import { course360LaunchCheckoutBillingDisclosure } from "./lib/course360LaunchOnboardingDisclosure";
import { course360LaunchOnboardingPending, parseCourse360LaunchOnboardingPending } from "./lib/course360LaunchOnboarding";
import { isCourse360LaunchOnboardingConfigured } from "./lib/course360CrossToolOnboardingReadiness";
const now = new Date("2026-11-28T18:00:00Z");
const future = new Date("2026-11-28T18:00:01Z"), past = new Date("2026-11-28T17:59:59Z");
const paid = { plan: "pro", status: "active", rawStripeStatus: "active", stripeSubscriptionId: "sub_fixture", currentPeriodEnd: future };

describe("launch source/date-aware school entitlement", () => {
  it.each(["starter", "builder", "pro", "enterprise"]) ("keeps current %s paid and trial operations until their exact expiry boundary", plan => {
    expect(getEffectiveSchoolSubscriptionPlan({ ...paid, plan }, now)).toBe(plan);
    expect(getEffectiveSchoolSubscriptionPlan({ ...paid, plan, currentPeriodEnd: now }, now)).toBe("free");
    expect(getEffectiveSchoolSubscriptionPlan({ ...paid, plan, status: "trialing", rawStripeStatus: "trialing", trialEndsAt: future }, now)).toBe(plan);
    expect(getEffectiveSchoolSubscriptionPlan({ ...paid, plan, status: "trialing", rawStripeStatus: "trialing", trialEndsAt: now }, now)).toBe("free");
  });
  it.each([null, undefined, "invalid", past, now, new Date(NaN)])("denies cached active paid access with unusable paid-through date %s", currentPeriodEnd => {
    expect(hasUsableSchoolSubscription({ ...paid, currentPeriodEnd }, now)).toBe(false);
  });
  it("preserves scheduled cancellation only through paid-through and never grants terminal/provider-denied state", () => {
    expect(hasUsableSchoolSubscription({ ...paid, cancelAtPeriodEnd: true }, now)).toBe(true);
    expect(hasUsableSchoolSubscription({ ...paid, cancelAtPeriodEnd: true, currentPeriodEnd: now }, now)).toBe(false);
    for (const rawStripeStatus of ["canceled", "past_due", "unpaid", "paused", "incomplete", "incomplete_expired"]) {
      expect(hasUsableSchoolSubscription({ ...paid, rawStripeStatus }, now)).toBe(false);
      expect(hasUsableSchoolSubscription({ ...paid, status: rawStripeStatus }, now)).toBe(false);
    }
  });
  it("a future paid-through date does not rescue an expired or missing trial", () => {
    for (const trialEndsAt of [null, now, past, "invalid"]) expect(hasUsableSchoolSubscription({ ...paid, status: "trialing", rawStripeStatus: "trialing", trialEndsAt }, now)).toBe(false);
    expect(hasUsableSchoolSubscription({ ...paid, status: "trialing", rawStripeStatus: "trialing", trialEndsAt: future, currentPeriodEnd: now }, now)).toBe(false);
  });
  it("retains reviewed manual optional expiry and legacy Free without inventing paid provenance", () => {
    const manual = { plan: "enterprise", status: "active", assignedByUserId: 19 };
    expect(getEffectiveSchoolSubscriptionPlan(manual, now)).toBe("enterprise");
    expect(getEffectiveSchoolSubscriptionPlan({ ...manual, currentPeriodEnd: future }, now)).toBe("enterprise");
    expect(getEffectiveSchoolSubscriptionPlan({ ...manual, currentPeriodEnd: now }, now)).toBe("free");
    expect(getEffectiveSchoolSubscriptionPlan({ ...manual, assignedByUserId: null }, now)).toBe("free");
    expect(hasUsableSchoolSubscription({ plan: "free", status: "active" }, now)).toBe(true);
    expect(getEffectiveSchoolSubscriptionPlan({ plan: "free", status: "active" }, now)).toBe("free");
  });
  it("accepts serialized dates but never changes sources and lets old two-argument callers migrate additively", () => {
    const source = Object.freeze({ ...paid, currentPeriodEnd: future.toISOString() });
    expect(getEffectiveSchoolSubscriptionPlan(source, now)).toBe("pro");
    expect(getEffectiveSubscriptionPlan("pro", "active")).toBe("pro");
    expect(getEffectiveSubscriptionPlan("pro", "active", { ...paid, currentPeriodEnd: now }, now)).toBe("free");
    expect(canUseHiddenPrivateCourseVisibility("pro", "active", source, now)).toBe(true);
    expect(canUseHiddenPrivateCourseVisibility("pro", "active", { ...paid, currentPeriodEnd: now }, now)).toBe(false);
    expect(source.currentPeriodEnd).toBe(future.toISOString());
  });
});
describe("launch actual immutable checkout billing disclosure", () => {
  it.each(["starter", "builder", "pro"])("%s discloses actual first reserved trial and no repeat trial after abandonment", selection => {
    const record = { selection, product: "signup", interval: "annual", trial: true, spec: JSON.stringify({ metadata: { type: "platform_trial_signup" } }) };
    expect(course360LaunchCheckoutBillingDisclosure(record)).toMatchObject({ trialEligible: true, trialDays: 14, cardRequired: true, firstChargeTiming: "after_trial", interval: "annual", firstChargeAt: null, providerConfirmationRequired: true });
    expect(course360LaunchCheckoutBillingDisclosure({ ...record, trial: false })).toMatchObject({ trialEligible: false, trialDays: 0, firstChargeTiming: "at_checkout" });
  });
  it.each([["builder_creator_web", "monthly", 16997], ["builder_creator_web", "annual", 159997], ["pro_creator_web", "monthly", 24997], ["pro_creator_web", "annual", 249700]] as const)("keeps %s %s exact approved price", (offer, interval, cents) => {
    const record = { selection: offer.startsWith("pro") ? "pro" : "builder", product: "signup", interval, trial: false, spec: JSON.stringify({ metadata: { type: "course360_cross_tool_v1", cross_tool_offer: offer } }) };
    expect(course360LaunchCheckoutBillingDisclosure(record, { amount_total: cents, subscription: null })).toMatchObject({ catalogRecurringAmountCents: cents, amountDueNowCents: cents, firstChargeTiming: "at_checkout" });
  });
  it("reports provider-confirmed charge date without estimating a false calendar date", () => {
    const record = { selection: "starter", product: "signup", interval: "monthly", trial: true, spec: "{}" };
    expect(course360LaunchCheckoutBillingDisclosure(record, { amount_total: 0, subscription: { trial_end: 1812345678 } as any })).toMatchObject({ amountDueNowCents: 0, firstChargeAt: 1812345678, catalogRecurringAmountCents: 3997 });
    expect(() => course360LaunchCheckoutBillingDisclosure({ ...record, interval: "weekly" })).toThrow("immutable billing interval");
  });
});
describe("launch onboarding marker and transport configuration", () => {
  it("round-trips both new/existing markers below the existing column limit without raw tokens", () => {
    for (const existing of [false, true]) {
      const marker = course360LaunchOnboardingPending(existing);
      expect(marker.length).toBeLessThanOrEqual(500); expect(parseCourse360LaunchOnboardingPending(marker)?.account).toBe(existing ? "existing" : "new");
    }
    for (const bad of [null, "", "null", "{}", "{", "cross_tool_email_pending:unknown", JSON.stringify({ v: 1, kind: "course360_onboarding", account: "new", attempts: -1 })]) expect(parseCourse360LaunchOnboardingPending(bad)).toBeNull();
  });
  it("never substitutes SMTP-only configuration for the actual retained SendGrid transport and preserves approved sender", () => {
    expect(isCourse360LaunchOnboardingConfigured({ SMTP_HOST: "smtp.example.test" })).toBe(false);
    const env = Object.freeze({ SENDGRID_API_KEY: "SG_synthetic_fixture", SENDGRID_FROM_EMAIL: "hello@teachific.net" });
    expect(isCourse360LaunchOnboardingConfigured(env)).toBe(true); expect(env.SENDGRID_FROM_EMAIL).toBe("hello@teachific.net");
    expect(isCourse360LaunchOnboardingConfigured({ ...env, SENDGRID_API_KEY: " " })).toBe(false);
  });
});
