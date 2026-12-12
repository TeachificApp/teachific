import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FORMS360_URL,
  getCourse360FormsMenuDestination,
  getCourse360FormsMenuLinkProps,
  openCourse360FormsMenu,
} from "../client/src/lib/course360Forms360Navigation";

const mappedMenuPaths = ["/lms/forms", "/admin/general-forms"] as const;
const unrelatedPaths = [
  "", "/", "/lms", "/lms/manage", "/lms/cme", "/platform-admin",
  "/admin", "/admin/contacts", "/marketing/website", "/billing",
  // Published customer forms, including organization-scoped URLs.
  "/forms/slug", "/forms/org/slug", "/forms/customer-survey",
  "/forms/customer-org/published-survey", "/forms/:slug", "/forms/:org/:slug",
  // Existing editors, response views, analytics, and DIY tools stay internal.
  "/lms/forms/new", "/lms/forms/42", "/lms/forms/42/edit",
  "/lms/forms/42/responses", "/lms/forms/42/analytics",
  "/lms/forms/editor", "/lms/forms/responses", "/lms/forms/analytics",
  "/admin/general-forms/new", "/admin/general-forms/42",
  "/admin/general-forms/42/edit", "/admin/general-forms/42/responses",
  "/admin/general-forms/42/analytics", "/admin/general-forms/editor",
  "/admin/general-forms/responses", "/admin/general-forms/analytics",
  "/forms/editor/42", "/forms/responses/42", "/forms/analytics/42",
  "/lms/forms/diy", "/admin/general-forms/diy", "/diy",
  // No normalization, prefix matching, query/fragment forwarding, or URL parsing.
  "/lms/forms/", "/admin/general-forms/", "/lms/forms-extra",
  "/lms/formsmith", "/admin/general-forms-extra", "/LMS/forms",
  " /lms/forms", "/lms/forms ", "lms/forms", "/lms//forms",
  "/lms/%66orms", "/admin/%67eneral-forms", "/lms/forms/../cme",
  "/lms/forms?org=42", "/lms/forms?email=person%40example.com",
  "/lms/forms?token=do-not-forward", "/lms/forms#responses",
  "/admin/general-forms?org=42&token=do-not-forward",
  "/admin/general-forms#editor", "/forms/slug?token=do-not-forward",
  "https://course360.app/lms/forms", "https://course360.app/admin/general-forms",
  "https://forms360.app", "https://forms360.app/?org=42",
  "https://forms360.app.evil.example/lms/forms", "//evil.example/lms/forms",
  "javascript:alert(1)", "data:text/html,forms", "https://evil.example",
  "/lms/forms\n", "/admin/general-forms\u0000",
] as const;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Course360 Forms360 menu-only policy", () => {
  it("exports the exact standalone Forms360 destination", () => {
    expect(FORMS360_URL).toBe("https://forms360.app");
    const destination = new URL(FORMS360_URL);
    expect(destination.origin).toBe("https://forms360.app");
    expect(destination.pathname).toBe("/");
    expect(destination.search).toBe("");
    expect(destination.hash).toBe("");
    expect(destination.username).toBe("");
    expect(destination.password).toBe("");
  });

  it.each(mappedMenuPaths)("maps only the exact menu entry %s", (path) => {
    const open = vi.fn();
    vi.stubGlobal("window", { open });
    expect(getCourse360FormsMenuDestination(path)).toBe("https://forms360.app");
    expect(getCourse360FormsMenuLinkProps(path)).toEqual({ href: "https://forms360.app" });
    expect(open).not.toHaveBeenCalled();
  });

  it.each(unrelatedPaths)("does not map or open unrelated destination %s", (path) => {
    const open = vi.fn();
    vi.stubGlobal("window", { open });
    expect(getCourse360FormsMenuDestination(path)).toBeNull();
    expect(getCourse360FormsMenuLinkProps(path)).toEqual({});
    expect(openCourse360FormsMenu(path)).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });

  it.each(mappedMenuPaths)("opens %s once with a fixed safe new-tab destination", (path) => {
    const open = vi.fn(() => null);
    vi.stubGlobal("window", { open });
    expect(openCourse360FormsMenu(path)).toBe(true);
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith("https://forms360.app", "_blank", "noopener,noreferrer");
    // The true return consumes the menu click even when a popup is blocked.
    expect(open.mock.calls[0]).toEqual(["https://forms360.app", "_blank", "noopener,noreferrer"]);
  });

  it("keeps lookups and rejected menu clicks usable without a browser global", () => {
    vi.stubGlobal("window", undefined);
    for (const path of mappedMenuPaths) {
      expect(getCourse360FormsMenuDestination(path)).toBe(FORMS360_URL);
      expect(getCourse360FormsMenuLinkProps(path)).toEqual({ href: FORMS360_URL });
    }
    for (const path of unrelatedPaths) {
      expect(getCourse360FormsMenuDestination(path)).toBeNull();
      expect(getCourse360FormsMenuLinkProps(path)).toEqual({});
      expect(openCourse360FormsMenu(path)).toBe(false);
    }
  });

  it.each(mappedMenuPaths)("overrides only the existing href for menu entry %s", (path) => {
    const originalProps = {
      href: `https://course360.app${path}`,
      target: "_blank",
      rel: "noopener noreferrer",
      className: "existing-sitemap-link",
    };
    const originalSnapshot = { ...originalProps };
    const props = { ...originalProps, ...getCourse360FormsMenuLinkProps(path) };
    expect(props).toEqual({ ...originalSnapshot, href: "https://forms360.app" });
    expect(originalProps).toEqual(originalSnapshot);
  });

  it.each(unrelatedPaths)("leaves the original anchor destination and props unchanged for %s", (path) => {
    const originalProps = {
      href: `https://course360.app${path}`,
      target: "_blank",
      rel: "noopener noreferrer",
    };
    expect({ ...originalProps, ...getCourse360FormsMenuLinkProps(path) }).toEqual(originalProps);
  });

  it("returns independent link-prop objects without retaining caller changes", () => {
    const mappedProps = getCourse360FormsMenuLinkProps("/lms/forms");
    mappedProps.href = "https://other.example";
    const unrelatedProps = getCourse360FormsMenuLinkProps("/lms/cme");
    unrelatedProps.href = "https://other.example";
    expect(getCourse360FormsMenuLinkProps("/lms/forms")).toEqual({ href: FORMS360_URL });
    expect(getCourse360FormsMenuLinkProps("/lms/cme")).toEqual({});
  });
});

