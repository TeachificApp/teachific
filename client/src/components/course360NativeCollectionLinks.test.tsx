import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { Route, Router } from "wouter";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

const fixture = vi.hoisted(() => ({
  query: vi.fn(),
  mutate: vi.fn(() => { throw new Error("Mutation is forbidden in public navigation fixtures"); }),
  course: { data: undefined, isLoading: true } as { data: any; isLoading: boolean },
}));
vi.mock("@/lib/trpc", async () => {
  const React = await import("react");
  function endpoint(parts: string[] = []): any {
    return new Proxy({}, { get(_target, property: string) {
      if (property === "useQuery") return (input: unknown, options: any) => {
        React.useState(null);
        const name = parts.join(".");
        fixture.query(name, input, options);
        if (name === "lmsPublic.getCourse") return fixture.course;
        if (name === "orgs.publicSchoolBySlug") return { data: options?.enabled ? { id: 7, name: "Fixture school" } : undefined };
        if (name === "lms.publicSchool.themeBySlug") return { data: options?.enabled ? { primaryColor: "#0f766e" } : undefined };
        return { data: undefined, isLoading: false };
      };
      if (property === "useMutation") return () => {
        React.useState(false);
        return { isPending: false, mutate: fixture.mutate, mutateAsync: fixture.mutate };
      };
      if (property === "useUtils") return () => { React.useRef(null); return {}; };
      return endpoint([...parts, property]);
    } });
  }
  return { trpc: endpoint() };
});
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => { React.useState(null); return { user: null }; } }));
// Only unrelated rendering widgets are isolated; both complete production pages,
// real wouter routes/search, getSubdomain, and the pure hint policy remain live.
vi.mock("@/components/PromoCodeInput", () => ({ default: () => null }));
vi.mock("@/components/OrderBumpOffer", () => ({ default: () => null }));
vi.mock("@/components/FunnelBlocks", () => ({ FunnelWorkflowBlock: () => null, InlineOrderBumpBlock: () => null, ProductOfferStackBlock: () => null }));
vi.mock("@/components/RelatedProductsBlock", () => ({ RelatedProductsBlock: () => null }));
vi.mock("@/components/CarouselBlock", () => ({ default: () => null }));
vi.mock("@/components/BlockPreview", () => ({ CountdownV2Block: () => null, ImageLinkWrapper: ({ children }: any) => children, FormEmbedBlockPreview: () => null }));
vi.mock("@/pages/AffiliateRedirect", () => ({ getStoredAffiliateCode: () => null }));

import CourseLanding from "../pages/lms/CourseLanding";
import { Course360PublicCourseCards, usePublicCollectionScope, type PublicCollectionCourseCard } from "./Course360PublicCollectionShell";
import { publicCourseSchoolHint } from "../lib/course360PublicCourseHint";

const native: PublicCollectionCourseCard = { id: 99, title: "Native public course", slug: "native-course", _source: "lms_course", type: "course", isFree: true };
const digital: PublicCollectionCourseCard = { id: 99, title: "Public download", slug: "safe-download", _source: "digital_product", type: "download", isFree: true };
const root = path.resolve(import.meta.dirname, "../../..");
function setUrl(url: string) { (globalThis as any).jsdom.reconfigure({ url }); }
function Cards({ courses = [native, digital] }: { courses?: PublicCollectionCourseCard[] }) {
  const scope = usePublicCollectionScope();
  return <Course360PublicCourseCards courses={courses} href={scope.href} />;
}
function renderCards(courses?: PublicCollectionCourseCard[]) {
  return render(<Router><Route path="/school/:orgSlug/collections/:id"><Cards courses={courses} /></Route><Route path="/collections/:id"><Cards courses={courses} /></Route></Router>);
}
function renderLanding() { return render(<Router><Route path="/courses/:slug"><CourseLanding /></Route></Router>); }
function expectPublicQueries(orgSlug?: string) {
  expect(fixture.query).toHaveBeenCalledWith("lmsPublic.getCourse", { slug: "native-course", orgSlug, preview: undefined }, { enabled: true });
  expect(fixture.query).toHaveBeenCalledWith("orgs.publicSchoolBySlug", { slug: orgSlug }, { enabled: !!orgSlug });
  expect(fixture.query).toHaveBeenCalledWith("lms.publicSchool.themeBySlug", { slug: orgSlug }, { enabled: !!orgSlug });
  expect(fixture.query.mock.calls.some(([name]) => name === "lms.courses.get")).toBe(false);
  expect(fixture.mutate).not.toHaveBeenCalled();
}

