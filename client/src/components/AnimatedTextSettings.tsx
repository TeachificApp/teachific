import React, { useEffect, useId, useState } from "react";
import {
  ANIMATED_TEXT_ADDONS, ANIMATED_TEXT_ANIMATIONS, ANIMATED_TEXT_EFFECTS,
  createAnimatedTextDefaults, normalizeAnimatedTextData,
} from "../../../shared/course360AnimatedText";
import AnimatedTextBlock from "./AnimatedTextBlock";
import "./AnimatedTextBlock.css";

export interface AnimatedTextSettingsProps {
  data: Record<string, any>;
  onChange: (data: Record<string, any>) => void;
}
type Section = "text" | "typography" | "effects" | "animation";
const sections: Section[] = ["text", "typography", "effects", "animation"];
const animationDescriptions: Record<string, string> = {
  none: "Static text", fade: "Soft dissolve", rise: "Lift upward", pan: "Slide sideways",
  typewriter: "Letter reveal", pop: "Scale and settle", wipe: "Reveal across", blur: "Soft focus",
  bounce: "Gentle spring", roll: "Perspective turn", spread: "Expand outward", merge: "Gather inward",
  burst: "Zoom into focus", drift: "Diagonal float", tumble: "Tilt and settle", clarify: "Focus and reveal",
};

