import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createCatalogComparisonData } from "../shared/catalogComparisonModule";

// Import the actual changed pages and the actual cards/visibility components.
// Only old service/routing dependencies are fixture stubs: no server router,
// auth provider, checkout provider, DB, or live query client is initialized.
const fixture = vi.hoisted(() => ({
  responses: {} as Record<string, unknown>,
  query: vi.fn(),
  mutate: vi.fn(() => { throw new Error("Customer operations are forbidden in renderer tests"); }),
  navigate: vi.fn(() => { throw new Error("Navigation is forbidden in renderer tests"); }),
  invalidate: vi.fn(),
}));
vi.mock("@/lib/trpc", () => {
  const query = (name: string) => ({ useQuery: (...args: unknown[]) => {
    fixture.query(name, ...args);
    return { data: fixture.responses[name], isLoading: false, isError: false };
  } });
  const mutation = { useMutation: () => ({ mutate: fixture.mutate, mutateAsync: fixture.mutate, isPending: false }) };
  return { trpc: {
    productsPublic: { getBySlug: query("physical") },
    productsLearner: { createCheckout: mutation },
    billing: { createCourseCheckout: mutation },
    orgs: { publicLegalDocs: query("legal") },
    lms: {
      downloads: { getProductBySlug: query("digital"), createOrder: mutation },
      webinars: { getBySlug: query("webinar"), register: mutation },
      courses: { get: query("course") },
      curriculum: { get: query("curriculum") },
      pricing: { list: query("pricing") },
      pages: { getByCourse: query("page") },
      themes: { get: query("theme") },
      enrollments: { myEnrollments: query("enrollments"), enroll: mutation },
      orderBumps: { getForProduct: query("bumps") },
    },
    useUtils: () => ({ lms: { enrollments: { myEnrollments: { invalidate: fixture.invalidate } } } }),
  } };
});
vi.mock("wouter", () => ({
  useParams: () => ({ slug: "public-fixture", courseId: "101" }),
  useSearch: () => "",
  useLocation: () => ["/public-fixture", fixture.navigate],
  Link: ({ children, href }: any) => <a href={href}>{children}</a>,
}));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/hooks/useSubdomain", () => ({ getSubdomain: () => undefined }));
vi.mock("@/lib/orgUrl", () => ({ getOrgBaseUrl: () => "/school" }));
vi.mock("@/const", () => ({ getLoginUrl: () => "/login" }));
vi.mock("@/components/OrderBumpOffer", () => ({ OrderBumpOffer: () => null, OrderBumpInterstitial: () => null }));
vi.mock("@/lib/sanitize", () => ({ sanitize: (value: string) => value, sanitizeCss: (value: string) => value }));
vi.mock("sonner", () => ({ toast: { success: fixture.mutate, error: fixture.mutate, info: fixture.mutate } }));

import PhysicalPage from "../client/src/pages/lms/PublicPhysicalProductSalesPage";
import DigitalPage from "../client/src/pages/DigitalProductSalesPage";
import WebinarPage from "../client/src/pages/WebinarRegisterPage";
import CoursePage from "../client/src/pages/lms/CourseSalesPage";

const sources = [
  { type: "course" as const, id: 1, orgId: 7, title: "Catalog course", href: "https://school.example/courses/catalog-course", description: "Saved course description", priceLabel: "$25", imageUrl: "https://school.example/cover.png", features: [{ label: "Duration", value: "4 hours" }] },
  { type: "download" as const, id: 2, orgId: 7, title: "Catalog download", href: "https://school.example/downloads/catalog-download", description: "Saved download description", priceLabel: "Free", features: [{ label: "Format", value: "PDF" }] },
];
function comparisonData(): Record<string, any> {
  return createCatalogComparisonData(sources, [
    ["Structured content", "Flexible learning", "Guided practice"],
    ["Printable resource", "Reusable reference", "Clear examples"],
  ]);
}
const block = (data: Record<string, any> = comparisonData(), type = "catalog_comparison") => ({ id: "public-catalog", type, data });
const pages = [
  { name: "physical product", Component: PhysicalPage, legacy: { id: "old-block", type: "checklist", data: { heading: "Existing heading", items: ["Existing item"] } } },
  { name: "digital product", Component: DigitalPage, legacy: { id: "old-block", type: "checklist", data: { heading: "Existing heading", items: ["Existing item"] } } },
  { name: "webinar registration", Component: WebinarPage, legacy: { id: "old-block", type: "checklist", heading: "Existing heading", items: ["Existing item"], data: {} } },
  { name: "course sales", Component: CoursePage, legacy: { id: "old-block", type: "checklist", data: { heading: "Existing heading", items: ["Existing item"] } } },
];