beforeEach(() => {
  fixture.query.mockClear(); fixture.mutate.mockClear();
  fixture.course = { data: undefined, isLoading: true };
  setUrl("https://course360.app/collections/31");
});
afterEach(() => cleanup());

describe("rendered native card to actual public CourseLanding query", () => {
  it.each([
    ["platform root path hint", "https://course360.app/school/fixture-school/collections/31", "fixture-school"],
    ["platform root query hint", "https://www.course360.app/collections/31?orgSlug=fixture-school", "fixture-school"],
    ["Manus space preview", "https://fixture.manus.space/school/fixture-school/collections/31", "fixture-school"],
    ["Manus computer preview", "https://fixture.manus.computer/collections/31?orgSlug=fixture-school", "fixture-school"],
    ["custom host ignores path and query hint", "https://school.example/school/foreign-school/collections/31?orgSlug=foreign-school", undefined],
    ["school host wins path and query hint", "https://actual-school.course360.app/school/foreign-school/collections/31?orgSlug=foreign-school", "actual-school"],
  ])("%s stays on origin, uses native slug, and scopes the public read", (_name, url, expectedOrg) => {
    setUrl(url!);
    const cards = renderCards();
    const nativeHref = screen.getByRole("link", { name: native.title }).getAttribute("href")!;
    const hint = expectedOrg === "fixture-school" ? "?orgSlug=fixture-school" : "";
    expect(nativeHref).toBe(`/courses/native-course${hint}`);
    expect(screen.getByRole("link", { name: "View course" }).getAttribute("href")).toBe(nativeHref);
    expect(screen.getByRole("link", { name: digital.title }).getAttribute("href")).toBe(`/shop/safe-download${hint}`);
    const destination = new URL(nativeHref, window.location.href);
    expect(destination.origin).toBe(window.location.origin);
    expect(cards.container.innerHTML).not.toContain("/school/courses/");
    expect(destination.searchParams.get("preview")).toBeNull();
    cards.unmount(); fixture.query.mockClear(); setUrl(destination.href);
    const landing = renderLanding();
    expect(landing.container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
    expectPublicQueries(expectedOrg);
    fixture.course = { data: undefined, isLoading: false };
    landing.rerender(<Router><Route path="/courses/:slug"><CourseLanding /></Route></Router>);
    expect(screen.getByText("Course not found")).toBeTruthy();
    expectPublicQueries(expectedOrg);
    fixture.course = { data: { ...native, status: "public", orgId: 7, price: "0", pricingType: "free", sections: [], pricingOptions: [], instructors: [], landingPage: null }, isLoading: false };
    landing.rerender(<Router><Route path="/courses/:slug"><CourseLanding /></Route></Router>);
    expect(screen.getByRole("heading", { level: 1, name: native.title })).toBeTruthy();
    expect(screen.queryByText("Course not found")).toBeNull();
    expectPublicQueries(expectedOrg);
  });

  it.each([undefined, null, "", "../foreign", "https://foreign.example", "native/course", "native?orgSlug=foreign", "native#player", "native\\course", "native%2Fcourse", "a".repeat(101)])("missing or invalid native slug %j is not actionable and never falls back to a numeric ID", slug => {
    const cards = renderCards([{ ...native, slug }]);
    expect(screen.getByRole("heading", { name: native.title })).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByText("Course link unavailable")).toBeTruthy();
    expect(cards.container.innerHTML).not.toContain("/school/courses/99");
    expect(cards.container.innerHTML).not.toContain("/courses/99");
  });

  it("duplicate numeric native/digital IDs do not determine the destination", () => {
    const cards = renderCards([native, digital]);
    const articles = cards.container.querySelectorAll("article");
    expect(within(articles[0]).getAllByRole("link").every(link => link.getAttribute("href") === "/courses/native-course")).toBe(true);
    expect(within(articles[1]).getAllByRole("link").every(link => link.getAttribute("href") === "/shop/safe-download")).toBe(true);
  });

  it.each([
    ["https://course360.app", "fixture-school"],
    ["https://www.course360.app", "fixture-school"],
    ["https://fixture.manus.space", "fixture-school"],
    ["https://fixture.manus.computer", "fixture-school"],
    ["https://localhost", "fixture-school"],
    ["http://127.0.0.1", "fixture-school"],
    ["https://school.example", undefined],
    ["https://school.example.manus.space.evil.example", undefined],
    ["https://actual-school.course360.app", "actual-school"],
    ["https://app.course360.app", undefined],
  ])("direct public landing on %s applies only permitted hints", (origin, expectedOrg) => {
    setUrl(`${origin}/courses/native-course?orgSlug=fixture-school`);
    renderLanding();
    expectPublicQueries(expectedOrg);
  });

  it.each(["", "//evil", "school/path", "school?preview=admin", " school", "a".repeat(101)])("invalid public school hint %j is not sent to course or theme queries", hint => {
    setUrl(`https://course360.app/courses/native-course?orgSlug=${encodeURIComponent(hint)}`);
    renderLanding();
    expectPublicQueries();
  });

  it("rerendering the real landing updates only the public course and theme read scope", () => {
    setUrl("https://course360.app/courses/native-course?orgSlug=first-school");
    const landing = renderLanding(); expectPublicQueries("first-school");
    setUrl("https://course360.app/courses/native-course?orgSlug=second-school");
    fixture.query.mockClear();
    landing.rerender(<Router><Route path="/courses/:slug"><CourseLanding /></Route></Router>);
    expectPublicQueries("second-school");
  });
});

