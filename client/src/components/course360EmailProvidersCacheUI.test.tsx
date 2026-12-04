import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const m = vi.hoisted(() => ({ requests: [] as { orgId: number; resolve: (data: any) => void; reject: (error: Error) => void }[] }));
vi.mock("@/lib/trpc", async () => {
  const { useQuery } = await import("@tanstack/react-query");
  return { trpc: { emailCampaign: { sending: { get: {
    useQuery: ({ orgId }: { orgId: number }, options: any) => useQuery({ queryKey: ["emailCampaign.sending.get", orgId], queryFn: () => new Promise((resolve, reject) => m.requests.push({ orgId, resolve, reject })), ...options }),
  } } } } };
});
import { Course360EmailSendingSetupGate } from "@/components/Course360EmailSendingSetupGate";
let client: QueryClient;
let actorId: number, orgId: number, scope: string, allowed: boolean;
function gate() { return <QueryClientProvider client={client}><Course360EmailSendingSetupGate actorId={actorId} orgId={orgId} scope={scope} allowed={allowed} loading={false} /></QueryClientProvider>; }
function missing(actor = actorId, org = orgId) { return { actorId: actor, orgId: org, isConfigured: false }; }
beforeEach(() => {
  m.requests = []; actorId = 77; orgId = 6; scope = "77:6:0"; allowed = true;
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  window.history.replaceState({}, "", "/marketing/email");
});
afterEach(() => { cleanup(); client.clear(); });

describe("setup popup uses fresh exact actor-school cache authority", () => {
  it("does not open on cached missing settings until mount refetch confirms missing", async () => {
    client.setQueryData(["emailCampaign.sending.get", 6], missing()); render(gate());
    expect(screen.queryByRole("dialog")).toBeNull(); expect(m.requests).toHaveLength(1);
    await act(async () => m.requests[0].resolve(missing()));
    await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());
  });
  it("does not show cached missing settings when the fresh response is configured", async () => {
    client.setQueryData(["emailCampaign.sending.get", 6], missing()); render(gate());
    expect(screen.queryByRole("dialog")).toBeNull(); await act(async () => m.requests[0].resolve({ ...missing(), isConfigured: true }));
    await waitFor(() => expect(client.isFetching()).toBe(0)); expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("does not show a missing popup while refetching or on a refetch error", async () => {
    render(gate()); await act(async () => m.requests[0].resolve(missing())); await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());
    act(() => { void client.invalidateQueries({ queryKey: ["emailCampaign.sending.get", 6] }); });
    await waitFor(() => expect(m.requests).toHaveLength(2)); await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await act(async () => m.requests[1].reject(new Error("Provider lookup unavailable")));
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy()); expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retry email setup check" })); await waitFor(() => expect(m.requests).toHaveLength(3));
  });
  it("ignores a delayed old-school response after switching and only admits the new school", async () => {
    const ui = render(gate()); orgId = 9; scope = "77:9:1"; ui.rerender(gate());
    await waitFor(() => expect(m.requests).toHaveLength(2));
    await act(async () => m.requests[0].resolve(missing(77, 6))); expect(screen.queryByRole("dialog")).toBeNull();
    await act(async () => m.requests[1].resolve(missing(77, 9))); await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());
  });
  it("actor changes reject cached/midflight old actor data even for the same school", async () => {
    const ui = render(gate()); actorId = 88; scope = "88:6:1"; ui.rerender(gate());
    await act(async () => m.requests[0].resolve(missing(77, 6))); await waitFor(() => expect(client.isFetching()).toBe(0)); expect(screen.queryByRole("dialog")).toBeNull();
    act(() => { void client.invalidateQueries({ queryKey: ["emailCampaign.sending.get", 6] }); }); await waitFor(() => expect(m.requests).toHaveLength(2));
    await act(async () => m.requests[1].resolve(missing(88, 6))); await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());
  });
  it("dismissal resets on a new verified access scope and still requires a fresh check", async () => {
    const ui = render(gate()); await act(async () => m.requests[0].resolve(missing())); await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Keep drafting" })); scope = "77:6:2"; ui.rerender(gate());
    expect(screen.queryByRole("dialog")).toBeNull(); await waitFor(() => expect(m.requests).toHaveLength(2));
    await act(async () => m.requests[1].resolve(missing())); await waitFor(() => expect(screen.getByRole("dialog")).toBeTruthy());
  });
  it("never fetches sending settings when marketing access is denied", () => {
    allowed = false; client.setQueryData(["emailCampaign.sending.get", 6], missing()); render(gate()); expect(m.requests).toEqual([]); expect(screen.queryByRole("dialog")).toBeNull();
  });
});
