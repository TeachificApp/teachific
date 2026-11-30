// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// Synthetic fixtures only. The actual hook, page components, buttons, inputs,
// menus, dialog portal, close button and escape/outside dismissal remain real.
const m = vi.hoisted(() => ({
  scope: { orgId: 11, ready: true, orgs: [{ id: 11, slug: "synthetic-school", name: "Synthetic School" }] } as any,
  source: null as any,
  draft: null as any,
  duplicate: vi.fn(),
  callback: vi.fn(),
  navigate: vi.fn(),
  query: vi.fn(),
  refetch: vi.fn(),
  invalidateMain: vi.fn(),
  invalidateAdmin: vi.fn(),
  invalidateEditor: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  adminCreate: vi.fn(),
  adminUpdate: vi.fn(),
  adminDelete: vi.fn(),
  editorQuery: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}));
vi.mock("@/hooks/useOrgScope", () => ({ useOrgScope: () => m.scope }));
vi.mock("wouter", () => ({
  useLocation: () => ["/lms/webinars", m.navigate],
  Link: ({ href, children, ...props }: any) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("sonner", () => ({ toast: { success: m.success, error: m.error } }));
vi.mock("@/components/PublishDomainSelect", () => ({ PublishDomainSelect: () => <div data-testid="publish-domain-child" /> }));
vi.mock("@/components/AfterPurchaseWorkflowEditor", () => ({ AfterPurchaseWorkflowEditor: () => <div data-testid="workflow-child" /> }));
vi.mock("@/components/HidePricingOptionsToggle", () => ({ HidePricingOptionsToggle: () => <div data-testid="pricing-child" /> }));
vi.mock("@/components/admin/SdmsCmeConfigPanel", () => ({
  SdmsCmeConfigPanel: () => <div data-testid="cme-child" />,
  resolveWebinarActivityType: () => "synthetic-webinar",
}));
vi.mock("@/lib/trpc", async () => {
  const { useRef, useState } = await import("react");
  function useDuplicateMutation(options: any) {
    const latest = useRef(options);
    latest.current = options;
    const [isPending, setPending] = useState(false);
    return {
      isPending,
      mutate: (input: unknown) => {
        setPending(true);
        // Match tRPC/React Query's asynchronous lifecycle, not the hook's guard.
        // Repeated mutate calls are intentionally NOT suppressed by this mock.
        void Promise.resolve().then(() => m.duplicate(input)).then(
          async data => { await latest.current.onSuccess?.(data, input, undefined); },
          async error => { await latest.current.onError?.(error, input, undefined); },
        ).finally(() => { latest.current.onSettled?.(); setPending(false); });
      },
    };
  }
  const mutation = (mutate: any) => ({ useMutation: () => ({ mutate, isPending: false }) });
  const emptyQuery = { useQuery: () => ({ data: undefined, isLoading: false }) };
  return { trpc: {
    useUtils: () => ({
      lms: { webinars: { list: { invalidate: m.invalidateMain } } },
      webinarAdmin: { list: { invalidate: m.invalidateAdmin }, getById: { invalidate: m.invalidateEditor } },
    }),
    lms: { webinars: {
      list: { useQuery: (input: any, options: any) => {
        m.query("main", input, options);
        return { data: [m.source], isLoading: false, refetch: m.refetch };
      } },
      create: mutation(m.create), update: mutation(m.update), delete: mutation(m.delete),
    } },
    webinarAdmin: {
      duplicate: { useMutation: useDuplicateMutation },
      list: { useQuery: (input: any) => {
        m.query("alternate", input);
        return { data: { webinars: [m.source], total: 1 }, isLoading: false };
      } },
      create: mutation(m.adminCreate), update: mutation(m.adminUpdate), delete: mutation(m.adminDelete),
      getById: { useQuery: (input: any) => {
        m.editorQuery(input);
        return { data: input.id === m.draft.id ? m.draft : m.source, isLoading: false };
      } },
      getStats: emptyQuery, getRegistrations: emptyQuery,
      getAfterPurchaseWorkflow: emptyQuery, getHidePricingOptions: emptyQuery,
      updateAfterPurchaseWorkflow: mutation(vi.fn()), updateHidePricingOptions: mutation(vi.fn()),
    },
  } };
});
import { readCourse360DuplicateSource, useCourse360WebinarDuplication } from "../client/src/components/admin/Course360WebinarDuplicateDialog";
import WebinarsPage from "../client/src/pages/admin/WebinarsPage";
import { WebinarsAdmin } from "../client/src/pages/admin/WebinarsAdmin";

function HookHarness({ source = m.source }: { source?: unknown } = {}) {
  const duplication = useCourse360WebinarDuplication(m.callback);
  return <>
    <button onClick={() => duplication.requestDuplicate(source)}>Request source copy</button>
    <button onClick={() => duplication.requestDuplicate({ id: 909, title: "Another synthetic webinar" })}>Request another copy</button>
    <output aria-label="duplication pending">{String(duplication.isPending)}</output>
    {duplication.dialog}
  </>;
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const copyDialog = () => screen.getByRole("dialog", { name: "Duplicate Webinar" });
const titleInput = () => within(copyDialog()).getByRole("textbox", { name: "New webinar title" }) as HTMLInputElement;
const submitCopy = () => within(copyDialog()).getByRole("button", { name: "Duplicate as Draft" }) as HTMLButtonElement;
async function openHook() {
  await userEvent.click(screen.getByRole("button", { name: "Request source copy" }));
  return copyDialog();
}
type Mode = "mobile" | "desktop";
function mainBranch(container: HTMLElement, mode: Mode) {
  const branch = mode === "mobile"
    ? container.querySelector("div.sm\\:hidden")
    : container.querySelector("div.hidden.sm\\:block");
  expect(branch).not.toBeNull();
  return branch as HTMLElement;
}
async function openMainMenu(container: HTMLElement, mode: Mode) {
  const trigger = within(mainBranch(container, mode)).getByRole("button");
  await userEvent.click(trigger);
  return screen.findByRole("menu");
}
async function requestMainCopy(container: HTMLElement, mode: Mode) {
  await openMainMenu(container, mode);
  await userEvent.click(screen.getByRole("menuitem", { name: "Duplicate" }));
  return copyDialog();
}

beforeEach(() => {
  vi.clearAllMocks();
  m.scope = { orgId: 11, ready: true, orgs: [{ id: 11, slug: "synthetic-school", name: "Synthetic School" }] };
  m.source = {
    id: 73, orgId: 999, title: "  Synthetic original webinar  ", slug: "synthetic-original",
    type: "live", isPublished: false, status: "draft", accessType: "free", scheduledAt: null,
    durationMinutes: 60, thumbnailUrl: null, meetingUrl: "https://invalid.example.test/never-copy",
    stripePriceId: "price_synthetic_never_copy", registrations: [{ id: 123 }],
  };
  m.draft = {
    id: 244, slug: "synthetic-new-draft", title: "Synthetic new draft", isPublished: false,
    status: "draft", type: "live", accessType: "free", scheduledAt: null, durationMinutes: 60,
  };
  m.duplicate.mockResolvedValue(m.draft);
  m.invalidateMain.mockResolvedValue(undefined);
  m.invalidateAdmin.mockResolvedValue(undefined);
  m.invalidateEditor.mockResolvedValue(undefined);
  vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Network forbidden in duplication UI tests"); }));
  vi.stubGlobal("XMLHttpRequest", vi.fn(() => { throw new Error("Network forbidden in duplication UI tests"); }));
  vi.stubGlobal("WebSocket", vi.fn(() => { throw new Error("Network forbidden in duplication UI tests"); }));
  vi.stubGlobal("confirm", vi.fn(() => true));
  if (!globalThis.PointerEvent) vi.stubGlobal("PointerEvent", MouseEvent);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("actual duplication hook and confirmation dialog", () => {
  it.each<{ label: string; source: unknown }>([
    { label: "string ID", source: { id: "73", title: "Synthetic malformed row" } },
    { label: "zero ID", source: { id: 0, title: "Synthetic malformed row" } },
    { label: "negative ID", source: { id: -73, title: "Synthetic malformed row" } },
    { label: "fractional ID", source: { id: 73.5, title: "Synthetic malformed row" } },
    { label: "unsafe ID", source: { id: Number.MAX_SAFE_INTEGER + 1, title: "Synthetic malformed row" } },
    { label: "nonstring title", source: { id: 73, title: { text: "Synthetic malformed row" } } },
    { label: "null row", source: null },
  ])("rejects a malformed unknown source with $label without opening a dialog or mutating", async ({ source }) => {
    expect(readCourse360DuplicateSource(source)).toBeNull();
    render(<HookHarness source={source} />);
    await userEvent.click(screen.getByRole("button", { name: "Request source copy" }));
    expect(m.error).toHaveBeenCalledWith("Cannot duplicate this webinar: a valid webinar ID and title are required.");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByLabelText("duplication pending").textContent).toBe("false");
    expect(m.duplicate).not.toHaveBeenCalled();
    expect(m.callback).not.toHaveBeenCalled();
    expect(m.invalidateMain).not.toHaveBeenCalled();
    expect(m.invalidateAdmin).not.toHaveBeenCalled();
    expect(m.success).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("narrows a valid unknown row to id/title without reading or retaining foreign org and live binding fields", async () => {
    const foreignOrg = vi.fn(() => 999);
    const liveBinding = vi.fn(() => "https://invalid.example.test/foreign-meeting");
    const stripeBinding = vi.fn(() => "price_synthetic_foreign_binding");
    const source: unknown = {
      id: 73,
      title: "  Synthetic narrowed webinar  ",
      get orgId() { return foreignOrg(); },
      get meetingUrl() { return liveBinding(); },
      get stripePriceId() { return stripeBinding(); },
      registrations: [{ id: 123 }],
    };
    expect(readCourse360DuplicateSource(source)).toEqual({ id: 73, title: "  Synthetic narrowed webinar  " });
    render(<HookHarness source={source} />); await openHook();
    expect(titleInput().value).toBe("Synthetic narrowed webinar (copy)");
    expect(within(copyDialog()).queryByRole("alert")).toBeNull();
    await userEvent.click(submitCopy());
    await waitFor(() => expect(m.callback).toHaveBeenCalledWith(m.draft, 11));
    expect(m.duplicate.mock.calls).toEqual([[{ webinarId: 73, title: "Synthetic narrowed webinar (copy)" }]]);
    expect(foreignOrg).not.toHaveBeenCalled();
    expect(liveBinding).not.toHaveBeenCalled();
    expect(stripeBinding).not.toHaveBeenCalled();
    expect(m.error).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("prefills a trimmed copy title, explains safe reset boundaries, and cancels without a request", async () => {
    render(<HookHarness />);
    await openHook();
    expect(titleInput().value).toBe("Synthetic original webinar (copy)");
    expect(titleInput().maxLength).toBe(255);
    const description = copyDialog().textContent!;
    expect(description).toContain("unpublished draft");
    expect(description).toContain("No attendees, registrations, payments, sessions or CME approvals are copied");
    expect(description).toContain("Live meeting details and Stripe links are cleared");
    await userEvent.click(within(copyDialog()).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(m.duplicate).not.toHaveBeenCalled();
    expect(m.callback).not.toHaveBeenCalled();
  });

  it("limits long default titles to 255 characters and refuses blank or over-limit replacement titles", async () => {
    m.source.title = `  ${"x".repeat(300)}  `;
    render(<HookHarness />); await openHook();
    expect(titleInput().value).toBe(`${"x".repeat(248)} (copy)`);
    expect(titleInput().value.length).toBe(255);
    fireEvent.change(titleInput(), { target: { value: " \t  " } });
    expect(submitCopy().disabled).toBe(true);
    fireEvent.click(submitCopy());
    fireEvent.change(titleInput(), { target: { value: "y".repeat(256) } });
    expect(submitCopy().disabled).toBe(true);
    fireEvent.click(submitCopy());
    expect(m.duplicate).not.toHaveBeenCalled();
    fireEvent.change(titleInput(), { target: { value: "y".repeat(255) } });
    expect(submitCopy().disabled).toBe(false);
    await userEvent.click(submitCopy());
    await waitFor(() => expect(m.duplicate).toHaveBeenCalledWith({ webinarId: 73, title: "y".repeat(255) }));
  });

  it("trims the submitted title and sends only the exact strict webinarId/title RPC payload", async () => {
    render(<HookHarness />); await openHook();
    fireEvent.change(titleInput(), { target: { value: "  Renamed synthetic draft  " } });
    await userEvent.click(submitCopy());
    await waitFor(() => expect(m.callback).toHaveBeenCalledWith(m.draft, 11));
    expect(m.duplicate).toHaveBeenCalledTimes(1);
    expect(m.duplicate.mock.calls[0]).toEqual([{ webinarId: 73, title: "Renamed synthetic draft" }]);
    expect(Object.keys(m.duplicate.mock.calls[0][0]).sort()).toEqual(["title", "webinarId"]);
    expect(m.invalidateMain).toHaveBeenCalledTimes(1);
    expect(m.invalidateMain.mock.calls[0]).toEqual([]);
    expect(m.invalidateAdmin).toHaveBeenCalledTimes(1);
    expect(m.invalidateAdmin.mock.calls[0]).toEqual([]);
    expect(m.success).toHaveBeenCalledWith("Webinar duplicated as a draft");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("blocks same-tick double clicks before pending render and retains all pending dismissal locks", async () => {
    const request = deferred<any>(); m.duplicate.mockReturnValue(request.promise);
    render(<HookHarness />); await openHook();
    const submit = submitCopy();
    act(() => { fireEvent.click(submit); fireEvent.click(submit); });
    await waitFor(() => expect(m.duplicate).toHaveBeenCalledTimes(1));
    expect(screen.getByLabelText("duplication pending").textContent).toBe("true");
    expect(titleInput().disabled).toBe(true);
    expect((within(copyDialog()).getByRole("button", { name: "Duplicating…" }) as HTMLButtonElement).disabled).toBe(true);
    const cancel = within(copyDialog()).getByRole("button", { name: "Cancel" }) as HTMLButtonElement;
    expect(cancel.disabled).toBe(true);
    fireEvent.click(cancel);
    await userEvent.click(within(copyDialog()).getByRole("button", { name: "Close" }));
    await userEvent.keyboard("{Escape}");
    const overlay = document.querySelector('[data-slot="dialog-overlay"]')!;
    fireEvent.pointerDown(overlay, { button: 0 });
    fireEvent.click(screen.getByRole("button", { name: "Request another copy", hidden: true }));
    expect(copyDialog()).toBeTruthy();
    expect(titleInput().value).toBe("Synthetic original webinar (copy)");
    expect(m.duplicate).toHaveBeenCalledTimes(1);
    await act(async () => request.resolve(m.draft));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("does not dismiss through Cancel in the same tick that starts a pending mutation", async () => {
    const request = deferred<any>(); m.duplicate.mockReturnValue(request.promise);
    render(<HookHarness />); await openHook();
    const submit = submitCopy();
    const cancel = within(copyDialog()).getByRole("button", { name: "Cancel" });
    act(() => { fireEvent.click(submit); fireEvent.click(cancel); });
    await waitFor(() => expect(m.duplicate).toHaveBeenCalledTimes(1));
    const retainedDialog = screen.queryByRole("dialog", { name: "Duplicate Webinar" });
    // Resolve before asserting so even a failing regression leaves no dangling work.
    await act(async () => request.resolve(m.draft));
    expect(retainedDialog).not.toBeNull();
    await waitFor(() => expect(m.callback).toHaveBeenCalledWith(m.draft, 11));
  });

  it("keeps a failed dialog and edited title for retry, then unlocks and succeeds", async () => {
    m.duplicate.mockRejectedValueOnce(new Error("Synthetic authorization denial; retry selection"));
    render(<HookHarness />); await openHook();
    fireEvent.change(titleInput(), { target: { value: "Retained edited title" } });
    await userEvent.click(submitCopy());
    await waitFor(() => expect(m.error).toHaveBeenCalledWith("Synthetic authorization denial; retry selection"));
    await waitFor(() => expect(submitCopy().disabled).toBe(false));
    expect(titleInput().value).toBe("Retained edited title");
    expect(m.callback).not.toHaveBeenCalled();
    expect(m.invalidateMain).not.toHaveBeenCalled();
    expect(m.invalidateAdmin).not.toHaveBeenCalled();
    await userEvent.click(submitCopy());
    await waitFor(() => expect(m.callback).toHaveBeenCalledTimes(1));
    expect(m.duplicate.mock.calls).toEqual([
      [{ webinarId: 73, title: "Retained edited title" }],
      [{ webinarId: 73, title: "Retained edited title" }],
    ]);
  });

  it("disables stale-school confirmation and permits explicit cancel/reselection without copying orgId", async () => {
    const view = render(<HookHarness />); await openHook();
    m.scope = { ...m.scope, orgId: 42 };
    view.rerender(<HookHarness />);
    expect(within(copyDialog()).getByRole("alert").textContent).toContain("selected school changed");
    expect(submitCopy().disabled).toBe(true);
    fireEvent.click(submitCopy());
    expect(m.duplicate).not.toHaveBeenCalled();
    await userEvent.click(within(copyDialog()).getByRole("button", { name: "Cancel" }));
    await openHook();
    expect(within(copyDialog()).queryByRole("alert")).toBeNull();
    await userEvent.click(submitCopy());
    await waitFor(() => expect(m.callback).toHaveBeenCalledWith(m.draft, 42));
    expect(m.duplicate.mock.calls[0]).toEqual([{ webinarId: 73, title: "Synthetic original webinar (copy)" }]);
  });

  it("does not submit while active school scope is unresolved", async () => {
    m.scope = { ...m.scope, orgId: undefined, ready: false };
    render(<HookHarness />); await openHook();
    expect(submitCopy().disabled).toBe(true);
    fireEvent.click(submitCopy());
    expect(m.duplicate).not.toHaveBeenCalled();
    await userEvent.click(within(copyDialog()).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("actual main list desktop and mobile action menus", () => {
  it.each<Mode>(["mobile", "desktop"])("%s Duplicate menu opens the actual shared confirmation without an immediate mutation", async mode => {
    const view = render(<WebinarsPage />);
    await requestMainCopy(view.container, mode);
    expect(titleInput().value).toBe("Synthetic original webinar (copy)");
    expect(m.query).toHaveBeenCalledWith("main", { orgId: 11 }, { enabled: true });
    expect(m.duplicate).not.toHaveBeenCalled();
    await userEvent.click(within(copyDialog()).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each<Mode>(["mobile", "desktop"])("%s retains working original edit, publish, registration-page and delete controls", async mode => {
    const view = render(<WebinarsPage />);
    await openMainMenu(view.container, mode);
    expect(screen.getByRole("menuitem", { name: "Edit" }).getAttribute("href")).toBe("/lms/webinars/73/edit");
    expect(screen.getByRole("menuitem", { name: /View.*Page/ }).getAttribute("href")).toContain("synthetic-original");
    expect(screen.getByRole("menuitem", { name: "Duplicate" })).toBeTruthy();
    if (mode === "desktop") expect(screen.getByRole("menuitem", { name: "Reports" }).getAttribute("href")).toBe("/lms/webinars/73/reports");
    await userEvent.click(screen.getByRole("menuitem", { name: "Publish" }));
    expect(m.update.mock.calls).toEqual([[{ id: 73, isPublished: true }]]);
    m.source = { ...m.source, isPublished: true };
    view.rerender(<WebinarsPage />);
    await openMainMenu(view.container, mode);
    await userEvent.click(screen.getByRole("menuitem", { name: "Unpublish" }));
    expect(m.update).toHaveBeenLastCalledWith({ id: 73, isPublished: false });
    await openMainMenu(view.container, mode);
    await userEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    const dialog = screen.getByRole("dialog", { name: "Delete Webinar?" });
    expect(m.delete).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(m.delete.mock.calls).toEqual([[{ id: 73 }]]);
    expect(m.duplicate).not.toHaveBeenCalled();
  });

  it("invalidates both list caches and navigates to the returned new draft editor with the captured school hint", async () => {
    const view = render(<WebinarsPage />);
    await requestMainCopy(view.container, "desktop");
    fireEvent.change(titleInput(), { target: { value: "  Synthetic requested copy  " } });
    await userEvent.click(submitCopy());
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith("/lms/webinars/244/edit?orgId=11"));
    expect(m.duplicate.mock.calls).toEqual([[{ webinarId: 73, title: "Synthetic requested copy" }]]);
    expect(m.invalidateMain).toHaveBeenCalledTimes(1);
    expect(m.invalidateAdmin).toHaveBeenCalledTimes(1);
    expect(m.update).not.toHaveBeenCalled();
    expect(m.delete).not.toHaveBeenCalled();
    expect(m.create).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("surfaces errors without navigating and allows retry from the retained actual dialog", async () => {
    m.duplicate.mockRejectedValueOnce(new Error("Synthetic duplicate rejected"));
    const view = render(<WebinarsPage />); await requestMainCopy(view.container, "mobile");
    await userEvent.click(submitCopy());
    await waitFor(() => expect(m.error).toHaveBeenCalledWith("Synthetic duplicate rejected"));
    await waitFor(() => expect(submitCopy().disabled).toBe(false));
    expect(m.navigate).not.toHaveBeenCalled();
    await userEvent.click(submitCopy());
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith("/lms/webinars/244/edit?orgId=11"));
    expect(m.duplicate).toHaveBeenCalledTimes(2);
  });

  it("shares one in-flight lock across desktop/mobile source controls and keeps the actual page dialog open", async () => {
    const request = deferred<any>(); m.duplicate.mockReturnValue(request.promise);
    const view = render(<WebinarsPage />); await requestMainCopy(view.container, "desktop");
    const submit = submitCopy();
    act(() => { fireEvent.click(submit); fireEvent.click(submit); });
    await waitFor(() => expect(m.duplicate).toHaveBeenCalledTimes(1));
    await userEvent.click(within(copyDialog()).getByRole("button", { name: "Close" }));
    await userEvent.keyboard("{Escape}");
    expect(copyDialog()).toBeTruthy();
    expect(m.navigate).not.toHaveBeenCalled();
    await act(async () => request.resolve(m.draft));
    await waitFor(() => expect(m.navigate).toHaveBeenCalledTimes(1));
    expect(m.duplicate).toHaveBeenCalledTimes(1);
  });

  it("cancels stale confirmation in the actual main list before submission after a school switch", async () => {
    const view = render(<WebinarsPage />); await requestMainCopy(view.container, "mobile");
    m.scope = { ...m.scope, orgId: 42 };
    view.rerender(<WebinarsPage />);
    expect(within(copyDialog()).getByRole("alert").textContent).toContain("selected school changed");
    expect(submitCopy().disabled).toBe(true);
    fireEvent.click(submitCopy());
    expect(m.duplicate).not.toHaveBeenCalled();
    await userEvent.click(within(copyDialog()).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(m.navigate).not.toHaveBeenCalled();
  });

  it("does not navigate into a stale school when scope changes during an in-flight duplicate", async () => {
    const request = deferred<any>(); m.duplicate.mockReturnValue(request.promise);
    const view = render(<WebinarsPage />); await requestMainCopy(view.container, "desktop");
    await userEvent.click(submitCopy());
    await waitFor(() => expect(m.duplicate).toHaveBeenCalledTimes(1));
    m.scope = { ...m.scope, orgId: 42 };
    view.rerender(<WebinarsPage />);
    expect(within(copyDialog()).getByRole("alert").textContent).toContain("selected school changed");
    await act(async () => request.resolve(m.draft));
    await waitFor(() => expect(m.invalidateMain).toHaveBeenCalledTimes(1));
    expect(m.navigate).not.toHaveBeenCalled();
  });
});

describe("actual alternate webinar admin list and retained controls", () => {
  it.each<Mode>(["mobile", "desktop"])("%s Duplicate opens the shared dialog without accidentally editing the source row", async mode => {
    const view = render(<WebinarsAdmin />);
    const button = mode === "mobile"
      ? within(view.container.querySelector("div.sm\\:hidden") as HTMLElement).getByRole("button", { name: "Duplicate" })
      : screen.getByRole("button", { name: `Duplicate ${m.source.title.trim()}` });
    await userEvent.click(button);
    expect(copyDialog()).toBeTruthy();
    expect(titleInput().value).toBe("Synthetic original webinar (copy)");
    expect(m.editorQuery).not.toHaveBeenCalled();
    expect(m.duplicate).not.toHaveBeenCalled();
    expect(m.query).toHaveBeenCalledWith("alternate", { page: 1, pageSize: 20, search: undefined, status: undefined, brand: undefined });
    await userEvent.click(within(copyDialog()).getByRole("button", { name: "Cancel" }));
  });

  it("opens the returned new draft in the actual retained editor after duplication, never edits/deletes/publishes the source", async () => {
    render(<WebinarsAdmin />);
    await userEvent.click(screen.getByRole("button", { name: `Duplicate ${m.source.title.trim()}` }));
    await userEvent.click(submitCopy());
    await waitFor(() => expect(m.editorQuery).toHaveBeenCalledWith({ id: 244 }));
    expect(screen.getByRole("heading", { name: "Synthetic new draft" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Settings" })).toBeTruthy();
    expect(screen.getByTestId("cme-child")).toBeTruthy();
    expect(m.duplicate.mock.calls).toEqual([[{ webinarId: 73, title: "Synthetic original webinar (copy)" }]]);
    expect(m.invalidateMain).toHaveBeenCalledTimes(1);
    expect(m.invalidateAdmin).toHaveBeenCalledTimes(1);
    expect(m.adminUpdate).not.toHaveBeenCalled();
    expect(m.adminDelete).not.toHaveBeenCalled();
    expect(m.adminCreate).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("disables both alternate list Duplicate controls during a shared pending request", async () => {
    const request = deferred<any>(); m.duplicate.mockReturnValue(request.promise);
    const view = render(<WebinarsAdmin />);
    await userEvent.click(screen.getByRole("button", { name: `Duplicate ${m.source.title.trim()}` }));
    await userEvent.click(submitCopy());
    await waitFor(() => expect(m.duplicate).toHaveBeenCalledTimes(1));
    const mobile = view.container.querySelector("div.sm\\:hidden button") as HTMLButtonElement;
    const desktop = view.container.querySelector('button[title="Duplicate Webinar"]') as HTMLButtonElement;
    expect(mobile.disabled).toBe(true);
    expect(desktop.disabled).toBe(true);
    fireEvent.click(mobile); fireEvent.click(desktop);
    expect(m.editorQuery).not.toHaveBeenCalled();
    expect(m.duplicate).toHaveBeenCalledTimes(1);
    await act(async () => request.resolve(m.draft));
    await waitFor(() => expect(m.editorQuery).toHaveBeenCalledWith({ id: 244 }));
  });

  it("retains the original row edit and confirmed delete actions alongside Duplicate", async () => {
    const view = render(<WebinarsAdmin />);
    const row = within(view.container).getAllByRole("row")[1];
    let buttons = within(row).getAllByRole("button");
    expect(buttons).toHaveLength(3);
    expect(buttons[1].getAttribute("title")).toBe("Duplicate Webinar");
    await userEvent.click(buttons[0]);
    expect(m.editorQuery).toHaveBeenCalledWith({ id: 73 });
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Back" }));
    buttons = within(within(view.container).getAllByRole("row")[1]).getAllByRole("button");
    await userEvent.click(buttons[2]);
    expect(confirm).toHaveBeenCalledWith("Delete this webinar?");
    expect(m.adminDelete.mock.calls).toEqual([[{ id: 73 }]]);
    expect(m.duplicate).not.toHaveBeenCalled();
  });
});
