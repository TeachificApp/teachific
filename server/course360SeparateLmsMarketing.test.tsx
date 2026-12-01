// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { COURSE360_HOME_BANNER_URL, COURSE360_HOME_BANNER_ALT, COURSE360_PLATFORM_LOGO_URL, COURSE360_PLATFORM_LOGO_ALT } from "../client/src/config/platformBrand";
import { COURSE360_PUBLIC_OFFERING } from "../shared/course360PublicOffering";
import type { Course360CrossToolOffersProps } from "../client/src/components/Course360CrossToolOffers";
const boundary = vi.hoisted(() => ({
  auth: { user: null as null | { name: string; email: string }, loading: false },
  query: vi.fn(() => { throw new Error("Private offers must not mount"); }),
  mutation: vi.fn(() => { throw new Error("Checkout must not mount"); }),
  network: vi.fn(() => { throw new Error("Network forbidden"); }),
}));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => boundary.auth }));
vi.mock("@/lib/trpc", () => ({ trpc: { billing: {
  getCrossToolOffers: { useQuery: boundary.query },
  createCrossToolCheckout: { useMutation: boundary.mutation },
  getCheckoutDisclosure: { useMutation: boundary.mutation },
} } }));
import LandingPage from "../client/src/pages/LandingPage";
const quotes = [
  ["Course360™ replaced three separate tools I was paying for. The SCORM support alone saved me hours every week, and my students love the clean learning experience.", "Dr. Sarah Mitchell", "Medical Education Director"],
  ["I launched my first course in under an hour. The analytics dashboard showed me exactly which lessons students were dropping off, so I could fix them fast.", "James Okafor", "Corporate Trainer"],
  ["The branded school page looks incredibly professional. My students can't believe I built it myself — they think I hired a developer.", "Priya Sharma", "Yoga & Wellness Instructor"],
];
beforeEach(() => { vi.clearAllMocks(); boundary.auth.user = null; boundary.auth.loading = false; window.history.replaceState({}, "", "/"); vi.stubGlobal("fetch", boundary.network); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); expect(boundary.query).not.toHaveBeenCalled(); expect(boundary.mutation).not.toHaveBeenCalled(); expect(boundary.network).not.toHaveBeenCalled(); });
describe("separate LMS education-business marketing", () => {
  it.each(["guest", "signed-in"])("keeps the entire hero LMS-first for %s", identity => {
    if (identity === "signed-in") boundary.auth.user = { name: "Local Reader", email: "reader@example.invalid" };
    const { container } = render(<LandingPage />);
    const hero = container.querySelector<HTMLElement>("#hero")!;
    expect(within(hero).getByRole("heading", { level: 1 }).textContent).toBe("Create. Educate.Grow.");
    expect(hero.textContent).toContain("Your Knowledge. Your Business. Your Platform.");
    expect(hero.textContent).toContain("education business");
    expect(hero.textContent).not.toMatch(/Quiz Creator|Run Your School|Studio|Content Creator Platform/);
    expect(within(hero).getByRole("link", { name: "Explore the LMS" }).getAttribute("href")).toBe("#run-your-school");
    expect(within(hero).getByRole("link", { name: "Compare LMS Plans" }).getAttribute("href")).toBe("#pricing");
    expect(document.title).toBe("Course360™ — Create. Educate. Grow. | LMS for Your Education Business");
    expect(within(container.querySelector("nav")!).getByRole("link", { name: identity === "guest" ? "Start 14-Day Trial" : "Go to Dashboard" })).toBeTruthy();
  });
  it("takes the full LMS story through comparison, testimonials and conversion before separate Quiz discovery", () => {
    const { container } = render(<LandingPage />);
    const ids = Array.from(container.querySelectorAll("section[id]"), section => section.id);
    expect(ids).toEqual(["hero", "run-your-school", "who-its-for", "features", "how-it-works", "pricing", "build-your-business", "quiz-creator"]);
    const firstQuote = container.querySelector("blockquote")!;
    expect(container.querySelector("#pricing")!.compareDocumentPosition(firstQuote) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(firstQuote.compareDocumentPosition(container.querySelector("#build-your-business")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const discovery = container.querySelector<HTMLElement>("#quiz-creator")!;
    expect(within(discovery).getByRole("link", { name: /Explore Quiz Creator/ }).getAttribute("href")).toBe("/quiz-creator-pro");
    expect(discovery.textContent).toContain("purchased separately");
    expect(discovery.querySelectorAll("button, table")).toHaveLength(0);
    expect(discovery.textContent).not.toMatch(/\$|Monthly|Annual/);
    expect(container.querySelector("#content-billing-label")).toBeNull();
    expect(container.querySelector("#create-content")).toBeNull();
  });
  it("speaks to all five requested audiences without restricting the offer to traditional schools", () => {
    const { container } = render(<LandingPage />);
    const audience = container.querySelector<HTMLElement>("#who-its-for")!;
    for (const title of ["Course creators", "Independent educators", "Training organizations", "Academies", "Educational institutions"]) expect(within(audience).getByRole("heading", { name: title })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Stop Piecing Together Your Education Business." })).toBeTruthy();
    expect(screen.getByRole("heading", { name: /Build More Than a Course/ })).toBeTruthy();
    expect(container.textContent).not.toContain("Run Your School");
  });
  it("preserves the supplied artwork and every original testimonial verbatim", () => {
    const { container } = render(<LandingPage />);
    expect(screen.getByAltText(COURSE360_HOME_BANNER_ALT).getAttribute("src")).toBe(COURSE360_HOME_BANNER_URL);
    expect(screen.getByAltText(COURSE360_PLATFORM_LOGO_ALT).getAttribute("src")).toBe(COURSE360_PLATFORM_LOGO_URL);
    const cards = container.querySelectorAll("blockquote");
    expect(cards).toHaveLength(3);
    quotes.forEach(([quote, name, role], i) => {
      expect(cards[i].textContent).toBe(`“${quote}”`);
      expect(cards[i].closest("article")!.textContent).toContain(name);
      expect(cards[i].closest("article")!.textContent).toContain(role);
      expect(cards[i].closest("article")!.querySelector('[aria-label="5 out of 5 stars"]')).not.toBeNull();
    });
  });
  it("retains canonical monthly prices, all plan links and every non-private comparison row", () => {
    const { container } = render(<LandingPage />);
    const pricing = container.querySelector<HTMLElement>("#pricing")!;
    for (const amount of ["$39.97", "$99.97", "$199.97", "Custom"]) expect(pricing.textContent).toContain(amount);
    for (const plan of ["starter", "builder", "pro"]) expect(pricing.querySelector(`a[href="/register?plan=${plan}"]`)).not.toBeNull();
    const rows = pricing.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(19);
    expect(rows[0].textContent).toBe("Courses52050Unlimited");
    expect(rows[1].textContent).toBe("Students1,0005,00015,000Unlimited");
    expect(rows[2].textContent).toBe("Storage1 TB2 TB5 TBUnlimited");
    const whiteLabel = Array.from(rows).find(row => row.textContent?.startsWith("White-label branding"))!;
    expect(Array.from(whiteLabel.querySelectorAll("td")).slice(1).map(td => td.querySelector("svg")?.classList.contains("lucide-circle-check"))).toEqual([false, false, true, true]);
    expect(pricing.textContent).toContain("standalone Quiz Creator subscription is a separate product");
    expect(container.textContent).toContain("A card is required at secure checkout first");
    expect(container.textContent).not.toMatch(/no (credit )?card required/i);
  });
  it("provides direct dedicated Quiz navigation on desktop and in the mobile navigation row", () => {
    const { container } = render(<LandingPage />);
    const nav = container.querySelector("nav")!;
    const compact = within(nav).getByLabelText("Mobile product navigation");
    expect(compact.className).toContain("md:hidden");
    expect(within(compact).getByRole("link", { name: "Quiz Creator" }).getAttribute("href")).toBe("/quiz-creator-pro");
    expect(within(compact).getByRole("link", { name: "LMS pricing" }).className).toContain("min-h-11");
    const quizLinks = Array.from(nav.querySelectorAll("a")).filter(a => a.textContent?.includes("Quiz Creator"));
    expect(quizLinks.length).toBeGreaterThanOrEqual(3);
    expect(quizLinks.every(a => a.getAttribute("href") === "/quiz-creator-pro")).toBe(true);
    for (const anchor of Array.from(container.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'))) {
      if (anchor.hash && anchor.hash !== "#") expect(container.querySelector(anchor.hash)).not.toBeNull();
    }
  });
  it("does not mount private package acquisition even when injected through props or query parameters", () => {
    window.history.replaceState({}, "", "/?offer=builder_creator_web&paid=true&success=true");
    const checkout = vi.fn();
    const offers: Course360CrossToolOffersProps = { catalogStatus: "ready", onCheckout: checkout, readiness: { builder_creator_web: { monthly: true, annual: true }, pro_creator_web: { monthly: true, annual: true } } };
    const { container } = render(<LandingPage crossToolOffers={offers} />);
    expect(COURSE360_PUBLIC_OFFERING).toEqual({ school: true, quizCreator: true, studio: false, creator: false, creatorSchoolPackages: false });
    expect(container.querySelector("#school-creator-packages")).toBeNull();
    expect(container.querySelector('a[href="/creator-pro"],a[href="/studio-pro"]')).toBeNull();
    expect(container.textContent).not.toMatch(/Studio|Creator Web|Content Creator Platform|payment successful/i);
    expect(checkout).not.toHaveBeenCalled();
  });
});
