import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import ts from "typescript";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { CatalogComparisonCards } from "../client/src/components/CatalogComparisonCards";
import { CatalogNativePageSection } from "../client/src/components/CatalogNativePageSection";
import { createCatalogComparisonData } from "../shared/catalogComparisonModule";
import { Course360BlockVisibilityRender, Course360BlockVisibilityRenderContext } from "../client/src/components/Course360BlockVisibilityIntegration";
import { Course360BlockVisibilityEditor, Course360BlockVisibilityEditorContext, Course360PublishedBlockBoundary } from "../client/src/components/Course360BlockVisibility";
import { Course360PublishedBlockInstance, Course360PublishedBlockInstanceContext, course360PublishedRenderer } from "../client/src/components/Course360PublishedVisibilityAdapters";
import { Button } from "../client/src/components/ui/button";
import { Input } from "../client/src/components/ui/input";
import { Label } from "../client/src/components/ui/label";
import { ScrollArea } from "../client/src/components/ui/scroll-area";
import { Copy, Eye, EyeOff, Trash2 } from "lucide-react";
import { Course360BlockVisibilitySettings } from "../client/src/components/Course360BlockVisibility";

const source = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
function ast(path: string) {
  const tree = ts.createSourceFile(path, source(path), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  expect(Reflect.get(tree, "parseDiagnostics")).toHaveLength(0);
  return tree;
}
/** Execute actual current production functions. Dependencies are explicit; no backend module imports. */
function load(path: string, name: string, context: Record<string, unknown>, variables: string[] = [], stateHarness = false): any {
  const tree = ast(path);
  const fn = tree.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name) as ts.FunctionDeclaration | undefined;
  if (!fn) throw new Error(`Missing actual function ${name}`);
  let code = fn.getText(tree).replace(/^export\s+/, "");
  if (stateHarness) {
    // Replace only the final UI return: all production state, effects, history and
    // event handlers above it run verbatim, so external updates/undo are not copied.
    const lastReturn = fn.body!.statements.findLast(node => ts.isReturnStatement(node))!;
    const prefix = tree.text.slice(fn.getStart(tree), lastReturn.getStart(tree)).replace(/^export\s+/, "");
    code = `${prefix}return expose({blocks, updateBlockData, undo, redo, canUndo, canRedo});\n}`;
  }
  for (const name of variables) {
    const statement = tree.statements.find(node => ts.isVariableStatement(node) && node.declarationList.declarations.some(item => ts.isIdentifier(item.name) && item.name.text === name));
    if (!statement) throw new Error(`Missing production variable ${name}`);
    code = `${statement.getText(tree).replace(/^export\s+/, "")}\n${code}`;
  }
  const js = ts.transpileModule(code, { fileName: "actual-catalog-mount.tsx", compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.None, target: ts.ScriptTarget.ES2022 } }).outputText;
  return new Function(...Object.keys(context), `${js}\nreturn ${name};`)(...Object.values(context));
}
const Preview = load("client/src/components/BlockPreview.tsx", "BlockPreview", {
  React, useMemo: React.useMemo, useAuth: () => ({ user: null }), CatalogComparisonCards,
  Course360BlockVisibilityRender, Course360BlockVisibilityRenderContext,
}, ["CC"]);
const PublicCourse = load("client/src/pages/lms/CourseLanding.tsx", "RenderBlock", {
  React, useContext: React.useContext, CatalogComparisonCards,
  Course360PublishedBlockInstance, Course360PublishedBlockInstanceContext,
});
const NativePreview = load("client/src/components/PageBuilder.tsx", "renderBlockPreview", { React, CatalogComparisonCards, CatalogNativePageSection });
const NativeCanvas = load("client/src/components/WysiwygPageBuilder.tsx", "renderCanvasBlock", { React, CatalogComparisonCards, CatalogNativePageSection });
const sources = [
  { type: "course" as const, id: 1, orgId: 7, title: "Course one", href: "https://school.example/courses/course-one", description: "Saved course description", priceLabel: "$25", imageUrl: "https://school.example/cover.png", features: [{ label: "Duration", value: "4 hours" }] },
  { type: "download" as const, id: 2, orgId: 7, title: "Download two", href: "https://school.example/downloads/download-two", description: "Saved download description", priceLabel: "Free", features: [{ label: "Format", value: "PDF" }] },
];
function data() {
  return createCatalogComparisonData(sources, [["Structured content", "Flexible learning", "Guided practice"], ["Printable resource", "Reusable reference", "Clear examples"]]);
}
const block = (d: Record<string, any> = data(), type = "catalog_comparison") => ({ id: "catalog-one", type, visible: true, data: d });
const denied = vi.fn(() => { throw new Error("Network denied in focused catalog rendering tests"); });
beforeEach(() => { vi.stubGlobal("fetch", denied); vi.stubGlobal("XMLHttpRequest", denied); vi.stubGlobal("WebSocket", denied); denied.mockClear(); });
afterEach(() => { cleanup(); expect(denied).not.toHaveBeenCalled(); vi.unstubAllGlobals(); });