// These are additive source-level integration contracts, not an authenticated
// Dashboard browser acceptance test. Read only the new policy and two actual UI
// surfaces; do not read, hash, weaken, or rewrite any existing test assertions.
const policySource = () => readFileSync(
  new URL("../client/src/lib/course360Forms360Navigation.ts", import.meta.url), "utf8",
);
const dashboardSource = () => readFileSync(
  new URL("../client/src/components/DashboardLayout.tsx", import.meta.url), "utf8",
);
const platformAdminSource = () => readFileSync(
  new URL("../client/src/pages/admin/PlatformAdminPage.tsx", import.meta.url), "utf8",
);
const compact = (source: string) => source.replace(/\s+/g, " ").trim();
const declaredPaths = (source: string, start: string, end: string) => {
  const startIndex = source.indexOf(start);
  const endIndex = source.indexOf(end, startIndex + start.length);
  expect(startIndex).toBeGreaterThanOrEqual(0);
  expect(endIndex).toBeGreaterThan(startIndex);
  return Array.from(source.slice(startIndex, endIndex).matchAll(/\bpath:\s*"([^"]*)"/g), (match) => match[1]);
};

// Frozen baseline menu destinations (including duplicates) are retained verbatim.
const originalDashboardMenuPaths = [
  "/lms", "__ORG_HOME__", "/members", "/admin/contacts", "/members/users",
  "/members/organization-accounts", "/members/groups", "/members/certificates",
  "/members/discussions", "/lms/manage?tab=cohorts", "/lms/manage",
  "/lms/manage/courses", "/lms/manage/cohorts", "/lms/manage/downloads",
  "/lms/manage/webinars", "/lms/manage/memberships", "/lms/manage/bundles",
  "/lms/manage/products", "/products/workshops", "/lms/forms", "/lms/cme",
  "/lms/manage/communities", "/lms/manage/collections", "/media-library",
  "/lms/manage/question_bank", "/lms/teach-games", "/studio", "/marketing",
  "/marketing/website", "/marketing/website", "/marketing/widgets", "/marketing/email",
  "/marketing/email-automations", "/marketing/social", "/marketing/newsletter",
  "/marketing/funnels", "/marketing/affiliates", "/sales", "/sales/orders",
  "/sales/subscriptions", "/sales/group-orders", "/sales/coupons", "/sales/invoices",
  "/sales/revenue-partners", "/sales/order-bumps", "/analytics-hub", "/analytics/revenue",
  "/analytics/engagement", "/analytics/organization", "/analytics/marketing",
  "/analytics/custom-reports", "/admin/downloads/reports", "/lms/webinars/reports",
  "/blueprints", "/blueprints/marketplace", "/blueprints/installed", "/blueprints/referrals",
  "/blueprints/manage", "/integrations", "/integrations", "/admin/printify",
  "/admin/printful", "/admin/bookvault", "/integrations/thinkific", "/integrations/teachable",
  "/integrations/kajabi", "/integrations/webhooks", "/integrations/claude", "/integrations/canva", "/integrations/api",
  "/lms/school/landing-builder", "/lms/settings", "/platform-admin", "/admin/orgs/merge",
  "/admin/sharing-monitor", "/create-organization", "/link-organization", "/support",
];
const originalSitemapPaths = [
  "/", "/#pricing", "/#features", "/policies", "/login", "/register", "/forgot-password",
  "/reset-password", "/verify-email", "/lms/manage", "/lms/my-courses", "/lms/branding",
  "/lms/settings", "/lms/courses", "/lms/courses/new", "/lms/courses/:id", "/lms/webinars",
  "/lms/forms", "/members/users", "/members/groups", "/members/group-manager",
  "/members/certificates", "/members/discussions", "/members/assignments",
  "/products/memberships", "/products/bundles", "/products/community", "/products/categories",
  "/admin/downloads", "/marketing/website", "/marketing/email", "/marketing/funnels",
  "/marketing/affiliates", "/lms/custom-pages", "/lms/page-builder/:pageId", "/sales/orders",
  "/sales/subscriptions", "/sales/group-orders", "/sales/coupons", "/sales/invoices",
  "/sales/revenue-partners", "/analytics/revenue", "/analytics/engagement", "/analytics/marketing",
  "/analytics/custom-reports", "/lms/activity", "/integrations", "/integrations/api",
  "/integrations/webhooks", "/media-library", "/media-library#quizzes", "/profile", "/billing",
  "/platform-admin", "/admin/orgs", "/admin/users", "/admin/permissions", "/admin/settings",
  "/creator", "/creator/download", "/creator-pro", "/studio", "/studio/download", "/studio-pro",
  "/quiz-creator-app", "/quiz-creator-app/download", "/quiz-creator-pro", "/learn/:courseId",
  "/community/:hubId", "/quizzes/:id/play", "/quizzes/:id/results/:attemptId",
];

