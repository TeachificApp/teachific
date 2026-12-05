import React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { SiteNavLinkItem } from "@/hooks/useSiteNavMenu";
import { filterCourse360TemporarilyHiddenToolLinks, isCourse360TemporarilyHiddenToolLink } from "@/lib/course360TemporaryToolNavigation";

const fixture = vi.hoisted(() => ({ role: "org_admin" as string | null | undefined, mobile: false }));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: fixture.role ? { role: fixture.role, name: "Fixture", email: "fixture@example.invalid" } : null, logout: vi.fn() }) }));
vi.mock("wouter", () => ({ Link: ({ href, children, onClick }: { href: string; children: React.ReactNode; onClick?: () => void }) => <a href={href} onClick={event => { event.preventDefault(); onClick?.(); }}>{children}</a> }));
import { SiteNavHeaderLinks, SiteNavSidebarLinks, SiteNavProfileLinks } from "./SiteNavLinks";

const orgRoles = ["org_admin", "org_super_admin", "member", "user", "admin", "platform_admin", null, undefined];
const platformRoles = ["site_admin", "site_owner"];
const items: SiteNavLinkItem[] = [
  { label: "Social Content", href: "/marketing/social" },
  { label: "Teach Games", href: "/lms/teach-games" },
  { label: "Courses", href: "/lms/manage/courses" },
  { label: "Resources", href: "/resources", children: [
    { label: "Nested social", href: "https://school.course360.app/marketing/social?from=menu", openInNewTab: true, external: true },
    { label: "Nested Teach", href: "/teach-games/host/17" },
    { label: "Media", href: "/media-library" },
  ] },
];

afterEach(() => { cleanup(); fixture.role = "org_admin"; fixture.mobile = false; });

describe("temporary tool link classification", () => {
  it.each([
    "/marketing/social", "/marketing/social/?source=menu#tools", "/marketing/social/edit",
    "/lms/teach-games", "/lms/teach-games/", "/teach-games/host/123", "/teach-games/join/ABC",
    "https://course360.app/marketing/social", "https://school.course360.app/lms/teach-games",
    "https://teachific.app/lms/teach-games", "//school.course360.app/marketing/social",
    "https://preview.example.invalid/marketing/social",
  ])("identifies only a held tool destination: %s", href => {
    expect(isCourse360TemporarilyHiddenToolLink(href, "https://preview.example.invalid")).toBe(true);
  });
  it.each([
    "/marketing/social-proof", "/marketing/socially", "/lms/teach-games-extra", "/teach",
    "/admin/teach", "/lms/manage", "/marketing/email", "/marketing/email-automations", "/media-library",
    "https://other.example/marketing/social", "https://course360.app.evil.example/lms/teach-games",
    "https://instagram.com/school", "mailto:social@example.invalid", "javascript:void(0)", "#social",
  ])("preserves unrelated destinations: %s", href => {
    expect(isCourse360TemporarilyHiddenToolLink(href)).toBe(false);
  });
  it.each(orgRoles)("filters nested menus without changing saved input for global role %s", role => {
    const snapshot = structuredClone(items);
    const result = filterCourse360TemporarilyHiddenToolLinks(items, role);
    expect(result.map(item => item.label)).toEqual(["Courses", "Resources"]);
    expect(result[1].children?.map(item => item.label)).toEqual(["Media"]);
    expect(items).toEqual(snapshot);
    expect(result[0]).toBe(items[2]);
  });
  it.each(platformRoles)("retains exact menu objects for %s", role => {
    expect(filterCourse360TemporarilyHiddenToolLinks(items, role)).toBe(items);
  });
  it("keeps unrelated menus and references entirely unchanged", () => {
    const original = [items[2]];
    expect(filterCourse360TemporarilyHiddenToolLinks(original, "org_admin")).toBe(original);
  });
  it("preserves unrelated child links when their parent points to a held tool", () => {
    const child = { label: "Courses", href: "/lms/manage/courses" };
    const parent = { label: "Teach", href: "/lms/teach-games", children: [child, items[0]] };
    expect(filterCourse360TemporarilyHiddenToolLinks([parent], "org_admin")).toEqual([child]);
    expect(parent.children).toEqual([child, items[0]]);
  });
});

