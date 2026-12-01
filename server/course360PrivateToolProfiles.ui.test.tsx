// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";

const state = vi.hoisted(() => ({
  auth: {} as any, query: {} as any, mutation: {} as any,
  queryHook: vi.fn(), mutationHook: vi.fn(), mutate: vi.fn(), refetch: vi.fn(), callbacks: {} as any,
}));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => state.auth }));
vi.mock("@/lib/trpc", () => ({ trpc: { adminUser: {
  getProfileAppAccess: { useQuery: (...args: any[]) => { state.queryHook(...args); return state.query; } },
  setProfileAppAccess: { useMutation: (callbacks: any) => { state.mutationHook(); state.callbacks = callbacks; return { ...state.mutation, mutate: state.mutate }; } },
} } }));
import { Course360PrivateToolProfileAccess } from "../client/src/components/admin/Course360PrivateToolProfileAccess";

const profile = (patch = {}) => ({ orgId: 7, orgName: "Selected School", targetUserId: 10, studioEnabled: false, creatorWebEnabled: false, studioMode: "disabled", creatorWebMode: "disabled", ...patch });
beforeEach(() => {
  vi.clearAllMocks(); vi.stubGlobal("React", React);
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Network forbidden in isolated UI tests"); }));
  state.auth = { user: { id: 1, role: "site_admin" }, loading: false, error: null };
  state.refetch.mockResolvedValue({ data: profile() });
  state.query = { data: profile(), isLoading: false, isFetching: false, isError: false, error: null, refetch: state.refetch };
  state.mutation = { isPending: false, isError: false, error: null };
});
afterEach(() => { cleanup(); expect(fetch).not.toHaveBeenCalled(); vi.unstubAllGlobals(); });

describe("private tool profile outer platform-admin guard", () => {
  it.each(["org_admin", "org_super_admin", "member", "user", "admin", "platform_admin", "instructor"])("does not mount the query/control for %s", role => {
    state.auth.user.role = role;
    const view = render(<Course360PrivateToolProfileAccess userId={10} />);
    expect(view.container.textContent).toBe(""); expect(state.queryHook).not.toHaveBeenCalled(); expect(state.mutationHook).not.toHaveBeenCalled();
  });
  it.each(["loading", "error", "signed-out"])("does not mount private access during %s auth state", mode => {
    if (mode === "loading") state.auth.loading = true;
    if (mode === "error") state.auth.error = new Error("Unverified identity");
    if (mode === "signed-out") state.auth.user = null;
    const view = render(<Course360PrivateToolProfileAccess userId={10} />);
    expect(view.container.textContent).toBe(""); expect(state.queryHook).not.toHaveBeenCalled();
  });
  it.each(["site_owner", "site_admin"])("mounts two accessible switches for %s and queries only the target ID", role => {
    state.auth.user.role = role;
    const view = render(<Course360PrivateToolProfileAccess userId={10} />);
    expect(state.queryHook).toHaveBeenCalledWith({ userId: 10 }, { retry: false, staleTime: 0 });
    expect(view.getAllByRole("switch")).toHaveLength(2);
    expect(view.getByRole("switch", { name: "Studio Web access" }).getAttribute("aria-checked")).toBe("false");
    expect(view.getByRole("switch", { name: "Creator Web access" }).getAttribute("aria-checked")).toBe("false");
    expect(view.container.textContent).toContain("Selected School"); expect(view.container.textContent).toContain("(#7)"); expect(view.container.textContent).toContain("User #10");
    expect(view.container.textContent).toContain("does not promote the user's LMS school role");
    expect(view.container.textContent).toContain("Creator Desktop is not granted");
  });
});

