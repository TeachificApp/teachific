// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { COURSE360_PUBLIC_OFFERING } from "../shared/course360PublicOffering";
import { COURSE360_PRICES } from "../shared/course360Pricing";
import { formatCourse360Dollars } from "../shared/course360PriceDisplay";
import {
  COURSE360_HOME_BANNER_URL, COURSE360_HOME_BANNER_ALT,
  COURSE360_PLATFORM_LOGO_URL, COURSE360_PLATFORM_LOGO_ALT,
} from "../client/src/config/platformBrand";
import type { Course360CrossToolOffersProps } from "../client/src/components/Course360CrossToolOffers";

// Only auth and the remote service boundary are mocked. All public marketing,
// retained cross-tool components, Quiz offer selection, and billing UI are real.
const boundary = vi.hoisted(() => {
  const appPortal = vi.fn(() => { throw new Error("Provider operations forbidden"); });
  return {
  auth: { user: null as null | { name: string; email: string }, loading: false },
  packageQuery: vi.fn(() => { throw new Error("Private package catalog must not mount"); }),
  packageMutation: vi.fn(() => { throw new Error("Private package checkout must not mount"); }),
  disclosureMutation: vi.fn(() => { throw new Error("Package disclosure must not mount"); }),
  appRecovery: vi.fn(() => ({ data: { subscriptions: [] }, error: null })),
  appPortalHook: vi.fn(() => ({ mutate: appPortal, isPending: false })),
  appPortal,
  fetch: vi.fn(() => { throw new Error("Network forbidden in rendered marketing tests"); }),
  };
});
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => boundary.auth }));
vi.mock("@/lib/trpc", () => ({ trpc: { billing: {
  getCrossToolOffers: { useQuery: boundary.packageQuery },
  createCrossToolCheckout: { useMutation: boundary.packageMutation },
  getCheckoutDisclosure: { useMutation: boundary.disclosureMutation },
  getAppBillingRecovery: { useQuery: boundary.appRecovery },
  createAppPortalSession: { useMutation: boundary.appPortalHook },
} } }));
import LandingPage from "../client/src/pages/LandingPage";
import HelpPage from "../client/src/pages/HelpPage";
import QuizCreatorLandingPage from "../client/src/pages/QuizCreatorLandingPage";
import { Course360ContentTrack } from "../client/src/components/Course360MarketingTracks";
import { Course360LaunchPaidToolsOfferSelection } from "../client/src/components/Course360LaunchPaidToolsOfferSelection";

beforeEach(() => {
  vi.clearAllMocks();
  boundary.auth.user = null;
  boundary.auth.loading = false;
  window.history.replaceState({}, "", "/");
  vi.stubGlobal("fetch", boundary.fetch);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  expect(boundary.packageQuery).not.toHaveBeenCalled();
  expect(boundary.packageMutation).not.toHaveBeenCalled();
  expect(boundary.disclosureMutation).not.toHaveBeenCalled();
  expect(boundary.appPortal).not.toHaveBeenCalled();
  expect(boundary.fetch).not.toHaveBeenCalled();
});

