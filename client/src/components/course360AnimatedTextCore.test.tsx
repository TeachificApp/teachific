import React, { useState } from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import AnimatedTextBlock, { AnimatedTextBlock as NamedBlock } from "./AnimatedTextBlock";
import AnimatedTextSettings, { AnimatedTextSettings as NamedSettings } from "./AnimatedTextSettings";
import {
  ANIMATED_TEXT_ADDONS, ANIMATED_TEXT_ANIMATIONS, ANIMATED_TEXT_EFFECTS,
  ANIMATED_TEXT_SCHOOL_COLOR, createAnimatedTextDefaults, normalizeAnimatedTextData,
  normalizeAnimatedTextColor, splitAnimatedTextGraphemes,
} from "../../../shared/course360AnimatedText";

let reduced = false;
let mediaChange: (() => void) | undefined;
let hidden = false;
beforeEach(() => {
  vi.useFakeTimers();
  reduced = false;
  hidden = false;
  mediaChange = undefined;
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  vi.stubGlobal("matchMedia", vi.fn(() => ({
    get matches() { return reduced; }, media: "(prefers-reduced-motion: reduce)",
    addEventListener: vi.fn((_event, listener) => { mediaChange = listener; }),
    removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn(),
  })));
});
afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
});
const advance = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const current = (container: HTMLElement) => container.querySelector<HTMLElement>("[data-animated-text-line]")!;
const phase = (container: HTMLElement) => current(container)?.dataset.atPhase;
const cycling = { lines: ["First", "Second", "Third"], durationMs: 150, holdMs: 500 };

function SettingsHarness({ initial, onEdit = () => {} }: { initial: Record<string, any>; onEdit?: (data: Record<string, any>) => void }) {
  const [data, setData] = useState(initial);
  return <AnimatedTextSettings data={data} onChange={next => { onEdit(next); setData(next); }} />;
}

describe("Animated Text shared contract", () => {
  it("exports named and default components", () => {
    expect(NamedBlock).toBe(AnimatedTextBlock);
    expect(NamedSettings).toBe(AnimatedTextSettings);
  });
  it("returns fresh defaults and arrays with the agreed contract", () => {
    const a = createAnimatedTextDefaults();
    const b = createAnimatedTextDefaults();
    expect(a).toEqual({
      lines: ["Your knowledge. Your next chapter."], animation: "fade", animateOn: "both",
      durationMs: 600, holdMs: 2400, intensity: 50, addon: "none", effect: "none",
      textColor: "", effectColor: "", bgColor: "transparent", fontSize: 48, fontWeight: 700,
      fontFamily: "inherit", align: "center", letterSpacing: 0, lineHeight: 1.2,
      paddingX: 20, paddingY: 32, effectSize: 12, effectOpacity: 100, roundness: 12,
    });
    expect(a).not.toBe(b);
    expect(a.lines).not.toBe(b.lines);
    a.lines.push("Mutated");
    expect(b.lines).toHaveLength(1);
  });
  it("clamps numbers, normalizes allowlists, and preserves unknown metadata", () => {
    const visibility = { desktop: false };
    const input = { lines: ["", "Hello", null, 7], animation: "bad evil", effect: "glow;bad", addon: "x", animateOn: "unknown", fontFamily: "evil", align: "invalid", durationMs: -1, holdMs: 20000, fontSize: Infinity, intensity: 300, paddingX: -3, effectOpacity: 400, fontWeight: "900", visibility, custom: "untouched" };
    const normalized = normalizeAnimatedTextData(input);
    expect(normalized).toMatchObject({ lines: ["", "Hello"], animation: "fade", effect: "none", addon: "none", animateOn: "both", fontFamily: "inherit", align: "center", durationMs: 150, holdMs: 15000, fontSize: 48, intensity: 100, paddingX: 0, effectOpacity: 100, fontWeight: 900, visibility, custom: "untouched" });
    expect(normalized.lines).not.toBe(input.lines);
    expect(input.lines).toHaveLength(4);
    expect(normalizeAnimatedTextData(null).lines).toEqual(createAnimatedTextDefaults().lines);
    expect(normalizeAnimatedTextData({ durationMs: "", holdMs: NaN }).durationMs).toBe(600);
  });
  it("bounds every typography and effect numeric setting", () => {
    expect(normalizeAnimatedTextData({ fontSize: 999, fontWeight: 0, letterSpacing: -9, lineHeight: 9, paddingY: 999, effectSize: 999, roundness: -3 })).toMatchObject({ fontSize: 160, fontWeight: 100, letterSpacing: -3, lineHeight: 3, paddingY: 240, effectSize: 80, roundness: 0 });
    expect(normalizeAnimatedTextData({ durationMs: 9999, holdMs: 0, intensity: -1 })).toMatchObject({ durationMs: 2500, holdMs: 500, intensity: 0 });
  });
  it("rejects arbitrary CSS expressions while allowing authored colors", () => {
    for (const color of ["url(https://example.test)", "red; position:fixed", "var(--evil)", "expression(alert(1))", "<script>"]) expect(normalizeAnimatedTextColor(color)).toBe("");
    for (const color of ["#24abbc", "#fff", "#ffffff88", "rgb(2, 30, 40)", "hsl(180 40% 50%)", "transparent", "navy"]) expect(normalizeAnimatedTextColor(color)).toBe(color);
  });
  it("segments unicode and complex emoji without splitting authored graphemes", () => {
    expect(splitAnimatedTextGraphemes("A👨‍👩‍👧‍👦e\u0301🇯🇵")).toEqual(["A", "👨‍👩‍👧‍👦", "e\u0301", "🇯🇵"]);
    expect(splitAnimatedTextGraphemes("").length).toBe(0);
  });
});

