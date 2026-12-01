// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { COURSE360_PRICES } from "../shared/course360Pricing";
import { formatCourse360Dollars } from "../shared/course360PriceDisplay";
import { course360AppPurchaseLoginPath, type Course360PurchaseTier } from "../shared/course360AppPurchaseIntent";
import { COURSE360_PLATFORM_LOGO_ALT, COURSE360_PLATFORM_LOGO_URL } from "../client/src/config/platformBrand";

// Render the actual page, selectors, catalog and billing-recovery UI. Only the
// authentication/service boundary is mocked; no provider, customer or DB calls.
const boundary = vi.hoisted(() => ({
  auth: { user: null as null | { name: string; email: string }, loading: false },
  recovery: vi.fn(() => ({ data: { subscriptions: [] }, error: null })),
  portal: vi.fn(() => { throw new Error("Provider calls forbidden"); }),
  network: vi.fn(() => { throw new Error("Network forbidden"); }),
  privateQuery: vi.fn(() => { throw new Error("Private offers forbidden"); }),
  privateMutation: vi.fn(() => { throw new Error("Private checkout forbidden"); }),
}));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => boundary.auth }));
vi.mock("@/lib/trpc", () => ({ trpc: { billing: {
  getAppBillingRecovery: { useQuery: boundary.recovery },
  createAppPortalSession: { useMutation: () => ({ mutate: boundary.portal, isPending: false }) },
  getCrossToolOffers: { useQuery: boundary.privateQuery },
  createCrossToolCheckout: { useMutation: boundary.privateMutation },
  getCheckoutDisclosure: { useMutation: boundary.privateMutation },
} } }));
import QuizCreatorLandingPage from "../client/src/pages/QuizCreatorLandingPage";

beforeEach(() => {
  vi.clearAllMocks();
  boundary.auth.user = null;
  window.history.replaceState({}, "", "/quiz-creator-pro");
  vi.stubGlobal("fetch", boundary.network);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  expect(boundary.network).not.toHaveBeenCalled();
  expect(boundary.portal).not.toHaveBeenCalled();
  expect(boundary.privateQuery).not.toHaveBeenCalled();
  expect(boundary.privateMutation).not.toHaveBeenCalled();
});

const tiers = ["web", "desktop", "bundle"] as const;
function expectPurchaseSelection(container: HTMLElement, tier: Course360PurchaseTier, interval: "monthly" | "annual") {
  const selectors = screen.getAllByRole("combobox", { name: "App access" }) as HTMLSelectElement[];
  const intervals = screen.getAllByRole("combobox", { name: "Billing interval" }) as HTMLSelectElement[];
  expect(selectors).toHaveLength(2);
  expect(intervals).toHaveLength(2);
  selectors.forEach(select => expect(select.value).toBe(tier));
  intervals.forEach(select => expect(select.value).toBe(interval));
  const expectedPrice = `${formatCourse360Dollars(COURSE360_PRICES[`quiz_creator_${tier}`][interval])}/${interval === "annual" ? "year" : "month"}`;
  const offerSections = screen.getAllByRole("region", { name: "Choose app access" });
  expect(offerSections).toHaveLength(2);
  offerSections.forEach(section => expect(section.textContent).toContain(expectedPrice));
  const expectedPath = course360AppPurchaseLoginPath({ app: "quiz_creator", tier, interval });
  const purchase = screen.getByRole("link", { name: "Continue with selected Quiz Creator access" });
  expect(purchase.getAttribute("href")).toBe(expectedPath);
  const purchaseLinks = Array.from(container.querySelectorAll("a")).filter(a => decodeURIComponent(a.getAttribute("href") ?? "").includes("purchaseApp=quiz_creator"));
  expect(purchaseLinks.length).toBeGreaterThan(0);
  purchaseLinks.forEach(link => expect(link.getAttribute("href")).toBe(expectedPath));
}