function setResponses(blocks: any[], orgId: number | undefined = 7) {
  fixture.responses = {
    physical: {
      product: { id: 101, orgId, title: "Physical fixture", price: 20, currency: "usd", checkoutMode: "native", landingBlocks: JSON.stringify(blocks) },
      pricingOptions: [],
      // Deliberately not the owner: ownership must come from the public product,
      // not branding data or the module's own snapshot.
      organization: { name: "Fixture school", id: 999 },
    },
    digital: { id: 101, orgId, title: "Digital fixture", prices: [], salesPageBlocksJson: JSON.stringify(blocks) },
    webinar: { id: 101, orgId, title: "Webinar fixture", type: "on_demand", requireRegistration: true, salesPageBlocksJson: blocks },
    course: { id: 101, orgId, title: "Course fixture" },
    page: { blocksJson: JSON.stringify(blocks) },
    curriculum: [], pricing: [], enrollments: [], bumps: [],
  };
}
function omitPublicOwners() {
  for (const key of ["physical", "digital", "webinar", "course"]) {
    const response = fixture.responses[key] as any;
    delete (key === "physical" ? response.product : response).orgId;
  }
}
const networkDenied = vi.fn(() => { throw new Error("Network denied in public catalog renderer tests"); });
beforeEach(() => {
  fixture.query.mockClear(); fixture.mutate.mockClear(); fixture.navigate.mockClear(); fixture.invalidate.mockClear();
  networkDenied.mockClear();
  vi.stubGlobal("fetch", networkDenied); vi.stubGlobal("XMLHttpRequest", networkDenied); vi.stubGlobal("WebSocket", networkDenied);
  setResponses([]);
});
afterEach(() => {
  cleanup();
  expect(networkDenied).not.toHaveBeenCalled();
  expect(fixture.mutate).not.toHaveBeenCalled();
  expect(fixture.navigate).not.toHaveBeenCalled();
  expect(fixture.invalidate).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

describe.each(pages)("actual $name public catalog rendering", ({ Component, legacy }) => {
  it("renders the new module through the full page with source facts, editable text, artwork and bottom links", () => {
    const input = block(); const saved = JSON.stringify(input);
    setResponses([input]);
    const view = render(<Component />);
    expect(view.container.querySelectorAll("[data-catalog-card]")).toHaveLength(2);
    expect(screen.getByText("Structured content")).toBeTruthy();
    expect(screen.getByText("4 hours")).toBeTruthy(); expect(screen.getByText("PDF")).toBeTruthy();
    expect(view.container.querySelectorAll("article footer.mt-auto")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "View item details: Catalog course" }).getAttribute("href")).toBe(sources[0].href);
    expect(screen.getByRole("link", { name: "View item details: Catalog download" }).getAttribute("href")).toBe(sources[1].href);
    expect(screen.getByRole("heading", { name: "Compare selected resources" }).id).toBe("catalog-comparison-cards-public-catalog");
    const image = screen.getByRole("img", { name: "Catalog course" });
    expect(image.getAttribute("class")).toContain("object-contain"); fireEvent.error(image);
    expect(screen.getByRole("img", { name: "Resource illustration for Catalog course" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Resource illustration for Catalog download" })).toBeTruthy();
    expect(JSON.stringify(input)).toBe(saved);
  });

  it("renders legacy comparison_table as cards only when both catalog flags opt in", () => {
    setResponses([block(comparisonData(), "comparison_table")]);
    const view = render(<Component />);
    expect(view.container.querySelectorAll("[data-catalog-card]")).toHaveLength(2);
  });

  it.each([{}, { layout: "cards" }, { presentation: "catalog" }, { layout: "table", presentation: "catalog" }, { layout: "cards", presentation: "other" }])("does not opt ordinary legacy comparison into cards for %j", flags => {
    const data = comparisonData(); delete data.layout; delete data.presentation; Object.assign(data, flags);
    setResponses([block(data, "comparison_table")]);
    const view = render(<Component />);
    expect(view.container.querySelector("[data-catalog-card]")).toBeNull();
  });

  it.each(["catalog_comparison", "comparison_table"])("uses actual public ownership to reject a foreign %s snapshot", type => {
    setResponses([block(comparisonData(), type)], 8);
    const view = render(<Component />);
    expect(view.container.querySelector("[data-catalog-card]")).toBeNull();
    expect(screen.queryByText("Compare selected resources")).toBeNull();
    // No query is added to discover or guess an organization for the module.
    expect(fixture.query.mock.calls.map(call => call[0])).not.toContain("catalogComparison");
  });

  it("does not invent an organization when the old public response has no owner id", () => {
    setResponses([block()]); omitPublicOwners();
    const view = render(<Component />);
    expect(view.container.querySelectorAll("[data-catalog-card]")).toHaveLength(2);
  });

  it("rejects internally inconsistent ownership even without a known public owner", () => {
    const data = comparisonData(); data.catalogComparisonSources[0] = { ...data.catalogComparisonSources[0], orgId: 8 };
    setResponses([block(data)]); omitPublicOwners();
    const view = render(<Component />);
    expect(view.container.querySelector("[data-catalog-card]")).toBeNull();
  });

  it("keeps expired comparison content behind the existing publication boundary without deleting saved blocks", () => {
    const data = { ...comparisonData(), visibilitySchedule: { mode: "range", startsAt: 1, endsAt: 2 } };
    const input = block(data); const saved = JSON.stringify(input);
    setResponses([input]);
    const view = render(<Component />);
    expect(view.container.querySelector("[data-catalog-card]")).toBeNull();
    expect(screen.queryByText("Structured content")).toBeNull(); expect(JSON.stringify(input)).toBe(saved);
  });

  it("escapes owner copy and blocks unsafe card links through the actual public dispatch", () => {
    const data = comparisonData(); data.columns[0].label = '<img src=x onerror="bad()">';
    data.columns[0].buttonLink = "javascript:bad()"; data.columns[0].featureBullets = ["<b>Literal copy</b>"];
    setResponses([block(data)]);
    const view = render(<Component />); const first = view.container.querySelector("article")!;
    expect(first.querySelector("a, script, b, img[onerror]")).toBeNull();
    expect(first.querySelector("button")?.disabled).toBe(true);
    expect(within(first).getByText("<b>Literal copy</b>")).toBeTruthy();
  });

  it("retains the actual old checklist renderer beside the new catalog module", () => {
    setResponses([legacy, block()]);
    const view = render(<Component />);
    expect(screen.getByText("Existing heading")).toBeTruthy(); expect(screen.getByText("Existing item")).toBeTruthy();
    expect(view.container.querySelectorAll("[data-catalog-card]")).toHaveLength(2);
  });

  it("adds no queries or organization discovery beyond the old page's query sequence", () => {
    setResponses([legacy]);
    const oldView = render(<Component />);
    const oldCalls = fixture.query.mock.calls.map(call => [...call]);
    oldView.unmount(); fixture.query.mockClear();
    setResponses([legacy, block()]);
    render(<Component />);
    expect(fixture.query.mock.calls).toEqual(oldCalls);
  });
});

it("isolates two simultaneous digital pages with different public owners rather than storing global ownership", () => {
  setResponses([block()], 7);
  const first = render(<DigitalPage />);
  expect(first.container.querySelectorAll("[data-catalog-card]")).toHaveLength(2);
  setResponses([block()], 8);
  const second = render(<DigitalPage />);
  expect(second.container.querySelector("[data-catalog-card]")).toBeNull();
  expect(first.container.querySelectorAll("[data-catalog-card]")).toHaveLength(2);
});