const cmsSurfaces = [SiteNavHeaderLinks, SiteNavSidebarLinks, SiteNavProfileLinks];
describe("actual CMS navigation rendering", () => {
  for (const Surface of cmsSurfaces) {
    it.each(orgRoles)(`${Surface.name} hides both held tools for %s and retains unrelated links`, role => {
      fixture.role = role;
      render(<Surface items={items} location="/" />);
      expect(screen.queryByRole("link", { name: "Social Content" })).toBeNull();
      expect(screen.queryByRole("link", { name: "Teach Games" })).toBeNull();
      expect(screen.queryByText("Nested social")).toBeNull();
      expect(screen.queryByText("Nested Teach")).toBeNull();
      expect(screen.getByRole("link", { name: "Courses" }).getAttribute("href")).toBe("/lms/manage/courses");
    });
    it.each(platformRoles)(`${Surface.name} retains site-admin/owner links for %s`, role => {
      fixture.role = role;
      const navigate = vi.fn();
      render(<Surface items={items} location="/" onNavigate={navigate} />);
      expect(screen.getByRole("link", { name: "Social Content" }).getAttribute("href")).toBe("/marketing/social");
      expect(screen.getByRole("link", { name: "Teach Games" }).getAttribute("href")).toBe("/lms/teach-games");
      fireEvent.click(screen.getByRole("link", { name: "Courses" }));
      expect(navigate).toHaveBeenCalledTimes(1);
    });
  }
  it("filters header dropdown children while preserving open/close and navigation callbacks", () => {
    const navigate = vi.fn();
    render(<SiteNavHeaderLinks items={items} location="/" onNavigate={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: "Resources" }));
    expect(screen.queryByRole("link", { name: "Nested social" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Nested Teach" })).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: "Media" }));
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("link", { name: "Media" })).toBeNull();
  });
  it("updates visibility when the current global role changes without changing menus", () => {
    fixture.role = "site_owner";
    const view = render(<SiteNavSidebarLinks items={items} location="/" />);
    expect(screen.getByRole("link", { name: "Teach Games" })).toBeTruthy();
    fixture.role = "org_admin";
    view.rerender(<SiteNavSidebarLinks items={items} location="/" />);
    expect(screen.queryByRole("link", { name: "Teach Games" })).toBeNull();
    fixture.role = "site_admin";
    view.rerender(<SiteNavSidebarLinks items={items} location="/" />);
    expect(screen.getByRole("link", { name: "Teach Games" })).toBeTruthy();
  });
  it("renders no profile-menu separator when only held entries were configured", () => {
    const { container } = render(<SiteNavProfileLinks items={items.slice(0, 2)} location="/" />);
    expect(container.innerHTML).toBe("");
  });
});

// Evaluate actual retained Dashboard code with local-only shell/hook seams.
// The real nav declarations, role predicate, filter, accordion and handlers run.
const source = readFileSync(path.resolve(process.cwd(), "client/src/components/DashboardLayout.tsx"), "utf8");
const ast = ts.createSourceFile("DashboardLayout.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const evaluate = (code: string, expression: string, scope: Record<string, unknown>) => {
  const js = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS } }).outputText;
  return new Function(...Object.keys(scope), `${js}\nreturn ${expression};`)(...Object.values(scope));
};
const icon = () => <span aria-hidden="true" />;
const iconScope: Record<string, unknown> = {};
for (const node of ast.statements) {
  if (ts.isImportDeclaration(node) && node.moduleSpecifier.getText(ast) === '"lucide-react"') {
    const bindings = node.importClause?.namedBindings;
    if (bindings && ts.isNamedImports(bindings)) for (const element of bindings.elements) iconScope[element.name.text] = icon;
  }
}
const navNode = ast.statements.find(node => ts.isVariableStatement(node) && node.declarationList.declarations.some(declaration => declaration.name.getText(ast) === "navGroups"));
const contentNode = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "DashboardLayoutContent");
if (!navNode || !contentNode) throw new Error("Actual Dashboard navigation bindings missing");
const navGroups = evaluate(navNode.getText(ast), "navGroups", iconScope);
const wrapper = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
const navigate = vi.fn();
const shellScope: Record<string, unknown> = { ...iconScope, React, navGroups,
  useState: React.useState, useRef: React.useRef, useEffect: React.useEffect,
  useAuth: () => ({ user: fixture.role ? { role: fixture.role, name: "Fixture" } : null, logout: vi.fn() }),
  useLocation: () => ["/lms/teach-games", navigate],
  useSidebar: () => ({ state: "expanded", toggleSidebar: vi.fn() }),
  useIsMobile: () => fixture.mobile, useCourse360ToolNavigation: () => ({ hasStudio: false }),
  useOrgScope: () => ({ orgId: 1, orgs: [{ id: 1, slug: "fixture", name: "Fixture school" }] }),
  getOrgBaseUrl: () => "https://fixture.course360.app", openCourse360FormsMenu: () => false,
  COURSE360_PLATFORM_LOGO_URL: "https://example.invalid/logo.svg", COURSE360_PLATFORM_LOGO_ALT: "Course360",
  OrgSwitcher: () => null, ProductSwitcher: () => null, PlanBadgeSidebar: () => null, ImpersonationBanner: () => null,
};
for (const name of ["Sidebar", "SidebarContent", "SidebarHeader", "SidebarInset", "SidebarTrigger", "Avatar", "AvatarFallback", "Badge", "DropdownMenu", "DropdownMenuContent", "DropdownMenuItem", "DropdownMenuSeparator", "DropdownMenuTrigger"]) shellScope[name] = wrapper;
const DashboardContent = evaluate(contentNode.getText(ast), "DashboardLayoutContent", shellScope) as React.ComponentType<{ children: React.ReactNode; setSidebarWidth: (width: number) => void; cmeEnabled: boolean; schoolAdmin: boolean }>;

