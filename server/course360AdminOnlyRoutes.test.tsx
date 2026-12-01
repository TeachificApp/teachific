// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { course360PrivateToolRoute } from "../client/src/lib/course360PrivateToolRoutes";
const m = vi.hoisted(() => ({ user: null as null | { id: number }, loading: false, query: vi.fn(), refetch: vi.fn(), status: {} as any }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: m.user, loading: m.loading }) }));
vi.mock("@/const", () => ({ getLoginUrl: (path: string) => `/login?returnPath=${encodeURIComponent(path)}` }));
vi.mock("@/lib/trpc", () => ({ trpc: { billing: { getAppSubscription: { useQuery: (...args: unknown[]) => { m.query(...args); return { ...m.status, refetch: m.refetch }; } } } } }));
vi.mock("../client/src/components/Course360PrivateToolPaymentRequest", () => ({ Course360PrivateToolPaymentRequest: ({ app, orgId }: { app: string; orgId: number }) => <div data-testid="approved-payment">{app}:{orgId}</div> }));
import { Course360PrivateToolRoute } from "../client/src/components/Course360PrivateToolRoute";
function child() { return <div data-testid="private-editor">Preserved private editor</div>; }
beforeEach(() => { vi.clearAllMocks(); m.user = { id: 10 }; m.loading = false; m.status = { data: { isActive: false, hasManualGrant: false, tier: "none", orgId: 7 }, isLoading: false }; });
afterEach(cleanup);

describe("exact private route policy", () => {
  it.each(["/", "/quiz-creator", "/quiz-creator-pro", "/quiz-creator-app", "/quiz-creator/7/builder", "/lms", "/media-library", "/school/studio", "/creatorish", "/studios"])("does not intercept %s", path => expect(course360PrivateToolRoute(path)).toBeNull());
  it.each(["studio", "creator"] as const)("classifies %s app, editor, download, billing and retired sales routes", app => {
    expect(course360PrivateToolRoute(`/${app}`)).toEqual({ app, sales: false, recovery: false });
    expect(course360PrivateToolRoute(`/${app}/42`)).toEqual({ app, sales: false, recovery: false });
    expect(course360PrivateToolRoute(`/${app}/download`)).toEqual({ app, sales: false, recovery: false });
    expect(course360PrivateToolRoute(`/${app}/billing`)).toEqual({ app, sales: false, recovery: true });
    expect(course360PrivateToolRoute(`/${app}-pro`)).toEqual({ app, sales: true, recovery: false });
  });
  it("covers the special Studio product host at root", () => expect(course360PrivateToolRoute("/", "studio")).toEqual({ app: "studio", sales: false, recovery: false }));
});

