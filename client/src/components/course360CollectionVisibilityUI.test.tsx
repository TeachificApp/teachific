import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

const fixture = vi.hoisted(() => ({
  user: { id: 11 } as { id: number } | null,
  activeOrg: 7,
  responses: {} as Record<string, any>,
  params: {} as { orgSlug?: string; id?: string },
  search: "",
  hostSlug: null as string | null,
  query: vi.fn(),
  scopeRefetch: vi.fn(),
  copy: vi.fn(),
}));
vi.mock("@/lib/trpc", () => {
  const query = (name: string) => ({ useQuery: (...args: any[]) => {
    fixture.query(name, ...args);
    if (name === "active") return { data: { orgId: fixture.activeOrg } };
    if (name === "scope") return { data: { actorId: fixture.user?.id, orgId: fixture.activeOrg }, isFetching: false, isError: false, refetch: fixture.scopeRefetch, ...fixture.responses.scope };
    return { isLoading: false, isError: false, ...fixture.responses[name] };
  } });
  return { trpc: {
    orgs: { getActiveOrg: query("active"), myContext: query("orgContext") },
    lms: { publicSchool: { themeBySlug: query("theme") } },
    lmsAdmin: { collectionScope: query("scope") },
    lmsPublic: { listCollections: query("collections"), listCourses: query("courses"), getCollection: query("collection") },
  } };
});
vi.mock("wouter", () => ({ useParams: () => fixture.params, useSearch: () => fixture.search }));
vi.mock("@/hooks/useSubdomain", () => ({ getSubdomain: () => fixture.hostSlug }));
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: fixture.user }) }));
// Approved helper is isolated from all DNS/host environments, not replaced by a new URL scheme.
vi.mock("@/lib/orgUrl", () => ({ getOrgBaseUrlFromOrg: (org: any) => org.domainVerificationStatus === "verified" ? `https://${org.customDomain}` : `https://${org.slug}.course360.app` }));

import { Course360CollectionVisibilityControl, Course360CollectionVisibilityBadge, Course360CollectionDirectLinks, collectionDirectoryVisibility } from "./Course360CollectionVisibilityControl";
import { publicCollectionHref, publicCollectionImage, usePublicCollectionScope } from "./Course360PublicCollectionShell";
import EducationPage, { Course360CollectionsDirectory } from "../pages/lms/Course360EducationLibraryPage";
import DetailPage from "../pages/lms/Course360CollectionPage";
import { useCourse360CollectionScope, useCollectionDraftFence } from "../hooks/useCourse360CollectionScope";

const scope = { input: { actorId: 11, orgId: 7 }, key: "11:7:1", ready: true, isCurrent: vi.fn(() => true) };
const root = path.resolve(import.meta.dirname, "../../..");
const collection = { id: 31, title: "Listed collection", orgId: 7, isPublished: true, directoryVisibility: "listed", courseCount: 1 };
const hidden = { ...collection, id: 32, title: "Hidden collection", directoryVisibility: "hidden" };
const course = { id: 99, title: "Public course", slug: "public-course", type: "course", isFree: true, _source: "lms_course" };

beforeEach(() => {
  fixture.user = { id: 11 }; fixture.activeOrg = 7; fixture.params = {}; fixture.search = ""; fixture.hostSlug = null;
  fixture.query.mockClear(); fixture.scopeRefetch.mockReset(); fixture.copy.mockReset(); scope.isCurrent.mockReturnValue(true);
  fixture.scopeRefetch.mockImplementation(async () => ({ data: { actorId: fixture.user?.id, orgId: fixture.activeOrg } }));
  fixture.responses = {
    orgContext: { data: { org: { id: 7, slug: "fixture-school", customDomain: "school.example", domainVerificationStatus: "verified" } } },
    theme: { data: { orgName: "Fixture School", primaryColor: "#0f766e", studentAccentColor: "#22d3ee", adminLogoUrl: "/logo.png" } },
    collections: { data: [collection, hidden, { ...collection, id: 33, title: "Draft collection", isPublished: false }] },
    courses: { data: { courses: [course, { ...course, id: 100, title: "Public download", slug: "safe-download", type: "download", _source: "digital_product" }], total: 25 } },
    collection: { data: { ...hidden, courses: [course] } },
  };
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: fixture.copy.mockResolvedValue(undefined) } });
  window.history.replaceState(null, "", "/education-library");
});
afterEach(() => { cleanup(); document.head.querySelectorAll('meta[name="robots"]').forEach(meta => meta.remove()); });

