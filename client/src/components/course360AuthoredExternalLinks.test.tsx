import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { normalizeAuthoredLink } from "@shared/course360AuthoredLinks";
import { normalizeAuthoredHtmlLinks } from "@/lib/course360AuthoredHtmlLinks";
import { sanitize } from "@/lib/sanitize";

const fixture = vi.hoisted(() => ({ mutate: vi.fn(() => { throw new Error("Business mutations are forbidden"); }) }));
vi.mock("@/lib/trpc", () => {
  const endpoint = (): any => new Proxy({}, { get(_target, key) {
    if (key === "useQuery") return () => ({ data: undefined, isLoading: false });
    if (key === "useMutation") return () => ({ mutate: fixture.mutate, mutateAsync: fixture.mutate, isPending: false });
    if (key === "useUtils") return () => ({});
    return endpoint();
  } });
  return { trpc: endpoint() };
});
vi.mock("@/_core/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));
vi.mock("@/components/PromoCodeInput", () => ({ default: () => null }));
vi.mock("@/components/OrderBumpOffer", () => ({ default: () => null, OrderBumpOffer: () => null, OrderBumpInterstitial: () => null }));
vi.mock("@/components/CarouselBlock", () => ({ default: () => null }));
vi.mock("@/components/InlineCheckoutBlock", () => ({ default: () => null }));
vi.mock("@/components/MediaEmbedIframe", () => ({ MediaEmbedIframe: () => null }));
vi.mock("@/pages/AffiliateRedirect", () => ({ getStoredAffiliateCode: () => null }));

import { BlockPreview, ImageLinkWrapper, type Block } from "./BlockPreview";
import { RenderBlock, handleCtaBtnClick } from "@/pages/lms/CourseLanding";
import { renderBlockPreview } from "./PageBuilder";

afterEach(() => { cleanup(); vi.restoreAllMocks(); expect(fixture.mutate).not.toHaveBeenCalled(); });

const externals = [
  "example.com", "www.example.com", "docs.example.org/guide", "example.co.uk/a?x=1&next=%2Ftest#section",
  "school.example.app/path", "example.education/learn", "sub-domain.example.io:8443/path", "EXAMPLE.COM/CaseSensitive",
  "bücher.de/lesen", "xn--bcher-kva.de/a", "example.com./path", " example.com/path ",
  "例え.テスト/読む", "example.com/my guide?label=lesson one#intro",
];
const unchanged = [
  "https://example.com/a?x=1#part", "http://example.org/path", "HTTPS://EXAMPLE.COM", "//example.com/a",
  "/courses/example.com", "/p/contact?return=example.com#top", "./example.com", "../example.com", "#pricing", "?next=example.com",
  "mailto:person@example.com", "tel:+18005551212", "sms:+18005551212", "ftp://example.com/a", "blob:https://example.com/id",
  "data:text/plain,example.com", "courses/intro", "contact", "guide.pdf", "index.html", "image.png", "assets/app.js",
  "person@example.com", "user:password@example.com", "example.com@evil.example", "example.com\\evil", "bad domain.com", "example..com", "-bad.com", "example.com:99999", "javascript:alert(1)", "", "   ",
  "lesson.webm", "recording.mov", "notes.md", "calendar.ics", "book.epub", "archive.tar.gz",
];

describe("only recognizable bare domains receive HTTPS", () => {
  it.each(externals)("recognizes %s", value => { expect(normalizeAuthoredLink(value)).toBe(`https://${value.trim()}`); });
  it.each(unchanged)("preserves %s", value => { expect(normalizeAuthoredLink(value)).toBe(value); });
  it("handles missing values and never double-prefixes a normalized link", () => {
    expect(normalizeAuthoredLink(undefined)).toBe(""); expect(normalizeAuthoredLink(null)).toBe("");
    for (const input of externals) expect(normalizeAuthoredLink(normalizeAuthoredLink(input))).toBe(normalizeAuthoredLink(input));
  });
  it("does not depend on root, school, learn or custom hosting", () => {
    for (const host of ["course360.app", "school.course360.app", "learn.course360.app", "school.example"]) {
      const href = normalizeAuthoredLink("docs.example.org/help?a=1#top");
      expect(new URL(href, `https://${host}/courses/lesson`).href).toBe("https://docs.example.org/help?a=1#top");
    }
  });
});

describe("render-only HTML adapter", () => {
  it("normalizes anchors and image-map links while retaining content, targets, styles and internal links", () => {
    const original = '<p data-keep="yes"><a href="example.com/a?x=1&amp;y=2#top" target="_blank" rel="noopener" style="color:teal"><strong>External</strong></a><a href="#pricing">Internal</a><img src="images/logo.png"><map><area href="www.example.org"></map></p>';
    const output = normalizeAuthoredHtmlLinks(original);
    const container = document.createElement("div"); container.innerHTML = output;
    expect(container.querySelector("a")?.getAttribute("href")).toBe("https://example.com/a?x=1&y=2#top");
    expect(container.querySelector("a")?.getAttribute("target")).toBe("_blank");
    expect(container.querySelector("strong")?.textContent).toBe("External");
    expect(container.querySelectorAll("a")[1].getAttribute("href")).toBe("#pricing");
    expect(container.querySelector("img")?.getAttribute("src")).toBe("images/logo.png");
    expect(container.querySelector("area")?.getAttribute("href")).toBe("https://www.example.org");
    expect(original).not.toContain("https://");
  });
  it("returns byte-identical HTML if no destination changes", () => {
    const html = '<P class=preserve><a HREF="/courses/intro">Keep &copy; exactly</a><a href="mailto:a@example.com">Email</a></P>';
    expect(normalizeAuthoredHtmlLinks(html)).toBe(html);
  });
  it("keeps the DOMPurify boundary for dangerous schemes and event handlers", () => {
    const html = sanitize('<a href="javascript:alert(1)" onclick="alert(1)">Bad</a><a href="example.com">Good</a><script>bad()</script>');
    expect(html).not.toMatch(/javascript:|onclick|<script/); expect(html).toContain('href="https://example.com"');
  });
  it.each(["lesson.webm", "recording.mov", "notes.md", "calendar.ics", "book.epub", "archive.tar.gz"])("preserves relative file %s in raw and sanitized rendered HTML", destination => {
    const html = `<a href="${destination}" download>Download</a>`;
    expect(normalizeAuthoredHtmlLinks(html)).toBe(html);
    const output = document.createElement("div"); output.innerHTML = sanitize(html);
    expect(output.querySelector("a")?.getAttribute("href")).toBe(destination);
    expect(output.querySelector("a")?.hasAttribute("download")).toBe(true);
  });
  it.each(["example.com:8443/path?x=1#part", "example.com:443", "www.example.org:3000/"])("retains the recognized port-bearing external link %s through DOMPurify", destination => {
    const output = document.createElement("div");
    output.innerHTML = sanitize(`<a href="${destination}" onclick="alert(1)">Open</a>`);
    expect(output.querySelector("a")?.getAttribute("href")).toBe(`https://${destination}`);
    expect(output.querySelector("a")?.hasAttribute("onclick")).toBe(false);
  });
});

function landing(block: Block, onEnroll = vi.fn()) {
  return <RenderBlock block={block} course={{ id: 4, orgId: 7, title: "Fixture", sections: [] }} onEnroll={onEnroll} enrolling={false} ctaText="Enroll" price="$5.00" />;
}

describe("actual shared module and public landing renderers", () => {
  it.each([{}, { layout: "cards" }, { presentation: "catalog" }, { layout: "table", presentation: "catalog" }])("retains the actual legacy comparison table with flags %j and real imported link helpers", flags => {
    const block: Block = { id: "legacy-table", type: "comparison_table", data: {
      columns: [{ label: "First" }, { label: "Second" }],
      rows: [{ feature: "Retained feature", values: ["First value", "Second value"] }],
      ...flags,
    } };
    const original = JSON.stringify(block);
    const view = render(<BlockPreview block={block} />);
    expect(view.container.querySelector("table")).toBeTruthy();
    expect(view.container.querySelector("[data-catalog-card]")).toBeNull();
    expect(view.container.textContent).toContain("Retained feature");
    expect(JSON.stringify(block)).toBe(original);
  });
  it.each(["preview", "landing"])("%s renders existing rich-text anchors externally without changing source block", kind => {
    const block: Block = { id: "text", type: "text", data: { html: '<a href="docs.example.org/guide">Guide</a><a href="/courses/intro">Course</a>' } };
    const before = JSON.stringify(block);
    render(kind === "preview" ? <BlockPreview block={block} /> : landing(block));
    expect(screen.getByRole("link", { name: "Guide" }).getAttribute("href")).toBe("https://docs.example.org/guide");
    expect(screen.getByRole("link", { name: "Course" }).getAttribute("href")).toBe("/courses/intro");
    expect(JSON.stringify(block)).toBe(before);
  });
  it.each(["url", "download_file", "open_popup"])("image %s retains behavior and uses an external destination", behavior => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const data = { linkBehavior: behavior, linkUrl: "example.com/path", linkDownloadUrl: "files.example.com/report.pdf", linkPopupUrl: "popup.example.com/view", openInNewTab: false };
    const result = render(<ImageLinkWrapper d={data}><img alt="Fixture" /></ImageLinkWrapper>);
    const link = result.container.querySelector("a");
    if (behavior === "open_popup") { fireEvent.click(screen.getByRole("img")); expect(open.mock.calls[0][0]).toBe("https://popup.example.com/view"); }
    else { expect(link?.getAttribute("href")).toBe(behavior === "url" ? "https://example.com/path" : "https://files.example.com/report.pdf"); }
    if (behavior === "url") expect(link?.hasAttribute("target")).toBe(false);
    if (behavior === "download_file") expect(link?.hasAttribute("download")).toBe(true);
    expect(data.linkUrl).toBe("example.com/path");
  });
  it.each(["preview", "landing"])("%s hero's nested button dispatch normalizes URL and leaves checkout callback untouched", kind => {
    const open = vi.spyOn(window, "open").mockReturnValue(null); const onEnroll = vi.fn();
    const block: Block = { id: "hero", type: "hero", data: { headline: "Fixture", buttons: [{ text: "Visit website", behavior: "url", link: "example.com/enroll", color: "#179ca3", textColor: "#fff" }] } };
    render(kind === "preview" ? <BlockPreview block={block} onEnroll={onEnroll} /> : landing(block, onEnroll));
    fireEvent.click(screen.getByRole("button", { name: "Visit website" }));
    expect(open).toHaveBeenCalledWith("https://example.com/enroll", "_blank", "noopener,noreferrer");
    expect(onEnroll).not.toHaveBeenCalled(); expect(block.data.buttons[0].link).toBe("example.com/enroll");
  });
  it.each(["url", "open_popup", "download_file"])("rich CTA %s click delegates a normalized URL", action => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    render(<div onClick={e => handleCtaBtnClick(e)}><span data-cta-btn="1" data-action={action} data-link="example.com/a" data-popup="example.com/a" data-download="example.com/a"><strong>Open destination</strong></span></div>);
    fireEvent.click(screen.getByText("Open destination"));
    expect(open.mock.calls[0][0]).toBe("https://example.com/a");
  });
  it("direct-checkout and pricing-option CTA behavior does not become external navigation", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null); const enroll = vi.fn(); const option = vi.fn();
    render(<div onClick={e => handleCtaBtnClick(e, enroll, option)}><span data-cta-btn="1" data-action="direct_checkout">Enroll</span><span data-cta-btn="1" data-action="pricing_option" data-pricing-option="23">Option</span></div>);
    fireEvent.click(screen.getByText("Enroll")); fireEvent.click(screen.getByText("Option"));
    expect(enroll).toHaveBeenCalledOnce(); expect(option).toHaveBeenCalledWith(23); expect(open).not.toHaveBeenCalled();
  });
  it("native site/funnel button rendering recognizes the external domain", () => {
    const block = { id: "button", type: "button", visible: true, data: { text: "External button", url: "example.com/path" } };
    render(<>{renderBlockPreview(block as any)}</>);
    expect(screen.getByRole("link").getAttribute("href")).toBe("https://example.com/path");
    expect(block.data.url).toBe("example.com/path");
  });
});
