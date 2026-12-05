/** Shared, side-effect-free contract for the new Animated Text block only. */
export const ANIMATED_TEXT_ANIMATIONS = [
  "none", "fade", "rise", "pan", "typewriter", "pop", "wipe", "blur",
  "bounce", "roll", "spread", "merge", "burst", "drift", "tumble", "clarify",
] as const;
export const ANIMATED_TEXT_ADDONS = ["none", "pulse", "wiggle", "rotate", "flicker"] as const;
export const ANIMATED_TEXT_EFFECTS = [
  "none", "shadow", "glow", "echo", "outline", "highlight", "hollow", "neon", "glitch", "splice",
] as const;
export const ANIMATED_TEXT_FONTS = ["inherit", "sans", "serif", "mono"] as const;
export const ANIMATED_TEXT_SCHOOL_COLOR = "var(--org-primary, #24abbc)";

export interface AnimatedTextData extends Record<string, any> {
  lines: string[];
  animation: (typeof ANIMATED_TEXT_ANIMATIONS)[number];
  animateOn: "both" | "enter" | "exit";
  durationMs: number;
  holdMs: number;
  intensity: number;
  addon: (typeof ANIMATED_TEXT_ADDONS)[number];
  effect: (typeof ANIMATED_TEXT_EFFECTS)[number];
  textColor: string;
  effectColor: string;
  bgColor: string;
  fontSize: number;
  fontWeight: number;
  fontFamily: (typeof ANIMATED_TEXT_FONTS)[number];
  align: "left" | "center" | "right";
  letterSpacing: number;
  lineHeight: number;
  paddingX: number;
  paddingY: number;
  effectSize: number;
  effectOpacity: number;
  roundness: number;
}

/** Every invocation returns a new object and new editable line array. */
export function createAnimatedTextDefaults(): Record<string, any> {
  return {
    lines: ["Your knowledge. Your next chapter."],
    animation: "fade", animateOn: "both", durationMs: 600, holdMs: 2400,
    intensity: 50, addon: "none", effect: "none", textColor: "", effectColor: "",
    bgColor: "transparent", fontSize: 48, fontWeight: 700, fontFamily: "inherit",
    align: "center", letterSpacing: 0, lineHeight: 1.2, paddingX: 20, paddingY: 32,
    effectSize: 12, effectOpacity: 100, roundness: 12,
  };
}

function choice<T extends string>(value: unknown, choices: readonly T[], fallback: T): T {
  return typeof value === "string" && choices.includes(value as T) ? value as T : fallback;
}
function bounded(value: unknown, fallback: number, min: number, max: number): number {
  const number = typeof value === "number" ? value
    : typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

/** No arbitrary CSS expressions, URLs, declarations, or custom-property injection. */
export function normalizeAnimatedTextColor(value: unknown, fallback = ""): string {
  if (typeof value !== "string") return fallback;
  const color = value.trim();
  if (color === "") return fallback;
  if (/^#(?:[\da-f]{3}|[\da-f]{4}|[\da-f]{6}|[\da-f]{8})$/i.test(color)) return color;
  if (/^(?:rgb|rgba|hsl|hsla)\([\d\s.,%+\-/]+\)$/i.test(color)) return color;
  if (/^(?:transparent|currentcolor|black|white|navy|teal|aqua|blue|red|gray|grey|silver|orange|yellow)$/i.test(color)) return color;
  return fallback;
}

/** Empty authored entries are retained here; the renderer alone skips blank lines. */
export function normalizeAnimatedTextData(input: Record<string, any> | null | undefined): AnimatedTextData {
  const defaults = createAnimatedTextDefaults();
  const data = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  return {
    ...defaults, ...data,
    lines: Array.isArray(data.lines) ? data.lines.filter((line: unknown): line is string => typeof line === "string").slice() : defaults.lines,
    animation: choice(data.animation, ANIMATED_TEXT_ANIMATIONS, "fade"),
    animateOn: choice(data.animateOn, ["both", "enter", "exit"] as const, "both"),
    addon: choice(data.addon, ANIMATED_TEXT_ADDONS, "none"),
    effect: choice(data.effect, ANIMATED_TEXT_EFFECTS, "none"),
    fontFamily: choice(data.fontFamily, ANIMATED_TEXT_FONTS, "inherit"),
    align: choice(data.align, ["left", "center", "right"] as const, "center"),
    durationMs: bounded(data.durationMs, 600, 150, 2500),
    holdMs: bounded(data.holdMs, 2400, 500, 15000),
    intensity: bounded(data.intensity, 50, 0, 100),
    fontSize: bounded(data.fontSize, 48, 12, 160),
    fontWeight: bounded(data.fontWeight, 700, 100, 900),
    letterSpacing: bounded(data.letterSpacing, 0, -3, 20),
    lineHeight: bounded(data.lineHeight, 1.2, 0.8, 3),
    paddingX: bounded(data.paddingX, 20, 0, 160),
    paddingY: bounded(data.paddingY, 32, 0, 240),
    effectSize: bounded(data.effectSize, 12, 0, 80),
    effectOpacity: bounded(data.effectOpacity, 100, 0, 100),
    roundness: bounded(data.roundness, 12, 0, 100),
    textColor: normalizeAnimatedTextColor(data.textColor),
    effectColor: normalizeAnimatedTextColor(data.effectColor),
    bgColor: normalizeAnimatedTextColor(data.bgColor, "transparent"),
  };
}

/** Grapheme-safe typing: never cut surrogate pairs or supported emoji clusters. */
export function splitAnimatedTextGraphemes(text: string): string[] {
  // Intl.Segmenter is available in current evergreen browsers; Array.from is a
  // code-point-safe fallback for older hosts, without introducing a dependency.
  const Segmenter = (Intl as unknown as { Segmenter?: new (locale?: string, options?: { granularity: string }) => { segment: (text: string) => Iterable<{ segment: string }> } }).Segmenter;
  return Segmenter ? Array.from(new Segmenter(undefined, { granularity: "grapheme" }).segment(text), item => item.segment) : Array.from(text);
}