describe("independent collection visibility controls", () => {
  it("defaults legacy/new values to listed without changing publishing", () => {
    expect(collectionDirectoryVisibility(undefined)).toBe("listed");
    expect(collectionDirectoryVisibility("hidden")).toBe("hidden");
    render(<Course360CollectionVisibilityBadge value={undefined} />);
    expect(screen.getByText("Listed")).toBeTruthy();
  });
  it("keeps Listed/Hidden editable for a draft and changes only the directory field", () => {
    function Draft() { const [value, setValue] = useState<"listed" | "hidden">("listed"); return <><p>Draft</p><Course360CollectionVisibilityControl value={value} onChange={setValue} /><output>{value}</output></>; }
    render(<Draft />);
    fireEvent.click(screen.getByRole("radio", { name: /Hidden/ }));
    expect((screen.getByRole("radio", { name: /Hidden/ }) as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText("Draft")).toBeTruthy();
    expect(screen.getByText(/Course access and enrollment do not change/)).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: /Listed/ }));
    expect((screen.getByRole("radio", { name: /Listed/ }) as HTMLInputElement).checked).toBe(true);
  });
  it("uses approved exact-school custom-domain direct links and copies only while current", async () => {
    render(<Course360CollectionDirectLinks collection={hidden} scope={scope} />);
    expect(screen.getByRole("link", { name: "Open direct link" }).getAttribute("href")).toBe("https://school.example/collections/32");
    fireEvent.click(screen.getByRole("button", { name: "Copy direct link" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Direct link copied"));
    expect(fixture.copy).toHaveBeenCalledWith("https://school.example/collections/32");
    scope.isCurrent.mockReturnValue(false);
    fireEvent.click(screen.getByRole("button", { name: "Copy direct link" }));
    expect(fixture.copy).toHaveBeenCalledTimes(1);
  });
  it("never offers a draft or foreign school direct link", () => {
    const { rerender } = render(<Course360CollectionDirectLinks collection={{ ...collection, isPublished: false }} scope={scope} />);
    expect(screen.queryByRole("link")).toBeNull();
    fixture.responses.orgContext.data.org.id = 8;
    rerender(<Course360CollectionDirectLinks collection={collection} scope={scope} />);
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("public pages, school navigation, and hidden direct links", () => {
  it("renders the existing public catalog alongside listed-only collections, even with bad mocked rows", () => {
    fixture.params = { orgSlug: "fixture-school" };
    render(<EducationPage />);
    expect(screen.getByRole("heading", { name: "Education Library", level: 1 })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Listed collection" }).getAttribute("href")).toBe("/collections/31?orgSlug=fixture-school");
    expect(screen.queryByText("Hidden collection")).toBeNull(); expect(screen.queryByText("Draft collection")).toBeNull();
    expect(screen.getByRole("link", { name: "Public course" }).getAttribute("href")).toBe("/courses/public-course?orgSlug=fixture-school");
    expect(screen.getByRole("link", { name: "Public download" }).getAttribute("href")).toBe("/shop/safe-download?orgSlug=fixture-school");
    expect(fixture.query).toHaveBeenCalledWith("courses", { orgSlug: "fixture-school", page: 1, pageSize: 12 }, { retry: false });
    expect(fixture.query).toHaveBeenCalledWith("collections", { orgSlug: "fixture-school" }, { retry: false });
    expect(screen.getAllByText("Fixture School")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Designed by SoundMedia, Inc." }).getAttribute("href")).toBe("https://www.soundmedianow.com");
    fireEvent.change(screen.getByRole("combobox", { name: "Content type" }), { target: { value: "download" } });
    expect(fixture.query).toHaveBeenCalledWith("courses", { orgSlug: "fixture-school", page: 1, pageSize: 12, type: "download" }, { retry: false });
  });
  it("preserves root query hints and native same-origin links but ignores forged host hints", () => {
    fixture.search = "?orgSlug=fixture-school";
    const first = renderHook(() => usePublicCollectionScope());
    expect(first.result.current.input).toEqual({ orgSlug: "fixture-school" });
    expect(first.result.current.href("/collections/31")).toBe("/collections/31?orgSlug=fixture-school");
    first.unmount();
    fixture.hostSlug = "actual-school"; fixture.search = "?orgSlug=foreign-school"; fixture.params.orgSlug = "foreign-school";
    const second = renderHook(() => usePublicCollectionScope());
    expect(second.result.current.orgSlug).toBe("actual-school");
    expect(second.result.current.href("/collections/31")).toBe("/collections/31");
  });
  it("uses native public course slugs on a school host without transferring identity or org hints", () => {
    fixture.hostSlug = "actual-school";
    fixture.search = "?orgSlug=foreign-school";
    render(<EducationPage />);
    expect(screen.getByRole("link", { name: "Public course" }).getAttribute("href")).toBe("/courses/public-course");
    expect(screen.getByRole("link", { name: "Listed collection" }).getAttribute("href")).toBe("/collections/31");
    expect(fixture.query).toHaveBeenCalledWith("collections", { orgSlug: "actual-school" }, { retry: false });
  });
  it("has explicit empty/loading/error states for each public section", () => {
    fixture.responses.collections = { data: [] }; fixture.responses.courses = { data: { courses: [], total: 0 } };
    const view = render(<EducationPage />);
    expect(screen.getByText(/No collections are listed yet/)).toBeTruthy(); expect(screen.getByText(/No public courses are available/)).toBeTruthy();
    fixture.responses.collections = { isLoading: true }; fixture.responses.courses = { isLoading: true };
    view.rerender(<EducationPage />);
    expect(screen.getByText("Loading collections…")).toBeTruthy(); expect(screen.getByText("Loading course catalog…")).toBeTruthy();
    fixture.responses.collections = { isError: true, data: [hidden] }; fixture.responses.courses = { isError: true, data: { courses: [course] } };
    view.rerender(<EducationPage />);
    expect(screen.getAllByRole("alert")).toHaveLength(2); expect(screen.queryByText("Public course")).toBeNull();
  });
  it("opens hidden published details, adds noindex, and restores previous robots metadata", () => {
    fixture.params = { id: "32", orgSlug: "fixture-school" };
    const meta = document.createElement("meta"); meta.name = "robots"; meta.content = "index, follow"; document.head.appendChild(meta);
    const view = render(<DetailPage />);
    expect(screen.getByRole("heading", { name: "Hidden collection" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to Education Library" }).getAttribute("href")).toBe("/education-library?orgSlug=fixture-school");
    expect(fixture.query).toHaveBeenCalledWith("collection", { id: 32, orgSlug: "fixture-school" }, { enabled: true, retry: false });
    expect(meta.content).toBe("noindex, nofollow");
    view.unmount(); expect(meta.content).toBe("index, follow");
  });
  it("removes a newly created noindex meta when a hidden page unmounts", () => {
    fixture.params = { id: "32" }; const view = render(<DetailPage />);
    expect(document.head.querySelector('meta[name="robots"]')).toBeTruthy();
    view.unmount(); expect(document.head.querySelector('meta[name="robots"]')).toBeNull();
  });
  it("does not leak draft, foreign, failed, or invalid-ID collection titles", () => {
    fixture.params = { id: "32" }; fixture.responses.collection = { data: { ...hidden, isPublished: false } };
    const view = render(<DetailPage />); expect(screen.queryByText("Hidden collection")).toBeNull(); expect(screen.getByRole("alert")).toBeTruthy();
    fixture.responses.collection = { isError: true, data: hidden }; view.rerender(<DetailPage />); expect(screen.queryByText("Hidden collection")).toBeNull();
    fixture.params = { id: "32x" }; view.rerender(<DetailPage />);
    expect(fixture.query).toHaveBeenLastCalledWith("collection", { id: 0 }, { enabled: false, retry: false });
  });
  it("handles collection loading and zero public courses without enrollment bypass", () => {
    fixture.params = { id: "32" }; fixture.responses.collection = { isLoading: true };
    const view = render(<DetailPage />); expect(screen.getByRole("status").textContent).toBe("Loading collection…");
    fixture.responses.collection = { data: { ...collection, courses: [] } }; view.rerender(<DetailPage />);
    expect(screen.getByText(/There are no public courses/)).toBeTruthy(); expect(screen.getByText(/Individual course enrollment and access requirements apply/)).toBeTruthy();
  });
  it("rejects unsafe URL inputs while preserving native same-origin course navigation", () => {
    expect(publicCollectionHref("//foreign.example/collections/31", "school")).toBe("/education-library");
    expect(publicCollectionHref("javascript:alert(1)", "school")).toBe("/education-library");
    expect(publicCollectionHref("/collections/31", "//evil")).toBe("/collections/31");
    expect(publicCollectionImage("javascript:alert(1)")).toBeUndefined();
    expect(publicCollectionImage("//foreign.example/image.png")).toBeUndefined();
    expect(publicCollectionImage("https://name:password@foreign.example/image.png")).toBeUndefined();
    expect(publicCollectionImage("/saved-cover.png")).toBe("/saved-cover.png");
  });
});

function scopeHarness(client: QueryClient) { return ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>; }

describe("fresh persisted actor/school scope and stale callback fences", () => {
  it("keeps an accepted same-school scope and captured callback valid throughout background refetch", async () => {
    const client = new QueryClient(); const hook = renderHook(() => useCourse360CollectionScope(), { wrapper: scopeHarness(client) });
    await waitFor(() => expect(hook.result.current.ready).toBe(true)); const captured = hook.result.current;
    fixture.responses.scope = { isFetching: true }; hook.rerender();
    expect(hook.result.current.ready).toBe(true); expect(hook.result.current.key).toBe(captured.key); expect(captured.isCurrent()).toBe(true);
    fixture.responses.scope = { isFetching: false }; hook.rerender();
    expect(hook.result.current.ready).toBe(true); expect(captured.isCurrent()).toBe(true);
    fixture.responses.scope = { isError: true }; hook.rerender();
    expect(hook.result.current.ready).toBe(false); expect(captured.isCurrent()).toBe(false);
    hook.unmount(); client.clear();
  });
  it("retains the mounted draft and its association follow-up when a focus check overlaps creation", async () => {
    const client = new QueryClient(); let finish: (() => void) | undefined; const associate = vi.fn();
    function Draft({ current }: { current: Parameters<typeof useCollectionDraftFence>[0] }) {
      const isCurrent = useCollectionDraftFence(current);
      return <><textarea aria-label="Refetch draft" defaultValue="Original" /><button onClick={() => { finish = () => { if (isCurrent()) associate([91, 92]); }; }}>Start synthetic create</button></>;
    }
    function Tab() { const current = useCourse360CollectionScope(); return current.ready ? <Draft key={current.key} current={current} /> : <p>Confirming</p>; }
    const view = render(<Tab />, { wrapper: scopeHarness(client) });
    await waitFor(() => expect(screen.getByLabelText("Refetch draft")).toBeTruthy());
    const draft = screen.getByLabelText("Refetch draft") as HTMLTextAreaElement;
    fireEvent.change(draft, { target: { value: "Preserved unsaved changes" } }); fireEvent.click(screen.getByText("Start synthetic create"));
    fixture.responses.scope = { isFetching: true }; view.rerender(<Tab />);
    expect(screen.getByLabelText("Refetch draft")).toBe(draft); expect(draft.value).toBe("Preserved unsaved changes");
    act(() => finish?.()); expect(associate).toHaveBeenCalledWith([91, 92]);
    fixture.responses.scope = { isFetching: false }; view.rerender(<Tab />);
    expect(screen.getByLabelText("Refetch draft")).toBe(draft); expect(draft.value).toBe("Preserved unsaved changes");
    view.unmount(); client.clear();
  });
  it("requires a fresh scope response and rejects an actor/org mismatch", async () => {
    const client = new QueryClient(); fixture.scopeRefetch.mockResolvedValueOnce({ data: { actorId: 999, orgId: 7 } });
    const hook = renderHook(() => useCourse360CollectionScope(), { wrapper: scopeHarness(client) });
    expect(hook.result.current.ready).toBe(false);
    await waitFor(() => expect(hook.result.current.error).toBe(true));
    expect(hook.result.current.ready).toBe(false); expect(hook.result.current.isCurrent()).toBe(false); hook.unmount(); client.clear();
  });
  it("fences captured callbacks across actor changes and unmount", async () => {
    const client = new QueryClient(); const hook = renderHook(() => useCourse360CollectionScope(), { wrapper: scopeHarness(client) });
    await waitFor(() => expect(hook.result.current.ready).toBe(true)); const old = hook.result.current;
    expect(old.input).toEqual({ actorId: 11, orgId: 7 }); expect(old.isCurrent()).toBe(true);
    fixture.user = { id: 22 }; hook.rerender();
    expect(old.isCurrent()).toBe(false); await waitFor(() => expect(hook.result.current.ready).toBe(true));
    const current = hook.result.current; expect(current.input.actorId).toBe(22); hook.unmount(); expect(current.isCurrent()).toBe(false); client.clear();
  });
  it("synchronously fences school switches and invalidates a switch away and back", async () => {
    const client = new QueryClient(); const hook = renderHook(() => useCourse360CollectionScope(), { wrapper: scopeHarness(client) });
    await waitFor(() => expect(hook.result.current.ready).toBe(true)); const old = hook.result.current;
    let finish!: (value: unknown) => void;
    const mutation = client.getMutationCache().build(client, { mutationKey: [["orgs", "setActiveOrg"]], mutationFn: () => new Promise(resolve => { finish = resolve; }) });
    let promise!: Promise<unknown>;
    act(() => { promise = mutation.execute({ orgId: 8 }); expect(old.isCurrent()).toBe(false); });
    await waitFor(() => expect(hook.result.current.switching).toBe(true));
    await act(async () => { finish({ ok: true }); await promise; });
    await waitFor(() => expect(hook.result.current.ready).toBe(true));
    expect(hook.result.current.key).not.toBe(old.key); expect(old.isCurrent()).toBe(false);
    hook.unmount(); client.clear();
  });
  it("does not let an old local draft file reader update a reopened dialog", () => {
    const hook = renderHook(() => useCollectionDraftFence(scope)); const oldDraft = hook.result.current;
    expect(oldDraft()).toBe(true); hook.unmount(); expect(oldDraft()).toBe(false);
    const reopened = renderHook(() => useCollectionDraftFence(scope)); expect(reopened.result.current()).toBe(true); expect(oldDraft()).toBe(false); reopened.unmount();
  });
});

describe("narrow integration preservation", () => {
  it.each(["client/src/pages/lms/CourseBuilderPage.tsx", "client/src/pages/admin/LMSAdmin.tsx"])("keeps all bytes outside the collection block in %s", relative => {
    const current = readFileSync(path.join(root, relative), "utf8");
    const base = execFileSync("git", ["show", `c6353088:${relative}`], { cwd: root, encoding: "utf8" });
    const start = "// ─── Collections Tab", end = "// ─── Course Users Tab";
    expect(current.slice(0, current.indexOf("import { Course360CollectionVisibilityControl,"))).toBe(base.slice(0, base.indexOf(start)));
    expect(current.slice(current.indexOf(end, current.indexOf(start)))).toBe(base.slice(base.indexOf(end, base.indexOf(start))));
    const block = current.slice(current.indexOf(start), current.indexOf(end, current.indexOf(start)));
    for (const retained of ["Collection Title *", "Label / Tag", "Accent Color", "Hero Banner Image", "handleImageFile", "Remove image", "handleCollectionDragEnd", "deleteCollection", "Save Collection"]) expect(block).toContain(retained);
    for (const added of ["directoryVisibility", "Published (available by direct link)", "Course360CollectionVisibilityControl", "scope.input", "scope.isCurrent()", "isDraftCurrent()", "key={`${scope.key}"]) expect(block).toContain(added);
    expect(block).not.toContain("campaignTier"); expect(block).not.toContain("useOrgPlan");
    if (relative.includes("admin/LMSAdmin")) {
      for (const legacy of ["CONTENT_TYPE_LABELS", "getCollectionItems", "setCollectionItems", "Multi-type content picker", "webinar", "workshop", "download", "bundle", "membership", "physical"]) expect(block).toContain(legacy);
    } else expect(block).toContain("selectedCourseIds");
  });
});
