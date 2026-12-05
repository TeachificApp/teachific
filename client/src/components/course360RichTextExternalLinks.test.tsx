import React from "react";
import type { Editor } from "@tiptap/core";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

// Only organization/provider dependencies and the unrelated emoji picker are isolated.
// RichTextEditor, its actual TipTap extensions/commands, Radix dialogs, and RichTextDisplay remain live.
vi.mock("@/hooks/useOrgScope", () => ({ useOrgScope: () => ({ orgId: 7, orgs: [{ id: 7, slug: "fixture-school" }] }) }));
vi.mock("@/lib/trpc", () => ({ trpc: {
  lmsAdmin: { listPricingOptions: { useQuery: () => ({ data: [] }) } },
  funnel: { listAllProducts: { useQuery: () => ({ data: [] }) } },
} }));
vi.mock("@emoji-mart/react", () => ({ default: () => null }));

import RichTextEditor, { RichTextContent, RichTextDisplay } from "./RichTextEditor";

beforeAll(() => {
  // jsdom has no layout; provide only geometry used by ProseMirror's focus/scroll code.
  const rect = () => ({ x: 0, y: 0, top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) });
  if (!Range.prototype.getBoundingClientRect) Range.prototype.getBoundingClientRect = rect;
  if (!Range.prototype.getClientRects) Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
});
afterEach(() => cleanup());

async function renderEditor(value = "<p>Read more</p>") {
  const onChange = vi.fn();
  const view = render(<RichTextEditor value={value} onChange={onChange} />);
  await waitFor(() => expect(view.container.querySelector(".tiptap")).not.toBeNull());
  const editor = (view.container.querySelector(".tiptap") as HTMLElement & { editor: Editor }).editor;
  expect(editor).toBeTruthy();
  // The pre-existing setEditable effect emits onUpdate even without a document edit.
  // Preserve that baseline behavior, but never let its call satisfy command assertions.
  const mountChanges = onChange.mock.calls.map(([html]) => html as string);
  onChange.mockClear();
  return { ...view, editor, onChange, mountChanges };
}

async function insertLink(destination: string) {
  const view = await renderEditor();
  act(() => { view.editor.commands.setTextSelection({ from: 1, to: 10 }); });
  fireEvent.mouseDown(screen.getByTitle("Insert / edit link"));
  const dialog = screen.getByRole("dialog");
  fireEvent.change(within(dialog).getByPlaceholderText("https://example.com"), { target: { value: destination } });
  fireEvent.click(within(dialog).getByRole("button", { name: /^Insert Link$/ }));
  await waitFor(() => expect(view.onChange).toHaveBeenCalled());
  return view;
}

