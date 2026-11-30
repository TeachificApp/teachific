import React, { useId } from "react";
import type { LandingAiBlock } from "@shared/course360LandingBlockAi";
import {
  getLandingAiReviewSamples,
  type LandingAiReviewSample,
} from "@shared/course360LandingReviewSamples";

const sampleLabel = "AI-generated sample — illustrative, not actual learner feedback.";

/** Separate siblings in the existing review grid; never change native review cards. */
export function Course360LandingReviewSamples({ data }: { data: Record<string, unknown> }) {
  const samples = getLandingAiReviewSamples(data);
  if (!samples?.length) return null;
  return <>{samples.map((sample, index) => (
    <article key={`ai-review-sample-${index}`} data-ai-review-sample={index + 1}
      className="min-w-0 rounded-xl p-5 shadow-sm break-words"
      style={{ backgroundColor: typeof data.cardBgColor === "string" ? data.cardBgColor : "#f9fafb" }}>
      {sample.showSampleLabel && <p className="mb-3 rounded-md border border-[#24abbc]/40 bg-[#24abbc]/10 p-2 text-xs leading-relaxed text-[#0b1d35]">{sampleLabel}</p>}
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <span aria-hidden="true" className="text-yellow-400">{"★".repeat(sample.rating)}</span>
        <span className="text-sm text-gray-700">{sample.rating} out of 5 stars</span>
      </div>
      <p className="mb-3 whitespace-pre-wrap text-gray-700 italic">“{sample.text}”</p>
      <p className="text-sm font-semibold text-gray-900">— {sample.name}</p>
    </article>
  ))}</>;
}

/** Draft-only controls: the owning builder retains its normal explicit Save action. */
export function Course360LandingReviewSampleSettings({ block, onChange }: {
  block: LandingAiBlock;
  onChange: (data: Record<string, unknown>) => void;
}) {
  const id = useId();
  if (block.type !== "reviews") return null;
  const samples = getLandingAiReviewSamples(block.data);
  if (samples === null) return (
    <p role="status" className="mb-4 rounded-lg border border-[#24abbc]/40 p-3 text-sm leading-relaxed text-[#0b1d35]">
      Existing sample content is retained, but its format is unsupported here. Native review settings remain editable. No sample data has been changed.
    </p>
  );
  if (!samples.length) return null;

  function edit<K extends keyof LandingAiReviewSample>(index: number, field: K, value: LandingAiReviewSample[K]) {
    // Validation belongs to the shared contract. Copy the original array and only
    // the edited row, retaining all unrelated data and every native review object.
    const rows = block.data.aiReviewSamples as LandingAiReviewSample[];
    onChange({
      ...block.data,
      aiReviewSamples: rows.map((row, rowIndex) => rowIndex === index ? { ...row, [field]: value } : row),
    });
  }

  const controlClass = "min-h-[44px] w-full min-w-0 rounded-md border border-input bg-background p-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#24abbc]";
  return (
    <section aria-label="Review sample settings" className="mb-4 min-w-0 space-y-4 rounded-lg border border-[#24abbc]/40 bg-[#24abbc]/5 p-3 text-[#0b1d35]">
      <h3 className="text-sm font-semibold">Review examples</h3>
      <p className="text-xs leading-relaxed">Turn off the sample label only after replacing the example text, name, and star value with genuine feedback.</p>
      {samples.map((sample, index) => (
        <fieldset key={index} className="min-w-0 space-y-3 rounded-md border border-[#24abbc]/30 p-3">
          <legend className="px-1 text-sm font-semibold">Sample {index + 1}</legend>
          <label className="block space-y-1 text-sm" htmlFor={`${id}-${index}-name`}>
            <span>Name</span>
            <input id={`${id}-${index}-name`} aria-label={`Sample ${index + 1} name`} type="text"
              value={sample.name} maxLength={200} className={controlClass}
              onChange={event => edit(index, "name", event.target.value)} />
          </label>
          <label className="block space-y-1 text-sm" htmlFor={`${id}-${index}-text`}>
            <span>Text</span>
            <textarea id={`${id}-${index}-text`} aria-label={`Sample ${index + 1} text`}
              value={sample.text} maxLength={12000} rows={4} className={controlClass}
              onChange={event => edit(index, "text", event.target.value)} />
          </label>
          <label className="block space-y-1 text-sm" htmlFor={`${id}-${index}-rating`}>
            <span>Star value</span>
            <select id={`${id}-${index}-rating`} aria-label={`Sample ${index + 1} star value`}
              value={sample.rating} className={controlClass}
              onChange={event => edit(index, "rating", Number(event.target.value))}>
              {[0, 1, 2, 3, 4, 5].map(rating => <option key={rating} value={rating}>{rating} out of 5 stars</option>)}
            </select>
          </label>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm leading-relaxed" htmlFor={`${id}-${index}-label`}>
            <input id={`${id}-${index}-label`} aria-label={`Sample ${index + 1} Show sample label`} type="checkbox"
              checked={sample.showSampleLabel} className="h-[44px] w-[44px] shrink-0 accent-[#24abbc]"
              onChange={event => edit(index, "showSampleLabel", event.target.checked)} />
            <span className="min-w-0 break-words">Show sample label</span>
          </label>
        </fieldset>
      ))}
    </section>
  );
}