function NumberField({ label, value, min, max, step = 1, suffix = "", range = false, onChange }: {
  label: string; value: number; min: number; max: number; step?: number; suffix?: string;
  range?: boolean; onChange: (value: number) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState(String(value));
  useEffect(() => { setDraft(String(value)); }, [value]);
  const commit = () => {
    const number = draft.trim() === "" ? NaN : Number(draft);
    if (!Number.isFinite(number)) { setDraft(String(value)); return; }
    const bounded = Math.min(max, Math.max(min, number));
    setDraft(String(bounded));
    if (bounded !== value) onChange(bounded);
  };
  return <div className="c360-at-settings-field">
    <label htmlFor={id}>{label}{range ? ` (${value}${suffix})` : suffix ? ` (${suffix})` : ""}</label>
    <input id={id} type={range ? "range" : "number"} value={range ? value : draft} min={min} max={max} step={step} onChange={event => {
      if (!range) { setDraft(event.currentTarget.value); return; }
      const number = Number(event.currentTarget.value);
      if (Number.isFinite(number)) onChange(Math.min(max, Math.max(min, number)));
    }} onBlur={range ? undefined : commit} onKeyDown={range ? undefined : event => {
      if (event.key === "Enter") { event.preventDefault(); commit(); }
      if (event.key === "Escape") { event.preventDefault(); setDraft(String(value)); }
    }} />
  </div>;
}
function ColorField({ label, value, onChange, inherit = true }: { label: string; value: string; onChange: (value: string) => void; inherit?: boolean }) {
  const id = useId();
  return <div className="c360-at-settings-field">
    <label htmlFor={id}>{label}</label>
    <input id={id} type="text" value={value} placeholder={inherit ? "School color (default)" : "transparent"} onChange={event => onChange(event.currentTarget.value)} />
    <p>{inherit ? "Leave blank to use the school's primary color. Use a hex or CSS rgb/hsl color." : "Use transparent, a hex, or CSS rgb/hsl color."}</p>
    {inherit && <button type="button" className="c360-at-settings-action" onClick={() => onChange("")}>Use school {label.toLowerCase()}</button>}
  </div>;
}

/** Every edit spreads the original payload: visibility, spacing, and metadata survive. */
export function AnimatedTextSettings({ data, onChange }: AnimatedTextSettingsProps) {
  const [section, setSection] = useState<Section>("text");
  const [preview, setPreview] = useState(false);
  const id = useId();
  const settings = normalizeAnimatedTextData(data);
  const lines = settings.lines.length ? settings.lines : [""];
  const patch = (changes: Record<string, any>) => onChange({ ...data, ...changes });
  const updateLine = (index: number, text: string) => patch({ lines: lines.map((line, i) => i === index ? text : line) });
  const moveLine = (index: number, direction: -1 | 1) => {
    const next = lines.slice();
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    patch({ lines: next });
  };
  const reset = (keys: string[]) => {
    const defaults = createAnimatedTextDefaults();
    patch(Object.fromEntries(keys.map(key => [key, defaults[key]])));
  };
  return <div className="c360-at-settings">
    <nav className="c360-at-settings-tabs" aria-label="Animated text settings sections">
      {sections.map(item => <button type="button" key={item} aria-pressed={section === item} aria-controls={`${id}-panel`} onClick={() => setSection(item)}>
        {item[0].toUpperCase() + item.slice(1)}
      </button>)}
    </nav>
    <div className="c360-at-settings-panel" style={{ marginBottom: 16 }}>
      <button type="button" className="c360-at-settings-action" aria-expanded={preview} aria-controls={`${id}-preview`} onClick={() => setPreview(value => !value)}>
        {preview ? "Hide preview" : "Show preview"}
      </button>
      {preview && <div id={`${id}-preview`} className="c360-at-settings-preview"><AnimatedTextBlock data={data} /></div>}
    </div>
    <section id={`${id}-panel`} aria-label={`${section[0].toUpperCase() + section.slice(1)} settings`} className="c360-at-settings-panel">
      {section === "text" && <>
        <h3>One message, or a rotating sequence</h3>
        <p>Messages enter, hold, and exit in order, then repeat. Empty entries stay editable but are not displayed. Text is always plain text, not HTML.</p>
        {lines.map((line, index) => <div className="c360-at-settings-line" key={index}>
          <label htmlFor={`${id}-line-${index}`}>Text line {index + 1}</label>
          <textarea id={`${id}-line-${index}`} value={line} rows={2} onChange={event => updateLine(index, event.currentTarget.value)} />
          <div className="c360-at-settings-line-actions">
            <button type="button" className="c360-at-settings-action" aria-label={`Move text line ${index + 1} up`} disabled={index === 0} onClick={() => moveLine(index, -1)}>Move up</button>
            <button type="button" className="c360-at-settings-action" aria-label={`Move text line ${index + 1} down`} disabled={index === lines.length - 1} onClick={() => moveLine(index, 1)}>Move down</button>
            <button type="button" className="c360-at-settings-action" aria-label={`Remove text line ${index + 1}`} disabled={lines.length === 1} onClick={() => patch({ lines: lines.filter((_, i) => i !== index) })}>Remove</button>
          </div>
        </div>)}
        <button type="button" className="c360-at-settings-action" onClick={() => patch({ lines: [...lines, ""] })}>Add line</button>
      </>}
      {section === "typography" && <>
        <h3>Typography and space</h3>
        <div className="c360-at-settings-fields">
          <NumberField label="Font size" value={settings.fontSize} min={12} max={160} suffix="px" onChange={fontSize => patch({ fontSize })} />
          <div className="c360-at-settings-field"><label htmlFor={`${id}-weight`}>Font weight</label><select id={`${id}-weight`} value={settings.fontWeight} onChange={event => patch({ fontWeight: Number(event.currentTarget.value) })}>
            {[100, 200, 300, 400, 500, 600, 700, 800, 900].map(weight => <option key={weight} value={weight}>{weight}</option>)}
          </select></div>
          <div className="c360-at-settings-field"><label htmlFor={`${id}-font`}>Font family</label><select id={`${id}-font`} value={settings.fontFamily} onChange={event => patch({ fontFamily: event.currentTarget.value })}>
            <option value="inherit">School font</option><option value="sans">Sans serif</option><option value="serif">Serif</option><option value="mono">Monospace</option>
          </select></div>
          <div className="c360-at-settings-field"><label htmlFor={`${id}-align`}>Alignment</label><select id={`${id}-align`} value={settings.align} onChange={event => patch({ align: event.currentTarget.value })}>
            <option value="left">Left</option><option value="center">Center</option><option value="right">Right</option>
          </select></div>
          <NumberField label="Letter spacing" value={settings.letterSpacing} min={-3} max={20} step={0.1} suffix="px" onChange={letterSpacing => patch({ letterSpacing })} />
          <NumberField label="Line height" value={settings.lineHeight} min={0.8} max={3} step={0.1} onChange={lineHeight => patch({ lineHeight })} />
          <NumberField label="Horizontal padding" value={settings.paddingX} min={0} max={160} suffix="px" onChange={paddingX => patch({ paddingX })} />
          <NumberField label="Vertical padding" value={settings.paddingY} min={0} max={240} suffix="px" onChange={paddingY => patch({ paddingY })} />
          <ColorField label="Text color" value={typeof data.textColor === "string" ? data.textColor : ""} onChange={textColor => patch({ textColor })} />
          <ColorField label="Background color" value={typeof data.bgColor === "string" ? data.bgColor : settings.bgColor} inherit={false} onChange={bgColor => patch({ bgColor })} />
        </div>
        <p>Font size is the desktop maximum; the block scales to its available width and wraps on small screens.</p>
      </>}
      {section === "effects" && <>
        <h3>Text effects</h3>
        <p>Combine one appearance effect with any animation and addon. Demos use your school accent.</p>
        <div className="c360-at-settings-tiles" role="group" aria-label="Text effect presets">
          {ANIMATED_TEXT_EFFECTS.map(effect => <button type="button" key={effect} className="c360-at-settings-tile" aria-label={`Effect ${effect}`} aria-pressed={settings.effect === effect} onClick={() => patch({ effect })}>
            <span aria-hidden="true" className={`c360-at-settings-demo c360-at-effect-${effect}`}>Aa</span><span className="c360-at-settings-tile-title">{effect}</span>
          </button>)}
        </div>
        <div className="c360-at-settings-fields">
          <ColorField label="Effect color" value={typeof data.effectColor === "string" ? data.effectColor : ""} onChange={effectColor => patch({ effectColor })} />
          <NumberField label="Effect size" value={settings.effectSize} min={0} max={80} suffix="px" range onChange={effectSize => patch({ effectSize })} />
          <NumberField label="Effect opacity" value={settings.effectOpacity} min={0} max={100} suffix="%" range onChange={effectOpacity => patch({ effectOpacity })} />
          <NumberField label="Highlight roundness" value={settings.roundness} min={0} max={100} suffix="px" range onChange={roundness => patch({ roundness })} />
        </div>
        <button type="button" className="c360-at-settings-action" onClick={() => reset(["effect", "effectColor", "effectSize", "effectOpacity", "roundness"])}>Reset text effects</button>
      </>}
      {section === "animation" && <>
        <h3>Enter, hold, exit</h3>
        <p>Each message completes its exit before the next begins. A single message also repeats. None displays all messages without motion.</p>
        <div className="c360-at-settings-tiles" role="group" aria-label="Main animation presets">
          {ANIMATED_TEXT_ANIMATIONS.map(animation => <button type="button" key={animation} className="c360-at-settings-tile" aria-label={`Animation ${animation}`} aria-pressed={settings.animation === animation} onClick={() => patch({ animation })}>
            <span className="c360-at-settings-tile-title">{animation}</span><span style={{ fontSize: 11 }}>{animationDescriptions[animation]}</span>
          </button>)}
        </div>
        <div className="c360-at-settings-fields">
          <div className="c360-at-settings-field"><label htmlFor={`${id}-phase`}>Animation phase</label><select id={`${id}-phase`} value={settings.animateOn} onChange={event => patch({ animateOn: event.currentTarget.value })}>
            <option value="both">Enter and exit</option><option value="enter">Enter only</option><option value="exit">Exit only</option>
          </select></div>
          <div className="c360-at-settings-field"><label htmlFor={`${id}-addon`}>Animation addon</label><select id={`${id}-addon`} value={settings.addon} onChange={event => patch({ addon: event.currentTarget.value })}>
            {ANIMATED_TEXT_ADDONS.map(addon => <option value={addon} key={addon}>{addon[0].toUpperCase() + addon.slice(1)}</option>)}
          </select></div>
          <NumberField label="Transition duration" value={settings.durationMs} min={150} max={2500} step={50} suffix="ms" onChange={durationMs => patch({ durationMs })} />
          <NumberField label="Hold time" value={settings.holdMs} min={500} max={15000} step={100} suffix="ms" onChange={holdMs => patch({ holdMs })} />
          <NumberField label="Animation intensity" value={settings.intensity} min={0} max={100} suffix="%" range onChange={intensity => patch({ intensity })} />
        </div>
        <p>Flicker is a slow, gentle shimmer. Reduced-motion users see every message statically. Learners can pause or resume playback.</p>
        <button type="button" className="c360-at-settings-action" onClick={() => reset(["animation", "animateOn", "durationMs", "holdMs", "intensity", "addon"])}>Reset animation</button>
      </>}
    </section>
  </div>;
}

export default AnimatedTextSettings;