describe("rendered private app route gate", () => {
  it.each(["studio", "creator"])("does not mount the %s editor with no explicit profile grant", app => {
    render(<Course360PrivateToolRoute pathname={`/${app}`}>{child()}</Course360PrivateToolRoute>);
    expect(screen.queryByTestId("private-editor")).toBeNull();
    expect(screen.getByRole("heading", { name: "Administrator-managed access" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: /upgrade|register|sign up/i })).toBeNull();
  });
  it.each(["/studio-pro", "/creator-pro"])("does not mount the retained %s sales page or query any access/checkout", path => {
    render(<Course360PrivateToolRoute pathname={path}>{child()}</Course360PrivateToolRoute>);
    expect(screen.queryByTestId("private-editor")).toBeNull();
    expect(m.query).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Quiz Creator add-on" }).getAttribute("href")).toBe("/quiz-creator-pro");
  });
  it("denies a paid-style active status without explicit profile mode", () => {
    m.status.data = { isActive: true, hasManualGrant: false, isPaid: true, tier: "web", orgId: 7 };
    render(<Course360PrivateToolRoute pathname="/creator/42">{child()}</Course360PrivateToolRoute>);
    expect(screen.queryByTestId("private-editor")).toBeNull();
  });
  it.each([null, 0, -1, 7.5])("rejects invalid school identity %j", orgId => {
    m.status.data = { isActive: true, hasManualGrant: true, profileMode: "complimentary", tier: "web", orgId };
    render(<Course360PrivateToolRoute pathname="/studio">{child()}</Course360PrivateToolRoute>);
    expect(screen.queryByTestId("private-editor")).toBeNull();
  });
  it("mounts the unchanged editor after exact server-confirmed profile enablement", () => {
    m.status.data = { isActive: true, hasManualGrant: true, profileMode: "complimentary", tier: "web", orgId: 7 };
    render(<Course360PrivateToolRoute pathname="/creator/42">{child()}</Course360PrivateToolRoute>);
    expect(screen.getByTestId("private-editor")).toBeTruthy();
    expect(m.query).toHaveBeenCalledWith({ product: "creator", mode: "web" }, expect.objectContaining({ enabled: true, retry: false, refetchOnMount: "always" }));
  });
  it("does not mount while authorization is loading or unavailable", () => {
    m.status = { isLoading: true };
    const result = render(<Course360PrivateToolRoute pathname="/studio">{child()}</Course360PrivateToolRoute>);
    expect(screen.queryByTestId("private-editor")).toBeNull();
    expect(screen.getByRole("status")).toBeTruthy();
    m.status = { error: new Error("School service unavailable"), isLoading: false };
    result.rerender(<Course360PrivateToolRoute pathname="/studio">{child()}</Course360PrivateToolRoute>);
    expect(screen.queryByTestId("private-editor")).toBeNull();
    expect(screen.getByText("School service unavailable")).toBeTruthy();
  });
  it("keeps historical billing recovery accessible without enabling private editor access", () => {
    render(<Course360PrivateToolRoute pathname="/creator/billing">{child()}</Course360PrivateToolRoute>);
    expect(screen.getByTestId("private-editor")).toBeTruthy();
    expect(m.query).not.toHaveBeenCalled();
  });
  it("protects direct Studio-host root even when the ordinary router is bypassed", () => {
    render(<Course360PrivateToolRoute pathname="/" forcedApp="studio">{child()}</Course360PrivateToolRoute>);
    expect(screen.queryByTestId("private-editor")).toBeNull();
    expect(m.query).toHaveBeenCalledWith({ product: "studio", mode: "web" }, expect.anything());
  });
  it("offers sign-in but not registration/upgrade to signed-out private tool visitors", () => {
    m.user = null;
    render(<Course360PrivateToolRoute pathname="/studio">{child()}</Course360PrivateToolRoute>);
    expect(screen.getByRole("link", { name: "Sign in" })).toBeTruthy();
    expect(screen.queryByTestId("private-editor")).toBeNull();
    expect(m.query).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ enabled: false }));
  });
});


describe("private payment request versus active editor", () => {
  it("mounts only the payment panel for a server-approved pending exact school", () => {
    m.status.data = { isActive: false, paymentRequired: true, profileMode: "payment_required", isPaid: false, hasManualGrant: false, tier: "none", orgId: 7 };
    render(<Course360PrivateToolRoute pathname="/creator">{child()}</Course360PrivateToolRoute>);
    expect(screen.getByTestId("approved-payment").textContent).toBe("creator:7"); expect(screen.queryByTestId("private-editor")).toBeNull();
  });
  it("mounts editor for exact verified-paid payment-required profile", () => {
    m.status.data = { isActive: true, paymentRequired: false, profileMode: "payment_required", isPaid: true, hasManualGrant: false, tier: "web", orgId: 7 };
    render(<Course360PrivateToolRoute pathname="/studio">{child()}</Course360PrivateToolRoute>);
    expect(screen.getByTestId("private-editor")).toBeTruthy(); expect(screen.queryByTestId("approved-payment")).toBeNull();
  });
  it.each(["disabled", undefined, "complimentary"])("does not expose payment panel for unapproved mode %s", profileMode => {
    m.status.data = { isActive: false, paymentRequired: true, profileMode, tier: "none", orgId: 7 };
    render(<Course360PrivateToolRoute pathname="/creator">{child()}</Course360PrivateToolRoute>);
    expect(screen.queryByTestId("approved-payment")).toBeNull(); expect(screen.queryByTestId("private-editor")).toBeNull();
  });
  it("does not mistake manual state for verified paid activation", () => {
    m.status.data = { isActive: true, paymentRequired: false, profileMode: "payment_required", isPaid: false, hasManualGrant: true, tier: "web", orgId: 7 };
    render(<Course360PrivateToolRoute pathname="/creator">{child()}</Course360PrivateToolRoute>);
    expect(screen.queryByTestId("private-editor")).toBeNull();
  });
  it("does not expose payment panel with an invalid school identity", () => {
    m.status.data = { isActive: false, paymentRequired: true, profileMode: "payment_required", tier: "none", orgId: null };
    render(<Course360PrivateToolRoute pathname="/studio">{child()}</Course360PrivateToolRoute>);
    expect(screen.queryByTestId("approved-payment")).toBeNull();
  });
});