describe("profile load, mutation and selected-school lifecycle", () => {
  it("does not expose switches while loading, and errors offer a retry without mutations", () => {
    state.query = { ...state.query, data: undefined, isLoading: true };
    const view = render(<Course360PrivateToolProfileAccess userId={10} />);
    expect(view.getByRole("status").textContent).toContain("Loading"); expect(view.queryAllByRole("switch")).toHaveLength(0);
    state.query = { ...state.query, isLoading: false, isError: true, error: { message: "Select a school first" } };
    view.rerender(<Course360PrivateToolProfileAccess userId={10} />);
    expect(view.getByRole("alert").textContent).toContain("Select a school first");
    fireEvent.click(view.getByRole("button", { name: "Retry private tool access" }));
    expect(state.refetch).toHaveBeenCalledOnce(); expect(state.mutate).not.toHaveBeenCalled();
  });
  it("does not expose stale cached controls when a query errors", () => {
    state.query = { ...state.query, isError: true, error: { message: "Persisted admin access denied" } };
    const view = render(<Course360PrivateToolProfileAccess userId={10} />);
    expect(view.queryAllByRole("switch")).toHaveLength(0);
  });
  it("uses query-returned orgId for each tool mutation, never target's default school", () => {
    state.query.data = profile({ orgId: 23, orgName: "Current School" });
    const view = render(<Course360PrivateToolProfileAccess userId={10} />);
    fireEvent.click(view.getByRole("switch", { name: "Studio Web access" }));
    expect(state.mutate).toHaveBeenLastCalledWith({ userId: 10, orgId: 23, product: "studio", mode: "complimentary" });
    fireEvent.click(view.getByRole("switch", { name: "Creator Web access" }));
    expect(state.mutate).toHaveBeenLastCalledWith({ userId: 10, orgId: 23, product: "creator", mode: "complimentary" });
  });
  it("sends false for the enabled switch and leaves the other persisted switch unchanged", () => {
    state.query.data = profile({ studioEnabled: true, studioMode: "complimentary" });
    const view = render(<Course360PrivateToolProfileAccess userId={10} />);
    fireEvent.click(view.getByRole("switch", { name: "Studio Web access" }));
    expect(state.mutate).toHaveBeenCalledWith({ userId: 10, orgId: 7, product: "studio", mode: "disabled" });
    expect(view.getByRole("switch", { name: "Creator Web access" }).getAttribute("aria-checked")).toBe("false");
  });
  it.each(["mutation", "refresh"])("disables both controls during %s to prevent stale concurrent edits", mode => {
    if (mode === "mutation") state.mutation.isPending = true;
    else state.query.isFetching = true;
    const view = render(<Course360PrivateToolProfileAccess userId={10} />);
    for (const control of view.getAllByRole("switch")) { expect((control as HTMLButtonElement).disabled).toBe(true); fireEvent.click(control); }
    expect(state.mutate).not.toHaveBeenCalled();
  });
  it("refreshes confirmed state after save and never uses a local optimistic grant", async () => {
    const view = render(<Course360PrivateToolProfileAccess userId={10} />);
    fireEvent.click(view.getByRole("switch", { name: "Studio Web access" }));
    expect(view.getByRole("switch", { name: "Studio Web access" }).getAttribute("aria-checked")).toBe("false");
    await act(async () => state.callbacks.onSuccess(profile({ studioEnabled: true, studioMode: "complimentary" })));
    expect(state.refetch).toHaveBeenCalledOnce(); expect(view.container.textContent).toContain("School role unchanged");
  });
  it("stale-school mutation errors reload scope but do not automatically retry a grant", async () => {
    const view = render(<Course360PrivateToolProfileAccess userId={10} />);
    fireEvent.click(view.getByRole("switch", { name: "Studio Web access" }));
    await act(async () => state.callbacks.onError(new Error("The selected school changed")));
    state.mutation = { isPending: false, isError: true, error: { message: "The selected school changed" } };
    state.query.data = profile({ orgId: 8, orgName: "New School" });
    view.rerender(<Course360PrivateToolProfileAccess userId={10} />);
    expect(state.mutate).toHaveBeenCalledOnce(); expect(state.refetch).toHaveBeenCalledOnce();
    expect(view.getByRole("alert").textContent).toContain("not saved"); expect(view.container.textContent).toContain("New School");
    fireEvent.click(view.getByRole("switch", { name: "Creator Web access" }));
    expect(state.mutate).toHaveBeenLastCalledWith({ userId: 10, orgId: 8, product: "creator", mode: "complimentary" });
  });
  it("will not display or save another target's cached profile and remounts on target change", () => {
    state.query.data = profile({ targetUserId: 11 });
    const view = render(<Course360PrivateToolProfileAccess userId={10} />);
    expect(view.queryAllByRole("switch")).toHaveLength(0);
    view.rerender(<Course360PrivateToolProfileAccess userId={11} />);
    expect(state.queryHook).toHaveBeenLastCalledWith({ userId: 11 }, { retry: false, staleTime: 0 });
    fireEvent.click(view.getByRole("switch", { name: "Studio Web access" }));
    expect(state.mutate).toHaveBeenLastCalledWith({ userId: 11, orgId: 7, product: "studio", mode: "complimentary" });
  });
});