describe("Animated Text renderer lifecycle", () => {
  it("runs enter, hold, exit, then the next line, exactly one current visual", () => {
    const { container } = render(<AnimatedTextBlock data={cycling} blockId="block-a" />);
    expect(container.querySelector("[data-animated-text]" )?.getAttribute("data-block-id")).toBe("block-a");
    expect(current(container).textContent).toBe("First");
    expect(phase(container)).toBe("enter");
    advance(150); expect(phase(container)).toBe("hold");
    advance(500); expect(phase(container)).toBe("exit");
    expect(current(container).textContent).toBe("First");
    advance(149); expect(current(container).textContent).toBe("First");
    advance(1); expect(current(container).textContent).toBe("Second");
    expect(phase(container)).toBe("enter");
    advance(150); advance(500); advance(150); expect(current(container).textContent).toBe("Third");
    advance(150); advance(500); advance(150); expect(current(container).textContent).toBe("First");
    expect(container.querySelectorAll("[data-animated-text-line]")).toHaveLength(1);
    expect(screen.getAllByRole("listitem").map(item => item.textContent)).toEqual(cycling.lines);
    expect(container.querySelector("[aria-live]" )).toBeNull();
  });
  it("loops a single line, not merely the first entrance", () => {
    const { container } = render(<AnimatedTextBlock data={{ ...cycling, lines: ["Only"] }} />);
    const firstNode = current(container);
    advance(150); advance(500); expect(phase(container)).toBe("exit");
    advance(150);
    expect(phase(container)).toBe("enter");
    expect(current(container).textContent).toBe("Only");
    expect(current(container)).not.toBe(firstNode);
    expect(vi.getTimerCount()).toBe(1);
  });
  it("pauses and resumes the remaining hold time and CSS animation state", () => {
    const { container } = render(<AnimatedTextBlock data={cycling} />);
    advance(150); advance(200);
    fireEvent.click(screen.getByRole("button", { name: /^Pause animation$/ }));
    expect(vi.getTimerCount()).toBe(0);
    expect(current(container).style.animationPlayState).toBe("paused");
    expect(screen.getByRole("button", { name: /^Resume animation$/ }).getAttribute("aria-pressed")).toBe("true");
    advance(5000); expect(phase(container)).toBe("hold");
    fireEvent.click(screen.getByRole("button", { name: /^Resume animation$/ }));
    advance(299); expect(phase(container)).toBe("hold");
    advance(1); expect(phase(container)).toBe("exit");
  });
  it("pauses mid-entry and continues without restarting the elapsed time", () => {
    const { container } = render(<AnimatedTextBlock data={cycling} />);
    advance(50);
    fireEvent.click(screen.getByRole("button", { name: /^Pause animation$/ }));
    advance(5000);
    fireEvent.click(screen.getByRole("button", { name: /^Resume animation$/ }));
    advance(99); expect(phase(container)).toBe("enter");
    advance(1); expect(phase(container)).toBe("hold");
  });
  it("automatically pauses in a hidden tab without losing user pause", () => {
    const { container } = render(<AnimatedTextBlock data={cycling} />);
    advance(50);
    act(() => { hidden = true; document.dispatchEvent(new Event("visibilitychange")); });
    expect(vi.getTimerCount()).toBe(0);
    advance(5000); expect(phase(container)).toBe("enter");
    act(() => { hidden = false; document.dispatchEvent(new Event("visibilitychange")); });
    advance(100); expect(phase(container)).toBe("hold");
    fireEvent.click(screen.getByRole("button", { name: /^Pause animation$/ }));
    act(() => { hidden = true; document.dispatchEvent(new Event("visibilitychange")); });
    act(() => { hidden = false; document.dispatchEvent(new Event("visibilitychange")); });
    expect(vi.getTimerCount()).toBe(0);
  });
  it("cleans its timer and visibility listener on unmount", () => {
    const remove = vi.spyOn(document, "removeEventListener");
    const { unmount } = render(<AnimatedTextBlock data={cycling} />);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    expect(remove).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
    remove.mockRestore();
  });
  it("resets from line one on authored sequence changes but ignores metadata edits", () => {
    const { container, rerender } = render(<AnimatedTextBlock data={cycling} />);
    advance(150); advance(500); advance(150);
    expect(current(container).textContent).toBe("Second");
    rerender(<AnimatedTextBlock data={{ ...cycling, lines: ["New", "Next"] }} />);
    expect(current(container).textContent).toBe("New");
    expect(phase(container)).toBe("enter");
    expect(vi.getTimerCount()).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: /^Pause animation$/ }));
    rerender(<AnimatedTextBlock data={{ ...cycling, lines: ["New", "Next"], visibility: "custom" }} />);
    expect(screen.getByRole("button", { name: /^Resume animation$/ })).toBeTruthy();
    expect(vi.getTimerCount()).toBe(0);
    rerender(<AnimatedTextBlock data={{ ...cycling, lines: ["New", "Next"], durationMs: 200 }} />);
    expect(screen.getByRole("button", { name: /^Pause animation$/ })).toBeTruthy();
    advance(199); expect(phase(container)).toBe("enter");
    advance(1); expect(phase(container)).toBe("hold");
  });
  it.each(["enter", "exit"] as const)("supports the %s-only phase without extra transitions", animateOn => {
    const { container } = render(<AnimatedTextBlock data={{ ...cycling, animateOn }} />);
    if (animateOn === "enter") {
      expect(phase(container)).toBe("enter"); advance(150);
      expect(phase(container)).toBe("hold"); advance(500);
      expect(phase(container)).toBe("enter");
    } else {
      expect(phase(container)).toBe("hold"); advance(500);
      expect(phase(container)).toBe("exit"); advance(150);
      expect(phase(container)).toBe("hold");
    }
    expect(current(container).textContent).toBe("Second");
  });
  it("renders every line statically for reduced motion, without a timer or pause button", () => {
    reduced = true;
    const { container } = render(<AnimatedTextBlock data={cycling} />);
    expect(vi.getTimerCount()).toBe(0);
    expect(container.querySelector(".c360-at-static-list")?.textContent).toBe("FirstSecondThird");
    expect(container.querySelector(".c360-at-stage")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Pause animation$/ })).toBeNull();
  });
  it("responds to live reduced-motion preference changes and clears timers", () => {
    const { container } = render(<AnimatedTextBlock data={cycling} />);
    expect(vi.getTimerCount()).toBe(1);
    act(() => { reduced = true; mediaChange?.(); });
    expect(vi.getTimerCount()).toBe(0);
    expect(container.querySelectorAll(".c360-at-static-list li")).toHaveLength(3);
    act(() => { reduced = false; mediaChange?.(); });
    expect(current(container).textContent).toBe("First");
    expect(vi.getTimerCount()).toBe(1);
  });
  it("none displays all lines and disables addon motion", () => {
    const { container } = render(<AnimatedTextBlock data={{ ...cycling, animation: "none", addon: "pulse" }} />);
    expect(vi.getTimerCount()).toBe(0);
    expect(container.querySelectorAll(".c360-at-static-list li")).toHaveLength(3);
    expect(container.querySelector(".c360-at-addon-pulse")).toBeNull();
  });
  it("skips blank lines in the renderer and schedules nothing for entirely empty content", () => {
    const { container, rerender } = render(<AnimatedTextBlock data={{ ...cycling, lines: ["", "  ", "Visible", "\n"] }} />);
    expect(current(container).textContent).toBe("Visible");
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    rerender(<AnimatedTextBlock data={{ lines: ["", "  ", "\n"] }} />);
    expect(vi.getTimerCount()).toBe(0);
    expect(container.querySelector("[data-animated-text-line]")).toBeNull();
    rerender(<AnimatedTextBlock data={{ lines: [] }} />);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("escapes HTML, retains literal unicode, and grapheme-reveals typewriter text", () => {
    const malicious = '<img src=x onerror="alert(1)"> & <script>evil()</script>';
    const { container, rerender } = render(<AnimatedTextBlock data={{ ...cycling, lines: [malicious] }} />);
    expect(container.querySelector("img, script")).toBeNull();
    expect(current(container).textContent).toBe(malicious);
    rerender(<AnimatedTextBlock data={{ ...cycling, animation: "typewriter", lines: ["Hi 👨‍👩‍👧‍👦 e\u0301"] }} />);
    expect(current(container).textContent).toBe("Hi 👨‍👩‍👧‍👦 e\u0301");
    expect([...container.querySelectorAll(".c360-at-grapheme")].map(node => node.textContent)).toEqual(["H", "i", " ", "👨‍👩‍👧‍👦", " ", "e\u0301"]);
    advance(150); advance(500);
    expect([...container.querySelectorAll<HTMLElement>(".c360-at-grapheme")].map(node => node.style.animationDelay)).toEqual(["125ms", "100ms", "75ms", "50ms", "25ms", "0ms"]);
  });
  it("reserves all wrapped lines with hidden, noninteractive measurements", () => {
    const { container } = render(<AnimatedTextBlock data={{ ...cycling, effect: "highlight", lines: ["Short", "Very long wrapped message\nwith another line 👩‍⚕️"] }} />);
    const measurement = container.querySelector(".c360-at-measure")!;
    expect(measurement.getAttribute("aria-hidden")).toBe("true");
    expect(measurement.children).toHaveLength(2);
    expect(measurement.querySelectorAll(".c360-at-effect-highlight")).toHaveLength(2);
    expect(container.querySelectorAll(".c360-at-active")).toHaveLength(1);
  });
  it("isolates concurrent block ids, accessibility ids, and pause state", () => {
    const { container } = render(<><AnimatedTextBlock data={cycling} blockId="a" /><AnimatedTextBlock data={cycling} blockId="b" /></>);
    const groups = screen.getAllByRole("group", { name: /^Animated text$/ });
    expect(new Set([...container.querySelectorAll("ul")].map(node => node.id)).size).toBe(2);
    fireEvent.click(within(groups[0]).getByRole("button", { name: /^Pause animation$/ }));
    advance(150);
    expect(phase(groups[0])).toBe("enter");
    expect(phase(groups[1])).toBe("hold");
  });
  it("inherits school accent and safely applies width and typography without generic spacing overrides", () => {
    const { container, rerender } = render(<AnimatedTextBlock data={{ lines: ["Hello"], contentWidth: "md", paddingTop: 8, paddingBottom: 9, marginTop: 10, marginBottom: 11 }} />);
    const root = container.querySelector<HTMLElement>("[data-animated-text]")!;
    expect(root.style.getPropertyValue("--c360-at-text")).toBe(ANIMATED_TEXT_SCHOOL_COLOR);
    expect(root.style.getPropertyValue("--c360-at-effect")).toBe(ANIMATED_TEXT_SCHOOL_COLOR);
    expect(root.style.getPropertyValue("--c360-at-pad-y")).toBe("32px");
    expect(root.style.maxWidth).toBe("768px");
    expect(root.style.paddingTop).toBe("");
    expect(root.style.marginTop).toBe("");
    rerender(<AnimatedTextBlock data={{ lines: ["Hello"], textColor: "#12324a", effectColor: "#24abbc", fontSize: 160, fontFamily: "mono", contentWidth: "bad" }} />);
    expect(root.style.getPropertyValue("--c360-at-text")).toBe("#12324a");
    expect(root.style.fontFamily).toContain("monospace");
    expect(root.style.maxWidth).toBe("100%");
  });
  it.each(ANIMATED_TEXT_ANIMATIONS.filter(name => name !== "none"))("renders allowlisted animation %s with combinable addon and effect", animation => {
    const { container } = render(<AnimatedTextBlock data={{ ...cycling, animation, addon: "wiggle", effect: "glow" }} />);
    expect(current(container).classList.contains(`c360-at-animation-${animation}`)).toBe(true);
    expect(container.querySelector(".c360-at-addon-wiggle")).not.toBeNull();
    expect(current(container).querySelector(".c360-at-effect-glow")).not.toBeNull();
  });
  it.each(ANIMATED_TEXT_EFFECTS)("renders effect %s with main animation", effect => {
    const { container } = render(<AnimatedTextBlock data={{ ...cycling, effect }} />);
    expect(current(container).querySelector(`.c360-at-effect-${effect}`)).not.toBeNull();
  });
  it.each(ANIMATED_TEXT_ADDONS)("renders addon %s with main animation", addon => {
    const { container } = render(<AnimatedTextBlock data={{ ...cycling, addon }} />);
    expect(current(container).querySelector(`.c360-at-addon-${addon}`)).not.toBeNull();
  });
});

