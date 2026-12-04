import React from "react";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  user: { id: 1, role: "site_owner" } as { id: number; role: string } | null,
  subdomain: null as string | null,
  preference: { orgId: 7 },
  all: [{ id: 7, name: "School A", slug: "school-a", isActive: true, isPrimary: true }, { id: 8, name: "School B", slug: "school-b", isActive: true }, { id: 9, name: "Inactive", slug: "inactive", isActive: false }],
  admin: [] as Array<{ id: number; name: string; slug: string; isActive: boolean }>,
  members: [] as Array<{ id: number; name: string; slug: string; isActive: boolean }>,
  mutation: vi.fn(), invalidate: vi.fn(), navigate: vi.fn(), localNavigate: vi.fn(), logout: vi.fn(),
}));
vi.mock("../client/src/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: m.user, logout: m.logout }) }));
vi.mock("../client/src/hooks/useSubdomain", () => ({ getSubdomain: () => m.subdomain }));
vi.mock("../client/src/lib/course360LaunchOwnerNavigation", async importOriginal => ({ ...await importOriginal<typeof import("../client/src/lib/course360LaunchOwnerNavigation")>(), course360LaunchOwnerNavigate: m.navigate }));
vi.mock("wouter", () => ({ useLocation: () => ["/lms", m.localNavigate] }));
vi.mock("../client/src/lib/trpc", () => ({ trpc: {
  useUtils: () => ({ orgs: { getActiveOrg: { invalidate: m.invalidate }, link: { list: { invalidate: m.invalidate } } } }),
  platformAdmin: { listOrgs: { useQuery: (_input: unknown, opts: { select: (orgs: typeof m.all) => typeof m.all }) => ({ data: opts.select(m.all) }) } },
  orgs: {
    setActiveOrg: { useMutation: () => ({ mutateAsync: m.mutation }) },
    getBySlug: { useQuery: () => ({ data: m.all.find(org => org.slug === m.subdomain) }) },
    myAdminOrgs: { useQuery: () => ({ data: m.admin, isLoading: false }) },
    myOrgs: { useQuery: () => ({ data: m.members }) },
    getActiveOrg: { useQuery: () => ({ data: m.preference, isLoading: false }) },
    link: { list: { useQuery: () => ({ data: [] }) } },
  },
} }));
vi.mock("../client/src/components/ui/dropdown-menu", () => {
  const Wrapper = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
  return { DropdownMenu: Wrapper, DropdownMenuContent: Wrapper, DropdownMenuLabel: Wrapper, DropdownMenuSeparator: Wrapper, DropdownMenuTrigger: Wrapper,
    DropdownMenuItem: ({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled: boolean }) => <button disabled={disabled} onClick={onClick}>{children}</button> };
});
vi.mock("../client/src/components/ui/avatar", () => ({ Avatar: ({ children }: { children: React.ReactNode }) => <span>{children}</span>, AvatarFallback: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));
import { OrgSwitcher } from "../client/src/components/OrgSwitcher";
import { useOrgScope } from "../client/src/hooks/useOrgScope";
beforeEach(() => {
  vi.clearAllMocks(); m.user = { id: 1, role: "site_owner" }; m.subdomain = null; m.preference = { orgId: 7 }; m.admin = []; m.members = [];
  m.mutation.mockImplementation(async ({ orgId }: { orgId: number }) => { m.preference = { orgId }; return { ok: true }; });
  m.invalidate.mockResolvedValue(undefined);
  localStorage.clear();
});
afterEach(cleanup);
describe("rendered actual org switch UI and scope", () => {
  it.each(["site_owner", "site_admin"])("%s switch persists exact school before same-host full navigation, with no logout or member identity change", async role => {
    m.user = { id: 1, role }; render(<OrgSwitcher />);
    fireEvent.click(screen.getByText("School B"));
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith("/lms"));
    expect(m.mutation).toHaveBeenCalledWith({ orgId: 8 }); expect(m.preference.orgId).toBe(8);
    expect(m.mutation.mock.invocationCallOrder[0]).toBeLessThan(m.navigate.mock.invocationCallOrder[0]);
    expect(m.logout).not.toHaveBeenCalled(); expect(m.user).toEqual({ id: 1, role });
    cleanup();
    const next = renderHook(() => useOrgScope());
    await waitFor(() => expect(next.result.current.orgId).toBe(8));
    expect(next.result.current.adminOrgs.map(org => org.id)).toEqual([7, 8]);
  });
  it("a fresh support hook on another platform school follows its exact host, not the old preference", async () => {
    m.subdomain = "school-b";
    const { result } = renderHook(() => useOrgScope());
    await waitFor(() => expect(result.current.orgId).toBe(8));
    expect(m.preference.orgId).toBe(7); expect(m.mutation).not.toHaveBeenCalled();
  });
  it("members retain their school and have neither switcher nor switch mutation authority", async () => {
    m.user = { id: 20, role: "member" }; m.members = [m.all[0]];
    render(<OrgSwitcher />); expect(screen.queryByText("School B")).toBeNull();
    const { result } = renderHook(() => useOrgScope());
    await waitFor(() => expect(result.current.orgId).toBe(7));
    await expect(result.current.setSelectedOrgId(8)).rejects.toThrow("Choose an organization you administer");
    expect(m.mutation).not.toHaveBeenCalled(); expect(m.navigate).not.toHaveBeenCalled();
  });
  it.each(["org_admin", "org_super_admin"])("%s is offered only its authorized active admin schools and cannot mutate a foreign school", async role => {
    m.user = { id: 20, role }; m.admin = [m.all[0]]; m.members = [m.all[0]];
    render(<OrgSwitcher />); expect(screen.queryByText("School B")).toBeNull();
    const { result } = renderHook(() => useOrgScope());
    await expect(result.current.setSelectedOrgId(8)).rejects.toThrow("Choose an organization you administer");
    expect(m.mutation).not.toHaveBeenCalled();
    await act(async () => { await result.current.setSelectedOrgId(7); });
    expect(m.mutation).toHaveBeenCalledWith({ orgId: 7 });
  });
  it("inactive schools are not switch targets even for support", async () => {
    render(<OrgSwitcher />); expect(screen.queryByText("Inactive")).toBeNull();
    const { result } = renderHook(() => useOrgScope());
    await expect(result.current.setSelectedOrgId(9)).rejects.toThrow("Choose an organization you administer");
    expect(m.mutation).not.toHaveBeenCalled();
  });
  it("denied persisted switch never navigates or changes selection", async () => {
    m.mutation.mockRejectedValue(new Error("Exact-school access denied")); render(<OrgSwitcher />);
    fireEvent.click(screen.getByText("School B"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("Unable to complete"));
    expect(m.navigate).not.toHaveBeenCalled(); expect(m.preference.orgId).toBe(7);
  });
  it("concurrent switches are locked until the first authorized scope completes", async () => {
    let resolve!: (value: { ok: boolean }) => void;
    m.mutation.mockImplementation(() => new Promise(r => { resolve = r; }));
    const { result } = renderHook(() => useOrgScope());
    let first!: Promise<void>;
    act(() => { first = result.current.setSelectedOrgId(8); });
    await expect(result.current.setSelectedOrgId(7)).rejects.toThrow("already in progress");
    await act(async () => { resolve({ ok: true }); await first; });
    expect(m.mutation).toHaveBeenCalledTimes(1);
  });
});