describe("actual Dashboard submenu rendering", () => {
  for (const mobile of [false, true]) {
    it.each(orgRoles)(`hides both links on mobile=${mobile} for %s`, role => {
      fixture.role = role; fixture.mobile = mobile;
      render(<DashboardContent setSidebarWidth={vi.fn()} cmeEnabled schoolAdmin><p>Existing editor content</p></DashboardContent>);
      fireEvent.click(screen.getByRole("button", { name: "Marketing" }));
      expect(screen.queryByRole("button", { name: "Teach Games" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Social Content" })).toBeNull();
      expect(screen.getByRole("button", { name: "Question Bank" })).toBeTruthy();
      expect(screen.getByRole("button", { name: "Email Campaigns" })).toBeTruthy();
      expect(screen.getByText("Existing editor content")).toBeTruthy();
    });
    it.each(platformRoles)(`retains both tool links and handlers on mobile=${mobile} for %s`, role => {
      fixture.role = role; fixture.mobile = mobile; navigate.mockClear();
      render(<DashboardContent setSidebarWidth={vi.fn()} cmeEnabled schoolAdmin><p>Existing editor content</p></DashboardContent>);
      fireEvent.click(screen.getByRole("button", { name: "Marketing" }));
      fireEvent.click(screen.getByRole("button", { name: "Teach Games" }));
      fireEvent.click(screen.getByRole("button", { name: "Social Content" }));
      expect(navigate.mock.calls).toEqual([["/lms/teach-games"], ["/marketing/social"]]);
    });
  }
});