const renders = [
  ["shared preview", (b: any) => <Preview block={b} />],
  ["anonymous public course", (b: any) => <PublicCourse block={b} course={{orgId:7}} onEnroll={vi.fn()} enrolling={false} ctaText="Enroll" price="$10" />],
  ["native published page", (b: any) => NativePreview(b)],
  ["native editor canvas", (b: any) => NativeCanvas(b, vi.fn())],
] as const;
describe.each(renders)("actual %s comparison dispatch", (_label, content) => {
  it("renders source facts, editable copy, fallback artwork and per-card bottom CTAs without changing data", () => {
    const input = block(); const before = JSON.stringify(input);
    const view = render(content(input));
    const cards = view.container.querySelectorAll("[data-catalog-card]");
    expect(cards).toHaveLength(2);
    expect(screen.getByText("Structured content")).toBeTruthy();
    expect(screen.getByText("4 hours")).toBeTruthy(); expect(screen.getByText("PDF")).toBeTruthy();
    expect(view.container.querySelectorAll("details")).toHaveLength(2);
    expect(view.container.querySelectorAll("footer.mt-auto")).toHaveLength(2);
    expect(screen.getByRole("link", {name:"View item details: Course one"}).getAttribute("href")).toBe(sources[0].href);
    expect(screen.getByRole("link", {name:"View item details: Download two"}).getAttribute("href")).toBe(sources[1].href);
    const img = screen.getByRole("img", {name:"Course one"});
    expect(img.getAttribute("class")).toContain("object-contain"); expect(img.getAttribute("loading")).toBe("lazy");
    fireEvent.error(img);
    expect(screen.getByRole("img", {name:"Resource illustration for Course one"})).toBeTruthy();
    expect(screen.getByRole("img", {name:"Resource illustration for Download two"})).toBeTruthy();
    expect(JSON.stringify(input)).toBe(before);
  });
});