describe("Forms360 additive integration source contracts", () => {
  it("keeps the new policy dependency-free and free of transfers or route/state mutation", () => {
    const source = policySource();
    expect(source).not.toMatch(/\b(?:import|require|fetch|XMLHttpRequest|axios|trpc)\b/);
    expect(source).not.toMatch(/\b(?:location|history|navigate|setLocation|redirect|URLSearchParams)\b/);
    expect(source).not.toMatch(/\b(?:document|cookie|localStorage|sessionStorage|credentials|authorization|password|token|email|orgId|organization|auth|setState|useState)\b/i);
    expect(source).not.toMatch(/\b(?:encodeURIComponent|decodeURIComponent|startsWith|includes|trim|toLowerCase)\b/);
    expect(source.match(/window\./g)).toHaveLength(1);
    expect(source).toContain('window.open(FORMS360_URL, "_blank", "noopener,noreferrer");');
  });

  it("imports the policy and guards the actual Dashboard submenu before untouched handlers", () => {
    const source = dashboardSource();
    expect(source).toMatch(/import\s*\{\s*openCourse360FormsMenu\s*\}\s*from\s*["'][^"']*course360Forms360Navigation["']/);
    expect(compact(source)).toContain(compact(`
      key={sub.label + sub.path}
      onClick={() => {
        if (openCourse360FormsMenu(sub.path)) return;
        if (sub.external) {
          window.open(sub.path, "_blank", "noopener,noreferrer");
        } else {
          setLocation(sub.path);
        }
      }}
    `));
    expect(source.match(/openCourse360FormsMenu\(sub\.path\)/g)).toHaveLength(1);
    expect(source).toContain('{ label: "Forms", path: "/lms/forms" }');
    expect(declaredPaths(source, "const navGroups:", "const SIDEBAR_WIDTH_KEY")).toEqual(originalDashboardMenuPaths);
  });

  it("preserves existing Dashboard top-level, preview, breadcrumb and visibility behavior", () => {
    const source = dashboardSource();
    expect(compact(source)).toContain(compact(`
      onClick={() => {
        if (hasSubItems && !isCollapsed) {
          toggleGroup(item.path);
        } else if (item.external) {
          const resolvedPath = item.path === "__ORG_HOME__"
            ? (orgSlug ? getOrgBaseUrl(orgSlug, activeOrg?.customDomain, activeOrg?.domainVerificationStatus) : "https://course360.app")
            : item.path;
          window.open(resolvedPath, "_blank", "noopener,noreferrer");
        } else {
          setLocation(getItemPath(item));
        }
      }}
    `));
    expect(source).toContain('onClick={() => window.open(previewUrl, "_blank", "noopener,noreferrer")}');
    expect(source).toContain("onClick={() => setLocation(activeItem.path)}");
    expect(source).toContain("if (sub.adminOnly && !isAdmin) return false;");
    expect(source).toContain('if (sub.path === "/lms/cme" && !isAdmin && !cmeEnabled) return false;');
    expect(source).toContain("if (item.ownerOnly && !isOwner) return false;");
    expect(source).toContain("if (item.adminOnly && !isAdmin) return false;");
    expect(source).toContain("if (item.schoolAdminOnly && !schoolAdmin) return false;");
    expect(source).toContain("if (group.adminOnly && !isAdmin) return null;");
  });

  it("adds the actual sitemap anchor spread after the original href without replacing declarations", () => {
    const source = platformAdminSource();
    expect(source).toMatch(/import\s*\{\s*getCourse360FormsMenuLinkProps\s*\}\s*from\s*["'][^"']*course360Forms360Navigation["']/);
    expect(compact(source)).toContain(compact(`
      <a
        href={\`\${BASE}\${entry.path}\`}
        {...getCourse360FormsMenuLinkProps(entry.path)}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-start gap-2 px-4 py-2.5 hover:bg-teal-50 transition-colors group"
      >
    `));
    expect(source.match(/getCourse360FormsMenuLinkProps\(entry\.path\)/g)).toHaveLength(1);
    expect(source).toContain('const BASE = "https://course360.app";');
    expect(source).toContain('{ label: "Forms", path: "/lms/forms" }');
    expect(source).toContain('const isDynamic = entry.path.includes(":");');
    expect(declaredPaths(source, "const SITEMAP_SECTIONS:", "function SitemapTab()")).toEqual(originalSitemapPaths);
  });
});
