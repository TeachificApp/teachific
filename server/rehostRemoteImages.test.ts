import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("node:dns/promises", () => ({
  lookup: vi.fn(async (host: string) => [{ address: host === "internal.example" ? "10.0.0.5" : "93.184.216.34" }]),
}));
vi.mock("./storage", () => ({
  storagePut: vi.fn(async (key: string) => ({ key, url: `/storage/${key}` })),
  resolveObjectStorageConfig: () => ({ publicUrl: "https://cdn.course360.test" }),
  storageKeyFromAppPath: (url: string) => (url.startsWith("/storage/") ? url.slice(9) : undefined),
}));

import { rehostRemoteImages } from "./lib/rehostRemoteImages";

describe("rehost pasted images", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn(async (url: URL) => {
      if (String(url).includes("expired")) return new Response("no", { status: 403 });
      return new Response(new Uint8Array([137, 80, 78, 71]), { status: 200, headers: { "content-type": "image/png" } });
    }));
  });

  it("copies ChatGPT images into our storage and leaves our own and unreachable ones alone", async () => {
    const html = '<p>Diagram</p><img src="https://files.oaiusercontent.com/file-abc?se=1&amp;sig=xyz" alt="heart"><img src="https://cdn.course360.test/a.png"><img src="https://files.oaiusercontent.com/expired.png"><img src="https://internal.example/secret.png">';
    const result = await rehostRemoteImages(html, "rich-text");
    expect(result.copied).toBe(1);
    expect(result.failed).toBe(2);
    expect(result.html).toMatch(/<img src="\/storage\/rich-text\/rich-text\/pasted-\d+-[a-z0-9]+\.png" alt="heart">/);
    expect(result.html).toContain('src="https://cdn.course360.test/a.png"');
    expect(result.html).toContain('src="https://internal.example/secret.png"');
    expect((fetch as any).mock.calls.some(([url]: [URL]) => String(url).includes("internal.example"))).toBe(false);
  });
});
