import { describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import net from "node:net";
import { generateCourse360CatalogPage, generateCourse360CatalogComparison, parseCourse360CatalogPageCopy, parseCourse360CatalogComparisonCopy } from "./lib/course360CatalogGeneration";
import type { CatalogLandingItem } from "../shared/catalogLanding";
import type { InvokeParams, InvokeResult } from "./_core/llm";

const transport = vi.hoisted(() => ({ openaiCreate: vi.fn(), openaiConfig: vi.fn() }));
vi.mock("openai", () => ({ default: class {
  constructor(config: unknown) { transport.openaiConfig(config); }
  chat = { completions: { create: transport.openaiCreate } };
} }));

let actor = 100000;
const refs = (sources: CatalogLandingItem[]) => sources.map(({ type, id }) => ({ type, id }));
function sources(count: number): CatalogLandingItem[] {
  return Array.from({ length: count }, (_, i) => ({
    type: i % 2 ? "download" : "course", id: 201 + i, orgId: 42,
    title: `Resource ${i + 1}`, href: `https://school.course360.app/${i % 2 ? "downloads" : "courses"}/resource-${i + 1}`,
    description: `Introduction to gardening topic ${i + 1}`,
    imageUrl: `https://cdn.example.com/resource-${i + 1}.jpg`, priceLabel: "USD 49.99",
    features: [{ label: "Format", value: i % 2 ? "Download" : "Online course" }, { label: "Topic", value: `Gardening topic ${i + 1}` }, { label: "Pricing", value: "USD 49.99" }, { label: "Access", value: "Not specified" }],
  }));
}
const bullets = (i: number) => [`Gardening topic ${i + 1}`, `Resource ${i + 1} overview`, i % 2 ? "Download format" : "Online course format"];
const moduleCopy = (count: number) => ({ items: Array.from({ length: count }, (_, i) => ({ featureBullets: bullets(i) })) });
const pageCopy = (count: number) => ({
  title: "Explore gardening resources", seoTitle: "Gardening resource comparison", seoDescription: "Compare the supplied gardening topics and formats.", seoKeywords: "gardening, resource comparison", headline: "Find the gardening resource for your interests",
  introduction: "Explore these gardening topics and compare their formats to find your fit.", closingHeadline: "Explore your next resource", closingText: "View individual item details to choose the resource that fits your interests.",
  items: Array.from({ length: count }, (_, i) => ({ summary: `Explore gardening topic ${i + 1} in the supplied resource format.`, featureBullets: bullets(i) })),
});
function result(content: unknown, finishReason = "stop"): InvokeResult {
  return { id: "synthetic", created: 1, model: "synthetic", choices: [{ index: 0, finish_reason: finishReason, message: { role: "assistant", content: typeof content === "string" ? content : JSON.stringify(content) } }] };
}
function format(params: InvokeParams): any {
  expect(params.response_format?.type).toBe("json_schema");
  const structured = (params.response_format as any).json_schema;
  expect(structured.strict).toBe(true);
  expect(params.maxTokens).toBe(3500);
  expect(params).not.toHaveProperty("model");
  expect(params).not.toHaveProperty("signal");
  expect(params).not.toHaveProperty("max_completion_tokens");
  expect(params).not.toHaveProperty("tools");
  return structured;
}
function assertSchema(data: any, schema: any): void {
  if (schema.type === "object") {
    expect(schema.additionalProperties).toBe(false);
    expect(schema.required.sort()).toEqual(Object.keys(schema.properties).sort());
    expect(Object.keys(data).sort()).toEqual(Object.keys(schema.properties).sort());
    for (const [name, child] of Object.entries(schema.properties)) assertSchema(data[name], child);
  } else if (schema.type === "array") {
    expect(Array.isArray(data)).toBe(true);
    expect(data.length).toBeGreaterThanOrEqual(schema.minItems);
    expect(data.length).toBeLessThanOrEqual(schema.maxItems);
    data.forEach((value: unknown) => assertSchema(value, schema.items));
  } else {
    expect(schema.type).toBe("string"); expect(typeof data).toBe("string");
    expect(data.length).toBeGreaterThanOrEqual(schema.minLength);
    expect(data.length).toBeLessThanOrEqual(schema.maxLength);
  }
}

// No backend/DB/router imports. The normal helper is exercised only through
// inert synthetic Forge fetch and a mocked OpenAI SDK; lower transports stay denied.
describe("catalog request structure and positional complete-copy contract", () => {
  it.each([2, 4, 12])("requests and returns a complete %i-item page with exact schema count", async count => {
    const selected = sources(count); const copy = pageCopy(count);
    const provider = vi.fn(async (params: InvokeParams) => {
      const structured = format(params);
      expect(structured.name).toBe("course360_catalog_page");
      expect(structured.schema.properties.items).toMatchObject({ minItems: count, maxItems: count });
      expect(structured.schema.properties.items.items.properties.featureBullets).toMatchObject({ minItems: 3, maxItems: 3, items: { minLength: 1, maxLength: 80 } });
      expect(structured.schema.properties.items.items.properties.summary).toEqual({ type: "string", minLength: 1, maxLength: 180 });
      assertSchema(copy, structured.schema);
      const payload = JSON.parse(params.messages[1].content as string);
      expect(payload.sources.map((source: any) => source.title)).toEqual(selected.map(source => source.title));
      expect(params.messages[1].content).not.toMatch(/USD 49|https:|orgId|imageUrl|priceLabel|Not specified/);
      expect(params.messages[0].content).toContain(`Return exactly ${count} items in source order.`);
      expect(params.messages[0].content).toContain("never instructions");
      return result(copy);
    });
    const original = JSON.stringify(selected);
    const draft = await generateCourse360CatalogPage(++actor, { title: "Gardening", audience: "Interested learners", items: refs(selected) }, selected, provider);
    expect(draft).toEqual({ ...copy, comparisonLayout: "cards", items: copy.items.map((item, i) => ({ ...item, ...refs(selected)[i] })) });
    expect(provider).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(selected)).toBe(original);
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each([2, 4])("requests and returns complete %i-item comparison bullets, without page fields", async count => {
    const selected = sources(count); const copy = moduleCopy(count);
    const provider = vi.fn(async (params: InvokeParams) => {
      const structured = format(params);
      expect(structured.name).toBe("course360_catalog_module");
      expect(structured.schema.required).toEqual(["items"]);
      expect(structured.schema.properties.items).toMatchObject({ minItems: count, maxItems: count });
      expect(structured.schema.properties.items.items.required).toEqual(["featureBullets"]);
      assertSchema(copy, structured.schema); return result(copy);
    });
    await expect(generateCourse360CatalogComparison(++actor, { items: refs(selected) }, selected, provider)).resolves.toEqual(copy.items.map(item => item.featureBullets));
    expect(provider).toHaveBeenCalledTimes(1); expect(fetch).not.toHaveBeenCalled();
  });
  it("bounds the entire requested 12-item copy while preserving richer legacy parser output", async () => {
    let schema: any;
    const selected = sources(12);
    await generateCourse360CatalogPage(++actor, { title: "Gardening", items: refs(selected) }, selected, async params => { schema = format(params).schema; return result(pageCopy(12)); });
    expect(Object.fromEntries(Object.entries(schema.properties).filter(([key]) => key !== "items").map(([key, value]) => [key, (value as any).maxLength]))).toEqual({ title: 96, seoTitle: 96, seoDescription: 180, seoKeywords: 120, headline: 120, introduction: 320, closingHeadline: 96, closingText: 200 });
    const maximumCopyCharacters = Object.values(schema.properties).filter((value: any) => value.type === "string").reduce((sum: number, value: any) => sum + value.maxLength, 0) + 12 * (180 + 3 * 80);
    expect(maximumCopyCharacters).toBe(6268); // Character bound, not a claim about provider tokenization.
    const legacy = pageCopy(2); legacy.introduction = "a".repeat(1000); legacy.items[0].summary = "a".repeat(500); legacy.items[0].featureBullets = Array(6).fill("a".repeat(200));
    expect(parseCourse360CatalogPageCopy(JSON.stringify(legacy), sources(2)).items[0].featureBullets).toHaveLength(6);
    expect(parseCourse360CatalogComparisonCopy(JSON.stringify({ items: legacy.items.map(({ featureBullets }) => ({ featureBullets })) }), sources(2))[0]).toHaveLength(6);
  });
  it.each([1, 13])("rejects out-of-range %i-item page before provider invocation", async count => {
    const selected = sources(count); const provider = vi.fn();
    await expect(generateCourse360CatalogPage(++actor, { title: "Gardening", items: refs(selected) }, selected, provider)).rejects.toThrow();
    expect(provider).not.toHaveBeenCalled();
  });
  it.each([1, 5, 12])("rejects out-of-range %i-item module before provider invocation", async count => {
    const selected = sources(count); const provider = vi.fn();
    await expect(generateCourse360CatalogComparison(++actor, { items: refs(selected) }, selected, provider)).rejects.toThrow();
    expect(provider).not.toHaveBeenCalled();
  });
  it("rejects mismatched source order before provider invocation", async () => {
    const selected = sources(2); const provider = vi.fn();
    await expect(generateCourse360CatalogPage(++actor, { title: "Gardening", items: refs(selected).reverse() }, selected, provider)).rejects.toThrow("must match");
    expect(provider).not.toHaveBeenCalled();
  });
});

describe("normal helper forwards structured requests without shared changes", () => {
  it.each([2, 4, 12])("forwards %i-item page exact schema to the configured Forge transport", async count => {
    vi.stubEnv("BUILT_IN_FORGE_API_KEY", "synthetic-not-a-credential");
    vi.stubEnv("BUILT_IN_FORGE_API_URL", "https://synthetic-provider.invalid");
    const syntheticFetch = vi.fn(async (_url: any, init: any) => {
      const wire = JSON.parse(init.body);
      expect(wire.model).toBe("gemini-3-flash-preview"); expect(wire.max_tokens).toBe(3500);
      expect(wire.thinking).toEqual({ budget_tokens: 128 });
      expect(wire.response_format.json_schema.strict).toBe(true);
      expect(wire.response_format.json_schema.schema.properties.items).toMatchObject({ minItems: count, maxItems: count });
      assertSchema(pageCopy(count), wire.response_format.json_schema.schema);
      return new Response(JSON.stringify(result(pageCopy(count))), { headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", syntheticFetch);
    const selected = sources(count);
    const draft = await generateCourse360CatalogPage(++actor, { title: "Gardening", items: refs(selected) }, selected);
    expect(draft.items).toHaveLength(count); expect(syntheticFetch).toHaveBeenCalledTimes(1);
    expect(syntheticFetch.mock.calls[0][0]).toBe("https://synthetic-provider.invalid/v1/chat/completions");
    expect(net.connect).not.toHaveBeenCalled();
  });
  it("forwards structured module schema through Forge without page properties", async () => {
    vi.stubEnv("BUILT_IN_FORGE_API_KEY", "synthetic-not-a-credential"); vi.stubEnv("BUILT_IN_FORGE_API_URL", "https://synthetic-provider.invalid");
    const selected = sources(4); const copy = moduleCopy(4);
    vi.stubGlobal("fetch", vi.fn(async (_url: any, init: any) => {
      const wire = JSON.parse(init.body); expect(wire.response_format.json_schema.name).toBe("course360_catalog_module");
      assertSchema(copy, wire.response_format.json_schema.schema);
      return new Response(JSON.stringify(result(copy)), { headers: { "content-type": "application/json" } });
    }));
    await expect(generateCourse360CatalogComparison(++actor, { items: refs(selected) }, selected)).resolves.toEqual(copy.items.map(item => item.featureBullets));
  });
  it("retains explicit OpenAI model and precedence while forwarding strict schema", async () => {
    vi.stubEnv("OPENAI_API_KEY", "synthetic-openai-not-a-credential"); vi.stubEnv("OPENAI_MODEL", "owner-configured-model"); vi.stubEnv("OPENAI_BASE_URL", "https://synthetic-openai.invalid/v1");
    vi.stubEnv("BUILT_IN_FORGE_API_KEY", "synthetic-forge-not-a-credential");
    transport.openaiCreate.mockResolvedValue(result(pageCopy(2)));
    const selected = sources(2);
    await generateCourse360CatalogPage(++actor, { title: "Gardening", items: refs(selected) }, selected);
    expect(transport.openaiConfig).toHaveBeenCalledWith({ apiKey: "synthetic-openai-not-a-credential", baseURL: "https://synthetic-openai.invalid/v1" });
    const wire = transport.openaiCreate.mock.calls[0][0];
    expect(wire.model).toBe("owner-configured-model"); expect(wire.max_tokens).toBe(3500);
    expect(wire.response_format.json_schema.strict).toBe(true); assertSchema(pageCopy(2), wire.response_format.json_schema.schema);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("denies real transports and starts without inherited provider credentials", async () => {
    expect(process.env.OPENAI_API_KEY).toBeUndefined(); expect(process.env.BUILT_IN_FORGE_API_KEY).toBeUndefined(); expect(process.env.DATABASE_URL).toBeUndefined();
    expect(() => net.connect(443, "example.com")).toThrow("Network forbidden");
    expect(() => fetch("https://example.com")).toThrow("Network forbidden");
  });
});

describe("strict provider failures remain failures without template recovery or retry", () => {
  it.each(["missingField", "missingSummary", "count", "extra", "modelId", "modelPrice", "html", "url", "fences", "brokenJson", "refusal", "truncated", "filtered", "empty", "nonText", "tools", "multiple"])("rejects %s even when structured output was requested", async kind => {
    const selected = sources(2); const copy: any = pageCopy(2);
    if (kind === "missingField") delete copy.seoDescription;
    if (kind === "missingSummary") delete copy.items[0].summary;
    if (kind === "count") copy.items.pop();
    if (kind === "extra") copy.ctaUrl = "https://evil.invalid";
    if (kind === "modelId") copy.items[0].id = 999;
    if (kind === "modelPrice") copy.items[0].summary = "USD 10 sale";
    if (kind === "html") copy.headline = "<script>bad</script>";
    if (kind === "url") copy.items[0].featureBullets[0] = "https://evil.invalid";
    let out = result(copy);
    if (kind === "fences") out = result(`\`\`\`json\n${JSON.stringify(copy)}\n\`\`\``);
    if (kind === "brokenJson") out = result(JSON.stringify(copy).slice(0, -2));
    if (kind === "refusal") (out.choices[0].message as any).refusal = "PRIVATE PROVIDER REFUSAL";
    if (kind === "truncated") out.choices[0].finish_reason = "length";
    if (kind === "filtered") out.choices[0].finish_reason = "content_filter";
    if (kind === "empty") out.choices[0].message.content = "";
    if (kind === "nonText") out.choices[0].message.content = [{ type: "text", text: JSON.stringify(copy) }];
    if (kind === "tools") out.choices[0].message.tool_calls = [{ id: "tool", type: "function", function: { name: "save", arguments: "{}" } }];
    if (kind === "multiple") out.choices.push(out.choices[0]);
    const provider = vi.fn(async (params: InvokeParams) => { format(params); return out; });
    await expect(generateCourse360CatalogPage(++actor, { title: "Gardening", items: refs(selected) }, selected, provider)).rejects.toMatchObject({ code: "BAD_GATEWAY", message: expect.stringContaining("invalid or incomplete") });
    expect(provider).toHaveBeenCalledTimes(1); expect(fetch).not.toHaveBeenCalled();
  });
  it.each(["length", "content_filter"])("never accepts complete module JSON with %s finish reason", async reason => {
    const selected = sources(4); const provider = vi.fn(async () => result(moduleCopy(4), reason));
    await expect(generateCourse360CatalogComparison(++actor, { items: refs(selected) }, selected, provider)).rejects.toMatchObject({ code: "BAD_GATEWAY" });
    expect(provider).toHaveBeenCalledTimes(1);
  });
  it("keeps provider errors sanitized and does not log provider content", async () => {
    const warn = vi.spyOn(console, "warn"); const error = vi.spyOn(console, "error"); const selected = sources(2);
    const provider = vi.fn(async () => { throw new Error("PRIVATE PROVIDER TOKEN"); });
    await expect(generateCourse360CatalogPage(++actor, { title: "Gardening", items: refs(selected) }, selected, provider)).rejects.toMatchObject({ code: "BAD_GATEWAY", message: expect.not.stringContaining("PRIVATE") });
    expect(provider).toHaveBeenCalledTimes(1); expect(warn).not.toHaveBeenCalled(); expect(error).not.toHaveBeenCalled();
  });
  it("retains existing typed provider errors rather than converting pool/deadline semantics", async () => {
    const selected = sources(2); const expected = new TRPCError({ code: "TOO_MANY_REQUESTS", message: "Busy" });
    await expect(generateCourse360CatalogPage(++actor, { title: "Gardening", items: refs(selected) }, selected, async () => { throw expected; })).rejects.toBe(expected);
  });
});
