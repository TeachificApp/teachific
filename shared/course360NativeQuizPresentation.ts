/** Narrow non-answer presentation contract shared by the frozen DTO and actual renderer. */
export type Course360NativeMediaKind = "image" | "audio" | "video";
export function course360NativeMediaUrl(raw: unknown, kind: Course360NativeMediaKind = "image"): string | undefined {
  if (typeof raw !== "string" || raw !== raw.trim() || /[\u0000-\u0020\u007f\\]/.test(raw)) return undefined;
  const formats = { image: "png|jpeg|gif|webp", audio: "mpeg|mp3|wav|x-wav|ogg|webm|mp4|aac|flac", video: "mp4|webm|ogg|quicktime" };
  if (new RegExp(`^data:${kind}/(${formats[kind]});base64,[a-zA-Z0-9+/=]+$`).test(raw)) return raw;
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  try { const url = new URL(raw); return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? raw : undefined; } catch { return undefined; }
}
export function course360NativeColor(raw: unknown): string | undefined {
  return typeof raw === "string" && /^(#[\da-f]{3,4}|#[\da-f]{6}|#[\da-f]{8}|transparent|black|white|navy|teal|aqua|red|blue|green|gray|grey|yellow|orange|purple|pink|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|rgba\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*(?:0|1|0?\.\d+)\s*\))$/i.test(raw) ? raw : undefined;
}
export function course360NativeGradient(raw: unknown): string | undefined {
  // Deliberately exclude URL/var/expression and arbitrary CSS functions.
  return typeof raw === "string" && raw.length <= 500 && /^(?:linear|radial)-gradient\([#\da-z\s.,%()+-]+\)$/i.test(raw) && !/url|var|expression|image|cross-fade/i.test(raw) && !/[^a-z](?:https?|data):/i.test(raw) ? raw : undefined;
}
const text = (value: unknown) => typeof value === "string" ? value : undefined;
const stringFields = (value: any, keys: string[]) => Object.fromEntries(keys.filter(key => typeof value?.[key] === "string").map(key => [key, value[key]]));
const boolFields = (value: any, keys: string[]) => Object.fromEntries(keys.filter(key => typeof value?.[key] === "boolean").map(key => [key, value[key]]));
export function course360NativeQuestionPresentation(q: any) {
  const safe: Record<string, any> = {};
  for (const kind of ["image", "audio", "video"] as const) {
    const url = course360NativeMediaUrl(q?.[kind]?.url, kind);
    if (url) safe[kind] = { url, ...(kind === "image" && text(q[kind].alt) !== undefined ? { alt: q[kind].alt } : {}), ...(kind === "audio" && text(q[kind].label) !== undefined ? { label: q[kind].label } : {}) };
  }
  const backgroundColor = course360NativeColor(q?.backgroundColor), backgroundImageUrl = course360NativeMediaUrl(q?.backgroundImageUrl);
  if (backgroundColor) safe.backgroundColor = backgroundColor;
  if (backgroundImageUrl) safe.backgroundImageUrl = backgroundImageUrl;
  return safe;
}
export function course360NativePresentationSettings(meta: any) {
  const branding: Record<string, any> = {}, source = meta?.branding;
  for (const key of ["primaryColor", "backgroundColor", "textColor"]) { const color = course360NativeColor(source?.[key]); if (color) branding[key] = color; }
  for (const key of ["logoUrl", "backgroundImageUrl"]) { const url = course360NativeMediaUrl(source?.[key]); if (url) branding[key] = url; }
  if (["solid", "image", "gradient"].includes(source?.backgroundMode)) branding.backgroundMode = source.backgroundMode;
  const gradient = course360NativeGradient(source?.backgroundGradient); if (gradient) branding.backgroundGradient = gradient;
  if (typeof source?.fontFamily === "string" && /^[a-zA-Z0-9 ,'-]{1,100}$/.test(source.fontFamily)) branding.fontFamily = source.fontFamily;
  if (typeof source?.backgroundOverlay === "number" && Number.isFinite(source.backgroundOverlay)) branding.backgroundOverlay = Math.max(0, Math.min(1, source.backgroundOverlay));
  const result: Record<string, any> = { branding };
  if (typeof meta?.showProgressBar === "boolean") result.showProgressBar = meta.showProgressBar;
  for (const key of ["introSlide", "resultSlide"]) {
    const slide = meta?.[key]; if (!slide || typeof slide !== "object") continue;
    const safe = { ...boolFields(slide, key === "introSlide" ? ["enabled"] : ["enabled", "showScore", "showPassFail"]), ...stringFields(slide, key === "introSlide" ? ["title", "description", "buttonText"] : ["passTitle", "passMessage", "failTitle", "failMessage"]) };
    for (const image of key === "introSlide" ? ["imageUrl"] : ["passImageUrl", "failImageUrl"]) { const url = course360NativeMediaUrl(slide[image]); if (url) safe[image] = url; }
    result[key] = safe;
  }
  return result;
}

/** Presence/completeness only, never correctness. False and zero are valid answers. */
export function course360NativeRequiredAnswerMissing(question: any, answer: unknown): boolean {
  if (question?.required !== true || ["info_slide", "image_comparison"].includes(question.type)) return false;
  const has = (value: unknown): boolean => typeof value === "boolean" || typeof value === "number" && Number.isFinite(value) || typeof value === "string" && value.trim().length > 0;
  const data = question.data ?? {};
  const map = answer && typeof answer === "object" && !Array.isArray(answer) ? answer as Record<string, unknown> : {};
  const groups: Record<string, any[]> = { matching: data.pairs, fill_blank: data.blanks, dropdown: data.blanks, drag_words: data.blanks, drag_drop: data.items, image_labeling: data.targets, likert: data.statements };
  if (Object.hasOwn(groups, question.type)) return !(groups[question.type]?.length) || groups[question.type].some(item => !has(map[item.id]));
  if (["mcq", "image_choice", "hotspot", "ordering"].includes(question.type)) return !Array.isArray(answer) || !answer.length || question.type === "ordering" && answer.length !== (data.items ?? []).length;
  return !has(answer);
}