function expectOnlyPublicMarketing(container: HTMLElement) {
  // Check all DOM, including menus normally hidden with hover styles.
  const text = (container.textContent ?? "").replace(/Quiz Creator/g, "Quiz");
  expect(text).not.toMatch(/\bStudio\b|\bCreator\b|school\s*\+|school[- ]creator[- ]packages|Creator Web|Content Creator Platform/);
  const links = Array.from(container.querySelectorAll("a"), a => a.getAttribute("href") ?? "");
  for (const href of links) expect(href).not.toMatch(/\/(?:studio|creator)(?:[-/?#]|$)|school-creator-packages|[?&](?:offer|package)=/);
  expect(container.querySelector("#school-creator-packages")).toBeNull();
}
const QUOTES = [
  ["Course360™ replaced three separate tools I was paying for. The SCORM support alone saved me hours every week, and my students love the clean learning experience.", "Dr. Sarah Mitchell", "Medical Education Director"],
  ["I launched my first course in under an hour. The analytics dashboard showed me exactly which lessons students were dropping off, so I could fix them fast.", "James Okafor", "Corporate Trainer"],
  ["The branded school page looks incredibly professional. My students can't believe I built it myself — they think I hired a developer.", "Priya Sharma", "Yoga & Wellness Instructor"],
] as const;

describe("Course360 current public marketing policy — retained private source, public LMS and Quiz only", () => {
  it("uses the immutable owner policy without widening acquisition", () => {
    expect(Object.isFrozen(COURSE360_PUBLIC_OFFERING)).toBe(true);
    expect(COURSE360_PUBLIC_OFFERING).toEqual({ school: true, quizCreator: true, studio: false, creator: false, creatorSchoolPackages: false });
  });

  it.each(["anonymous", "signed-in"])("renders positive LMS and separate Quiz marketing for %s without the default package adapter", identity => {
    if (identity === "signed-in") boundary.auth.user = { name: "Local Test", email: "local@example.invalid" };
    const { container } = render(<LandingPage />);
    expectOnlyPublicMarketing(container);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Run Your School.Build Better Quizzes.");
    expect(screen.getByRole("heading", { level: 2, name: "Run Your School" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Quiz Creator" })).toBeTruthy();
    expect(container.textContent).toContain("Quiz Creator is a separate subscription");
    expect(document.title).toBe("Course360™ — Run Your School. Quiz Creator Add-on.");
    const hero = container.querySelector<HTMLElement>("#hero")!;
    for (const [name, id] of [["Run Your School", "run-your-school"], ["Explore Quiz Creator", "quiz-creator"]]) {
      expect(within(hero).getByRole("link", { name }).getAttribute("href")).toBe(`#${id}`);
      expect(container.querySelectorAll(`#${id}`)).toHaveLength(1);
    }
    const nav = container.querySelector("nav")!;
    const tools = nav.querySelector(".group")!;
    expect(Array.from(tools.querySelectorAll("a"), a => a.getAttribute("href"))).toEqual(["/quiz-creator-pro"]);
    const footer = container.querySelector<HTMLElement>("footer.bg-gray-900")!;
    const toolsHeading = within(footer).getByRole("heading", { name: "Standalone Tools" });
    expect(Array.from(toolsHeading.parentElement!.querySelectorAll("a"), a => a.getAttribute("href"))).toEqual(["/quiz-creator-pro"]);
  });

  it("does not mount injected ready crossToolOffers or trust acquisition query parameters", () => {
    window.history.replaceState({}, "", "/?offer=builder_creator_web&package=pro_creator_web&success=true&paid=true&checkout=success&session_id=unverified");
    const checkout = vi.fn(() => { throw new Error("Injected checkout forbidden"); });
    const offers: Course360CrossToolOffersProps = {
      catalogStatus: "ready", onCheckout: checkout,
      readiness: { builder_creator_web: { monthly: true, annual: true }, pro_creator_web: { monthly: true, annual: true } },
    };
    const view = render(<LandingPage crossToolOffers={offers} />);
    expectOnlyPublicMarketing(view.container);
    expect(screen.queryByRole("button", { name: /Continue with Course360/ })).toBeNull();
    expect(view.container.textContent).not.toMatch(/payment successful|package checkout|checking package/i);
    view.rerender(<LandingPage />);
    expectOnlyPublicMarketing(view.container);
    view.rerender(<LandingPage crossToolOffers={offers} />);
    expectOnlyPublicMarketing(view.container);
    expect(checkout).not.toHaveBeenCalled();
  });

  it("preserves the supplied banner, logo and all three exact approved testimonials", () => {
    const { container } = render(<LandingPage />);
    expect(screen.getByAltText(COURSE360_HOME_BANNER_ALT).getAttribute("src")).toBe(COURSE360_HOME_BANNER_URL);
    expect(screen.getByAltText(COURSE360_PLATFORM_LOGO_ALT).getAttribute("src")).toBe(COURSE360_PLATFORM_LOGO_URL);
    const quotes = container.querySelectorAll("blockquote");
    expect(quotes).toHaveLength(3);
    QUOTES.forEach(([quote, name, role], index) => {
      expect(quotes[index].textContent).toBe(`“${quote}”`);
      const article = quotes[index].closest("article")!;
      expect(article.textContent).toContain(name);
      expect(article.textContent).toContain(role);
      expect(article.querySelector('[aria-label="5 out of 5 stars"]')).not.toBeNull();
    });
  });

  it("keeps Run Your School immediately followed by all LMS pricing and the 19 non-Studio comparison rows", () => {
    const { container } = render(<LandingPage />);
    const school = container.querySelector("#run-your-school")!;
    const pricing = container.querySelector<HTMLElement>("#pricing")!;
    const quiz = container.querySelector("#quiz-creator")!;
    expect(school.nextElementSibling).toBe(pricing);
    expect(pricing.nextElementSibling).toBe(quiz);
    expect(within(pricing).getByRole("heading", { name: "Run Your School: LMS plans" })).toBeTruthy();
    for (const key of ["starter", "builder", "pro"] as const) {
      expect(pricing.textContent).toContain(formatCourse360Dollars(COURSE360_PRICES[key].monthly));
      expect(pricing.querySelector(`a[href="/register?plan=${key}"]`)).not.toBeNull();
    }
    const table = within(pricing).getByRole("table");
    expect(Array.from(table.querySelectorAll("th"), cell => cell.textContent)).toEqual(["Feature", "Starter", "Builder", "Pro", "Enterprise"]);
    const rows = Array.from(table.querySelectorAll("tbody tr"));
    expect(rows.map(row => row.querySelector("td")?.textContent)).toEqual([
      "Courses", "Students", "Storage", "Video lessons", "Quiz builder", "Public school page", "SCORM support",
      "Membership tiers", "Community", "Custom domain", "White-label branding", "Email campaigns", "Deep analytics",
      "Affiliate platform", "SSO / SAML", "Platform transaction fee", "Stripe payment gateway", "Group registrations", "Dedicated support",
    ]);
    expect(rows[0].textContent).toBe("Courses52050Unlimited");
    expect(rows[1].textContent).toBe("Students1,0005,00015,000Unlimited");
    expect(rows[2].textContent).toBe("Storage1 TB2 TB5 TBUnlimited");
    expect(rows[7].textContent).toBe("Membership tiers1310Unlimited");
    for (const row of rows) expect(row.querySelectorAll("td")).toHaveLength(5);
    const features = container.querySelector("#features")!;
    expect(features.querySelectorAll("h3")).toHaveLength(9);
    expect(features.textContent).toContain("SCORM & HTML5 Support");
    expect(features.textContent).toContain("Member Management");
  });

  it("renders only the Quiz tool card with approved monthly and full annual Web prices", () => {
    const { container } = render(<Course360ContentTrack />);
    expectOnlyPublicMarketing(container);
    expect(container.querySelectorAll("article")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Explore Quiz Creator" }).getAttribute("href")).toBe("/quiz-creator-pro");
    expect(container.textContent).toContain(formatCourse360Dollars(COURSE360_PRICES.quiz_creator_web.monthly));
    expect(container.textContent).toContain("20 questions per quiz");
    fireEvent.click(screen.getByRole("button", { name: "Annual" }));
    expect(container.textContent).toContain(formatCourse360Dollars(COURSE360_PRICES.quiz_creator_web.annual));
    expect(container.textContent).toContain("Billed upfront annually — the full yearly amount is charged at once.");
    expect(container.textContent).not.toContain("/ month");
    fireEvent.click(screen.getByRole("button", { name: "Monthly" }));
    expect(container.textContent).toContain("Billed monthly.");
  });

  it("retains the functional Quiz access selector and prices without school-included private-tool claims", () => {
    const onTier = vi.fn(), onInterval = vi.fn();
    const view = render(<Course360LaunchPaidToolsOfferSelection app="quiz_creator" tier="web" interval="monthly" onTier={onTier} onInterval={onInterval} />);
    expectOnlyPublicMarketing(view.container);
    expect(view.container.textContent).toContain("Quiz Creator is a separate paid add-on");
    expect(view.container.textContent).toContain("Web authoring permits 20 questions per quiz");
    expect(view.container.textContent).toContain("$39.97/month");
    fireEvent.change(screen.getByRole("combobox", { name: "App access" }), { target: { value: "desktop" } });
    fireEvent.change(screen.getByRole("combobox", { name: "Billing interval" }), { target: { value: "annual" } });
    expect(onTier).toHaveBeenCalledWith("desktop");
    expect(onInterval).toHaveBeenCalledWith("annual");
    view.rerender(<Course360LaunchPaidToolsOfferSelection app="quiz_creator" tier="desktop" interval="annual" onTier={onTier} onInterval={onInterval} />);
    expect(view.container.textContent).toContain("$399.97/year");
    expectOnlyPublicMarketing(view.container);
  });

  it("keeps the real Quiz landing offer flow while its footer links only public product marketing", () => {
    const { container } = render(<QuizCreatorLandingPage />);
    const footer = container.querySelector<HTMLElement>("footer")!;
    expectOnlyPublicMarketing(footer);
    expect(within(footer).getByRole("link", { name: "Quiz Creator" }).getAttribute("href")).toBe("/quiz-creator-pro");
    expect(container.querySelectorAll('section[aria-label="Choose app access"]')).toHaveLength(2);
    const purchaseLinks = Array.from(container.querySelectorAll("a"), a => decodeURIComponent(a.getAttribute("href") ?? "")).filter(href => href.includes("purchaseApp=quiz_creator"));
    expect(purchaseLinks.length).toBeGreaterThan(0);
    expectOnlyPublicMarketing(container);
  });

  it("filters historical private FAQ definitions even when expanded or searched, with positive LMS and Quiz answers", () => {
    const { container } = render(<HelpPage />);
    expectOnlyPublicMarketing(container);
    expect(screen.getByRole("button", { name: "How do I publish a course?" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Is Quiz Creator included with my LMS school plan?" }));
    expect(container.textContent).toContain("Quiz Creator is a separate paid add-on with its own subscription");
    for (const button of screen.getAllByRole("button")) {
      if (button.textContent !== "Is Quiz Creator included with my LMS school plan?") fireEvent.click(button);
    }
    expectOnlyPublicMarketing(container);
    expect(container.textContent).toContain("Web authoring supports up to 20 questions per quiz");
    const search = screen.getByPlaceholderText("Search FAQs…");
    fireEvent.change(search, { target: { value: "Studio" } });
    expect(screen.queryByRole("button", { name: /Studio/ })).toBeNull();
    expect(container.querySelectorAll("h2")).toHaveLength(1); // support section only
    fireEvent.change(search, { target: { value: "Quiz Creator" } });
    expect(screen.getByRole("button", { name: "Where can I explore Quiz Creator?" })).toBeTruthy();
    expectOnlyPublicMarketing(container);
  });

  it("retains all three tool definitions and former public advertising in policy-gated source, not hidden DOM", () => {
    const tracks = readFileSync(resolve(process.cwd(), "client/src/components/Course360MarketingTracks.tsx"), "utf8");
    for (const key of ["creator_web", "studio_web", "quiz_creator_web"]) expect(tracks).toContain(`key: "${key}"`);
    expect(tracks).toContain("CONTENT_TOOLS.filter");
    expect(tracks).toContain("capture and edit lesson media with Studio");
    const landing = readFileSync(resolve(process.cwd(), "client/src/pages/LandingPage.tsx"), "utf8");
    expect(landing).toContain('course360IsPublicCrossToolOffer(undefined) && (crossToolOffers !== undefined ? <Course360CrossToolOffers');
    expect(landing).toContain('<Course360CrossToolCheckout />');
    expect(landing).toContain('{ feature: "Course360™ Studio™", starter: false, builder: true, pro: true, enterprise: true }');
    expect(landing).toContain('const TEAL = "#24abbc"');
    expect(landing).toContain('const AQUA = "#4ad9e0"');
    expect(tracks).toContain("#0b1d35");
    const help = readFileSync(resolve(process.cwd(), "client/src/pages/HelpPage.tsx"), "utf8");
    expect(help).toContain('q: "Which plan do I need for Course360™ Studio™?"');
    expect(help).toContain("const filtered = PUBLIC_FAQS.map");
  });
});
