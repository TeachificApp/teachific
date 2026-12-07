import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { generateCreatorConfiguredImageBytes, creatorImageProviderStatus } from "./course360CreatorImageProvider";
import { verifyCreatorImageBytes, decodeCreatorImageBase64, CREATOR_IMAGE_MAX_RESPONSE, CREATOR_IMAGE_MAX_BYTES } from "./course360CreatorImageBytes";
import { fixturePng, fixtureChunk } from "./course360CreatorImageTestFixtures";
const envKeys = ["OPENAI_API_KEY", "OPENAI_BASE_URL", "OPENAI_API_BASE", "OPENAI_IMAGE_MODEL", "OPENAI_IMAGE_SIZE"];
let originals: Record<string, string | undefined> = {};
const body = () => JSON.stringify({ created: 1, data: [{ b64_json: fixturePng().toString("base64") }] });
const response = (value = body(), headers: Record<string, string> = {}) => new Response(value, { headers: { "content-type": "application/json", ...headers } });
beforeEach(() => { originals = Object.fromEntries(envKeys.map(k => [k, process.env[k]])); for (const k of envKeys) delete process.env[k]; process.env.OPENAI_API_KEY = "synthetic-key"; process.env.OPENAI_IMAGE_MODEL = "image-model"; vi.stubGlobal("fetch", vi.fn(async () => response())); });
afterEach(() => { for (const k of envKeys) if (originals[k] === undefined) delete process.env[k]; else process.env[k] = originals[k]; vi.unstubAllGlobals(); vi.useRealTimers(); });
describe("Creator OpenAI byte-only image adapter", () => {
  it("calls the OpenAI Images API with the configured model and key, and never uploads", async () => {
    const image = await generateCreatorConfiguredImageBytes("Literal prompt", AbortSignal.timeout(1000)); expect(image.bytes).toEqual(fixturePng()); expect(image).toMatchObject({ width: 2, height: 2, mimeType: "image/png" });
    const [url, options] = vi.mocked(fetch).mock.calls[0]; expect(url).toBe("https://api.openai.com/v1/images/generations"); expect(options).toMatchObject({ method: "POST", redirect: "error", headers: { authorization: "Bearer synthetic-key", accept: "application/json" } }); expect(JSON.parse(String(options?.body))).toEqual({ model: "image-model", prompt: "Literal prompt", n: 1, size: "1024x1024", output_format: "png" }); expect(options?.signal).toBeInstanceOf(AbortSignal); expect(fetch).toHaveBeenCalledOnce();
  });
  it("configuration status is honest and never requests a catalog/provider", () => { expect(creatorImageProviderStatus()).toMatchObject({ available: true, configured: true }); delete process.env.OPENAI_API_KEY; expect(creatorImageProviderStatus()).toMatchObject({ available: false }); expect(fetch).not.toHaveBeenCalled(); });
  it("rejects missing/unsafe configuration and empty/oversized prompt before any HTTP", async () => {
    for (const url of ["http://openai.invalid", "https://user:pass@openai.invalid"]) { process.env.OPENAI_BASE_URL = url; await expect(generateCreatorConfiguredImageBytes("p", AbortSignal.timeout(1000))).rejects.toThrow(); }
    delete process.env.OPENAI_BASE_URL; delete process.env.OPENAI_API_KEY; await expect(generateCreatorConfiguredImageBytes("p", AbortSignal.timeout(1000))).rejects.toThrow(); process.env.OPENAI_API_KEY = "key"; for (const p of ["", " ", "x".repeat(4001)]) await expect(generateCreatorConfiguredImageBytes(p, AbortSignal.timeout(1000))).rejects.toThrow(); expect(fetch).not.toHaveBeenCalled();
  });
  it("rejects error/redirect/URL-only/unknown response without unchecked URL fetching or retries", async () => {
    const redirect = response(); Object.defineProperty(redirect, "redirected", { value: true });
    for (const value of [new Response("private-error-detail", { status: 500 }), redirect, response(JSON.stringify({ data: [{ url: "https://169.254.169.254/secret" }] })), response(JSON.stringify({ data: [] })), response(JSON.stringify({ error: { message: "bad" } }))]) { vi.mocked(fetch).mockResolvedValueOnce(value); await expect(generateCreatorConfiguredImageBytes("p", AbortSignal.timeout(1000))).rejects.toThrow(); }
    expect(fetch).toHaveBeenCalledTimes(5);
  });
  it("strictly checks JSON MIME/encoding/content-length and actual response byte count", async () => {
    for (const value of [response(body(), { "content-type": "text/html" }), response(body(), { "content-encoding": "gzip" }), response(body(), { "content-length": "NaN" }), response(body(), { "content-length": String(CREATOR_IMAGE_MAX_RESPONSE + 1) }), response(body(), { "content-length": "1" }), response("{broken"), response(""), response("x".repeat(CREATOR_IMAGE_MAX_RESPONSE + 1))]) { vi.mocked(fetch).mockResolvedValueOnce(value); await expect(generateCreatorConfiguredImageBytes("p", AbortSignal.timeout(1000))).rejects.toThrow(); }
    vi.mocked(fetch).mockResolvedValueOnce(response(body(), { "content-length": String(Buffer.byteLength(body())) })); expect((await generateCreatorConfiguredImageBytes("p", AbortSignal.timeout(1000))).bytes).toEqual(fixturePng());
  });
  it("cancels an in-flight body reader and rejects late bytes", async () => {
    const cancel = vi.fn(); const stream = new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"data":')); }, cancel }); vi.mocked(fetch).mockResolvedValueOnce(new Response(stream, { headers: { "content-type": "application/json" } }));
    const controller = new AbortController(); const work = generateCreatorConfiguredImageBytes("p", controller.signal); await Promise.resolve(); await Promise.resolve(); controller.abort(); await expect(work).rejects.toThrow(); expect(cancel).toHaveBeenCalledOnce();
  });
  it("pre-aborted requests do not call the provider and failed requests never fabricate output", async () => { const c = new AbortController(); c.abort(); await expect(generateCreatorConfiguredImageBytes("p", c.signal)).rejects.toThrow(); expect(fetch).not.toHaveBeenCalled(); vi.mocked(fetch).mockRejectedValueOnce(new Error("network-secret")); await expect(generateCreatorConfiguredImageBytes("p", AbortSignal.timeout(1000))).rejects.toMatchObject({ code: "TIMEOUT" }); expect(fetch).toHaveBeenCalledOnce(); });
  it("selects the fixed 120-second adapter deadline and propagates its abort to the real fetch boundary", async () => {
    const deadline = new AbortController(), timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(deadline.signal);
    let begin!: () => void; const ready = new Promise<void>(resolve => { begin = resolve; });
    vi.mocked(fetch).mockImplementationOnce(async (_url, options) => new Promise((_resolve, reject) => { options!.signal!.addEventListener("abort", () => reject(new Error("deadline")), { once: true }); begin(); }));
    const work = generateCreatorConfiguredImageBytes("p", new AbortController().signal), rejected = expect(work).rejects.toMatchObject({ code: "TIMEOUT" }); await ready;
    expect(timeout).toHaveBeenCalledWith(120_000); deadline.abort(); await rejected; expect(fetch).toHaveBeenCalledOnce(); timeout.mockRestore();
  });
});
describe("Creator strict verified inline PNG bytes", () => {
  it("rejects noncanonical/invalid/oversized base64 before accepting bytes", () => { for (const value of ["", "a==", "a===", "iVBORw0KGgo=\n", "A".repeat(Math.ceil(CREATOR_IMAGE_MAX_BYTES / 3) * 4 + 4)]) expect(() => decodeCreatorImageBase64(value, "image/png")).toThrow(); });
  it("accepts the actual 8 MiB limit with stack-safe canonical base64 and bounded valid PNG chunks", () => {
    const small = fixturePng(), padding = Buffer.alloc(CREATOR_IMAGE_MAX_BYTES - small.length - 12, 65);
    const large = Buffer.concat([small.subarray(0, 33), fixtureChunk("tEXt", padding), small.subarray(33)]);
    expect(large.length).toBe(CREATOR_IMAGE_MAX_BYTES); expect(decodeCreatorImageBase64(large.toString("base64"), "image/png").bytes.equals(large)).toBe(true);
  });
  it("rejects MIME/signature mismatch, unknown formats, corrupt CRC, truncation and trailing content", () => {
    const corrupt = Buffer.from(fixturePng()); corrupt[40] ^= 1;
    for (const [bytes, mime] of [[fixturePng(), "image/jpeg"], [Buffer.alloc(80), "image/png"], [corrupt, "image/png"], [fixturePng().subarray(0, 60), "image/png"], [Buffer.concat([fixturePng(), Buffer.from("extra")]), "image/png"]] as const) expect(() => verifyCreatorImageBytes(bytes, mime)).toThrow();
  });
  it("rejects dimension/decoded size/bitdepth/interlace/filter and pixel-count mismatch", () => {
    for (const image of [fixturePng(0, 1), fixturePng(4097, 1), fixturePng(3000, 3000), fixturePng(2, 2, { bitDepth: 16 }), fixturePng(2, 2, { interlace: 1 }), fixturePng(2, 2, { filter: 5 }), fixturePng(2, 2, { pixels: Buffer.alloc(100) }), fixturePng(2, 2, { pixels: Buffer.alloc(1) })]) expect(() => verifyCreatorImageBytes(image, "image/png")).toThrow();
  });
  it("rejects animation and unknown critical chunks with valid CRC", () => { const png = fixturePng(); for (const name of ["acTL", "BADD"]) { const bytes = Buffer.concat([png.subarray(0, 33), fixtureChunk(name, Buffer.alloc(8)), png.subarray(33)]); expect(() => verifyCreatorImageBytes(bytes, "image/png")).toThrow(); } });
});