describe("narrow public hint policy and source preservation", () => {
  it("returns only the slug hint, never preview/draft/identity flags", () => {
    const search = new URLSearchParams("orgSlug=fixture-school&preview=admin&draft=1&userId=99&checkout=1");
    expect(publicCourseSchoolHint("fixture.manus.space", search)).toBe("fixture-school");
    expect(publicCourseSchoolHint("school.example", search)).toBeUndefined();
    expect(publicCourseSchoolHint("actual-school.course360.app", search)).toBeUndefined();
    expect(publicCourseSchoolHint("fixture.up.railway.app", search)).toBe("fixture-school");
  });

  it("preserves every CourseLanding byte outside the one import, one declaration, and public query input lines", () => {
    const relative = "client/src/pages/lms/CourseLanding.tsx";
    const current = readFileSync(path.join(root, relative), "utf8");
    const baseline = execFileSync("git", ["show", `c6353088:${relative}`], { cwd: root, encoding: "utf8", env: { ...process.env, GIT_CONFIG_COUNT: "0" } });
    const restored = current
      .replace('import { publicCourseSchoolHint } from "@/lib/course360PublicCourseHint";\n', "")
      .replace("  const publicOrganizationSlug = organizationSlug ?? publicCourseSchoolHint(window.location.hostname, _urlSearchParams);\n", "")
      .replaceAll("{ slug: publicOrganizationSlug! }", "{ slug: organizationSlug! }")
      .replaceAll("{ enabled: !!publicOrganizationSlug }", "{ enabled: !!organizationSlug }")
      .replace("orgSlug: publicOrganizationSlug, preview: isPreview || undefined", "orgSlug: organizationSlug ?? undefined, preview: isPreview || undefined");
    expect(restored).toBe(baseline);
    expect(current.match(/publicOrganizationSlug/g)).toHaveLength(6);
  });
});