describe("payment-required UI approval and payment request links", () => {
  it("lets admin choose require-payment before turning on without creating a complimentary grant", () => {
    const view = render(<Course360PrivateToolProfileAccess userId={10} />);
    fireEvent.change(view.getByRole("combobox", { name: "Studio Web activation mode" }), { target: { value: "payment_required" } });
    expect(state.mutate).not.toHaveBeenCalled();
    fireEvent.click(view.getByRole("switch", { name: "Studio Web access" }));
    expect(state.mutate).toHaveBeenCalledWith({ userId: 10, orgId: 7, product: "studio", mode: "payment_required" });
    expect(view.getByRole("switch", { name: "Studio Web access" }).getAttribute("aria-checked")).toBe("false");
  });
  it("changes an enabled complimentary approval to payment-required without touching the other tool", () => {
    state.query.data = profile({ studioMode: "complimentary", studioEnabled: true, creatorWebMode: "payment_required", creatorWebEnabled: true });
    const view = render(<Course360PrivateToolProfileAccess userId={10} />);
    fireEvent.change(view.getByRole("combobox", { name: "Studio Web activation mode" }), { target: { value: "payment_required" } });
    expect(state.mutate).toHaveBeenCalledOnce(); expect(state.mutate).toHaveBeenCalledWith({ userId: 10, orgId: 7, product: "studio", mode: "payment_required" });
    expect(view.getByRole("switch", { name: "Creator Web access" }).getAttribute("aria-checked")).toBe("true");
  });
  it("shows payment approval as on but makes no claim that the member is paid, unpaid or activated", () => {
    state.query.data = profile({ creatorWebMode: "payment_required", creatorWebEnabled: true });
    const view = render(<Course360PrivateToolProfileAccess userId={10} />);
    expect(view.getByRole("switch", { name: "Creator Web access" }).getAttribute("aria-checked")).toBe("true");
    expect(view.container.textContent).toContain("activation depends on a verified subscription");
    expect(view.container.textContent).toContain("This approval alone does not activate the tool");
    expect(view.container.textContent).not.toMatch(/awaiting verified payment|payment received|subscription active|member is unpaid/i);
    expect(view.getByRole("button", { name: "Copy Creator Web payment request link" })).toBeDefined();
    fireEvent.click(view.getByRole("switch", { name: "Creator Web access" }));
    expect(state.mutate).toHaveBeenCalledWith({ userId: 10, orgId: 7, product: "creator", mode: "disabled" });
  });
  it.each(["studio", "creator"])("copies fixed main-origin %s private link without token, email, org auto-switch or network", async product => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    state.query.data = profile(product === "studio" ? { studioMode: "payment_required", studioEnabled: true } : { creatorWebMode: "payment_required", creatorWebEnabled: true });
    const view = render(<Course360PrivateToolProfileAccess userId={10} />);
    await act(async () => fireEvent.click(view.getByRole("button", { name: `Copy ${product === "studio" ? "Studio" : "Creator"} Web payment request link` })));
    expect(writeText).toHaveBeenCalledWith(`https://course360.app/${product}`);
    expect(view.container.textContent).toContain("No email was sent"); expect(view.container.textContent).toContain("does not grant access or switch schools");
    expect(state.mutate).not.toHaveBeenCalled();
  });
  it("provides manual link copy fallback when clipboard is unavailable", async () => {
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    state.query.data = profile({ studioMode: "payment_required", studioEnabled: true });
    const view = render(<Course360PrivateToolProfileAccess userId={10} />);
    await act(async () => fireEvent.click(view.getByRole("button", { name: "Copy Studio Web payment request link" })));
    expect(view.container.textContent).toContain("Copy this payment request link: https://course360.app/studio");
  });
  it("can switch payment approval to complimentary only through an explicit admin mutation", () => {
    state.query.data = profile({ studioMode: "payment_required", studioEnabled: true });
    const view = render(<Course360PrivateToolProfileAccess userId={10} />);
    fireEvent.change(view.getByRole("combobox", { name: "Studio Web activation mode" }), { target: { value: "complimentary" } });
    expect(state.mutate).toHaveBeenCalledWith({ userId: 10, orgId: 7, product: "studio", mode: "complimentary" });
  });
});


describe("school-bound local activation mode choice", () => {
  it("does not carry a disabled tool's draft payment choice into a different selected school", () => {
    const view = render(<Course360PrivateToolProfileAccess userId={10} />);
    fireEvent.change(view.getByRole("combobox", { name: "Studio Web activation mode" }), { target: { value: "payment_required" } });
    state.query.data = profile({ orgId: 8, orgName: "Changed School" });
    view.rerender(<Course360PrivateToolProfileAccess userId={10} />);
    expect((view.getByRole("combobox", { name: "Studio Web activation mode" }) as HTMLSelectElement).value).toBe("complimentary");
    fireEvent.click(view.getByRole("switch", { name: "Studio Web access" }));
    expect(state.mutate).toHaveBeenCalledWith({ userId: 10, orgId: 8, product: "studio", mode: "complimentary" });
  });
});
