// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  course360AppPurchaseLoginPath,
  course360AppPurchasePath,
  course360AppPurchasePrice,
  type Course360PurchaseTier,
} from "../shared/course360AppPurchaseIntent";
import { course360PublicAppTier } from "../client/src/lib/course360PublicAppModes";
import { formatCourse360Dollars } from "../shared/course360PriceDisplay";

// Actual pages, offer components, SKU selector, consent view, and recovery UI.
// Only authentication, service hooks, and the consent hook are local boundaries.
// Never click a purchase link or an enabled checkout/portal control in this suite.
const boundary = vi.hoisted(() => {
  const denied = (operation: string) => vi.fn(() => { throw new Error(`${operation} forbidden in public UI tests`); });
  return {
    auth: { user: null as null | { id: number; name: string; email: string; role: string }, loading: false },
    recoveryRows: [] as { subscriptionId: string; tier: string; status: string }[],
    recovery: vi.fn(),
    downloads: null as null | { hasAccess: boolean; version: string; windows: string; mac: string; readiness: string; artifactVerified: boolean },
    downloadError: null as null | { message: string; data: { code: string } },
    downloadQuery: vi.fn(),
    downloadRefetch: denied("Download service refetch"),
    checkoutHook: vi.fn(),
    checkout: denied("Provider checkout"),
    portal: denied("Customer portal"),
    network: denied("Network"),
    navigation: denied("Window navigation"),
    privateQuery: denied("Private offer catalog"),
    privateMutation: denied("Private checkout/disclosure"),
    prepare: denied("Consent preparation"),
    reload: denied("Remote consent disclosure"),
    setAccepted: denied("Consent acceptance"),
    consent: vi.fn(),
  };
});
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => boundary.auth }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => boundary.auth }));
vi.mock("@/lib/trpc", () => {
  const checkout = (product: string) => ({ useMutation: () => {
    boundary.checkoutHook(product);
    return { mutate: boundary.checkout, mutateAsync: boundary.checkout, isPending: false };
  } });
  return { trpc: { billing: {
    getAppBillingRecovery: { useQuery: (...args: unknown[]) => {
      boundary.recovery(...args);
      return { data: { subscriptions: boundary.recoveryRows }, error: null, isLoading: false };
    } },
    createAppPortalSession: { useMutation: () => ({ mutate: boundary.portal, isPending: false }) },
    getDesktopDownloads: { useQuery: (...args: unknown[]) => {
      boundary.downloadQuery(...args);
      return { data: boundary.downloads, error: boundary.downloadError, isLoading: false, refetch: boundary.downloadRefetch };
    } },
    createStudioSingleCheckout: checkout("studio"),
    createCreatorSingleCheckout: checkout("creator"),
    createQuizCreatorCheckout: checkout("quiz_creator"),
    getCrossToolOffers: { useQuery: boundary.privateQuery },
    createCrossToolCheckout: { useMutation: boundary.privateMutation },
    getCheckoutDisclosure: { useMutation: boundary.privateMutation },
  } } };
});
vi.mock("@/hooks/useCourse360CheckoutConsent", () => ({ useCourse360CheckoutConsent: (request: unknown) => {
  boundary.consent(request);
  return {
    quote: null, accepted: false, loading: false, error: null,
    canLoad: !!request, prepare: boundary.prepare, reload: boundary.reload,
    setAccepted: boundary.setAccepted,
  };
} }));
import QuizCreatorLandingPage from "../client/src/pages/QuizCreatorLandingPage";
import LandingPage from "../client/src/pages/LandingPage";
import HelpPage from "../client/src/pages/HelpPage";
import Course360AppBillingPage from "../client/src/pages/Course360AppBillingPage";
import { Course360LaunchPaidToolsOfferSelection } from "../client/src/components/Course360LaunchPaidToolsOfferSelection";
import { Course360AppSkuSelector } from "../client/src/components/Course360AppSkuSelector";
import DesktopDownloadPage from "../client/src/pages/DesktopDownloadPage";

