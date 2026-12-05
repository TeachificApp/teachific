import React, { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import {
  ANIMATED_TEXT_SCHOOL_COLOR, normalizeAnimatedTextData, splitAnimatedTextGraphemes,
  type AnimatedTextData,
} from "../../../shared/course360AnimatedText";
import "./AnimatedTextBlock.css";

export interface AnimatedTextBlockProps {
  data: Record<string, any>;
  blockId?: string;
  className?: string;
}
type Phase = "enter" | "hold" | "exit";
type Cursor = { index: number; phase: Phase; cycle: number };
const fonts: Record<AnimatedTextData["fontFamily"], string> = {
  inherit: "inherit", sans: "ui-sans-serif, system-ui, sans-serif",
  serif: "ui-serif, Georgia, serif", mono: "ui-monospace, monospace",
};
const widths: Record<string, string> = { full: "100%", xl: "1280px", lg: "1024px", md: "768px", sm: "640px" };

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(query.matches);
    change();
    if (query.addEventListener) {
      query.addEventListener("change", change);
      return () => query.removeEventListener("change", change);
    }
    query.addListener?.(change);
    return () => query.removeListener?.(change);
  }, []);
  return reduced;
}

/** Timers and pause state belong to one mounted block, never authored data. */
function AnimatedCycle({ settings, lines, textListId }: { settings: AnimatedTextData; lines: string[]; textListId: string }) {
  const [cursor, setCursor] = useState<Cursor>({ index: 0, phase: settings.animateOn === "exit" ? "hold" : "enter", cycle: 0 });
  const [userPaused, setUserPaused] = useState(false);
  const [tabHidden, setTabHidden] = useState(() => typeof document !== "undefined" && document.hidden);
  const remaining = useRef<number | null>(null);
  const paused = userPaused || tabHidden;

  useEffect(() => {
    const visibility = () => setTabHidden(document.hidden);
    document.addEventListener("visibilitychange", visibility);
    return () => document.removeEventListener("visibilitychange", visibility);
  }, []);

  useEffect(() => {
    if (paused) return;
    const wait = remaining.current ?? (cursor.phase === "hold" ? settings.holdMs : settings.durationMs);
    const started = Date.now();
    let fired = false;
    const timer = window.setTimeout(() => {
      fired = true;
      remaining.current = null;
      setCursor(current => {
        if (current.phase === "enter") return { ...current, phase: "hold" };
        if (current.phase === "hold" && settings.animateOn !== "enter") return { ...current, phase: "exit" };
        return { index: (current.index + 1) % lines.length, phase: settings.animateOn === "exit" ? "hold" : "enter", cycle: current.cycle + 1 };
      });
    }, wait);
    return () => {
      window.clearTimeout(timer);
      if (!fired) remaining.current = Math.max(0, wait - (Date.now() - started));
    };
  }, [cursor, paused, settings.durationMs, settings.holdMs, settings.animateOn, lines.length]);

  const line = lines[cursor.index];
  const typewriter = settings.animation === "typewriter";
  const graphemes = typewriter ? splitAnimatedTextGraphemes(line) : [];
  return <>
    <div className="c360-at-stage" aria-hidden="true">
      <div className="c360-at-measure" aria-hidden="true">
        {lines.map((text, index) => <div className="c360-at-measure-line" key={index}><span className={`c360-at-line c360-at-effect-${settings.effect}`}>{text}</span></div>)}
      </div>
      <div
        key={`${cursor.cycle}-${cursor.index}-${cursor.phase}`}
        className={`c360-at-active c360-at-animation-${settings.animation} c360-at-phase-${cursor.phase}`}
        data-at-phase={cursor.phase}
        data-at-line={cursor.index}
        data-animated-text-line={cursor.index}
        style={{ animationPlayState: paused ? "paused" : "running" }}
      >
        <div className={`c360-at-addon c360-at-addon-${settings.addon}`} style={{ animationPlayState: paused ? "paused" : "running" }}>
          <span className={`c360-at-line c360-at-effect-${settings.effect}`}>
            {typewriter ? graphemes.map((grapheme, index) => <span
              className="c360-at-grapheme" key={index}
              style={{
                animationDelay: `${settings.durationMs * (cursor.phase === "exit" ? graphemes.length - index - 1 : index) / Math.max(1, graphemes.length)}ms`,
                animationPlayState: paused ? "paused" : "running",
              }}
            >{grapheme}</span>) : line}
          </span>
        </div>
      </div>
    </div>
    <div className="c360-at-controls">
      <button type="button" className="c360-at-pause" aria-describedby={textListId} aria-pressed={userPaused} onClick={() => setUserPaused(value => !value)}>
        {userPaused ? "Resume animation" : "Pause animation"}
      </button>
    </div>
  </>;
}

/** Plain React text only. Measurement duplicates and cycling visuals are aria-hidden. */
export function AnimatedTextBlock({ data, blockId, className = "" }: AnimatedTextBlockProps) {
  const settings = normalizeAnimatedTextData(data);
  const lines = settings.lines.filter(line => line.trim().length > 0);
  const reducedMotion = useReducedMotion();
  const listId = useId();
  const isStatic = reducedMotion || settings.animation === "none";
  const style = {
    "--c360-at-text": settings.textColor || ANIMATED_TEXT_SCHOOL_COLOR,
    "--c360-at-highlight-text": settings.textColor || "#071a2b",
    "--c360-at-effect": settings.effectColor || ANIMATED_TEXT_SCHOOL_COLOR,
    "--c360-at-size": `${settings.fontSize}px`,
    "--c360-at-duration": `${settings.durationMs}ms`,
    "--c360-at-effect-size": `${settings.effectSize}px`,
    "--c360-at-effect-opacity": `${settings.effectOpacity}%`,
    "--c360-at-radius": `${settings.roundness}px`,
    "--c360-at-distance": `${4 + settings.intensity * 0.52}px`,
    "--c360-at-angle": `${2 + settings.intensity * 0.14}deg`,
    "--c360-at-scale": 0.98 - settings.intensity * 0.0018,
    "--c360-at-spread": `${settings.intensity * 0.08}px`,
    "--c360-at-pad-x": `${settings.paddingX}px`,
    "--c360-at-pad-y": `${settings.paddingY}px`,
    backgroundColor: settings.bgColor,
    textAlign: settings.align, fontFamily: fonts[settings.fontFamily], fontWeight: settings.fontWeight,
    letterSpacing: `${settings.letterSpacing}px`, lineHeight: settings.lineHeight,
    maxWidth: widths[settings.contentWidth] || "100%",
  } as CSSProperties;
  // A meaningful authored change resets the local sequence. Unrelated metadata
  // changes do not interrupt reading or destroy a learner's pause preference.
  const cycleKey = JSON.stringify([lines, settings.animation, settings.animateOn, settings.durationMs, settings.holdMs, settings.addon, settings.effect, settings.intensity]);
  return <div className={`c360-at-block ${isStatic ? "c360-at-static" : ""} ${className}`.trim()} data-animated-text="true" data-block-id={blockId} role="group" aria-label="Animated text" style={style}>
    <ul id={listId} className={isStatic ? "c360-at-static-list" : "c360-at-sr-list"}>
      {lines.map((line, index) => <li key={index} className={isStatic ? `c360-at-line c360-at-effect-${settings.effect}` : undefined}>{line}</li>)}
    </ul>
    {!isStatic && lines.length > 0 && <AnimatedCycle key={cycleKey} settings={settings} lines={lines} textListId={listId} />}
  </div>;
}

export default AnimatedTextBlock;