describe("separate Quiz Creator marketing — owner-approved two-tool positioning", () => {
  it("has a dedicated quiz headline, product identity and supplied owner logo", () => {
    const { container } = render(<QuizCreatorLandingPage />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Build quizzes that go beyond recall.");
    expect(container.textContent).toContain("Course360™ Quiz Creator");
    expect(container.textContent).toContain("independent educators, course creators, trainers, academies and institutions");
    expect(screen.getByAltText(COURSE360_PLATFORM_LOGO_ALT).getAttribute("src")).toBe(COURSE360_PLATFORM_LOGO_URL);
    expect(container.textContent).not.toMatch(/QuizMaker|Run Your School/i);
    expect(container.querySelectorAll("h1")).toHaveLength(1);
    expect(container.querySelectorAll("main")).toHaveLength(1);
  });

  it("clearly separates subscriptions and provides direct LMS links to the homepage", () => {
    const { container } = render(<QuizCreatorLandingPage />);
    expect(container.textContent).toContain("Quiz Creator has its own subscription, separate from Course360™ LMS.");
    expect(container.textContent).toContain("not automatically included with a Course360™ LMS plan");
    screen.getAllByRole("link", { name: "Explore Course360™ LMS" }).forEach(link => expect(link.getAttribute("href")).toBe("/"));
    const footer = within(container.querySelector("footer")!);
    expect(footer.getByRole("link", { name: "Course360™ LMS" }).getAttribute("href")).toBe("/");
    expect(footer.getByRole("link", { name: "Quiz Creator" }).getAttribute("href")).toBe("/quiz-creator-pro");
    expect(footer.getByRole("link", { name: "Designed by SoundMedia, Inc." }).getAttribute("href")).toBe("https://www.soundmedianow.com");
  });

  it.each(["anonymous", "signed-in"])("never exposes private Studio or Creator upsells to %s visitors", identity => {
    if (identity === "signed-in") boundary.auth.user = { name: "Local fixture", email: "local@example.invalid" };
    window.history.replaceState({}, "", "/quiz-creator-pro?offer=builder_creator_web&package=pro_creator_web&paid=true&success=true");
    const { container } = render(<QuizCreatorLandingPage />);
    expect(container.textContent).not.toMatch(/\bStudio\b|Course360™ (?:Content )?Creator|school[- ]creator[- ]packages|payment successful|checkout certified/i);
    for (const anchor of container.querySelectorAll("a")) {
      expect(anchor.getAttribute("href")).not.toMatch(/\/(?:studio|creator)(?:[-/?#]|$)|[?&](?:offer|package)=/);
    }
    expectPurchaseSelection(container, "desktop", "monthly");
  });

  it("renders supported formats, media and native course workflow with explicit limits", () => {
    const { container } = render(<QuizCreatorLandingPage />);
    for (const name of ["Multiple choice", "True / false", "Hotspot", "Matching", "Fill in the blank", "Short answer", "Image choice"]) {
      expect(screen.getByRole("heading", { name })).toBeTruthy();
    }
    expect(container.textContent).toContain("image, audio or video");
    expect(container.textContent).toContain("Web authoring supports up to 20 questions per quiz");
    const limits = screen.getByRole("complementary", { name: "Native course delivery limits" });
    expect(limits.textContent).toContain("500-question snapshot ceiling");
    expect(limits.textContent).toContain("does not support advanced branching or question draws");
    expect(limits.textContent).toContain("does not increase the standalone Web authoring limit of 20 questions per quiz");
    expect(container.textContent).toContain("AI can assist with up to 20 multiple-choice or true/false questions from a topic plus a public URL");
    expect(container.textContent).toContain("Illustrative quiz preview — not an app demo");
  });

  it("replaces unsupported export, unrestricted-feature and no-card claims without changing billing policy", () => {
    const { container } = render(<QuizCreatorLandingPage />);
    expect(container.textContent).not.toMatch(/no (?:credit )?card required|AES-256|XLS import|Excel|one.click|unlimited quizzes|unlimited questions|all features included|every export format|Typeform|Google Forms/i);
    expect(container.textContent).toContain("14-day trial requires a payment method");
    expect(container.textContent).toContain("server-confirmed eligibility");
    expect(container.textContent).toContain("Annual billing charges the full yearly amount upfront");
    expect(container.textContent).toContain("Review the actual checkout disclosure before payment");
    expect(container.textContent).toContain("Native enrolled delivery has a 500-question snapshot ceiling and currently excludes branching/draw");
    expect(container.textContent).toContain("direct encrypted server import is not supported");
    expect(container.textContent).toContain("confirm the supported signed installer with the owner before purchasing Desktop or Bundle");
  });

  it("keeps Web Desktop and Bundle modes synchronized across both canonical selectors and every purchase link", () => {
    const { container } = render(<QuizCreatorLandingPage />);
    expectPurchaseSelection(container, "desktop", "monthly");
    for (const tier of tiers) {
      fireEvent.change(screen.getAllByRole("combobox", { name: "App access" })[0], { target: { value: tier } });
      expectPurchaseSelection(container, tier, "monthly");
      fireEvent.change(screen.getAllByRole("combobox", { name: "Billing interval" })[1], { target: { value: "annual" } });
      expectPurchaseSelection(container, tier, "annual");
      fireEvent.change(screen.getAllByRole("combobox", { name: "Billing interval" })[0], { target: { value: "monthly" } });
    }
    const choices = screen.getAllByRole("combobox", { name: "App access" })[0];
    expect(Array.from(choices.querySelectorAll("option"), option => option.getAttribute("value"))).toEqual(tiers);
  });

  it.each(tiers)("preserves %s annual URL preselection and the full annual catalog price", tier => {
    window.history.replaceState({}, "", `/quiz-creator-pro?purchaseApp=quiz_creator&accessTier=${tier}&interval=annual`);
    const { container } = render(<QuizCreatorLandingPage />);
    expectPurchaseSelection(container, tier, "annual");
    expect(container.textContent).toContain("annual is billed upfront");
    expect(container.textContent).not.toContain("/month");
  });

  it("rejects invalid purchase preselection without trusting success flags", () => {
    window.history.replaceState({}, "", "/quiz-creator-pro?purchaseApp=creator&accessTier=unlimited&interval=annual&success=true&paid=true");
    const { container } = render(<QuizCreatorLandingPage />);
    expectPurchaseSelection(container, "desktop", "monthly");
    expect(container.textContent).not.toMatch(/payment successful|access activated/i);
  });

  it("has mobile wrapping, 44px control guards and exact approved palette instead of green or purple accents", () => {
    const { container } = render(<QuizCreatorLandingPage />);
    const root = container.firstElementChild!;
    expect(root.classList.contains("min-w-0")).toBe(true);
    expect(root.classList.contains("break-words")).toBe(true);
    const nav = screen.getByRole("navigation", { name: "Quiz Creator navigation" });
    expect(nav.classList.contains("flex-wrap")).toBe(true);
    for (const anchor of container.querySelectorAll("a")) expect(anchor.className).toContain("min-h-[44px]");
    for (const section of screen.getAllByRole("region", { name: "Choose app access" })) {
      expect(section.parentElement!.className).toContain("[&_select]:min-h-[44px]");
      expect(section.parentElement!.className).toContain("[&_select]:max-w-full");
      expect(section.parentElement!.className).toContain("[&_label]:min-w-0");
    }
    const classes = Array.from(container.querySelectorAll("[class]"), element => element.className).join(" ");
    expect(classes).toContain("#24abbc");
    expect(classes).toContain("#4ad9e0");
    expect(classes).toContain("#0b1d35");
    expect(classes).not.toMatch(/(?:bg|text|border)-(?:green|emerald|purple|violet|teal)-/);
    expect(screen.getByRole("link", { name: "Skip to content" }).getAttribute("href")).toBe("#quiz-main");
    expect(container.querySelectorAll("blockquote")).toHaveLength(0);
  });
});
