import React, { useEffect, useId, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Course360LandingReviewSampleSettings } from "@/components/Course360LandingReviewSamples";
import { applyLandingAiSuggestion, canAddLandingAiReviewSamples, getLandingAiReviewSamples } from "@shared/course360LandingReviewSamples";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import {
  applyLandingAiTextPatches,
  collectLandingAiTextSlots,
  type LandingAiBlock,
} from "@shared/course360LandingBlockAi";

export type Course360LandingBlockAiProps = {
  courseId: number;
  orgId: number | null | undefined;
  block: LandingAiBlock;
  pageBlocks: LandingAiBlock[];
  onApply: (data: Record<string, unknown>) => void;
};

type Context = Pick<Course360LandingBlockAiProps, "courseId" | "orgId" | "block" | "pageBlocks">;
type Capture = Context & { snapshot: string; instructions: string; generation: number };
type Proposal = { capture: Capture; candidate: LandingAiBlock };
type Restore = { original: LandingAiBlock; appliedSnapshot: string };
const snapshotOf = ({ courseId, orgId, block, pageBlocks }: Context) =>
  JSON.stringify({ courseId, orgId, block, pageBlocks });
const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

// Mirror the existing builder's selected-child seam, without touching any other block.
function pageWithBlock(page: LandingAiBlock[], source: LandingAiBlock, replacement: LandingAiBlock, normalizeColumnSides = false) {
  let matches = 0;
  const visit = (blocks: LandingAiBlock[]): LandingAiBlock[] => blocks.map(block => {
    if (block.id === source.id) {
      if (JSON.stringify(block) !== JSON.stringify(source)) throw new Error("The selected block changed.");
      matches++;
      return clone(replacement);
    }
    if (block.type !== "column_layout") return block;
    const data = { ...block.data };
    for (const side of ["leftBlocks", "rightBlocks"] as const) {
      if (Array.isArray(data[side])) data[side] = visit(data[side] as LandingAiBlock[]);
    }
    return { ...block, data };
  });
  const result = visit(page);
  if (matches !== 1) throw new Error("Select one unique block on the current page before generating.");
  // The real LMS updateBlock always materializes both sides of top-level columns,
  // even unrelated sparse imported columns. Predict that shape only for restore;
  // generation and the final pre-apply comparison still use the exact raw draft.
  return normalizeColumnSides ? result.map(block => block.type === "column_layout"
    ? { ...block, data: { ...block.data, leftBlocks: block.data.leftBlocks ?? [], rightBlocks: block.data.rightBlocks ?? [] } }
    : block) : result;
}