describe("Animated Text real settings", () => {
  it("preserves unknown metadata and visibility for text edits, including empty entries", () => {
    const onEdit = vi.fn();
    const initial = { lines: ["First"], visibility: { desktop: false }, contentWidth: "lg", hidden: true, metadata: { external: "keep" }, otherBlockData: [1, 2] };
    render(<SettingsHarness initial={initial} onEdit={onEdit} />);
    fireEvent.change(screen.getByRole("textbox", { name: /^Text line 1$/ }), { target: { value: "" } });
    expect(onEdit).toHaveBeenLastCalledWith({ ...initial, lines: [""] });
    fireEvent.click(screen.getByRole("button", { name: /^Add line$/ }));
    expect(onEdit).toHaveBeenLastCalledWith({ ...initial, lines: ["", ""] });
    expect(screen.getByRole("textbox", { name: /^Text line 2$/ })).toBeTruthy();
    expect(initial.lines).toEqual(["First"]);
  });
  it("adds, reorders, removes only authored lines and cannot delete the final line", () => {
    const onEdit = vi.fn();
    render(<SettingsHarness initial={{ lines: ["First", "Second", "Third"], unrelated: "retain" }} onEdit={onEdit} />);
    fireEvent.click(screen.getByRole("button", { name: /^Move text line 2 up$/ }));
    expect(onEdit.mock.lastCall?.[0].lines).toEqual(["Second", "First", "Third"]);
    fireEvent.click(screen.getByRole("button", { name: /^Move text line 1 down$/ }));
    expect(onEdit.mock.lastCall?.[0].lines).toEqual(["First", "Second", "Third"]);
    fireEvent.click(screen.getByRole("button", { name: /^Remove text line 3$/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Remove text line 2$/ }));
    const remove = screen.getByRole("button", { name: /^Remove text line 1$/ });
    expect((remove as HTMLButtonElement).disabled).toBe(true);
    expect(onEdit.mock.lastCall?.[0]).toEqual({ lines: ["First"], unrelated: "retain" });
  });
  it("provides a recoverable empty line input even for imported empty arrays", () => {
    render(<SettingsHarness initial={{ lines: [] }} />);
    expect((screen.getByRole("textbox", { name: /^Text line 1$/ }) as HTMLTextAreaElement).value).toBe("");
    expect((screen.getByRole("button", { name: /^Remove text line 1$/ }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("provides all effect demo tiles and preserves metadata while changing color and strength", () => {
    const onEdit = vi.fn();
    render(<SettingsHarness initial={{ lines: ["Keep"], visibility: "keep", metadata: { x: 1 } }} onEdit={onEdit} />);
    fireEvent.click(screen.getByRole("button", { name: /^Effects$/ }));
    for (const effect of ANIMATED_TEXT_EFFECTS) expect(screen.getByRole("button", { name: new RegExp(`^Effect ${effect}$`) })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Effect neon$/ }));
    fireEvent.change(screen.getByRole("textbox", { name: /^Effect color$/ }), { target: { value: "#24abbc" } });
    fireEvent.change(screen.getByRole("slider", { name: /^Effect size/ }), { target: { value: "28" } });
    fireEvent.change(screen.getByRole("slider", { name: /^Effect opacity/ }), { target: { value: "65" } });
    fireEvent.change(screen.getByRole("slider", { name: /^Highlight roundness/ }), { target: { value: "20" } });
    expect(onEdit.mock.lastCall?.[0]).toMatchObject({ lines: ["Keep"], visibility: "keep", metadata: { x: 1 }, effect: "neon", effectColor: "#24abbc", effectSize: 28, effectOpacity: 65, roundness: 20 });
  });
  it("provides all main presets, addons, phase, and timing controls", () => {
    const onEdit = vi.fn();
    render(<SettingsHarness initial={{ lines: ["Keep"], hidden: true }} onEdit={onEdit} />);
    fireEvent.click(screen.getByRole("button", { name: /^Animation$/ }));
    for (const animation of ANIMATED_TEXT_ANIMATIONS) expect(screen.getByRole("button", { name: new RegExp(`^Animation ${animation}$`) })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Animation tumble$/ }));
    fireEvent.change(screen.getByRole("combobox", { name: /^Animation phase$/ }), { target: { value: "exit" } });
    fireEvent.change(screen.getByRole("combobox", { name: /^Animation addon$/ }), { target: { value: "flicker" } });
    fireEvent.change(screen.getByRole("spinbutton", { name: /^Transition duration/ }), { target: { value: "950" } });
    fireEvent.blur(screen.getByRole("spinbutton", { name: /^Transition duration/ }));
    fireEvent.change(screen.getByRole("spinbutton", { name: /^Hold time/ }), { target: { value: "4000" } });
    fireEvent.blur(screen.getByRole("spinbutton", { name: /^Hold time/ }));
    fireEvent.change(screen.getByRole("slider", { name: /^Animation intensity/ }), { target: { value: "75" } });
    expect(onEdit.mock.lastCall?.[0]).toMatchObject({ hidden: true, lines: ["Keep"], animation: "tumble", animateOn: "exit", addon: "flicker", durationMs: 950, holdMs: 4000, intensity: 75 });
  });
  it("provides typography fields and school color restore without data loss", () => {
    const onEdit = vi.fn();
    render(<SettingsHarness initial={{ lines: ["Keep"], textColor: "#12324a", paddingTop: 7 }} onEdit={onEdit} />);
    fireEvent.click(screen.getByRole("button", { name: /^Typography$/ }));
    fireEvent.change(screen.getByRole("spinbutton", { name: /^Font size/ }), { target: { value: "72" } });
    fireEvent.blur(screen.getByRole("spinbutton", { name: /^Font size/ }));
    fireEvent.change(screen.getByRole("combobox", { name: /^Font family$/ }), { target: { value: "serif" } });
    fireEvent.change(screen.getByRole("combobox", { name: /^Alignment$/ }), { target: { value: "left" } });
    fireEvent.click(screen.getByRole("button", { name: /^Use school text color$/ }));
    expect(onEdit.mock.lastCall?.[0]).toMatchObject({ lines: ["Keep"], textColor: "", paddingTop: 7, fontSize: 72, fontFamily: "serif", align: "left" });
  });
  it("resets effects and animation explicitly without touching text, typography, visibility, or foreign data", () => {
    const initial = { lines: ["Authored"], fontSize: 88, textColor: "#12324a", bgColor: "#fff", hidden: true, foreign: "untouched", effect: "glow", effectColor: "#12324a", effectSize: 40, effectOpacity: 20, roundness: 30, animation: "burst", addon: "pulse", durationMs: 900, holdMs: 9000, animateOn: "exit", intensity: 90 };
    const onEdit = vi.fn();
    render(<SettingsHarness initial={initial} onEdit={onEdit} />);
    fireEvent.click(screen.getByRole("button", { name: /^Effects$/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Reset text effects$/ }));
    expect(onEdit.mock.lastCall?.[0]).toEqual({ ...initial, effect: "none", effectColor: "", effectSize: 12, effectOpacity: 100, roundness: 12 });
    fireEvent.click(screen.getByRole("button", { name: /^Animation$/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Reset animation$/ }));
    expect(onEdit.mock.lastCall?.[0]).toEqual({ ...initial, effect: "none", effectColor: "", effectSize: 12, effectOpacity: 100, roundness: 12, animation: "fade", addon: "none", durationMs: 600, holdMs: 2400, animateOn: "both", intensity: 50 });
  });
  it("mounts the real live preview only when requested and cleans its timers when hidden", () => {
    render(<SettingsHarness initial={cycling} />);
    expect(vi.getTimerCount()).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: /^Show preview$/ }));
    expect(screen.getByRole("group", { name: /^Animated text$/ })).toBeTruthy();
    expect(vi.getTimerCount()).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: /^Hide preview$/ }));
    expect(vi.getTimerCount()).toBe(0);
  });
  it("uses type=button for every control and unique input ids across instances", () => {
    const { container } = render(<><AnimatedTextSettings data={cycling} onChange={() => {}} /><AnimatedTextSettings data={cycling} onChange={() => {}} /></>);
    for (const button of container.querySelectorAll("button")) expect(button.type).toBe("button");
    const ids = [...container.querySelectorAll("textarea, input, select")].map(node => node.id);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it.each([
    ["Typography", /^Font size/, "fontSize", "72", 72],
    ["Animation", /^Transition duration/, "durationMs", "1000", 1000],
    ["Animation", /^Hold time/, "holdMs", "12000", 12000],
    ["Typography", /^Line height/, "lineHeight", "1.7", 1.7],
  ] as const)("clears and types %s %s without persisting intermediate clamped values", async (section, name, key, typed, expected) => {
    vi.useRealTimers();
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const initial = { ...createAnimatedTextDefaults(), ownerMetadata: { keep: true }, visibilitySchedule: { mode: "always" } };
    render(<SettingsHarness initial={initial} onEdit={onEdit} />);
    await user.click(screen.getByRole("button", { name: new RegExp(`^${section}$`) }));
    const input = screen.getByRole("spinbutton", { name }) as HTMLInputElement;
    await user.clear(input);
    expect(input.value).toBe("");
    await user.type(input, typed);
    expect(input.value).toBe(typed);
    expect(onEdit).not.toHaveBeenCalled();
    await user.tab();
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onEdit.mock.lastCall?.[0]).toEqual({ ...initial, [key]: expected });
    expect(input.value).toBe(String(expected));
  });
  it("commits and clamps on Enter without submitting an enclosing form", async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    const onEdit = vi.fn(); const submit = vi.fn(event => event.preventDefault());
    render(<form onSubmit={submit}><SettingsHarness initial={createAnimatedTextDefaults()} onEdit={onEdit} /></form>);
    await user.click(screen.getByRole("button", { name: /^Animation$/ }));
    const input = screen.getByRole("spinbutton", { name: /^Transition duration/ });
    await user.clear(input); await user.type(input, "9999{Enter}");
    expect(onEdit.mock.lastCall?.[0].durationMs).toBe(2500);
    expect((input as HTMLInputElement).value).toBe("2500");
    expect(submit).not.toHaveBeenCalled();
  });
  it("restores an empty or invalid numeric draft on blur without changing authored data", async () => {
    vi.useRealTimers();
    const user = userEvent.setup(); const onEdit = vi.fn();
    render(<SettingsHarness initial={createAnimatedTextDefaults()} onEdit={onEdit} />);
    await user.click(screen.getByRole("button", { name: /^Typography$/ }));
    const input = screen.getByRole("spinbutton", { name: /^Font size/ }) as HTMLInputElement;
    await user.clear(input); await user.tab(); expect(input.value).toBe("48");
    await user.clear(input); await user.type(input, "invalid"); await user.tab();
    expect(input.value).toBe("48"); expect(onEdit).not.toHaveBeenCalled();
  });
  it("restores Escape and synchronizes external reset/undo values without emitting edits", async () => {
    vi.useRealTimers();
    const user = userEvent.setup(); const onChange = vi.fn();
    const data = createAnimatedTextDefaults(); const view = render(<AnimatedTextSettings data={data} onChange={onChange} />);
    await user.click(screen.getByRole("button", { name: /^Typography$/ }));
    const input = screen.getByRole("spinbutton", { name: /^Font size/ }) as HTMLInputElement;
    await user.clear(input); await user.type(input, "72{Escape}"); expect(input.value).toBe("48");
    await user.clear(input); await user.type(input, "90");
    view.rerender(<AnimatedTextSettings data={{ ...data, fontSize: 100 }} onChange={onChange} />);
    expect(input.value).toBe("100");
    view.rerender(<AnimatedTextSettings data={data} onChange={onChange} />);
    expect(input.value).toBe("48"); expect(onChange).not.toHaveBeenCalled();
  });
});