describe("safe catalog card rendering", () => {
  it.each([2,3,4,6])("uses responsive container tracks and does not truncate %i saved columns", count => {
    const d = data(); d.columns = Array.from({length:count}, (_,i) => ({...d.columns[0], label:`Item ${i}`}));
    const view = render(<CatalogComparisonCards d={d} blockId="responsive" />);
    expect(view.container.querySelectorAll("article")).toHaveLength(count);
    expect(view.container.querySelector("[class*='@container/catalog-cards']")).toBeTruthy();
    expect(view.container.querySelector("[class*='@xl/catalog-cards:grid-cols-2']")).toBeTruthy();
    if (count >= 3) expect(view.container.querySelector(`[class*='@5xl/catalog-cards:grid-cols-${count === 3 ? 3 : 4}']`)).toBeTruthy();
  });
  it.each(["javascript:alert(1)", "data:text/html,x", "http://example.com", "//evil.example", "https://localhost/x", "/%2e%2e/x"])('blocks unsafe CTA %s', unsafe => {
    const d = data(); d.columns[0].buttonLink = unsafe;
    const view = render(<CatalogComparisonCards d={d} blockId="unsafe" />);
    const first = view.container.querySelector("article")!;
    expect(first.querySelector("a")).toBeNull(); expect(first.querySelector("button")?.disabled).toBe(true);
    expect(within(first).getByText("Item link unavailable.")).toBeTruthy();
  });
  it("React-escapes owner text and rejects unsafe images while retaining boolean source facts", () => {
    const d: Record<string, any> = data(); d.headline = '<script>alert("copy")</script>';
    d.columns[0] = {...d.columns[0], label:'<img src=x onerror="alert(1)">', imageUrl:"data:image/svg+xml,x", featureBullets:["<b>Literal bullet</b>", null, {}, ""]};
    d.rows.push({feature:"Available", values:[true,false]}, {feature:"Missing", values:[null,""]});
    const view = render(<CatalogComparisonCards d={d} blockId="text" />);
    expect(view.container.querySelector("script, b")).toBeNull();
    expect(view.container.querySelector("img")).toBeNull();
    expect(view.container.textContent).toContain("<b>Literal bullet</b>");
    expect(screen.getByText("Included")).toBeTruthy(); expect(screen.getByText("Not included")).toBeTruthy();
    expect(screen.getAllByText("Not specified").length).toBeGreaterThan(0);
  });
  it("honors owner button toggles, local branding and missing-price guidance without root token mutation", () => {
    const d: Record<string,any> = data(); d.columns[0].buttonEnabled = false; d.columns[1].highlight = true;
    delete d.columns[1].priceLabel;
    const root = document.documentElement; root.style.setProperty("--org-primary", "#345678");
    const before = root.getAttribute("style");
    const view = render(<CatalogComparisonCards d={d} blockId="brand" />);
    expect(view.container.querySelectorAll("footer")).toHaveLength(1);
    expect(screen.getByText("See item details")).toBeTruthy();
    expect(view.container.querySelector("section")?.style.getPropertyValue("--catalog-accent")).toBe("#24abbc");
    delete d.accentColor;
    view.rerender(<CatalogComparisonCards d={d} blockId="brand" />);
    expect(view.container.querySelector("section")?.style.getPropertyValue("--catalog-accent")).toBe("var(--org-primary, #24abbc)");
    expect(root.getAttribute("style")).toBe(before);
    expect(view.container.innerHTML).not.toMatch(/teal-|green-|#179ca3|#0e4a50/);
    root.removeAttribute("style");
  });
  it("provides an empty state and tolerates malformed arrays without writing data", () => {
    const d = {columns:"malformed", rows:null}; const before = JSON.stringify(d);
    const view = render(<CatalogComparisonCards d={d} blockId="empty" />);
    expect(screen.getByText("Select catalog resources to compare.")).toBeTruthy();
    expect(view.container.querySelectorAll("article")).toHaveLength(0); expect(JSON.stringify(d)).toBe(before);
  });
  it("blocks mismatched snapshot ownership and known foreign public schools without auth", () => {
    const d = data(); const original = JSON.stringify(d);
    const view = render(<CatalogComparisonCards d={d} blockId="school" orgId={8} />);
    expect(view.container.innerHTML).toBe("");
    view.rerender(<CatalogComparisonCards d={d} blockId="school" orgId={7} />);
    expect(view.container.querySelectorAll("article")).toHaveLength(2);
    const foreign = {...d, catalogComparisonSources:[{...sources[0],orgId:8},sources[1]]};
    view.rerender(<CatalogComparisonCards d={foreign} blockId="school" />);
    expect(view.container.innerHTML).toBe(""); expect(JSON.stringify(d)).toBe(original);
  });
});

describe("legacy comparison opt-in preservation", () => {
  it.each([{}, {layout:"cards"}, {presentation:"catalog"}, {layout:"table",presentation:"catalog"}])("retains actual shared legacy table for %j", flags => {
    const d = {...data(), ...flags}; delete (d as any).layout; delete (d as any).presentation; Object.assign(d,flags);
    const view = render(<Preview block={block(d,"comparison_table")} />);
    expect(view.container.querySelector("table")).toBeTruthy(); expect(view.container.querySelector("[data-catalog-card]")).toBeNull();
  });
  it.each([Preview,PublicCourse])("renders old comparison type as cards only with both flags", Renderer => {
    const view = render(<Renderer block={block(data(),"comparison_table")} course={{orgId:7}} onEnroll={vi.fn()} enrolling={false} ctaText="Enroll" price="$10" />);
    expect(view.container.querySelectorAll("[data-catalog-card]")).toHaveLength(2);
  });
  it("preserves the public course's prior null output for ordinary legacy tables", () => {
    const d: Record<string,any> = data(); delete d.layout; delete d.presentation;
    const view = render(<PublicCourse block={block(d,"comparison_table")} course={{}} onEnroll={vi.fn()} enrolling={false} ctaText="Enroll" price="$10" />);
    expect(view.container.innerHTML).toBe("");
  });
});

describe("generated native sections and publication boundary", () => {
  it.each(["banner","html","image","cta"])("mounts the safe opt-in %s section in actual native preview and canvas", type => {
    const input = block({catalogNativeSection:true,headline:"Native heading",subtext:"Native text",html:'<h2>Safe content</h2><script>unsafe()</script>',imageUrl:sources[0].imageUrl,ctaUrl:sources[0].href,ctaText:"View",backgroundColor:"#eafbfd"},type);
    const view = render(<>{NativePreview(input)}{NativeCanvas(input,vi.fn())}</>);
    expect(view.container.querySelector("iframe, script")).toBeNull();
    expect(view.container.querySelectorAll("section")).toHaveLength(2);
    if (type === "html") expect(screen.getAllByText("Safe content")).toHaveLength(2);
    if (type === "image") expect(view.container.querySelectorAll("img.object-contain")).toHaveLength(2);
  });
  it("retains old native dispatch when the marker is absent", () => {
    const Native = load("client/src/components/PageBuilder.tsx", "renderBlockPreview", {React,CatalogComparisonCards,CatalogNativePageSection,BannerPreview:({data}:any)=><output>{data.headline}</output>});
    const view = render(Native(block({headline:"Ordinary native banner"},"banner")));
    expect(screen.getByText("Ordinary native banner").tagName).toBe("OUTPUT"); expect(view.container.querySelector("section")).toBeNull();
  });
  it("respects existing published visibility without deleting source blocks", () => {
    const b = block({...data(),visibilitySchedule:{mode:"range",startsAt:1,endsAt:2}}); const before=JSON.stringify(b);
    const publish = course360PublishedRenderer(NativePreview);
    const view = render(publish(b));
    expect(view.container.innerHTML).toBe(""); expect(JSON.stringify(b)).toBe(before);
  });
});

// Verify the contract mount using the real production BlockSettings functions.
// The parent-owned settings UI is replaced only with a contract probe: its own
// suite covers backend scope and manual controls, while this verifies exact props.
const probe = vi.fn();
function SettingsProbe(props:any) { probe(props); return <button onClick={()=>props.onChange({...props.data,headline:"Manual edit"})}>Contract edit</button>; }
const noopQuery = () => ({data:[],isLoading:false});
const noopMutation = () => ({mutateAsync:vi.fn()});
const SettingsContext = {
  React, useRef:React.useRef,useState:React.useState,useMemo:React.useMemo,useCallback:React.useCallback,
  Course360BlockVisibilityEditor,Course360BlockVisibilityEditorContext,
  CatalogComparisonModuleSettings:SettingsProbe,
  trpc:{auth:{uploadPageMedia:{useMutation:noopMutation}},funnel:{listAllProducts:{useQuery:noopQuery},list:{useQuery:noopQuery}},orderBumpsAdmin:{list:{useQuery:noopQuery}}},
  getSubdomain:()=>undefined,useSensors:()=>[],useSensor:()=>null,PointerSensor:{},
  DebouncedInput:()=>null,
};
describe("actual editor settings contract mounts", () => {
  it.each(["lms","admin"])("passes exact data onChange blockId and courseId through %s settings", area => {
    const Settings=load(`client/src/pages/${area}/LandingPageBuilder.tsx`,"BlockSettings",SettingsContext);
    const input=block(); const change=vi.fn(); probe.mockClear();
    render(<Settings block={input} onChange={change} courseId={123} />);
    expect(probe.mock.calls.at(-1)?.[0]).toMatchObject({data:input.data,onChange:change,blockId:input.id,courseId:123});
    expect(change).not.toHaveBeenCalled(); fireEvent.click(screen.getByText("Contract edit"));
    expect(change).toHaveBeenCalledWith({...input.data,headline:"Manual edit"});
  });
  it("passes expectedOrgId directly from the native PageBuilder property contract", () => {
    const Settings=load("client/src/components/PageBuilder.tsx","BlockSettings",SettingsContext);
    const input=block(); const change=vi.fn();probe.mockClear();
    render(<Settings block={input} onChange={change} courses={[]} orgId={7} />);
    expect(probe.mock.calls.at(-1)?.[0]).toMatchObject({data:input.data,onChange:change,blockId:input.id,expectedOrgId:7});
    expect(change).not.toHaveBeenCalled();
  });
  it("wires WYSIWYG selected properties directly without importing legacy settings", () => {
    const text=source("client/src/components/WysiwygPageBuilder.tsx");
    expect(text).toContain('<CatalogComparisonModuleSettings data={d} onChange={onChange} blockId={block.id} expectedOrgId={orgId || undefined} />');
    expect(text).not.toMatch(/import.*BlockSettings.*LandingPageBuilder/);
    expect(source("client/src/components/LessonBlockEditor.tsx")).toContain('from "@/pages/admin/LandingPageBuilder"');
  });
  it("mounts the actual native selected property panel and forwards manual edits with expectedOrgId", () => {
    const path="client/src/components/WysiwygPageBuilder.tsx";
    const ColorProp=load(path,"ColorProp",{React,Label,Input});
    const Panel=load(path,"PropertiesPanel",{React,Button,ScrollArea,Copy,Eye,EyeOff,Trash2,
      ELEMENT_LIBRARY:[],Course360BlockVisibilitySettings,ColorProp,CatalogComparisonModuleSettings:SettingsProbe});
    const input=block();const change=vi.fn();probe.mockClear();
    render(<Panel block={input} onChange={change} onDelete={vi.fn()} onDuplicate={vi.fn()} onToggleVisible={vi.fn()} courses={[]} orgId={7} />);
    expect(probe.mock.calls.at(-1)?.[0]).toMatchObject({data:input.data,onChange:change,blockId:input.id,expectedOrgId:7});
    expect(change).not.toHaveBeenCalled();fireEvent.click(screen.getByText("Contract edit"));
    expect(change).toHaveBeenCalledWith({...input.data,headline:"Manual edit"});
  });
  it("inserts main LMS whole-page controls before undo and preserves a functional latest-state updater", () => {
    const text=source("client/src/pages/lms/LandingPageBuilder.tsx");
    const mount=text.indexOf('<Course360CatalogPageControls pageTitle=');
    expect(mount).toBeGreaterThan(0);expect(mount).toBeLessThan(text.indexOf('{/* Undo / Redo */}'));
    expect(text).toContain('expectedOrgId={orgId} targetCourseId={numericCourseId} disabled={isSaving || isLoading}');
    expect(text).toContain('onUpdateBlocks={update => { pushUndo(blocks); setBlocks(update); }}');
  });
  it("prevents comparison CTA navigation only on the editable native canvas", () => {
    const view=render(NativeCanvas(block(),vi.fn()));
    const link=view.container.querySelector("a")!;
    const click=new MouseEvent("click",{bubbles:true,cancelable:true});
    act(()=>link.dispatchEvent(click));expect(click.defaultPrevented).toBe(true);
  });
});

describe("actual WYSIWYG state and history with generated-only external adoption", () => {
  let current:any;
  const State=load("client/src/components/WysiwygPageBuilder.tsx","WysiwygPageBuilder",{
    React,useState:React.useState,useRef:React.useRef,useEffect:React.useEffect,useCallback:React.useCallback,
    useSensors:()=>[],useSensor:()=>null,PointerSensor:{},ELEMENT_LIBRARY:[],expose:(state:any)=>{current=state;return null;},
  },[],true);
  const original=()=>[block({catalogNativeSection:true,headline:"Original",custom:{retain:true}},"banner")];
  it("adopts an external append exactly once, retains manual edits and lets undo/redo cross it", () => {
    const changes=vi.fn();let external=original();
    function Host() { const [value,setValue]=React.useState(external); (Host as any).set=setValue;return <State initialBlocks={value} onChange={(next:any)=>{changes(next);setValue(next);}} />; }
    render(<Host />);
    expect(changes).not.toHaveBeenCalled();
    act(()=>current.updateBlockData("catalog-one",{...current.blocks[0].data,headline:"Manual retained"}));
    expect(current.blocks[0].data.headline).toBe("Manual retained"); expect(changes).toHaveBeenCalledTimes(1);
    external=[...current.blocks,block(data())]; external[1]={...external[1],id:"append-two"};
    act(()=>(Host as any).set(external));
    expect(current.blocks).toBe(external);expect(current.blocks[0].data.custom).toEqual({retain:true});expect(changes).toHaveBeenCalledTimes(1);
    act(()=>current.undo());expect(current.blocks).toHaveLength(1);expect(current.blocks[0].data.headline).toBe("Manual retained");
    act(()=>current.undo());expect(current.blocks[0].data.headline).toBe("Original");
    act(()=>current.redo());expect(current.blocks[0].data.headline).toBe("Manual retained");
    act(()=>current.redo());expect(current.blocks).toBe(external);expect(changes).toHaveBeenCalledTimes(5);
  });
  it("does not reset internal manual edits/undo when an unchanged external snapshot is rerendered", () => {
    const external=original();const change=vi.fn();const view=render(<State initialBlocks={external} onChange={change} />);
    act(()=>current.updateBlockData("catalog-one",{...external[0].data,headline:"Manual local"}));
    view.rerender(<State initialBlocks={external} onChange={change} />);
    expect(current.blocks[0].data.headline).toBe("Manual local");
    act(()=>current.undo());expect(current.blocks[0].data.headline).toBe("Original");
    act(()=>current.redo());expect(current.blocks[0].data.headline).toBe("Manual local");expect(change).toHaveBeenCalledTimes(3);
  });
  it("ignores incoming changes for old pages without the new native marker", () => {
    const input=[block({headline:"Old native"},"banner")];const change=vi.fn();const view=render(<State initialBlocks={input} onChange={change} />);
    view.rerender(<State initialBlocks={[...input,block(data())]} onChange={change} />);
    expect(current.blocks).toBe(input);expect(change).not.toHaveBeenCalled();
  });
});

describe("additive mount source invariants", () => {
  it.each(["client/src/pages/lms/LandingPageBuilder.tsx","client/src/pages/admin/LandingPageBuilder.tsx"])("retains legacy settings and adds separate defaults in %s", path => {
    const text=source(path); ast(path);
    const fresh=text.indexOf('case "catalog_comparison":'); const legacy=text.indexOf('case "comparison_table":');
    expect(fresh).toBeGreaterThan(0);expect(fresh).toBeLessThan(legacy);
    expect(text).toContain('type: "catalog_comparison"');expect(text).toContain('subtext: "Select 2–4 items from this organization."');
    expect(text).toContain('headline: "How We Compare"');expect(text).toContain('const ctCols: Array<{ label: string; highlight?: boolean }> = d.columns ?? [];');
  });
  it.each(["client/src/components/PageBuilder.tsx","client/src/components/WysiwygPageBuilder.tsx","client/src/components/BlockPreview.tsx"])("has a parseable new catalog union in %s", path=>{ast(path);expect(source(path)).toContain('| "catalog_comparison"');});
});