beforeEach(() => {
  vi.clearAllMocks();
  boundary.auth.user = null;
  boundary.auth.loading = false;
  boundary.recoveryRows = [];
  boundary.downloads = null;
  boundary.downloadError = null;
  document.title = "Course360";
  window.history.replaceState({}, "", "/quiz-creator-pro");
  vi.stubGlobal("fetch", boundary.network);
  vi.spyOn(window, "open").mockImplementation(boundary.navigation);
});
afterEach(() => {
  cleanup();
  for (const denied of [boundary.network, boundary.navigation, boundary.portal,
    boundary.checkout, boundary.privateQuery, boundary.privateMutation,
    boundary.prepare, boundary.reload, boundary.setAccepted, boundary.downloadRefetch]) {
    expect(denied).not.toHaveBeenCalled();
  }
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const forbiddenPublicCopy = /desktop|bundle|installer|windows|macos/i;
function expectWebOnlyPublicDom(container: HTMLElement) {
  expect(container.textContent).not.toMatch(forbiddenPublicCopy);
  expect(document.title).not.toMatch(forbiddenPublicCopy);
  // Inspect hidden DOM too, plus link destinations and accessible text attributes.
  for (const node of container.querySelectorAll("[href], [title], [aria-label], [alt], option")) {
    for (const attr of ["href", "title", "aria-label", "alt", "value"]) {
      expect(decodeURIComponent(node.getAttribute(attr) ?? "")).not.toMatch(forbiddenPublicCopy);
    }
  }
}
function expectPageSelection(container: HTMLElement, interval: "monthly" | "annual") {
  expectWebOnlyPublicDom(container);
  expect(screen.queryByRole("combobox", { name: "App access" })).toBeNull();
  const intervals = screen.getAllByRole("combobox", { name: "Billing interval" }) as HTMLSelectElement[];
  expect(intervals).toHaveLength(2);
  intervals.forEach(select => {
    expect(select.value).toBe(interval);
    expect(Array.from(select.options, option => option.value)).toEqual(["monthly", "annual"]);
  });
  const offers = screen.getAllByRole("region", { name: "Choose app access" });
  expect(offers).toHaveLength(2);
  offers.forEach(offer => {
    expect(offer.textContent).toContain("Web");
    expect(offer.textContent).toContain(interval === "annual" ? "$299.97/year" : "$39.97/month");
  });
  const expected = course360AppPurchaseLoginPath({ app: "quiz_creator", tier: "web", interval });
  const links = Array.from(container.querySelectorAll("a")).filter(link =>
    decodeURIComponent(link.getAttribute("href") ?? "").includes("purchaseApp=quiz_creator"));
  expect(links.length).toBeGreaterThan(0);
  links.forEach(link => expect(link.getAttribute("href")).toBe(expected));
  expect(screen.getByRole("link", { name: "Continue with selected Quiz Creator access" }).getAttribute("href")).toBe(expected);
}

const historicSelections = [
  ["desktop", "monthly"], ["desktop", "annual"],
  ["bundle", "monthly"], ["bundle", "annual"],
] as const;

describe("QuizCreator current public sales are Web-only", () => {
  it("defaults the actual guest page to Web monthly without an app-access dropdown", () => {
    const { container } = render(<QuizCreatorLandingPage />);
    expectPageSelection(container, "monthly");
    expect(container.textContent).toContain("20 questions per quiz");
    expect(container.textContent).toContain("payment method");
  });

  it.each(historicSelections)("clamps guest %s/%s URL intent to Web while retaining interval", (tier, interval) => {
    window.history.replaceState({}, "", `/quiz-creator-pro?purchaseApp=quiz_creator&accessTier=${tier}&interval=${interval}`);
    const { container } = render(<QuizCreatorLandingPage />);
    expectPageSelection(container, interval);
    expect(boundary.consent).not.toHaveBeenCalled();
    expect(boundary.checkoutHook).not.toHaveBeenCalled();
  });

  it("synchronizes both actual offer intervals and every purchase link in both directions", () => {
    window.history.replaceState({}, "", "/quiz-creator-pro?purchaseApp=quiz_creator&accessTier=bundle&interval=annual");
    const { container } = render(<QuizCreatorLandingPage />);
    expectPageSelection(container, "annual");
    fireEvent.change(screen.getAllByRole("combobox", { name: "Billing interval" })[0], { target: { value: "monthly" } });
    expectPageSelection(container, "monthly");
    fireEvent.change(screen.getAllByRole("combobox", { name: "Billing interval" })[1], { target: { value: "annual" } });
    expectPageSelection(container, "annual");
  });

  it.each(["homepage", "help"])("has no withdrawn Quiz desktop sales copy in the actual guest %s DOM", page => {
    window.history.replaceState({}, "", page === "homepage" ? "/" : "/help");
    const { container } = render(page === "homepage" ? <LandingPage /> : <HelpPage />);
    if (page === "help") {
      for (const button of screen.getAllByRole("button")) fireEvent.click(button);
    }
    // LMS course bundles are unrelated to withdrawn QuizCreator access SKUs.
    // The dedicated Quiz guest page is checked in full above.
    const publicQuiz = page === "homepage" ? container.querySelector<HTMLElement>("#quiz-creator")! : container;
    expect(publicQuiz).not.toBeNull();
    expectWebOnlyPublicDom(publicQuiz);
    expect(container.textContent).toContain("Quiz Creator");
  });
});

describe("real offer component uses a fixed Web Quiz mode but preserves other app selectors", () => {
  it.each(historicSelections)("does not expose or call onTier for stale Quiz %s/%s props", (tier, interval) => {
    const onTier = vi.fn(() => { throw new Error("Hidden Quiz tier callback forbidden"); });
    const onInterval = vi.fn();
    const { container } = render(<Course360LaunchPaidToolsOfferSelection app="quiz_creator" tier={tier} interval={interval} onTier={onTier} onInterval={onInterval} />);
    expectWebOnlyPublicDom(container);
    expect(screen.queryByRole("combobox", { name: "App access" })).toBeNull();
    expect(container.querySelector('option[value="desktop"], option[value="bundle"]')).toBeNull();
    expect(container.textContent).toContain(interval === "annual" ? "$299.97/year" : "$39.97/month");
    fireEvent.change(screen.getByRole("combobox", { name: "Billing interval" }), { target: { value: interval === "annual" ? "monthly" : "annual" } });
    expect(onInterval).toHaveBeenCalledWith(interval === "annual" ? "monthly" : "annual");
    expect(onTier).not.toHaveBeenCalled();
  });

  it.each(["creator", "studio"] as const)("retains the generic %s selector at component level, not a public route", app => {
    const onTier = vi.fn(), onInterval = vi.fn();
    const view = render(<Course360LaunchPaidToolsOfferSelection app={app} tier="desktop" interval="monthly" onTier={onTier} onInterval={onInterval} />);
    const access = screen.getByRole("combobox", { name: "App access" }) as HTMLSelectElement;
    expect(access.value).toBe("desktop");
    expect(Array.from(access.options, option => option.value)).toEqual(["web", "desktop", "bundle"]);
    fireEvent.change(access, { target: { value: "bundle" } });
    expect(onTier).toHaveBeenCalledWith("bundle");
    fireEvent.change(screen.getByRole("combobox", { name: "Billing interval" }), { target: { value: "annual" } });
    expect(onInterval).toHaveBeenCalledWith("annual");
    view.rerender(<Course360LaunchPaidToolsOfferSelection app={app} tier="bundle" interval="annual" onTier={onTier} onInterval={onInterval} />);
    expect((screen.getByRole("combobox", { name: "App access" }) as HTMLSelectElement).value).toBe("bundle");
    expect(view.container.textContent).toContain(`${formatCourse360Dollars(course360AppPurchasePrice({ app, tier: "bundle", interval: "annual" }))}/year`);
  });
});

describe("actual billing selector normalizes Quiz display and consent without checkout", () => {
  it.each(historicSelections)("selects only Web and Web consent for restored %s/%s billing intent", (tier, interval) => {
    boundary.auth.user = { id: 7, name: "Local author", email: "local@example.invalid", role: "user" };
    window.history.replaceState({}, "", course360AppPurchasePath({ app: "quiz_creator", tier, interval }));
    const { container } = render(<Course360AppSkuSelector app="quiz_creator" />);
    expectWebOnlyPublicDom(container);
    const access = screen.getByRole("combobox", { name: "App access" }) as HTMLSelectElement;
    expect(access.value).toBe("web");
    expect(Array.from(access.options, option => [option.value, option.textContent])).toEqual([["web", "Web"]]);
    expect((screen.getByRole("combobox", { name: "Billing interval" }) as HTMLSelectElement).value).toBe(interval);
    expect(container.textContent).toContain(interval === "annual" ? "$299.97/year" : "$39.97/month");
    const target = { target: "standalone", product: "quiz_creator", selection: "web", interval, origin: window.location.origin };
    expect(boundary.consent).toHaveBeenLastCalledWith(target);
    boundary.consent.mock.calls.forEach(([request]) => expect(request).toEqual(target));
    expect(screen.getByRole("region", { name: "Current server billing terms" })).toBeTruthy();
    const continueButton = screen.getByRole("button", { name: "Continue with selected app access" }) as HTMLButtonElement;
    expect(continueButton.disabled).toBe(true);
    fireEvent.click(continueButton);
    const next = interval === "annual" ? "monthly" : "annual";
    fireEvent.change(screen.getByRole("combobox", { name: "Billing interval" }), { target: { value: next } });
    expect(boundary.consent).toHaveBeenLastCalledWith({ ...target, interval: next });
    expect(access.value).toBe("web");
  });

  it.each(["creator", "studio"] as const)("does not mount private %s SKU or consent hooks", app => {
    window.history.replaceState({}, "", course360AppPurchasePath({ app, tier: "bundle", interval: "annual" }));
    const { container } = render(<Course360AppSkuSelector app={app} />);
    expect(container.textContent).toBe("");
    expect(boundary.checkoutHook).not.toHaveBeenCalled();
    expect(boundary.consent).not.toHaveBeenCalled();
    expect(boundary.recovery).not.toHaveBeenCalled();
  });

  it("retains existing Desktop/Bundle subscription management separately from new sales", () => {
    boundary.auth.user = { id: 7, name: "Existing customer", email: "local@example.invalid", role: "user" };
    boundary.recoveryRows = [
      { subscriptionId: "sub_existing_desktop", tier: "desktop", status: "past_due" },
      { subscriptionId: "sub_existing_bundle", tier: "bundle", status: "active" },
    ];
    render(<Course360AppBillingPage app="quiz_creator" />);
    const subscriptions = screen.getAllByRole("combobox", { name: "App subscription" }) as HTMLSelectElement[];
    expect(subscriptions.length).toBeGreaterThan(0);
    subscriptions.forEach(select => expect(Array.from(select.options, option => option.value)).toEqual(["", "sub_existing_desktop", "sub_existing_bundle"]));
    expect(screen.getAllByRole("button", { name: "Manage this app’s billing" }).length).toBeGreaterThan(0);
    // No portal button is clicked. Existing billing rows are intentionally not sales copy.
  });
});

describe("retained Quiz desktop download area is not a new desktop sales surface", () => {
  it.each(["UNAUTHORIZED", "FORBIDDEN", "INTERNAL_SERVER_ERROR"])("offers only Web exploration/support after a %s service error", code => {
    boundary.downloadError = { message: "Local download access fixture", data: { code } };
    const { container } = render(<DesktopDownloadPage app="quizCreator" />);
    expect(boundary.downloadQuery).toHaveBeenCalledWith({ app: "quizCreator" }, { retry: false, refetchInterval: 30_000 });
    expect(container.textContent).toContain("This retained download area does not offer new purchases.");
    expect(screen.queryByRole("link", { name: /Buy Standalone App|Upgrade Plan/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Buy Standalone App|Upgrade Plan/ })).toBeNull();
    expect(screen.getByRole("link", { name: "Explore Quiz Creator Web" }).getAttribute("href")).toBe("/quiz-creator-pro");
    expect(screen.getByRole("link", { name: "Contact support" }).getAttribute("href")).toBe("mailto:support@course360.app");
    expect(container.querySelector('a[href="/quizCreator/billing"]')).toBeNull();
  });

  it("retains enabled existing Windows/macOS download buttons for verified local release data without opening them", () => {
    boundary.downloads = {
      hasAccess: true, version: "2.4.1", readiness: "metadata_available", artifactVerified: true,
      windows: "https://downloads.example.invalid/existing-quiz.zip",
      mac: "https://downloads.example.invalid/existing-quiz.dmg",
    };
    render(<DesktopDownloadPage app="quizCreator" />);
    expect(screen.getByText("Desktop App — v2.4.1")).toBeTruthy();
    expect(screen.getByText("Download links available")).toBeTruthy();
    expect((screen.getByRole("button", { name: /Download for Windows/ }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: /Download for macOS/ }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByRole("link", { name: /Buy Standalone App|Upgrade Plan/ })).toBeNull();
    expect(boundary.navigation).not.toHaveBeenCalled();
  });
});

describe("narrow public tier helper does not rewrite retained purchase-intent/catalog contracts", () => {
  it.each(["web", "desktop", "bundle"] as const)("maps public Quiz %s to Web only", tier => {
    expect(course360PublicAppTier("quiz_creator", tier)).toBe("web");
  });
  it.each(["creator", "studio"] as const)("leaves all %s tiers unchanged", app => {
    for (const tier of ["web", "desktop", "bundle"] as const) expect(course360PublicAppTier(app, tier)).toBe(tier);
  });
  it("keeps historical shared purchase-intent keys reversible instead of altering backend SKU identity", () => {
    for (const tier of ["desktop", "bundle"] as Course360PurchaseTier[]) {
      const intent = { app: "quiz_creator" as const, tier, interval: "annual" as const };
      const login = new URL(course360AppPurchaseLoginPath(intent), "https://course360.test");
      expect(login.searchParams.get("returnPath")).toBe(course360AppPurchasePath(intent));
      expect(new URL(login.searchParams.get("returnPath")!, "https://course360.test").searchParams.get("accessTier")).toBe(tier);
    }
  });
});
