// @vitest-environment jsdom
import React, { act } from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { render, cleanup, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const m = vi.hoisted(() => ({
  user: { id: 42 } as { id: number } | null,
  active: { orgId: 7 } as { orgId: number } | undefined,
  query: vi.fn(),
  capture: undefined as (() => boolean) | undefined,
}));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: m.user }) }));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    orgs: {
      getActiveOrg: {
        useQuery: (...args: unknown[]) => {
          m.query(...args);
          return { data: m.active };
        },
      },
    },
  },
}));
import { useCourse360CatalogScope } from "../client/src/hooks/useCourse360CatalogScope";
function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: Error) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}
function Probe({ expected = 7 }: { expected?: number }) {
  const scope = useCourse360CatalogScope(expected);
  m.capture = scope.isCurrent;
  return <output data-testid="scope">{JSON.stringify(scope)}</output>;
}
const value = () => JSON.parse(screen.getByTestId("scope").textContent!);
let clients: QueryClient[] = [];
function mount(expected = 7) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  clients.push(client);
  const tree = (id: number) => (
    <QueryClientProvider client={client}>
      <Probe expected={id} />
    </QueryClientProvider>
  );
  const ui = render(tree(expected));
  return { client, ui, rerender: (id: number) => ui.rerender(tree(id)) };
}
beforeEach(() => {
  m.user = { id: 42 };
  m.active = { orgId: 7 };
  m.query.mockClear();
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => {
  cleanup();
  clients.forEach(c => c.clear());
  clients = [];
});
describe("Actual catalog school scope hook with real QueryClient mutationCache", () => {
  it("invalidates a captured isCurrent closure synchronously on a switch event before React rerender", () => {
    const r = mount(),
      original = m.capture!;
    expect(original()).toBe(true);
    act(() => {
      r.client.getMutationCache().build(r.client, {
        mutationKey: [["orgs", "setActiveOrg"]],
        mutationFn: async () => ({ orgId: 8 }),
      });
      // Still inside the event batch: no await, preference change, or React flush.
      expect(m.capture).toBe(original);
      expect(original()).toBe(false);
    });
    expect(m.capture!()).toBe(true);
    expect(original()).toBe(false);
    r.ui.unmount();
    expect(m.capture!()).toBe(false);
  });
  it("reads the active preference and denies guest, missing preference and expected-school mismatch", () => {
    const r = mount();
    expect(value()).toMatchObject({
      orgId: 7,
      actorId: 42,
      ready: true,
      switching: false,
    });
    expect(m.query).toHaveBeenCalledWith(undefined, {
      enabled: true,
      staleTime: 0,
    });
    r.rerender(8);
    expect(value().ready).toBe(false);
    m.active = undefined;
    r.rerender(7);
    expect(value()).toMatchObject({ orgId: null, ready: false });
    m.user = null;
    r.rerender(7);
    expect(value().actorId).toBeNull();
    expect(value().ready).toBe(false);
    expect(m.query).toHaveBeenLastCalledWith(undefined, {
      enabled: false,
      staleTime: 0,
    });
  });
  it("invalidates its key while orgs.setActiveOrg is pending and on A→B→A, even before preference refetch", async () => {
    const r = mount(),
      first = value().key,
      d = deferred<unknown>();
    let mutation: any, running!: Promise<unknown>;
    await act(async () => {
      mutation = r.client.getMutationCache().build(r.client, {
        mutationKey: [["orgs", "setActiveOrg"]],
        mutationFn: () => d.promise,
      });
      running = mutation.execute({ orgId: 8 });
    });
    expect(value().ready).toBe(false);
    expect(value().switching).toBe(true);
    expect(value().key).not.toBe(first);
    await act(async () => {
      m.active = { orgId: 8 };
      d.resolve({ orgId: 8 });
      await running;
    });
    r.rerender(8);
    const second = value().key;
    expect(value()).toMatchObject({ orgId: 8, ready: true });
    const back = deferred<unknown>();
    let backRun!: Promise<unknown>;
    await act(async () => {
      const b = r.client.getMutationCache().build(r.client, {
        mutationKey: [["orgs", "setActiveOrg"]],
        mutationFn: () => back.promise,
      });
      backRun = b.execute({ orgId: 7 });
    });
    expect(value().ready).toBe(false);
    await act(async () => {
      m.active = { orgId: 7 };
      back.resolve({ orgId: 7 });
      await backRun;
    });
    r.rerender(7);
    expect(value().ready).toBe(true);
    expect(value().key).not.toBe(first);
    expect(value().key).not.toBe(second);
  });
  it("failed school switches still invalidate old reviews, unrelated named mutations do not", async () => {
    const r = mount(),
      initial = value().key;
    await act(async () => {
      const unrelated = r.client.getMutationCache().build(r.client, {
        mutationKey: [["other", "save"]],
        mutationFn: async () => true,
      });
      await unrelated.execute(undefined);
    });
    expect(value().key).toBe(initial);
    await act(async () => {
      const failed = r.client.getMutationCache().build(r.client, {
        mutationKey: [["orgs", "setActiveOrg"]],
        mutationFn: async () => {
          throw new Error("Denied");
        },
      });
      await failed.execute({ orgId: 8 }).catch(() => undefined);
    });
    expect(value()).toMatchObject({ orgId: 7, ready: true, switching: false });
    expect(value().key).not.toBe(initial);
  });
  it("ignores unrelated unkeyed mutations rather than throwing from the cache listener", async () => {
    const r = mount(),
      initial = value().key;
    await act(async () => {
      const unkeyed = r.client
        .getMutationCache()
        .build(r.client, { mutationFn: async () => true });
      await unkeyed.execute(undefined);
    });
    expect(value().key).toBe(initial);
    expect(value().ready).toBe(true);
  });
  it("unsubscribes after unmount so future switch events cannot revive the old scope", async () => {
    const r = mount();
    r.ui.unmount();
    await act(async () => {
      const mutation = r.client.getMutationCache().build(r.client, {
        mutationKey: [["orgs", "setActiveOrg"]],
        mutationFn: async () => ({ orgId: 8 }),
      });
      await mutation.execute({ orgId: 8 });
    });
    expect(screen.queryByTestId("scope")).toBeNull();
  });
});
