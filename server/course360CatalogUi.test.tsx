// @vitest-environment jsdom
/** DOM assertions only: jsdom does not certify physical browser layout, touch, or navigation. */
import React, { act } from "react";
import { TextEncoder as NodeTextEncoder } from "node:util";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  fireEvent,
  within,
} from "@testing-library/react";
const m = vi.hoisted(() => ({
  scope: {
    ready: true,
    orgId: 7,
    actorId: 42,
    switching: false,
    key: "42:7:0",
    isCurrent: undefined as (() => boolean) | undefined,
  },
  items: [] as any[],
  school: {
    orgId: 7,
    schoolName: "Example school",
    baseUrl: "https://school.example",
    accentColor: "#124455",
    canCreateStandalone: undefined as boolean | undefined,
  },
  scopeQuery: vi.fn(),
  listQuery: vi.fn(),
  module: vi.fn(),
  page: vi.fn(),
  validate: vi.fn(),
  create: vi.fn(),
  previewClick: vi.fn(),
  canonicalEndpoint: vi.fn(),
}));
vi.mock("@/hooks/useCourse360CatalogScope", () => ({
  useCourse360CatalogScope: () => m.scope,
}));
// Canonical names confirmed against the parent's completed isolated router.
vi.mock("@/lib/trpc", () => ({
  trpc: {
    catalogComparison: {
      scope: {
        useQuery: (...args: unknown[]) => {
          m.scopeQuery(...args);
          return { data: m.school, error: null };
        },
      },
      listCatalogLandingItems: {
        useQuery: (...args: unknown[]) => {
          m.listQuery(...args);
          return {
            data: m.items,
            error: null,
            isLoading: false,
            refetch: vi.fn(),
          };
        },
      },
      validateReview: { useMutation: () => ({ mutateAsync: m.validate }) },
      generateCatalogComparisonFeatures: {
        useMutation: () => {
          m.canonicalEndpoint("generateCatalogComparisonFeatures");
          return { mutateAsync: m.module };
        },
      },
      generateCatalogLandingDraft: {
        useMutation: () => {
          m.canonicalEndpoint("generateCatalogLandingDraft");
          return { mutateAsync: m.page };
        },
      },
      createCatalogLandingPage: {
        useMutation: () => {
          m.canonicalEndpoint("createCatalogLandingPage");
          return { mutateAsync: m.create };
        },
      },
    },
  },
}));
vi.mock("@/components/BlockPreview", () => ({
  BlockPreview: ({ block, renderMode }: any) => (
    <div data-preview-id={block.id} data-render-mode={renderMode}>
      <a
        href="https://school.example/courses/course-2"
        onClick={m.previewClick}
      >
        Preview destination
      </a>
      <button type="button" onClick={m.previewClick}>
        Preview action
      </button>
      <form onSubmit={m.previewClick}>
        <button type="submit">Preview submit</button>
      </form>
    </div>
  ),
}));
import { CatalogComparisonModuleSettings } from "../client/src/components/CatalogComparisonModuleSettings";
import { CatalogLandingPageDialog } from "../client/src/components/CatalogLandingPageDialog";
import { Course360CatalogPageControls } from "../client/src/components/Course360CatalogPageControls";
import { CatalogNativePageSection } from "../client/src/components/CatalogNativePageSection";
import { createCatalogComparisonData } from "../shared/catalogComparisonModule";
import {
  buildCatalogLandingBlocks,
  type CatalogLandingDraft,
  type CatalogLandingItem,
} from "../shared/catalogLanding";
import { buildCatalogNativeLandingBlocks } from "../shared/catalogNativeLanding";

