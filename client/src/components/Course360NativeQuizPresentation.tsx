import type { CSSProperties } from "react";
import { course360NativeColor, course360NativeGradient, course360NativeMediaUrl } from "@shared/course360NativeQuizPresentation";

export function Course360NativeQuizImage({ url, alt = "Question image", className = "max-h-64 max-w-full rounded-lg object-contain" }: { url: unknown; alt?: string; className?: string }) {
  const safe = course360NativeMediaUrl(url);
  return safe ? <img src={safe} alt={alt} className={className} /> : null;
}
export function Course360NativeQuizQuestionMedia({ question }: { question: any }) {
  const audio = course360NativeMediaUrl(question.audio?.url, "audio"), video = course360NativeMediaUrl(question.video?.url, "video");
  return <><Course360NativeQuizImage url={question.image?.url} alt={question.image?.alt} />{audio && <figure className="space-y-1">{question.audio?.label && <figcaption className="text-sm">{question.audio.label}</figcaption>}<audio key={audio} aria-label={question.audio?.label || "Question audio"} src={audio} controls preload="none" className="max-w-full" /></figure>}{video && <video key={video} aria-label="Question video" src={video} controls playsInline preload="none" className="max-h-96 max-w-full rounded-lg" />}</>;
}
export function course360NativeBackgroundStyle(value: any): CSSProperties {
  const backgroundColor = course360NativeColor(value?.backgroundColor), image = course360NativeMediaUrl(value?.backgroundImageUrl), gradient = course360NativeGradient(value?.backgroundGradient);
  const style: CSSProperties = {};
  if (backgroundColor) style.backgroundColor = backgroundColor;
  if (value?.backgroundMode === "gradient" && gradient) style.backgroundImage = gradient;
  else if (image && value?.backgroundMode !== "solid" && value?.backgroundMode !== "gradient") {
    const overlay = typeof value?.backgroundOverlay === "number" && Number.isFinite(value.backgroundOverlay) ? Math.max(0, Math.min(1, value.backgroundOverlay)) : 0;
    style.backgroundImage = `${overlay ? `linear-gradient(rgba(0,0,0,${overlay}),rgba(0,0,0,${overlay})), ` : ""}url(${JSON.stringify(image)})`;
    style.backgroundSize = "cover"; style.backgroundPosition = "center";
  }
  return style;
}
export function course360NativeBrandStyle(branding: any): CSSProperties {
  const style: CSSProperties & Record<string, any> = course360NativeBackgroundStyle(branding);
  const color = course360NativeColor(branding?.textColor), primary = course360NativeColor(branding?.primaryColor);
  if (color) style.color = color;
  if (primary) style["--org-primary"] = primary;
  if (typeof branding?.fontFamily === "string" && /^[a-zA-Z0-9 ,'-]{1,100}$/.test(branding.fontFamily)) style.fontFamily = branding.fontFamily;
  return style;
}