export function Course360LandingBlockAi(props: Course360LandingBlockAiProps) {
  const mutation = trpc.lmsAdmin.aiReformatLandingBlock.useMutation();
  const [open, setOpen] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [restore, setRestore] = useState<Restore | null>(null);
  const generation = useRef(0);
  const pendingRef = useRef(false);
  const applyingRef = useRef(false);
  const restoreConsumed = useRef(false);
  const openRef = useRef(false);
  const mounted = useRef(true);
  const instructionsRef = useRef(instructions);
  const confirmationRef = useRef(false);
  const instructionsInput = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const snapshot = snapshotOf(props);
  // Updated on EVERY render; async handlers never rely on captured props.
  const latest = useRef({ ...props, snapshot });
  latest.current = { ...props, snapshot };
  instructionsRef.current = instructions;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      openRef.current = false;
      generation.current++;
      pendingRef.current = false;
    };
  }, []);

  useEffect(() => {
    generation.current++;
    pendingRef.current = false;
    setPending(false);
    setProposal(null);
    setConfirmed(false);
    confirmationRef.current = false;
    setRestore(value => value?.appliedSnapshot === snapshot ? value : null);
    setError(null);
  }, [snapshot]);

  const slots = collectLandingAiTextSlots(props.block);
  const reviewMode = props.block.type === "reviews" && Array.isArray(props.block.data.reviews);
  const supported = slots.length > 0 || canAddLandingAiReviewSamples(props.block);
  const triggerLabel = reviewMode ? "Generate review / star samples with AI" : "Reformat this block with AI";
  const hasContext = Number.isSafeInteger(props.courseId) && props.courseId > 0 &&
    Number.isSafeInteger(props.orgId) && Number(props.orgId) > 0;
  const currentProposal = proposal && proposal.capture.snapshot === snapshot &&
    proposal.capture.instructions === instructions && proposal.capture.generation === generation.current
    ? proposal : null;
  const canRestore = restore?.appliedSnapshot === snapshot;

  function changeOpen(next: boolean) {
    generation.current++;
    openRef.current = next;
    pendingRef.current = false;
    confirmationRef.current = false;
    setPending(false);
    setProposal(null);
    setConfirmed(false);
    setError(null);
    setOpen(next);
  }

  function changeInstructions(value: string) {
    // Synchronously invalidate, including a second event before React rerenders.
    instructionsRef.current = value;
    generation.current++;
    pendingRef.current = false;
    confirmationRef.current = false;
    setInstructions(value);
    setPending(false);
    setProposal(null);
    setConfirmed(false);
    setError(null);
  }

  function isCurrent(capture: Capture) {
    return mounted.current && openRef.current &&
      capture.generation === generation.current &&
      capture.snapshot === snapshotOf(latest.current) &&
      capture.instructions === instructionsRef.current;
  }

  async function generate() {
    if (pendingRef.current || !openRef.current || !mounted.current) return;
    const current = latest.current;
    if (!Number.isSafeInteger(current.orgId) || Number(current.orgId) <= 0 ||
      !Number.isSafeInteger(current.courseId) || current.courseId <= 0 ||
      (collectLandingAiTextSlots(current.block).length === 0 && !canAddLandingAiReviewSamples(current.block))) return;
    const capture: Capture = {
      ...clone({ courseId: current.courseId, orgId: current.orgId, block: current.block, pageBlocks: current.pageBlocks }),
      snapshot: snapshotOf(current), instructions: instructionsRef.current, generation: ++generation.current,
    };
    pendingRef.current = true;
    confirmationRef.current = false;
    setPending(true);
    setProposal(null);
    setConfirmed(false);
    setError(null);
    try {
      pageWithBlock(capture.pageBlocks, capture.block, capture.block);
      const response = await mutation.mutateAsync({
        courseId: capture.courseId,
        expectedOrgId: capture.orgId as number,
        block: capture.block,
        pageBlocks: capture.pageBlocks,
        ...(capture.instructions.trim() ? { instructions: capture.instructions.trim() } : {}),
      });
      if (!isCurrent(capture)) return;
      if (response.courseId !== capture.courseId || response.orgId !== capture.orgId ||
        response.blockId !== capture.block.id || response.blockType !== capture.block.type) {
        throw new Error("The suggestion does not match the selected course, school, and block. Please retry.");
      }
      // The shared allowlist rejects arbitrary provider paths and unsafe text/HTML.
      const candidate = canAddLandingAiReviewSamples(capture.block)
        ? applyLandingAiSuggestion(capture.block, response)
        : (Object.prototype.hasOwnProperty.call(response, "reviewSamples")
          ? applyLandingAiSuggestion(capture.block, response)
          : applyLandingAiTextPatches(capture.block, response.patches));
      if (candidate.id !== capture.block.id || candidate.type !== capture.block.type ||
        JSON.stringify(candidate) === JSON.stringify(capture.block)) {
        throw new Error("No valid text changes were suggested. Try different instructions.");
      }
      setProposal({ capture, candidate });
    } catch {
      if (isCurrent(capture)) {
        // Do not reflect raw provider errors or credentials into the authoring UI.
        setError("Unable to generate a safe suggestion for this block. Your draft is unchanged. Please retry.");
      }
    } finally {
      if (isCurrent(capture)) {
        pendingRef.current = false;
        setPending(false);
      }
    }
  }

  function apply() {
    if (applyingRef.current || !confirmationRef.current || !proposal || !isCurrent(proposal.capture)) return;
    applyingRef.current = true;
    try {
      const { capture, candidate } = proposal;
      const appliedSnapshot = snapshotOf({
        ...capture, block: candidate, pageBlocks: pageWithBlock(capture.pageBlocks, capture.block, candidate, true),
      });
      // Last exact comparison immediately before the only draft-write callback.
      if (snapshotOf(latest.current) !== capture.snapshot) return;
      generation.current++;
      confirmationRef.current = false;
      setProposal(null);
      setConfirmed(false);
      restoreConsumed.current = false;
      setRestore({ original: clone(capture.block), appliedSnapshot });
      latest.current.onApply(clone(candidate.data));
      changeOpen(false);
    } finally {
      applyingRef.current = false;
    }
  }

  function restoreOriginal() {
    if (!mounted.current || !restore || restoreConsumed.current || applyingRef.current ||
      snapshotOf(latest.current) !== restore.appliedSnapshot) return;
    applyingRef.current = true;
    restoreConsumed.current = true;
    const original = restore.original;
    generation.current++;
    setRestore(null);
    try {
      if (snapshotOf(latest.current) !== restore.appliedSnapshot) return;
      latest.current.onApply(clone(original.data));
    } finally {
      applyingRef.current = false;
    }
  }

  return (
    <section aria-label="Selected block AI tools" className="mb-4 rounded-lg border border-[#24abbc]/40 bg-[#24abbc]/5 p-3 text-[#0b1d35]">
      <p className="text-xs leading-relaxed mb-2">{reviewMode ? "Add three illustrative review / star samples to this selected block using the current course and page. Existing reviews, reviewer details, and star values stay unchanged." : "Rewrite only the selected block’s text using this page and current course. Layouts, images, links, and prices are retained."}</p>
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogTrigger asChild>
          <Button type="button" variant="outline" disabled={!supported || !hasContext}
            className="h-auto min-h-[44px] w-full whitespace-normal border-[#24abbc] text-[#0b1d35] hover:bg-[#24abbc]/15">
            {triggerLabel}
          </Button>
        </DialogTrigger>
        <DialogContent className="max-h-[85dvh] overflow-y-auto overscroll-contain text-[#0b1d35] sm:max-w-3xl"
          onOpenAutoFocus={event => { event.preventDefault(); instructionsInput.current?.focus(); }}>
          <DialogHeader>
            <DialogTitle>{triggerLabel}</DialogTitle>
            <DialogDescription>{reviewMode ? "These are fictional, illustrative samples—not actual learner feedback. Applying appends separate labeled samples to this block only; existing reviews and ratings remain intact. Use the normal Save Page action to save." : "Only this selected block’s text is proposed. Applying updates only your draft; use the normal Save Page action to save. Layouts, images, links, and prices stay unchanged."}</DialogDescription>
          </DialogHeader>
          <label htmlFor={`${id}-instructions`} className="text-sm font-medium">Optional instructions</label>
          <textarea id={`${id}-instructions`} ref={instructionsInput} value={instructions} maxLength={2000}
            onChange={event => changeInstructions(event.target.value)} rows={3}
            placeholder="For example: make this introduction clearer for new learners."
            className="w-full rounded-md border border-input bg-background p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#24abbc]" />
          <p className="text-xs text-muted-foreground">Uses the current unsaved surrounding blocks and server-verified current course details. No whole-page regeneration.</p>
          {pending && <p role="status" aria-live="polite">Generating a suggestion… You can discard without changing your draft.</p>}
          {error && <p role="alert" className="text-sm">{error}</p>}
          {currentProposal && (
            <div aria-label="Review selected block text" className="space-y-4">
              <p className="text-sm font-medium">{reviewMode ? "Review the proposed illustrative samples. No existing review, name, avatar, or star value will be replaced." : "Review original and suggested text (HTML is shown as plain text)."}</p>
              {reviewMode && (getLandingAiReviewSamples(currentProposal.candidate.data) ?? [])
                .slice((getLandingAiReviewSamples(currentProposal.capture.block.data) ?? []).length)
                .map((sample, index) => <div key={index} className="rounded-md border p-3 space-y-2 break-words">
                  <p className="text-xs font-medium">AI-generated sample — illustrative, not actual learner feedback.</p>
                  <p className="text-sm font-semibold">{sample.name} · {sample.rating} out of 5 stars</p>
                  <p className="whitespace-pre-wrap text-sm">{sample.text}</p>
                </div>)}
              {collectLandingAiTextSlots(currentProposal.capture.block).map(slot => {
                const suggested = collectLandingAiTextSlots(currentProposal.candidate)
                  .find(value => JSON.stringify(value.path) === JSON.stringify(slot.path));
                if (!suggested || suggested.value === slot.value) return null;
                return <div key={JSON.stringify(slot.path)} className="rounded-md border p-3">
                  <p className="mb-2 text-xs font-medium break-all">{slot.path.join(" · ")}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div><h4 className="text-sm font-semibold">Original text</h4><pre className="whitespace-pre-wrap break-words text-xs leading-relaxed mt-1">{slot.value}</pre></div>
                    <div><h4 className="text-sm font-semibold">Suggested text</h4><pre className="whitespace-pre-wrap break-words text-xs leading-relaxed mt-1">{suggested.value}</pre></div>
                  </div>
                </div>;
              })}
              <label className="flex items-start gap-2 text-sm leading-relaxed">
                <input type="checkbox" checked={confirmed} className="mt-1 accent-[#24abbc]"
                  onChange={event => { confirmationRef.current = event.target.checked; setConfirmed(event.target.checked); }} />
                {reviewMode ? "I confirm: add these labeled illustrative samples to the selected block only. Existing reviews and other blocks stay unchanged." : "I confirm: replace the selected block’s text with this suggestion. Other blocks stay unchanged."}
              </label>
            </div>
          )}
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" className="min-h-[44px]" onClick={() => changeOpen(false)}>Discard</Button>
            <Button type="button" disabled={pending} onClick={generate}
              className="min-h-[44px] bg-[#24abbc] text-[#0b1d35] hover:bg-[#24abbc]/85">
              {pending ? "Generating…" : error ? "Retry suggestion" : "Generate suggestion"}
            </Button>
            {currentProposal && <Button type="button" disabled={!confirmed} onClick={apply}
              className="min-h-[44px] bg-[#0b1d35] text-white hover:bg-[#0b1d35]/90">Apply to this block</Button>}
          </div>
        </DialogContent>
      </Dialog>
      {!supported && <p className="mt-2 text-xs">{reviewMode ? "New samples cannot be added: existing sample data must be valid, with room for three more (maximum 30). Your existing settings remain available below." : "AI text rewriting is not available for this block type. Its existing settings remain available below."}</p>}
      {supported && !hasContext && <p className="mt-2 text-xs">Select a current course and school before generating a suggestion.</p>}
      {canRestore && <Button type="button" variant="outline" onClick={restoreOriginal}
        className="mt-2 h-auto min-h-[44px] w-full whitespace-normal text-[#0b1d35] border-[#24abbc]">Restore original block text</Button>}
      <Course360LandingReviewSampleSettings block={props.block} onChange={props.onApply} />
    </section>
  );
}