describe("real RichTextEditor link insertion", () => {
  it.each([
    ["example.com/path?x=1#read", "https://example.com/path?x=1#read"],
    ["www.example.org", "https://www.example.org"],
    ["https://secure.example/path", "https://secure.example/path"],
    ["http://legacy.example/path", "http://legacy.example/path"],
    ["//cdn.example/path", "//cdn.example/path"],
    ["/courses/native-course?orgSlug=fixture-school", "/courses/native-course?orgSlug=fixture-school"],
    ["./lesson", "./lesson"],
    ["../checkout", "../checkout"],
    ["?pricing=7", "?pricing=7"],
    ["#pricing", "#pricing"],
    ["lessons/introduction", "lessons/introduction"],
    ["checkout", "checkout"],
    ["guide.pdf", "guide.pdf"],
    ["mailto:hello@example.com", "mailto:hello@example.com"],
    ["tel:+15555550123", "tel:+15555550123"],
  ])("inserting %s emits the intended href %s", async (destination, expected) => {
    const view = await insertLink(destination);
    const anchor = view.container.querySelector(".tiptap a")!;
    expect(anchor.getAttribute("href")).toBe(expected);
    expect(view.editor.getAttributes("link").href).toBe(expected);
    expect(view.onChange.mock.calls.at(-1)?.[0]).toContain(`href="${expected.replaceAll("&", "&amp;")}"`);
    if (expected.startsWith("https://")) expect((anchor as HTMLAnchorElement).origin).not.toBe(window.location.origin);
  });

  it("uses HTTPS for the real configured extension but never normalizes an existing stored href on mount", async () => {
    const original = '<p><a href="example.com/old">Old link</a></p>';
    const view = await renderEditor(original);
    expect(view.editor.extensionManager.extensions.find(extension => extension.name === "link")?.options.defaultProtocol).toBe("https");
    expect(view.container.querySelector(".tiptap a")?.getAttribute("href")).toBe("example.com/old");
    expect(view.mountChanges.every(html => html.includes('href="example.com/old"') && !html.includes('href="https://example.com/old"'))).toBe(true);
    expect(view.onChange).not.toHaveBeenCalled();
    expect(original).toBe('<p><a href="example.com/old">Old link</a></p>');
  });

  it("automatically links a typed domain with HTTPS through the actual ProseMirror plugin", async () => {
    const view = await renderEditor("<p></p>");
    act(() => { view.editor.view.dispatch(view.editor.state.tr.insertText("example.com ")); });
    await waitFor(() => expect(view.container.querySelector(".tiptap a")?.getAttribute("href")).toBe("https://example.com"));
    expect(view.onChange.mock.calls.at(-1)?.[0]).toContain('href="https://example.com"');
  });

  it.each(["javascript:alert(1)", "data:text/html,unsafe", "vbscript:msgbox(1)", "javascript\n:alert(1)"])("retains TipTap's rejection of unsafe explicit scheme %j", async destination => {
    const view = await renderEditor();
    act(() => {
      view.editor.commands.setTextSelection({ from: 1, to: 10 });
      expect(view.editor.commands.setLink({ href: destination })).toBe(false);
    });
    expect(view.container.querySelector(".tiptap a")).toBeNull();
  });

  it("still removes an existing link through the actual dialog command", async () => {
    const view = await renderEditor('<p><a href="https://example.com">Read more</a></p>');
    act(() => { view.editor.commands.setTextSelection({ from: 1, to: 10 }); });
    fireEvent.mouseDown(screen.getByTitle("Insert / edit link"));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: /^Remove link$/ }));
    await waitFor(() => expect(view.container.querySelector(".tiptap a")).toBeNull());
    expect(view.editor.getText()).toBe("Read more");
    expect(view.onChange.mock.calls.at(-1)?.[0]).toBe("<p>Read more</p>");
  });

  it("normalizes a new URL CTA through the real custom TipTap node", async () => {
    const view = await renderEditor("<p></p>");
    fireEvent.mouseDown(screen.getByTitle("Insert CTA button"));
    const dialog = screen.getByRole("dialog");
    fireEvent.change(within(dialog).getByPlaceholderText("https://example.com"), { target: { value: "www.example.org/enroll" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /^Insert Button$/ }));
    await waitFor(() => expect(view.container.querySelector(".tiptap [data-cta-btn]")).not.toBeNull());
    const button = view.container.querySelector(".tiptap [data-cta-btn]")!;
    expect(button.getAttribute("data-link")).toBe("https://www.example.org/enroll");
    expect(button.getAttribute("data-action")).toBe("url");
    expect(button.textContent).toBe("Click Here");
    expect(view.onChange.mock.calls.at(-1)?.[0]).toContain('data-link="https://www.example.org/enroll"');
  });
});

