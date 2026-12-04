import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("./_core/llm", () => ({ invokeLLM: vi.fn(() => { throw new Error("Real provider forbidden"); }) }));
import { Course360CatalogAiPool, parseCourse360CatalogPageCopy, parseCourse360CatalogComparisonCopy, course360CatalogResponseText } from "./lib/course360CatalogGeneration";
const sources: any[] = [1, 2].map(id => ({ type: "course", id, orgId: 42, title: `Source ${id}`, href: `https://school.course360.app/courses/source-${id}`, description: "Known subject", features: [{ label: "Format", value: "Online course" }] }));
const bullets = ["Known subject", "Source overview", "Online course format"];
const page = () => ({ title: "Resource page", seoTitle: "Resource page", seoDescription: "Compare supplied resources", seoKeywords: "resource", headline: "Explore resources", introduction: "Explore these supplied subjects", closingHeadline: "Next steps", closingText: "View individual item details", items: sources.map(() => ({ summary: "Explore the supplied subject", featureBullets: bullets })) });
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (error: Error) => void; const promise = new Promise<T>((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; }
beforeEach(() => { vi.stubGlobal("fetch", vi.fn(() => { throw new Error("Network forbidden"); })); });
afterEach(() => { expect(fetch).not.toHaveBeenCalled(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("provider pool actual unsettled concurrency and honest deadlines", () => {
  it("shares global limit two, one per actor, and restores slots on success/failure", async () => {
    const pool = new Course360CatalogAiPool(1000); const a = deferred<number>(); const b = deferred<number>();
    const first = pool.run(1, () => a.promise); const second = pool.run(2, () => b.promise);
    await expect(pool.run(1, async () => 3)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    await expect(pool.run(3, async () => 3)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    a.resolve(1); await expect(first).resolves.toBe(1); b.reject(new Error("Mock failure")); await expect(second).rejects.toThrow("Mock failure");
    await expect(pool.run(3, async () => 3)).resolves.toBe(3);
  });
  it("deadline never falsely aborts and holds both provider slots until actual settlement", async () => {
    vi.useFakeTimers(); const pool = new Course360CatalogAiPool(10); const a = deferred<number>(); const b = deferred<number>();
    const first = pool.run(1, () => a.promise); const second = pool.run(2, () => b.promise);
    const firstCheck = expect(first).rejects.toMatchObject({ code: "TIMEOUT", message: expect.stringContaining("provider may still be finishing") });
    const secondCheck = expect(second).rejects.toMatchObject({ code: "TIMEOUT" });
    await vi.advanceTimersByTimeAsync(11); await Promise.all([firstCheck, secondCheck]);
    await expect(pool.run(3, async () => 3)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    a.resolve(1); b.reject(new Error("Late provider failure")); await Promise.resolve(); await Promise.resolve();
    await expect(pool.run(3, async () => 3)).resolves.toBe(3);
  });
  it("bounds actor attempts and allows a fresh time window", async () => {
    let now = 0; const pool = new Course360CatalogAiPool(1000, () => now);
    for (let i = 0; i < 4; i++) await pool.run(1, async () => i);
    await expect(pool.run(1, async () => 9)).rejects.toMatchObject({ code: "TOO_MANY_REQUESTS" });
    now = 300001; await expect(pool.run(1, async () => 9)).resolves.toBe(9);
  });
  it("releases a slot if provider synchronously throws", async () => {
    const pool = new Course360CatalogAiPool(1000);
    await expect(pool.run(1, () => { throw new Error("Mock sync failure"); })).rejects.toThrow("Mock sync failure");
    await expect(pool.run(1, async () => 2)).resolves.toBe(2);
  });
});
describe("strict positional page and module parser", () => {
  it("adds only trusted source refs and native cards to complete copy", () => {
    const draft = parseCourse360CatalogPageCopy(JSON.stringify(page()), sources);
    expect(draft.comparisonLayout).toBe("cards"); expect(draft.items.map(({ type, id }) => ({ type, id }))).toEqual([{ type: "course", id: 1 }, { type: "course", id: 2 }]);
  });
  it.each(["extra", "missing", "refs", "html", "url", "price", "features", "fences", "overflow"])("rejects malformed or unsafe full page %s", kind => {
    const copy: any = page();
    if (kind === "extra") copy.ctaUrl = "https://evil.example.com";
    if (kind === "missing") delete copy.closingText;
    if (kind === "refs") copy.items[0].id = 99;
    if (kind === "html") copy.headline = "<script>bad</script>";
    if (kind === "url") copy.introduction = "See https://evil.example.com";
    if (kind === "price") copy.closingText = "$50 discount";
    if (kind === "features") delete copy.items[0].featureBullets;
    const text = kind === "fences" ? `\`\`\`json\n${JSON.stringify(copy)}\n\`\`\`` : kind === "overflow" ? "x".repeat(35001) : JSON.stringify(copy);
    expect(() => parseCourse360CatalogPageCopy(text, sources)).toThrow("invalid or incomplete");
  });
  it("rejects count substitution, unknown item properties and full-page arrays for small modules", () => {
    expect(() => parseCourse360CatalogComparisonCopy(JSON.stringify({ items: [{ featureBullets: bullets }] }), sources)).toThrow();
    expect(() => parseCourse360CatalogComparisonCopy(JSON.stringify({ items: sources.map(() => ({ featureBullets: bullets, id: 999 })) }), sources)).toThrow();
  });
  it("rejects refusal, multiple choices, tool actions, non-text output and missing stop", () => {
    const good: any = { choices: [{ finish_reason: "stop", message: { content: "{}" } }] };
    for (const response of [{ choices: [] }, { choices: [good.choices[0], good.choices[0]] }, { choices: [{ ...good.choices[0], finish_reason: "length" }] }, { choices: [{ finish_reason: "stop", message: { content: "{}", refusal: "Denied" } }] }, { choices: [{ finish_reason: "stop", message: { content: [{ type: "text", text: "{}" }] } }] }]) expect(() => course360CatalogResponseText(response as any)).toThrow();
  });
});