const fingerprint = "a".repeat(64);
function sources(): CatalogLandingItem[] {
  return (["course", "product", "download", "quiz", "cohort"] as const).map(
    (type, i) => ({
      orgId: 7,
      type,
      id: 2,
      title: [
        "Course Two",
        "Product Two",
        "Download Two",
        "Quiz Two",
        "Cohort Two",
      ][i],
      href: `https://school.example/${type === "product" ? "product" : type === "download" ? "downloads" : "courses"}/${type}-2`,
      imageUrl: "/media/resource.png",
      description: `Saved ${type} description`,
      priceLabel: "$29.00 USD",
      features: [{ label: "Access", value: "Lifetime" }],
    })
  );
}
function draft(items = m.items.slice(0, 2)): CatalogLandingDraft {
  return {
    title: "Generated catalog",
    seoTitle: "Generated SEO",
    seoDescription: "Generated description",
    seoKeywords: "catalog, resource",
    headline: "Generated headline",
    introduction: "Generated introduction",
    closingHeadline: "Generated closing",
    closingText: "Generated next steps",
    comparisonLayout: "cards",
    items: items.map(({ type, id }: any) => ({
      type,
      id,
      summary: "Generated summary",
      featureBullets: ["Clear goals", "Self paced", "Guided practice"],
    })),
  };
}
function moduleResponse(items = m.items.slice(0, 2)) {
  return {
    orgId: 7,
    data: createCatalogComparisonData(
      items,
      items.map(() => ["Clear goals", "Self paced", "Guided practice"])
    ),
    sources: items,
    sourceFingerprint: fingerprint,
  };
}
function oldData() {
  return {
    orgId: 7,
    presentation: "catalog",
    layout: "cards",
    headline: "Manual heading",
    subtext: "Manual introduction",
    visible: false,
    visibility: { desktop: false, mobile: true },
    manualHeading: { nested: "retain exact" },
    customFutureKey: { x: [1, 2] },
    accentColor: "#112233",
    columns: [
      {
        label: "Old first",
        description: "Old description",
        buttonLink: "/manual",
        featureBullets: ["Manual feature"],
      },
      { label: "Old second", description: "Old second description" },
    ],
    rows: [{ feature: "Manual row", values: ["x", "y"] }],
  };
}
function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (error: Error) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
}
async function click(element: HTMLElement) {
  await act(async () => {
    fireEvent.click(element);
  });
}
async function change(element: HTMLElement, value: string) {
  await act(async () => {
    fireEvent.change(element, { target: { value } });
  });
}
function button(name: string | RegExp) {
  return screen.getByRole("button", { name });
}
function disabled(element: HTMLElement) {
  return (element as HTMLButtonElement).disabled;
}
function confirmModule() {
  return screen.getByRole("checkbox", {
    name: /I confirm replacing only this block/,
  });
}
function reviewPage() {
  return screen.getByRole("checkbox", {
    name: /I have reviewed the generated comparison/,
  });
}
async function chooseModule(count = 2) {
  for (const item of m.items.slice(0, count))
    await click(
      screen.getByRole("checkbox", {
        name: `Select ${item.type[0].toUpperCase() + item.type.slice(1)}: ${item.title}`,
      })
    );
}
async function generateModule() {
  await chooseModule();
  await click(button("Generate features"));
  expect(
    screen.getByRole("region", { name: "Generated comparison draft" })
  ).toBeTruthy();
}
async function choosePage() {
  const browser = screen.getByRole("region", { name: "Catalog browser" });
  await click(within(browser).getByRole("checkbox", { name: /Course Two/ }));
  await click(screen.getByRole("tab", { name: "Products" }));
  await click(within(browser).getByRole("checkbox", { name: /Product Two/ }));
}
async function generatePage() {
  await choosePage();
  await click(button("Generate comparison draft"));
  expect(screen.getByLabelText("SEO title")).toBeTruthy();
}
beforeEach(() => {
  vi.stubGlobal("TextEncoder", NodeTextEncoder);
  vi.clearAllMocks();
  m.scope = {
    ready: true,
    orgId: 7,
    actorId: 42,
    switching: false,
    key: "42:7:0",
    isCurrent: undefined,
  };
  m.items = sources();
  m.school = {
    orgId: 7,
    schoolName: "Example school",
    baseUrl: "https://school.example",
    accentColor: "#124455",
    canCreateStandalone: undefined,
  };
  m.module.mockImplementation(async ({ input }: any) =>
    moduleResponse(
      input.items.map((ref: any) =>
        m.items.find(i => i.type === ref.type && i.id === ref.id)
      )
    )
  );
  m.page.mockImplementation(async ({ input }: any) => {
    const items = input.items.map((ref: any) =>
      m.items.find(i => i.type === ref.type && i.id === ref.id)
    );
    return {
      orgId: 7,
      draft: draft(items),
      sources: items,
      sourceFingerprint: fingerprint,
    };
  });
  m.validate.mockImplementation(async ({ items }: any) => ({
    orgId: 7,
    sources: items.map((ref: any) =>
      m.items.find(i => i.type === ref.type && i.id === ref.id)
    ),
    sourceFingerprint: fingerprint,
    accentColor: "#124455",
  }));
  m.create.mockResolvedValue({ orgId: 7, id: 80, pageIds: [81] });
  vi.spyOn(window, "confirm").mockReturnValue(true);
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Rendered module comparison settings (real inputs and buttons)", () => {
  it("declares minimum-height action and consent classes for real module controls", async () => {
    render(
      <CatalogComparisonModuleSettings
        data={oldData()}
        onChange={vi.fn()}
        blockId="current"
      />
    );
    expect(button("Generate features").className).toContain("min-h-11");
    expect(button("Generate features").className).toContain("bg-[#24abbc]");
    await generateModule();
    for (const name of ["Cancel", "Apply to this block"])
      expect(button(name).className).toContain("min-h-11");
    expect(confirmModule().closest("label")!.className).toContain("min-h-11");
  });
  it.each(["generation", "validation"])(
    "same-tick scope closure invalidation suppresses late module %s without rerender",
    async stage => {
      let current = true;
      m.scope.isCurrent = () => current;
      const pending = deferred<any>(),
        onChange = vi.fn();
      if (stage === "generation") m.module.mockReturnValueOnce(pending.promise);
      render(
        <CatalogComparisonModuleSettings
          data={oldData()}
          onChange={onChange}
          blockId="current"
        />
      );
      await chooseModule();
      await click(button("Generate features"));
      if (stage === "validation") {
        m.validate.mockReturnValueOnce(pending.promise);
        await click(confirmModule());
        await click(button("Apply to this block"));
      }
      await act(async () => {
        current = false;
        pending.resolve(
          stage === "generation"
            ? moduleResponse()
            : {
                orgId: 7,
                sources: m.items.slice(0, 2),
                sourceFingerprint: fingerprint,
                accentColor: "#124455",
              }
        );
      });
      expect(onChange).not.toHaveBeenCalled();
      if (stage === "generation")
        expect(
          screen.queryByRole("region", { name: "Generated comparison draft" })
        ).toBeNull();
    }
  );
  it("binds the canonical catalog generation and page creation RPC endpoints", () => {
    render(
      <CatalogComparisonModuleSettings
        data={oldData()}
        onChange={vi.fn()}
        blockId="current"
      />
    );
    render(<CatalogLandingPageDialog initialTitle="Title" onClose={vi.fn()} />);
    expect(
      new Set(m.canonicalEndpoint.mock.calls.map(([name]) => name))
    ).toEqual(
      new Set([
        "generateCatalogComparisonFeatures",
        "generateCatalogLandingDraft",
        "createCatalogLandingPage",
      ])
    );
  });
  it("chooses distinct typed ID 2 references, allows 2–4, denies fifth, reorders, and generation never calls parent", async () => {
    const onChange = vi.fn(),
      data = oldData(),
      snapshot = structuredClone(data);
    render(
      <CatalogComparisonModuleSettings
        data={data}
        onChange={onChange}
        blockId="current"
        courseId={90}
        expectedOrgId={7}
      />
    );
    expect(disabled(button("Generate features"))).toBe(true);
    await chooseModule(1);
    expect(disabled(button("Generate features"))).toBe(true);
    await chooseModule(1); // toggle the first off, then select four explicitly
    await chooseModule(4);
    expect(
      screen
        .getAllByRole("checkbox", { name: /^Select/ })
        .filter(e => (e as HTMLInputElement).checked)
    ).toHaveLength(4);
    expect(
      disabled(
        screen.getByRole("checkbox", { name: "Select Cohort: Cohort Two" })
      )
    ).toBe(true);
    await click(button("Move Product Two up"));
    await click(button("Generate features"));
    expect(m.module).toHaveBeenCalledWith({
      expectedOrgId: 7,
      input: {
        items: [
          { type: "product", id: 2 },
          { type: "course", id: 2 },
          { type: "download", id: 2 },
          { type: "quiz", id: 2 },
        ],
      },
    });
    expect(onChange).not.toHaveBeenCalled();
    expect(data).toEqual(snapshot);
    expect(m.scopeQuery).toHaveBeenCalledWith(
      { expectedOrgId: 7 },
      { staleTime: 0 }
    );
    expect(m.listQuery.mock.calls[0][0]).toMatchObject({ expectedOrgId: 7 });
  });
  it("requires checkbox then fresh source validation before applying only current block fields and spreading exact unrelated old keys", async () => {
    const onChange = vi.fn(),
      data = oldData(),
      validation = deferred<any>();
    m.validate.mockReturnValueOnce(validation.promise);
    render(
      <CatalogComparisonModuleSettings
        data={data}
        onChange={onChange}
        blockId="current"
        courseId={90}
        expectedOrgId={7}
      />
    );
    await generateModule();
    const apply = button("Apply to this block");
    expect(disabled(apply)).toBe(true);
    await click(apply);
    expect(m.validate).not.toHaveBeenCalled();
    await click(confirmModule());
    await click(apply);
    expect(m.validate).toHaveBeenCalledWith({
      expectedOrgId: 7,
      items: [
        { type: "course", id: 2 },
        { type: "product", id: 2 },
      ],
      sourceFingerprint: fingerprint,
      targetCourseId: 90,
    });
    expect(onChange).not.toHaveBeenCalled();
    await act(async () =>
      validation.resolve({
        orgId: 7,
        sources: m.items.slice(0, 2),
        sourceFingerprint: fingerprint,
        accentColor: "#124455",
      })
    );
    expect(onChange).toHaveBeenCalledOnce();
    const next = onChange.mock.calls[0][0];
    for (const key of [
      "headline",
      "subtext",
      "visible",
      "visibility",
      "manualHeading",
      "customFutureKey",
      "accentColor",
    ] as const)
      expect(next[key]).toEqual(data[key]);
    expect(next.selectedItems).toEqual([
      { type: "course", id: 2 },
      { type: "product", id: 2 },
    ]);
    expect(next.columns.map((c: any) => c.label)).toEqual([
      "Course Two",
      "Product Two",
    ]);
    expect(next.rows[0].values).toHaveLength(2);
    expect(m.create).not.toHaveBeenCalled();
    expect(data.columns[0].label).toBe("Old first");
  });
  it("Cancel drops only the generated review, retaining selection, parent content and manual heading", async () => {
    const onChange = vi.fn(),
      data = oldData();
    render(
      <CatalogComparisonModuleSettings
        data={data}
        onChange={onChange}
        blockId="current"
      />
    );
    await generateModule();
    await click(button("Cancel"));
    expect(
      screen.queryByRole("region", { name: "Generated comparison draft" })
    ).toBeNull();
    expect(
      document.querySelectorAll("[data-selected-catalog-item]")
    ).toHaveLength(2);
    expect(
      (screen.getByLabelText("Comparison heading") as HTMLInputElement).value
    ).toBe("Manual heading");
    expect(onChange).not.toHaveBeenCalled();
  });
  it("manual fields update parent separately and invalidate the reviewed generation without overwriting other old keys", async () => {
    const data = oldData(),
      onChange = vi.fn();
    render(
      <CatalogComparisonModuleSettings
        data={data}
        onChange={onChange}
        blockId="current"
      />
    );
    await generateModule();
    await change(
      screen.getByLabelText("Card 1 description"),
      "Manual edited description"
    );
    expect(onChange).toHaveBeenCalledWith({
      ...data,
      columns: [
        { ...data.columns[0], description: "Manual edited description" },
        data.columns[1],
      ],
    });
    expect(
      screen.queryByRole("region", { name: "Generated comparison draft" })
    ).toBeNull();
    expect(m.validate).not.toHaveBeenCalled();
  });
  it.each([
    "incomplete",
    "malformedFingerprint",
    "foreignOrg",
    "foreignOrigin",
    "missingSource",
    "reorderedSources",
    "mismatchedColumn",
    "mismatchedRows",
  ])(
    "denies %s generated module response without parent changes",
    async kind => {
      const response = moduleResponse();
      if (kind === "incomplete") delete (response.data as any).columns;
      if (kind === "malformedFingerprint") response.sourceFingerprint = "bad";
      if (kind === "foreignOrg")
        response.sources[0] = { ...response.sources[0], orgId: 8 };
      if (kind === "foreignOrigin")
        response.sources[0] = {
          ...response.sources[0],
          href: "https://foreign.example/courses/course-2",
        };
      if (kind === "missingSource")
        response.sources = response.sources.slice(0, 1);
      if (kind === "reorderedSources")
        response.sources = [...response.sources].reverse();
      if (kind === "mismatchedColumn")
        response.data.columns[0].itemRef = { type: "quiz", id: 2 };
      if (kind === "mismatchedRows") response.data.rows[0].values = ["one"];
      m.module.mockResolvedValueOnce(response);
      const onChange = vi.fn();
      render(
        <CatalogComparisonModuleSettings
          data={oldData()}
          onChange={onChange}
          blockId="current"
        />
      );
      await chooseModule();
      await click(button("Generate features"));
      expect(screen.getByRole("alert").textContent).toMatch(
        /Could not generate/
      );
      expect(onChange).not.toHaveBeenCalled();
      expect(
        screen.queryByRole("region", { name: "Generated comparison draft" })
      ).toBeNull();
    }
  );
  it.each([
    "foreignOrg",
    "foreignResponseOrg",
    "foreignOrigin",
    "missingSource",
    "reorderedSources",
    "changedFingerprint",
    "malformedFingerprint",
    "malformedSource",
    "foreignRef",
  ])("fresh validation denies %s before module Apply", async kind => {
    const onChange = vi.fn();
    render(
      <CatalogComparisonModuleSettings
        data={oldData()}
        onChange={onChange}
        blockId="current"
      />
    );
    await generateModule();
    const checked: any = {
      orgId: 7,
      sources: structuredClone(m.items.slice(0, 2)),
      sourceFingerprint: fingerprint,
      accentColor: "#124455",
    };
    if (kind === "foreignOrg") checked.sources[0].orgId = 8;
    if (kind === "foreignResponseOrg") checked.orgId = 8;
    if (kind === "foreignOrigin")
      checked.sources[0].href = "https://foreign.example/courses/course-2";
    if (kind === "missingSource") checked.sources.pop();
    if (kind === "reorderedSources") checked.sources.reverse();
    if (kind === "changedFingerprint")
      checked.sourceFingerprint = "b".repeat(64);
    if (kind === "malformedFingerprint") checked.sourceFingerprint = undefined;
    if (kind === "malformedSource") delete checked.sources[0].features;
    if (kind === "foreignRef") checked.sources[0].id = 999;
    m.validate.mockResolvedValueOnce(checked);
    await click(confirmModule());
    await click(button("Apply to this block"));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeTruthy();
  });
  it.each(["buttonLink", "imageUrl", "priceLabel"])(
    "denies a generated module %s not controlled by the reviewed source",
    async field => {
      const response = moduleResponse();
      (response.data.columns[0] as any)[field] =
        field === "priceLabel"
          ? "$999 invented"
          : field === "imageUrl"
            ? "https://ai.example/invented-image.png"
            : "https://ai.example/invented-offer";
      m.module.mockResolvedValueOnce(response);
      const onChange = vi.fn();
      render(
        <CatalogComparisonModuleSettings
          data={oldData()}
          onChange={onChange}
          blockId="current"
        />
      );
      await chooseModule();
      await click(button("Generate features"));
      if (
        screen.queryByRole("region", { name: "Generated comparison draft" })
      ) {
        await click(confirmModule());
        await click(button("Apply to this block"));
      }
      expect(onChange).not.toHaveBeenCalled();
      expect(screen.getByRole("alert")).toBeTruthy();
    }
  );
  it.each([
    "cancel",
    "unmount",
    "blockEdit",
    "editThenRevert",
    "selectionThenRevert",
  ])("ignores a late generation after %s", async kind => {
    const pending = deferred<any>();
    m.module.mockReturnValueOnce(pending.promise);
    const data = oldData(),
      onChange = vi.fn();
    const tree = (d: any) => (
      <CatalogComparisonModuleSettings
        data={d}
        onChange={onChange}
        blockId="current"
      />
    );
    const r = render(tree(data));
    await chooseModule();
    await click(button("Generate features"));
    if (kind === "cancel") await click(button("Cancel"));
    if (kind === "unmount") r.unmount();
    if (kind === "blockEdit" || kind === "editThenRevert") {
      r.rerender(tree({ ...data, headline: "External manual edit" }));
      if (kind === "editThenRevert") r.rerender(tree(data));
    }
    if (kind === "selectionThenRevert") {
      await click(
        screen.getByRole("checkbox", { name: "Select Course: Course Two" })
      );
      await click(
        screen.getByRole("checkbox", { name: "Select Course: Course Two" })
      );
    }
    await act(async () => pending.resolve(moduleResponse()));
    expect(onChange).not.toHaveBeenCalled();
    expect(
      screen.queryByRole("region", { name: "Generated comparison draft" })
    ).toBeNull();
    expect(m.validate).not.toHaveBeenCalled();
  });
  it("fresh validation that arrives after block edit-then-revert cannot apply stale copy", async () => {
    const onChange = vi.fn(),
      data = oldData(),
      pending = deferred<any>();
    const tree = (d: any) => (
      <CatalogComparisonModuleSettings
        data={d}
        onChange={onChange}
        blockId="current"
      />
    );
    const r = render(tree(data));
    await generateModule();
    m.validate.mockReturnValueOnce(pending.promise);
    await click(confirmModule());
    await click(button("Apply to this block"));
    r.rerender(tree({ ...data, headline: "External edit" }));
    r.rerender(tree(data));
    await act(async () =>
      pending.resolve({
        orgId: 7,
        sources: m.items.slice(0, 2),
        sourceFingerprint: fingerprint,
        accentColor: "#124455",
      })
    );
    expect(onChange).not.toHaveBeenCalled();
  });
  it("school A→B→A with a new hook key resets selection, cached labels and review while keeping parent content", async () => {
    const onChange = vi.fn(),
      data = oldData();
    const tree = () => (
      <CatalogComparisonModuleSettings
        data={data}
        onChange={onChange}
        blockId="current"
        expectedOrgId={m.scope.orgId}
      />
    );
    const r = render(tree());
    await generateModule();
    m.scope = { ...m.scope, orgId: 8, key: "42:8:1" };
    m.items = [];
    r.rerender(tree());
    expect(
      document.querySelectorAll("[data-selected-catalog-item]")
    ).toHaveLength(0);
    expect(screen.queryByText("Course Two")).toBeNull();
    m.scope = { ...m.scope, orgId: 7, key: "42:7:2" };
    r.rerender(tree());
    expect(
      document.querySelectorAll("[data-selected-catalog-item]")
    ).toHaveLength(0);
    expect(
      screen.queryByRole("region", { name: "Generated comparison draft" })
    ).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("Rendered catalog page generation and manual review dialog", () => {
  it("declares minimum-height page form/action and review-consent classes", async () => {
    render(
      <CatalogLandingPageDialog
        initialTitle="Existing title"
        onClose={vi.fn()}
      />
    );
    for (const name of [
      "Generate comparison draft",
      "Close",
      "Create Comparison Landing Page",
    ])
      expect(button(name).className).toContain("min-h-11");
    expect(screen.getByLabelText("Page title *").className).toContain(
      "min-h-11"
    );
    await generatePage();
    expect(reviewPage().closest("label")!.className).toContain("min-h-11");
    expect(screen.getByLabelText("SEO title").className).toContain("min-h-11");
  });
  it.each(["generation", "validation", "createReceipt"])(
    "same-tick scope closure invalidation suppresses late page %s without remount",
    async stage => {
      let current = true;
      m.scope.isCurrent = () => current;
      const pending = deferred<any>(),
        onApply = vi.fn(),
        onCreated = vi.fn();
      if (stage === "generation") m.page.mockReturnValueOnce(pending.promise);
      render(
        <CatalogLandingPageDialog
          initialTitle="Existing title"
          onClose={vi.fn()}
          onApply={stage === "createReceipt" ? undefined : onApply}
          onCreated={onCreated}
        />
      );
      await choosePage();
      await click(button("Generate comparison draft"));
      if (stage !== "generation") {
        if (stage === "validation")
          m.validate.mockReturnValueOnce(pending.promise);
        else m.create.mockReturnValueOnce(pending.promise);
        await click(reviewPage());
        await click(
          button(
            stage === "validation"
              ? "Apply Comparison Sections"
              : "Create Comparison Landing Page"
          )
        );
      }
      await act(async () => {
        current = false;
        pending.resolve(
          stage === "generation"
            ? {
                orgId: 7,
                draft: draft(),
                sources: m.items.slice(0, 2),
                sourceFingerprint: fingerprint,
              }
            : stage === "validation"
              ? {
                  orgId: 7,
                  sources: m.items.slice(0, 2),
                  sourceFingerprint: fingerprint,
                  accentColor: "#124455",
                }
              : { orgId: 7, id: 80, pageIds: [81] }
        );
      });
      expect(onApply).not.toHaveBeenCalled();
      expect(onCreated).not.toHaveBeenCalled();
      if (stage === "generation")
        expect(screen.queryByLabelText("SEO title")).toBeNull();
    }
  );
  it("denies standalone Create for canCreateStandalone=false while preserving generation/review and paid course append", async () => {
    m.school.canCreateStandalone = false;
    const r = render(
      <CatalogLandingPageDialog
        initialTitle="Existing title"
        onClose={vi.fn()}
      />
    );
    await generatePage();
    await click(reviewPage());
    expect(screen.getByText(/require Pro or Enterprise/)).toBeTruthy();
    expect(disabled(button("Create Comparison Landing Page"))).toBe(true);
    await click(button("Create Comparison Landing Page"));
    expect(m.create).not.toHaveBeenCalled();
    r.unmount();
    const onApply = vi.fn();
    render(
      <CatalogLandingPageDialog
        initialTitle="Existing title"
        onClose={vi.fn()}
        onApply={onApply}
      />
    );
    await generatePage();
    await click(reviewPage());
    expect(disabled(button("Apply Comparison Sections"))).toBe(false);
    await click(button("Apply Comparison Sections"));
    expect(onApply).toHaveBeenCalledOnce();
  });
  it("denies standalone Create above 60000 UTF-8 bytes without truncating reviewed multibyte copy", async () => {
    const items = m.items.slice(0, 2);
    items.forEach(i => {
      i.title = "資".repeat(200);
      i.description = "資".repeat(2900);
      i.features = [{ label: "Details", value: "資".repeat(1000) }];
    });
    const copy = draft(items);
    copy.introduction = "資".repeat(3900);
    copy.closingText = "資".repeat(1900);
    copy.items.forEach(i => {
      i.summary = "資".repeat(1900);
      i.featureBullets = ["資".repeat(490), "資".repeat(490), "資".repeat(490)];
    });
    const native = buildCatalogNativeLandingBlocks(copy, items, "size_fixture");
    expect(
      new NodeTextEncoder().encode(JSON.stringify(native)).byteLength
    ).toBeGreaterThan(60000);
    m.page.mockResolvedValueOnce({
      orgId: 7,
      draft: copy,
      sources: items,
      sourceFingerprint: fingerprint,
    });
    render(
      <CatalogLandingPageDialog
        initialTitle="Existing title"
        onClose={vi.fn()}
      />
    );
    const browser = screen.getByRole("region", { name: "Catalog browser" });
    await click(within(browser).getByRole("checkbox"));
    await click(screen.getByRole("tab", { name: "Products" }));
    await click(within(browser).getByRole("checkbox"));
    await click(button("Generate comparison draft"));
    expect(screen.getByRole("alert").textContent).toMatch(/too large/);
    await click(reviewPage());
    expect(disabled(button("Create Comparison Landing Page"))).toBe(true);
    expect(
      (screen.getByLabelText("Introduction") as HTMLTextAreaElement).value
    ).toBe(copy.introduction);
    expect(m.create).not.toHaveBeenCalled();
  });
  it("generates without saving, edits manual SEO, item summary and bullets, and makes preview inert", async () => {
    const onCreated = vi.fn();
    render(
      <CatalogLandingPageDialog
        initialTitle="Existing title"
        expectedOrgId={7}
        onClose={vi.fn()}
        onCreated={onCreated}
      />
    );
    await generatePage();
    expect(m.page).toHaveBeenCalledWith({
      expectedOrgId: 7,
      input: {
        title: "Existing title",
        details: "",
        audience: "",
        goal: "",
        items: [
          { type: "course", id: 2 },
          { type: "product", id: 2 },
        ],
      },
    });
    expect(m.create).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();
    const create = button("Create Comparison Landing Page");
    expect(disabled(create)).toBe(true);
    await click(reviewPage());
    await change(screen.getByLabelText("SEO title"), "Owner SEO");
    expect((reviewPage() as HTMLInputElement).checked).toBe(false);
    await change(screen.getByLabelText("Course Two summary"), "Owner summary");
    await change(
      screen.getByLabelText("Course Two feature bullets"),
      "Owner first\nOwner second\nOwner third"
    );
    const preview = screen.getByLabelText("Inert comparison preview");
    expect(preview.hasAttribute("inert")).toBe(true);
    expect(preview.className).toContain("pointer-events-none");
    expect(
      preview.querySelectorAll("[data-preview-id]").length
    ).toBeGreaterThan(0);
    await click(
      within(preview).getAllByRole("link", { name: "Preview destination" })[0]
    );
    await click(
      within(preview).getAllByRole("button", { name: "Preview action" })[0]
    );
    await act(async () => {
      fireEvent.submit(preview.querySelector("form")!);
      fireEvent.keyDown(preview, { key: "Enter" });
      fireEvent(
        preview,
        new MouseEvent("auxclick", { bubbles: true, cancelable: true })
      );
    });
    expect(m.previewClick).not.toHaveBeenCalled();
    await click(reviewPage());
    await click(create);
    expect(m.create).toHaveBeenCalledOnce();
    expect(m.create.mock.calls[0][0].draft).toMatchObject({
      seoTitle: "Owner SEO",
      items: [
        {
          type: "course",
          id: 2,
          summary: "Owner summary",
          featureBullets: ["Owner first", "Owner second", "Owner third"],
        },
        { type: "product", id: 2 },
      ],
    });
    expect(onCreated).toHaveBeenCalledWith(80, 81);
  });
  it("requires explicit review checkbox and keeps a stable request ID when Create returns an uncertain failure", async () => {
    m.create.mockRejectedValueOnce(new Error("Response lost"));
    const onCreated = vi.fn();
    render(
      <CatalogLandingPageDialog
        initialTitle="Existing title"
        onClose={vi.fn()}
        onCreated={onCreated}
      />
    );
    await generatePage();
    await click(button("Create Comparison Landing Page"));
    expect(m.create).not.toHaveBeenCalled();
    await click(reviewPage());
    await click(button("Create Comparison Landing Page"));
    expect(screen.getByRole("alert").textContent).toMatch(/same request ID/);
    expect(onCreated).not.toHaveBeenCalled();
    await click(button("Create Comparison Landing Page"));
    expect(m.create).toHaveBeenCalledTimes(2);
    expect(m.create.mock.calls[0][0].requestId).toMatch(/^[a-f0-9-]{36}$/);
    expect(m.create.mock.calls[1][0].requestId).toBe(
      m.create.mock.calls[0][0].requestId
    );
    expect(onCreated).toHaveBeenCalledOnce();
    expect(disabled(button("Draft Created"))).toBe(true);
  });
  it("onApply performs a fresh validated read and appends only reviewed blocks without create/save or changing existing parent SEO", async () => {
    const existing = [
        { id: "manual", type: "text", data: { html: "Existing text" } },
      ],
      seo = { title: "Parent SEO", description: "Retain" },
      snapshot = structuredClone({ existing, seo }),
      onApply = vi.fn();
    const pending = deferred<any>();
    m.validate.mockReturnValueOnce(pending.promise);
    render(
      <CatalogLandingPageDialog
        initialTitle="Existing title"
        expectedOrgId={7}
        targetCourseId={90}
        targetPageId={91}
        onClose={vi.fn()}
        onApply={onApply}
      />
    );
    await generatePage();
    await change(
      screen.getByLabelText("Course Two summary"),
      "Reviewed owner copy"
    );
    await click(reviewPage());
    await click(button("Apply Comparison Sections"));
    expect(m.validate).toHaveBeenCalledWith({
      expectedOrgId: 7,
      items: [
        { type: "course", id: 2 },
        { type: "product", id: 2 },
      ],
      sourceFingerprint: fingerprint,
      targetCourseId: 90,
      targetPageId: 91,
    });
    expect(onApply).not.toHaveBeenCalled();
    await act(async () =>
      pending.resolve({
        orgId: 7,
        sources: m.items.slice(0, 2),
        sourceFingerprint: fingerprint,
        accentColor: "#124455",
      })
    );
    expect(onApply).toHaveBeenCalledOnce();
    const added = onApply.mock.calls[0][0];
    expect(
      added.every((b: any) => b.id.startsWith("ai_") && b.id !== "manual")
    ).toBe(true);
    expect(
      added.find((b: any) => b.type === "comparison_table").data.columns[0]
        .description
    ).toBe("Reviewed owner copy");
    expect(m.create).not.toHaveBeenCalled();
    expect({ existing, seo }).toEqual(snapshot);
  });
  it.each([
    "incompleteCopy",
    "foreignOrg",
    "foreignOrigin",
    "reorderedSources",
    "malformedFingerprint",
  ])("rejects %s page generation and retains existing parent", async kind => {
    const response: any = {
      orgId: 7,
      draft: draft(),
      sources: structuredClone(m.items.slice(0, 2)),
      sourceFingerprint: fingerprint,
    };
    if (kind === "incompleteCopy") delete response.draft.seoTitle;
    if (kind === "foreignOrg") response.sources[0].orgId = 8;
    if (kind === "foreignOrigin")
      response.sources[0].href = "https://foreign.example/courses/course-2";
    if (kind === "reorderedSources") response.sources.reverse();
    if (kind === "malformedFingerprint") response.sourceFingerprint = "bad";
    m.page.mockResolvedValueOnce(response);
    const onApply = vi.fn();
    render(
      <CatalogLandingPageDialog
        initialTitle="Existing title"
        onClose={vi.fn()}
        onApply={onApply}
      />
    );
    await choosePage();
    await click(button("Generate comparison draft"));
    expect(screen.getByRole("alert").textContent).toMatch(/Generation failed/);
    expect(screen.queryByLabelText("SEO title")).toBeNull();
    expect(onApply).not.toHaveBeenCalled();
    expect(m.create).not.toHaveBeenCalled();
  });
  it.each([
    "foreignResponseOrg",
    "changedFingerprint",
    "missingSource",
    "reorderedSources",
    "malformedFingerprint",
    "malformedSource",
    "foreignRef",
  ])("denies %s at fresh page Apply", async kind => {
    const onApply = vi.fn();
    render(
      <CatalogLandingPageDialog
        initialTitle="Existing title"
        onClose={vi.fn()}
        onApply={onApply}
      />
    );
    await generatePage();
    const checked: any = {
      orgId: 7,
      sources: structuredClone(m.items.slice(0, 2)),
      sourceFingerprint: fingerprint,
      accentColor: "#124455",
    };
    if (kind === "foreignResponseOrg") checked.orgId = 8;
    if (kind === "changedFingerprint")
      checked.sourceFingerprint = "b".repeat(64);
    if (kind === "missingSource") checked.sources.pop();
    if (kind === "reorderedSources") checked.sources.reverse();
    if (kind === "malformedFingerprint") checked.sourceFingerprint = undefined;
    if (kind === "malformedSource") delete checked.sources[0].features;
    if (kind === "foreignRef") checked.sources[0].id = 999;
    m.validate.mockResolvedValueOnce(checked);
    await click(reviewPage());
    await click(button("Apply Comparison Sections"));
    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toBeTruthy();
  });
  it("Cancel requires discard confirmation, retains existing parent, and suppresses late generation after close", async () => {
    const pending = deferred<any>();
    m.page.mockReturnValueOnce(pending.promise);
    const onClose = vi.fn(),
      onApply = vi.fn();
    render(
      <CatalogLandingPageDialog
        initialTitle="Existing title"
        onClose={onClose}
        onApply={onApply}
      />
    );
    await choosePage();
    await click(button("Generate comparison draft"));
    vi.mocked(window.confirm).mockReturnValueOnce(false);
    await click(button("Close"));
    expect(onClose).not.toHaveBeenCalled();
    await click(button("Close"));
    expect(onClose).toHaveBeenCalledOnce();
    await act(async () =>
      pending.resolve({
        orgId: 7,
        draft: draft(),
        sources: m.items.slice(0, 2),
        sourceFingerprint: fingerprint,
      })
    );
    expect(screen.queryByLabelText("SEO title")).toBeNull();
    expect(onApply).not.toHaveBeenCalled();
    expect(m.create).not.toHaveBeenCalled();
  });
  it("does not replace a retained manually edited draft after failed regeneration", async () => {
    render(
      <CatalogLandingPageDialog
        initialTitle="Existing title"
        onClose={vi.fn()}
      />
    );
    await generatePage();
    await change(screen.getByLabelText("SEO title"), "Retained manual SEO");
    m.page.mockRejectedValueOnce(new Error("Provider fixture failure"));
    await click(button("Generate new comparison draft"));
    expect(screen.getByRole("alert").textContent).toMatch(
      /Provider fixture failure/
    );
    expect((screen.getByLabelText("SEO title") as HTMLInputElement).value).toBe(
      "Retained manual SEO"
    );
    expect(m.create).not.toHaveBeenCalled();
  });
  it("ignores generation that completes after the real dialog unmounts", async () => {
    const pending = deferred<any>();
    m.page.mockReturnValueOnce(pending.promise);
    const onApply = vi.fn(),
      onCreated = vi.fn();
    const r = render(
      <CatalogLandingPageDialog
        initialTitle="Existing title"
        onClose={vi.fn()}
        onApply={onApply}
        onCreated={onCreated}
      />
    );
    await choosePage();
    await click(button("Generate comparison draft"));
    r.unmount();
    await act(async () =>
      pending.resolve({
        orgId: 7,
        draft: draft(),
        sources: m.items.slice(0, 2),
        sourceFingerprint: fingerprint,
      })
    );
    expect(onApply).not.toHaveBeenCalled();
    expect(onCreated).not.toHaveBeenCalled();
    expect(m.create).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("SEO title")).toBeNull();
  });
  it("school A→B→A key resets selected items, source cache and reviewed page draft", async () => {
    const tree = () => (
      <CatalogLandingPageDialog
        initialTitle="Existing title"
        onClose={vi.fn()}
        expectedOrgId={m.scope.orgId}
      />
    );
    const r = render(tree());
    await generatePage();
    await click(reviewPage());
    m.scope = { ...m.scope, orgId: 8, key: "42:8:1" };
    m.items = [];
    r.rerender(tree());
    expect(
      document.querySelectorAll("[data-selected-catalog-item]")
    ).toHaveLength(0);
    expect(screen.queryByText("Course Two")).toBeNull();
    expect(screen.queryByLabelText("SEO title")).toBeNull();
    m.scope = { ...m.scope, orgId: 7, key: "42:7:2" };
    r.rerender(tree());
    expect(
      document.querySelectorAll("[data-selected-catalog-item]")
    ).toHaveLength(0);
    expect(screen.queryByLabelText("SEO title")).toBeNull();
    expect(m.create).not.toHaveBeenCalled();
  });
});

describe("Parent catalog page controls use latest unrelated values and explicit regeneration confirmation", () => {
  it("native functional updater rechecks scope synchronously and preserves parent when scope expires just before updater", async () => {
    let current = true;
    m.scope.isCurrent = () => current;
    let latest: any[] = [
      { id: "outside", type: "html", data: { html: "Retain" } },
    ];
    const original = latest,
      update = vi.fn((fn: any) => {
        current = false;
        latest = fn(latest);
      });
    render(
      <Course360CatalogPageControls
        native
        pageTitle="Parent title"
        expectedOrgId={7}
        blocks={latest}
        onUpdateBlocks={update}
      />
    );
    await click(button("Compare items"));
    await generatePage();
    await click(reviewPage());
    await click(button("Add Comparison Sections"));
    expect(update).toHaveBeenCalledOnce();
    expect(latest).toBe(original);
    expect(screen.getByRole("alert").textContent).toMatch(
      /organization|changed/i
    );
    expect(m.create).not.toHaveBeenCalled();
  });
  it.each(["preflight", "functionalLatest"])(
    "native append rejects oversized %s parent JSON using UTF-8 bytes and retains every current block",
    async path => {
      const small = {
          id: "outside",
          type: "html",
          visible: false,
          data: { html: "Keep" },
        },
        large = {
          id: "outside",
          type: "html",
          visible: false,
          data: { html: "資".repeat(18000) },
        };
      // Character length remains under the ceiling; actual UTF-8 combined output exceeds it.
      expect(JSON.stringify([large]).length).toBeLessThan(60000);
      let latest: any[] = [path === "preflight" ? large : small];
      const update = vi.fn((fn: any) => {
        latest = fn(latest);
      });
      render(
        <Course360CatalogPageControls
          native
          pageTitle="Parent title"
          expectedOrgId={7}
          blocks={latest}
          onUpdateBlocks={update}
        />
      );
      await click(button("Compare items"));
      await generatePage();
      await click(reviewPage());
      if (path === "functionalLatest") latest = [large];
      const captured = latest;
      await click(button("Add Comparison Sections"));
      expect(screen.getByRole("alert").textContent).toMatch(/storage capacity/);
      expect(latest).toBe(captured);
      expect(latest).toEqual([large]);
      expect(m.create).not.toHaveBeenCalled();
      expect(update).toHaveBeenCalledTimes(path === "preflight" ? 0 : 1);
    }
  );
  it("native regeneration storage preflight fails before destructive confirmation and keeps the selected group", async () => {
    const generated = buildCatalogNativeLandingBlocks(
        draft(),
        m.items.slice(0, 2),
        "old"
      ),
      outside = {
        id: "outside",
        type: "html",
        data: { html: "資".repeat(20000) },
      };
    let latest: any[] = [outside, ...generated];
    const original = latest,
      update = vi.fn((fn: any) => {
        latest = fn(latest);
      });
    render(
      <Course360CatalogPageControls
        native
        pageTitle="Parent title"
        expectedOrgId={7}
        blocks={latest}
        onUpdateBlocks={update}
      />
    );
    await click(button("Regenerate comparison"));
    await click(button("Regenerate comparison page"));
    await click(reviewPage());
    vi.mocked(window.confirm).mockClear();
    await click(button("Apply Regenerated Comparison"));
    expect(screen.getByRole("alert").textContent).toMatch(/storage capacity/);
    expect(window.confirm).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(latest).toBe(original);
  });
  it("non-native LONGTEXT course append is not constrained by native-page 60KB guard", async () => {
    let latest: any[] = [
      { id: "outside", type: "text", data: { html: "x".repeat(65000) } },
    ];
    const update = vi.fn((fn: any) => {
      latest = fn(latest);
    });
    render(
      <Course360CatalogPageControls
        pageTitle="Parent title"
        expectedOrgId={7}
        blocks={latest}
        onUpdateBlocks={update}
      />
    );
    await click(button("Compare items"));
    await generatePage();
    await click(reviewPage());
    await click(button("Add Comparison Sections"));
    expect(update).toHaveBeenCalledOnce();
    expect(latest[0].data.html).toHaveLength(65000);
    expect(latest.length).toBeGreaterThan(1);
    expect(m.create).not.toHaveBeenCalled();
  });
  it.each([false, true])(
    "native=%s: replaces only selected generated group after confirmation and retains latest outside blocks/SEO",
    async native => {
      const items = m.items.slice(0, 2);
      const generated = native
        ? buildCatalogNativeLandingBlocks(draft(), items, "old")
        : buildCatalogLandingBlocks(draft(), items, "old");
      const before = {
          id: "before",
          type: native ? "html" : "text",
          data: { html: "Old outside" },
        },
        after = {
          id: "after",
          type: native ? "html" : "text",
          data: { html: "After" },
        };
      let latest: any[] = [before, ...generated, after];
      const parentSeo = {
          title: "Owner SEO",
          description: "Owner description",
        },
        seo = structuredClone(parentSeo),
        update = vi.fn((fn: any) => {
          latest = fn(latest);
        });
      const tree = (blocks: any[]) => (
        <Course360CatalogPageControls
          native={native}
          pageTitle="Parent title"
          expectedOrgId={7}
          blocks={blocks}
          onUpdateBlocks={update}
        />
      );
      const r = render(tree(latest));
      await click(button("Regenerate comparison"));
      await click(button("Regenerate comparison page"));
      await click(reviewPage());
      latest = [
        { ...before, data: { html: "LATEST outside" } },
        ...generated,
        after,
        {
          id: "new_manual",
          type: native ? "html" : "text",
          data: { html: "Added during review" },
        },
      ];
      r.rerender(tree(latest));
      vi.mocked(window.confirm).mockReturnValueOnce(false);
      await click(button("Apply Regenerated Comparison"));
      expect(update).not.toHaveBeenCalled();
      expect(screen.getByRole("alert").textContent).toMatch(/cancelled/);
      await click(button("Apply Regenerated Comparison"));
      expect(update).toHaveBeenCalledOnce();
      expect(latest[0].data.html).toBe("LATEST outside");
      expect(latest.at(-1).id).toBe("new_manual");
      expect(latest.find(b => b.id === "after")).toBe(after);
      expect(latest.some(b => b.id.startsWith("old_"))).toBe(false);
      expect(
        latest.filter(b =>
          native
            ? b.type === "catalog_comparison"
            : b.type === "comparison_table"
        )
      ).toHaveLength(1);
      expect(parentSeo).toEqual(seo);
      expect(m.create).not.toHaveBeenCalled();
    }
  );
  it("a changed generated group fails stale without replacing latest blocks or asking destructive confirmation", async () => {
    const generated = buildCatalogLandingBlocks(
      draft(),
      m.items.slice(0, 2),
      "old"
    );
    let latest: any[] = generated;
    const update = vi.fn((fn: any) => {
      latest = fn(latest);
    });
    const tree = (blocks: any[]) => (
      <Course360CatalogPageControls
        pageTitle="Parent"
        expectedOrgId={7}
        blocks={blocks}
        onUpdateBlocks={update}
      />
    );
    const r = render(tree(latest));
    await click(button("Regenerate comparison"));
    await click(button("Regenerate comparison page"));
    await click(reviewPage());
    latest = structuredClone(generated);
    latest[0].data.headline = "LATEST manual generated-group edit";
    r.rerender(tree(latest));
    vi.mocked(window.confirm).mockClear();
    await click(button("Apply Regenerated Comparison"));
    expect(screen.getByRole("alert").textContent).toMatch(/group changed/);
    expect(update).not.toHaveBeenCalled();
    expect(window.confirm).not.toHaveBeenCalled();
    expect(latest[0].data.headline).toBe("LATEST manual generated-group edit");
  });
  it("append uses functional latest parent blocks, leaves SEO alone and never saves", async () => {
    let latest: any[] = [
      { id: "first", type: "text", data: { html: "Initial" } },
    ];
    const update = vi.fn((fn: any) => {
      latest = fn(latest);
    });
    const tree = (blocks: any[]) => (
      <Course360CatalogPageControls
        pageTitle="Parent title"
        expectedOrgId={7}
        blocks={blocks}
        onUpdateBlocks={update}
      />
    );
    const r = render(tree(latest));
    await click(button("Compare items"));
    await generatePage();
    await click(reviewPage());
    // Deliberately no rerender: functional updater must see newer parent state.
    const newest = {
      id: "latest",
      type: "text",
      data: { html: "Concurrent outside addition" },
    };
    latest = [...latest, newest];
    await click(button("Add Comparison Sections"));
    expect(latest[1]).toBe(newest);
    expect(update).toHaveBeenCalledOnce();
    expect(m.create).not.toHaveBeenCalled();
    r.unmount();
  });
});

describe("Native generated section rendering and sanitization in jsdom", () => {
  it("renders responsive-class safe banner text, image and safe links without interpreting text as HTML", () => {
    render(
      <CatalogNativePageSection
        block={{
          id: "safe",
          type: "banner",
          data: {
            headline: "<script>bad()</script> & title",
            subtext: "Safe long text",
            inlineMediaUrl: "/media/safe.png",
            ctaUrl: "#resources",
            ctaText: "Explore",
            gradientFrom: "#0b1d35",
            gradientTo: "#24abbc",
          },
        }}
      />
    );
    expect(screen.getByRole("heading").textContent).toBe(
      "<script>bad()</script> & title"
    );
    expect(document.querySelector("script")).toBeNull();
    const image = screen.getByRole("img");
    expect(image.getAttribute("src")).toBe("/media/safe.png");
    expect(image.className).toContain("object-contain");
    expect(image.className).toContain("w-full");
    expect(
      screen.getByRole("link", { name: "Explore" }).getAttribute("href")
    ).toBe("#resources");
    expect(document.querySelector(".md\\:grid-cols-2")).toBeTruthy();
    expect(document.querySelector("section")!.className).toContain("min-w-0");
  });
  it("renders safe linked images with accessible alt text and rejects javascript image/link targets", () => {
    const r = render(
      <CatalogNativePageSection
        block={{
          id: "image",
          type: "image",
          data: {
            imageUrl: "https://media.example/image.png",
            imageAlt: "Resource image",
            linkUrl: "/courses/resource",
            backgroundColor: "#ffffff",
          },
        }}
      />
    );
    expect(
      screen
        .getByRole("img", { name: "Resource image" })
        .getAttribute("loading")
    ).toBe("lazy");
    expect(screen.getByRole("link").getAttribute("href")).toBe(
      "/courses/resource"
    );
    r.rerender(
      <CatalogNativePageSection
        block={{
          id: "unsafe",
          type: "image",
          data: {
            imageUrl: "javascript:alert(1)",
            linkUrl: "javascript:alert(1)",
          },
        }}
      />
    );
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });
  it("sanitizes HTML using the real DOMPurify wrapper, preserving safe content while rejecting scripts/event handlers/javascript links", () => {
    render(
      <CatalogNativePageSection
        block={{
          id: "html",
          type: "html",
          data: {
            html: '<p>Safe <strong>rich text</strong></p><script>bad()</script><img src="/media/safe.png" onerror="bad()"><a href="javascript:bad()">Unsafe link</a><a href="https://school.example/courses/course-2">Safe link</a>',
          },
        }}
      />
    );
    expect(screen.getByText("rich text").tagName).toBe("STRONG");
    expect(document.querySelector("script")).toBeNull();
    expect(document.querySelector("[onerror]")).toBeNull();
    expect(screen.getByText("Unsafe link").getAttribute("href")).toBeNull();
    expect(
      screen.getByRole("link", { name: "Safe link" }).getAttribute("href")
    ).toBe("https://school.example/courses/course-2");
  });
  it("unsafe CTA and CSS color inputs are rejected while owner copy stays readable text", () => {
    render(
      <CatalogNativePageSection
        block={{
          id: "cta",
          type: "cta",
          data: {
            headline: "Owner heading",
            subtext: "Owner body",
            ctaText: "Unsafe",
            ctaUrl: "javascript:alert(1)",
            backgroundColor: "url(javascript:bad())",
            textColor: "red;background:url(https://evil.example)",
          },
        }}
      />
    );
    expect(screen.getByRole("heading").textContent).toBe("Owner heading");
    expect(screen.queryByRole("link")).toBeNull();
    expect(
      document.querySelector("section")!.getAttribute("style")
    ).not.toContain("javascript");
    expect(document.querySelector("section")!.style.backgroundColor).toBe(
      "rgb(234, 251, 253)"
    );
  });
});