describe("actual RichTextDisplay rendered copy", () => {
  it("normalizes old authored anchors while retaining formatting, content and unrelated DOM", () => {
    const original = '<h2>Learning resources</h2><p><strong>Important</strong> <a href="example.com/read?x=1&amp;y=2#lesson" target="_blank" rel="noopener" title="Read">Read</a> <a href="www.example.org">More</a></p><table><tbody><tr><td>Unchanged</td></tr></tbody></table>';
    const unrelated = document.createElement("a");
    unrelated.setAttribute("href", "outside.example/path");
    document.body.append(unrelated);
    try {
      const view = render(<RichTextDisplay html={original} className="fixture-content" />);
      const anchors = view.container.querySelectorAll("a");
      expect(anchors[0].getAttribute("href")).toBe("https://example.com/read?x=1&y=2#lesson");
      expect(anchors[1].getAttribute("href")).toBe("https://www.example.org");
      expect((anchors[0] as HTMLAnchorElement).origin).toBe("https://example.com");
      expect(anchors[0].getAttribute("target")).toBe("_blank");
      expect(anchors[0].getAttribute("rel")).toBe("noopener");
      expect(anchors[0].getAttribute("title")).toBe("Read");
      expect(view.container.querySelector("strong")?.textContent).toBe("Important");
      expect(view.container.querySelector("td")?.textContent).toBe("Unchanged");
      expect(view.container.firstElementChild?.classList.contains("fixture-content")).toBe(true);
      expect(unrelated.getAttribute("href")).toBe("outside.example/path");
      expect(original).toContain('href="example.com/read?x=1&amp;y=2#lesson"');
    } finally { unrelated.remove(); }
  });

  it.each([
    "/courses/native-course?orgSlug=fixture-school", "./lesson", "../checkout", "?pricing=7", "#pricing", "lessons/introduction", "guide.pdf",
    "https://secure.example/path", "http://legacy.example/path", "//cdn.example/path", "mailto:hello@example.com", "tel:+15555550123",
  ])("preserves rendered intentional destination %s", destination => {
    const html = `<p><a href="${destination}">Keep</a></p>`;
    const view = render(<RichTextDisplay content={html} />);
    expect(view.container.querySelector("a")?.getAttribute("href")).toBe(destination);
    expect(view.container.firstElementChild?.innerHTML).toBe(html);
  });

  it("normalizes only URL-like CTA attributes and keeps email, phone, anchor, embed and checkout metadata", () => {
    const html = '<p>' + [
      '<span data-cta-btn data-action="url" data-link="example.com/enroll" style="color: red">URL</span>',
      '<span data-cta-btn data-link="www.example.org/default">Default URL</span>',
      '<span data-cta-btn data-action="open_popup" data-popup="video.example.com/watch">Video</span>',
      '<span data-cta-btn data-action="download_file" data-download="files.example.com/guide.pdf">Download</span>',
      '<span data-cta-btn data-action="send_email" data-email="hello@example.com" data-link="unused.example.com">Email</span>',
      '<span data-cta-btn data-action="phone" data-phone="+15555550123">Phone</span>',
      '<span data-cta-btn data-action="scroll_to_section" data-anchor="pricing">Scroll</span>',
      '<span data-cta-btn data-action="direct_checkout" data-checkout-type="course" data-checkout-id="41">Checkout</span>',
      '<span data-cta-btn data-action="pricing_option" data-pricing-option="7">Pricing</span>',
      '<span data-cta-btn data-action="open_popup" data-popup="&lt;iframe src=&quot;https://video.example/embed&quot;&gt;&lt;/iframe&gt;">Embed</span>',
      '<span data-cta-btn data-action="url" data-link="/checkout?courseId=41">Internal</span>',
    ].join("") + '</p>';
    const view = render(<RichTextDisplay html={html} />);
    const buttons = view.container.querySelectorAll("[data-cta-btn]");
    expect(buttons[0].getAttribute("data-link")).toBe("https://example.com/enroll");
    expect(buttons[0].getAttribute("style")).toBe("color: red");
    expect(buttons[1].getAttribute("data-link")).toBe("https://www.example.org/default");
    expect(buttons[2].getAttribute("data-popup")).toBe("https://video.example.com/watch");
    expect(buttons[3].getAttribute("data-download")).toBe("https://files.example.com/guide.pdf");
    expect(buttons[4].getAttribute("data-email")).toBe("hello@example.com");
    expect(buttons[4].getAttribute("data-link")).toBe("unused.example.com");
    expect(buttons[5].getAttribute("data-phone")).toBe("+15555550123");
    expect(buttons[6].getAttribute("data-anchor")).toBe("pricing");
    expect(buttons[7].getAttribute("data-checkout-type")).toBe("course");
    expect(buttons[7].getAttribute("data-checkout-id")).toBe("41");
    expect(buttons[8].getAttribute("data-pricing-option")).toBe("7");
    expect(buttons[9].getAttribute("data-popup")).toBe('<iframe src="https://video.example/embed"></iframe>');
    expect(buttons[10].getAttribute("data-link")).toBe("/checkout?courseId=41");
    expect(html).toContain('data-link="example.com/enroll"');
    expect(html).not.toContain('data-link="https://example.com/enroll"');
  });

  it("updates corrected links when props change and handles empty-to-populated transitions", () => {
    const view = render(<RichTextDisplay html="" />);
    expect(view.container.innerHTML).toBe("");
    view.rerender(<RichTextDisplay html='<a href="first.example/path">First</a><span data-cta-btn data-link="first.example/cta">Go</span>' />);
    expect(view.container.querySelector("a")?.getAttribute("href")).toBe("https://first.example/path");
    expect(view.container.querySelector("[data-cta-btn]")?.getAttribute("data-link")).toBe("https://first.example/cta");
    view.rerender(<RichTextDisplay html='<a href="second.example/path">Second</a><span data-cta-btn data-link="second.example/cta">Next</span>' />);
    expect(view.container.querySelector("a")?.getAttribute("href")).toBe("https://second.example/path");
    expect(view.container.querySelector("[data-cta-btn]")?.getAttribute("data-link")).toBe("https://second.example/cta");
    view.rerender(<RichTextDisplay html="" />);
    expect(view.container.innerHTML).toBe("");
  });

  it("retains html-over-content precedence and the backward-compatible alias", () => {
    const view = render(<RichTextDisplay html='<a href="preferred.example">Preferred</a>' content='<a href="ignored.example">Ignored</a>' />);
    expect(view.container.querySelector("a")?.getAttribute("href")).toBe("https://preferred.example");
    view.rerender(<RichTextContent html='<a href="alias.example">Alias</a>' />);
    expect(view.container.querySelector("a")?.getAttribute("href")).toBe("https://alias.example");
    view.rerender(<RichTextDisplay html="" content="Ignored" />);
    expect(view.container.innerHTML).toBe("");
  });
});
