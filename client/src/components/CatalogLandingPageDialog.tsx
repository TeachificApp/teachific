import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type SyntheticEvent,
} from "react";
import { useCourse360CatalogScope } from "@/hooks/useCourse360CatalogScope";
import { useCourse360CatalogTarget } from "@/hooks/useCourse360CatalogTarget";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2, Sparkles, X } from "lucide-react";
import {
  assertCatalogLandingRefsMatch,
  assertCatalogLandingSchool,
  buildCatalogLandingBlocks,
  catalogLandingDraftSchema,
  catalogLandingGenerateInputSchema,
  catalogLandingItemSchema,
  catalogLandingKey,
  type CatalogLandingDraft,
  type CatalogLandingItem,
} from "@shared/catalogLanding";
import { BlockPreview } from "@/components/BlockPreview";
import type { Block } from "@/components/BlockPreview";
import { buildCatalogNativeLandingBlocks } from "@shared/catalogNativeLanding";
import { parseCatalogReviewSources } from "@shared/catalogReview";
import {
  recoverLegacyCatalogSelection,
  type CatalogLandingGroup,
} from "@shared/catalogLandingRegeneration";

type CatalogType = CatalogLandingItem["type"];
type SelectedRef = { type: CatalogType; id: number };
const TYPES: { value: CatalogType; label: string }[] = [
  { value: "course", label: "Courses" },
  { value: "quiz", label: "Quizzes" },
  { value: "product", label: "Products" },
  { value: "cohort", label: "Cohorts" },
  { value: "download", label: "Downloads" },
];

/** Keep raw local copy editable; only validated text and canonical sources reach builders. */
function validateReview(
  rawDraft: unknown,
  rawSources: unknown,
  fingerprint: unknown,
  expectedRefs?: SelectedRef[]
) {
  const parsed = catalogLandingDraftSchema.safeParse(rawDraft);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return {
      error: `Complete valid copy and SEO: ${issue?.path.join(".") || "draft"}: ${issue?.message || "Required field missing"}.`,
    };
  }
  if (!Array.isArray(rawSources))
    return { error: "Catalog sources are missing. Generate again." };
  const sources: CatalogLandingItem[] = [];
  for (const source of rawSources) {
    const result = catalogLandingItemSchema.safeParse(source);
    if (!result.success)
      return {
        error:
          "Catalog sources need verified public item links and facts. Generate again.",
      };
    sources.push(result.data);
  }
  if (typeof fingerprint !== "string" || !/^[a-f0-9]{64}$/.test(fingerprint))
    return { error: "Catalog source review is incomplete. Generate again." };
  try {
    assertCatalogLandingRefsMatch(parsed.data.items, sources);
    if (expectedRefs) assertCatalogLandingRefsMatch(expectedRefs, sources);
  } catch {
    return {
      error:
        "Catalog draft references must match the selected sources in order. Generate again.",
    };
  }
  return { draft: parsed.data, sources, error: null };
}

function stopPreview(event: SyntheticEvent) {
  event.preventDefault();
  event.stopPropagation();
}

function CopyField({
  label,
  value,
  onChange,
  multiline = false,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  maxLength?: number;
}) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-sm font-medium text-gray-700">
        {label}
      </label>
      {multiline ? (
        <Textarea
          id={id}
          value={value}
          maxLength={maxLength}
          onChange={event => onChange(event.target.value)}
          className="min-h-[80px] text-sm"
        />
      ) : (
        <Input
          id={id}
          value={value}
          maxLength={maxLength}
          onChange={event => onChange(event.target.value)}
          className="min-h-11 text-sm"
        />
      )}
    </div>
  );
}

type CatalogDialogProps = {
  onClose: () => void; onCreated?: (id:number,pageId:number)=>void; onApply?: (blocks:Block[])=>void | Promise<void>;
  applyLabel?:string; applyDisabled?:boolean; expectedOrgId?:number; targetCourseId?:number; targetPageId?:number;
  initialTitle?:string; initialDetails?:string; initialAudience?:string; initialGoal?:string;
  initialGroup?:CatalogLandingGroup; regeneration?:boolean;
};
export function CatalogLandingPageDialog(props:CatalogDialogProps) {
  const scope = useCourse360CatalogScope(props.expectedOrgId);
  const target = useCourse360CatalogTarget([props.expectedOrgId, props.targetCourseId, props.targetPageId]);
  if (!scope.ready || !scope.orgId) return <Dialog open onOpenChange={open => {if(!open) props.onClose();}}><DialogContent><DialogTitle>Organization selection changed</DialogTitle><DialogDescription>Your existing page is unchanged. Close this dialog and select the active organization.</DialogDescription><Button onClick={props.onClose}>Close</Button></DialogContent></Dialog>;
  return <CatalogLandingPageDialogBody key={`${scope.key}:${target.key}`} {...props} orgId={scope.orgId} isScopeCurrent={() => target.isCurrent() && (scope.isCurrent?.() ?? scope.ready)} />;
}
function CatalogLandingPageDialogBody({
  onClose,
  onCreated,
  onApply,
  applyLabel = "Apply Comparison Sections",
  applyDisabled = false,
  orgId, targetCourseId, targetPageId,
  isScopeCurrent,
  initialTitle = "",
  initialDetails = "",
  initialAudience = "",
  initialGoal = "",
  initialGroup,
  regeneration = false,
}: CatalogDialogProps & {orgId:number;isScopeCurrent:()=>boolean}) {
  const rawId = useId();
  const id = rawId.replace(/[^A-Za-z0-9_-]/g, "_");
  const [title, setTitle] = useState(initialTitle);
  const [details, setDetails] = useState(initialDetails);
  const [audience, setAudience] = useState(initialAudience);
  const [goal, setGoal] = useState(initialGoal);
  const [type, setType] = useState<CatalogType>("course");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<SelectedRef[]>(() =>
    (initialGroup?.seed?.items ?? []).map(({ type, id }) => ({ type, id }))
  );
  const [catalogCache, setCatalogCache] = useState(
    () => new Map<string, CatalogLandingItem>(
      (initialGroup?.seed?.items ?? []).map(item => [catalogLandingKey(item), item])
    )
  );
  const [legacyColumns, setLegacyColumns] = useState<unknown[]>(() =>
    initialGroup?.seed ? [] : initialGroup?.legacyColumns ?? []
  );
  const [legacyResolved, setLegacyResolved] = useState(
    () => Boolean(initialGroup?.seed) || !initialGroup?.legacyColumns?.length
  );
  const [draft, setDraft] = useState<CatalogLandingDraft | null>(null);
  const [sources, setSources] = useState<CatalogLandingItem[]>([]);
  const [sourceFingerprint, setSourceFingerprint] = useState<string | null>(
    null
  );
  const [reviewed, setReviewed] = useState(false);
  const [needsGeneration, setNeedsGeneration] = useState(true);
  const [completed, setCompleted] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<"generate" | "create" | "apply" | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);
  const saved = useRef(false);
  const mounted = useRef(true);
  const operation = useRef(0);
  const requestId = useRef<string | null>(null);
  const scopeQuery = trpc.catalogComparison.scope.useQuery({expectedOrgId:orgId},{staleTime:0});
  const recheck = trpc.catalogComparison.validateReview.useMutation();
  const queryInput = useMemo(
    () => ({
      expectedOrgId: orgId, search: search.trim() || undefined,
    }),
    [search,orgId]
  );
  const query = trpc.catalogComparison.listCatalogLandingItems.useQuery(queryInput, {enabled:!!scopeQuery.data && !scopeQuery.error});
  const generate = trpc.catalogComparison.generateCatalogLandingDraft.useMutation();
  const create = trpc.catalogComparison.createCatalogLandingPage.useMutation();

  useEffect(() => {
    mounted.current = true;
    operation.current += 1;
    return () => {
      mounted.current = false;
      operation.current += 1;
    };
  }, []);
  useEffect(() => {
    setCatalogCache(previous => {
      const next = new Map(previous);
      let changed = false;
      for (const raw of query.data ?? []) {
        const parsed = catalogLandingItemSchema.safeParse(raw);
        if (!parsed.success || parsed.data.orgId !== orgId) continue;
        const key = catalogLandingKey(parsed.data);
        if (JSON.stringify(next.get(key)) !== JSON.stringify(parsed.data)) {
          next.set(key, parsed.data);
          changed = true;
        }
      }
      return changed ? next : previous;
    });
  }, [query.data]);
  useEffect(() => {
    if (!initialGroup || legacyResolved || !query.data) return;
    if (legacyColumns.length === 0) {
      setLegacyResolved(true);
      return;
    }
    const recovered = recoverLegacyCatalogSelection(
      { ...initialGroup, legacyColumns }, [...catalogCache.values()]
    );
    if (!recovered) return;
    setSelected(previous => {
      const retained = recovered.map(({ type, id }) => ({ type, id }));
      const seen = new Set(retained.map(catalogLandingKey));
      return [...retained, ...previous.filter(ref => !seen.has(catalogLandingKey(ref)))];
    });
    setCatalogCache(previous => {
      const next = new Map(previous);
      for (const item of recovered) next.set(catalogLandingKey(item), item);
      return next;
    });
    setLegacyResolved(true);
  }, [initialGroup, legacyResolved, legacyColumns, catalogCache, query.data]);
  const items = useMemo(
    () => (query.data ?? []).filter(item => item.orgId === orgId && item.type === type),
    [query.data, type]
  );
  const selectedItems = useMemo(
    () =>
      selected.map(ref => ({
        ...catalogCache.get(catalogLandingKey(ref)),
        ...ref,
        title:
          catalogCache.get(catalogLandingKey(ref))?.title ??
          `${ref.type} #${ref.id}`,
        description: catalogCache.get(catalogLandingKey(ref))?.description ?? "",
      })),
    [selected, catalogCache]
  );
  const isBusy = busy !== null;
  const locked = isBusy || completed || !!scopeQuery.error || !scopeQuery.data;
  const validInput = catalogLandingGenerateInputSchema.safeParse({
    title,
    details,
    audience,
    goal,
    items: selected,
  });
  const validation = useMemo(
    () => validateReview(draft, sources, sourceFingerprint),
    [draft, sources, sourceFingerprint]
  );
  const preview = useMemo(() => {
    if (!validation.draft || !validation.sources)
      return { blocks: [], error: null };
    try {
      return {
        blocks: buildCatalogLandingBlocks(
          validation.draft,
          validation.sources,
          `catalog_preview_${id}`, undefined, scopeQuery.data?.accentColor
        ),
        error: null,
      };
    } catch {
      return {
        blocks: [],
        error:
          "Comparison preview could not be built. Check your copy and regenerate the sources.",
      };
    }
  }, [validation, id, scopeQuery.data?.accentColor]);
  const standaloneSize = useMemo(() => {
    if (onApply || !validation.draft || !validation.sources) return 0;
    try {
      const blocks = buildCatalogNativeLandingBlocks(validation.draft, validation.sources,
        `catalog_${"0".repeat(24)}`, { details, audience, goal }, scopeQuery.data?.accentColor);
      return new TextEncoder().encode(JSON.stringify(blocks)).byteLength;
    } catch { return 0; }
  }, [onApply, validation, details, audience, goal, scopeQuery.data?.accentColor]);
  const standaloneBlocked = !onApply &&
    (scopeQuery.data?.canCreateStandalone === false || standaloneSize > 60000);
  const canReview = Boolean(
    validation.draft && !preview.error && !needsGeneration
  );
  const committing = busy === "create" || busy === "apply";

  function changed() {
    if (pending.current || saved.current) return;
    requestId.current = null;
    setNeedsGeneration(true);
    setReviewed(false);
    setError(null);
  }
  function toggle(item: CatalogLandingItem) {
    if (pending.current || saved.current) return;
    changed();
    setSelected(previous => {
      const exists = previous.some(
        ref => ref.type === item.type && ref.id === item.id
      );
      if (exists)
        return previous.filter(
          ref => !(ref.type === item.type && ref.id === item.id)
        );
      if (previous.length >= 12) return previous;
      return [...previous, { type: item.type, id: item.id }];
    });
  }
  function remove(ref: SelectedRef) {
    if (pending.current || saved.current) return;
    changed();
    setSelected(previous =>
      previous.filter(item => item.type !== ref.type || item.id !== ref.id)
    );
  }
  function removeLegacy(index: number) {
    if (pending.current || saved.current) return;
    changed();
    setLegacyColumns(previous => previous.filter((_, current) => current !== index));
  }
  function updateDraft(next: CatalogLandingDraft) {
    if (pending.current || saved.current) return;
    if (JSON.stringify(next) === JSON.stringify(draft)) return;
    requestId.current = crypto.randomUUID();
    setDraft(next);
    setReviewed(false);
    setError(null);
  }

  function requestClose() {
    if (pending.current && committing) return;
    if (
      !saved.current &&
      (draft || pending.current || selected.length > 0) &&
      !window.confirm(
        "Discard this catalog selection and any unsaved edits? Existing pages will not be changed."
      )
    )
      return;
    mounted.current = false;
    operation.current += 1;
    onClose();
  }
  async function handleGenerate() {
    if (pending.current || saved.current || !scopeQuery.data || scopeQuery.error) return;
    if (!legacyResolved) {
      setError("Resolve or explicitly remove the retained older comparison items before regenerating. No existing page content has changed.");
      return;
    }
    if (!validInput.success) {
      setError(
        validInput.error.issues[0]?.message ||
          "Select 2–12 unique catalog items and enter valid generation details."
      );
      return;
    }
    if (
      draft &&
      !window.confirm(
        "Generate a new draft and replace the current local edits only if generation succeeds?"
      )
    )
      return;
    pending.current = true;
    const token = ++operation.current;
    setBusy("generate");
    setError(null);
    try {
      const response = await generate.mutateAsync({expectedOrgId:orgId,input:validInput.data});
      if (!mounted.current || operation.current !== token || !isScopeCurrent()) return;
      if (response.orgId !== orgId) throw new Error("The organization changed. Generate again.");
      assertCatalogLandingSchool(response.sources,orgId,scopeQuery.data?.baseUrl);
      const result = validateReview(
        response.draft,
        response.sources,
        response.sourceFingerprint,
        validInput.data.items
      );
      if (!result.draft || !result.sources)
        throw new Error(
          result.error || "AI returned an incomplete comparison draft."
        );
      // Exercise the real builder before replacing any local copy, not during raw rendering.
      buildCatalogLandingBlocks(
        result.draft,
        result.sources,
        "catalog_validated"
      );
      requestId.current = crypto.randomUUID();
      setDraft(result.draft);
      setSources(result.sources);
      setCatalogCache(previous => {
        const next = new Map(previous);
        for (const source of result.sources!)
          next.set(catalogLandingKey(source), source);
        return next;
      });
      setSourceFingerprint(response.sourceFingerprint);
      setNeedsGeneration(false);
      setReviewed(false);
    } catch (failure) {
      if (mounted.current && operation.current === token)
        setError(
          `Generation failed: ${failure instanceof Error ? failure.message : "Please try again."} Your previous draft and edits are unchanged.`
        );
    } finally {
      if (mounted.current && operation.current === token) {
        pending.current = false;
        setBusy(null);
      }
    }
  }
  async function handleCreate() {
    if (
      pending.current ||
      saved.current ||
      !reviewed ||
      needsGeneration ||
      standaloneBlocked ||
      (onApply && applyDisabled) ||
      !requestId.current ||
      !draft ||
      !sourceFingerprint
    )
      return;
    const result = validateReview(draft, sources, sourceFingerprint, selected);
    if (!result.draft || !result.sources || preview.error) {
      setError(result.error || preview.error);
      return;
    }
    pending.current = true;
    const token = ++operation.current;
    setBusy(onApply ? "apply" : "create");
    setError(null);
    if (onApply) {
      try {
        const response = await recheck.mutateAsync({expectedOrgId:orgId,items:selected,sourceFingerprint,
          ...(targetCourseId ? {targetCourseId} : {}), ...(targetPageId ? {targetPageId} : {})});
        if (!mounted.current || operation.current !== token || !isScopeCurrent()) return;
        const checked = parseCatalogReviewSources(response, {orgId, items:selected, sourceFingerprint,
          baseUrl:scopeQuery.data?.baseUrl});
        const blocks = buildCatalogLandingBlocks(
          result.draft,
          checked.sources,
          `ai_${crypto.randomUUID()}`,
          { details, audience, goal }, checked.accentColor
        ) as Block[];
        await onApply(blocks);
      } catch (failure) {
        if (mounted.current && operation.current === token) {
          setError(
            `Could not apply comparison: ${failure instanceof Error ? failure.message : "Please try again."} Your reviewed draft and edits are preserved.`
          );
          pending.current = false;
          setBusy(null);
        }
        return;
      }
      saved.current = true;
      if (mounted.current && operation.current === token) {
        pending.current = false;
        setBusy(null);
        setCompleted(true);
        try {
          onClose();
        } catch {
          setNotice(
            "Comparison sections were applied. Close this dialog to continue editing."
          );
        }
      }
      return;
    }
    let response: {orgId:number; id: number; pageIds: number[]};
    try {
      response = await create.mutateAsync({
        expectedOrgId: orgId,
        requestId: requestId.current,
        draft: result.draft,
        sourceFingerprint,
        ...(details || audience || goal ? { generationContext: { details, audience, goal } } : {}),
      });
    } catch (failure) {
      if (mounted.current && operation.current === token) {
        setError(
          `Could not create draft: ${failure instanceof Error ? failure.message : "Please try again."} Your reviewed draft is preserved; retry uses the same request ID.`
        );
        pending.current = false;
        setBusy(null);
      }
      return;
    }
    // Persistence is confirmed before notification. A callback failure must never enable a duplicate save.
    saved.current = true;
    if (mounted.current && operation.current === token && isScopeCurrent()) {
      pending.current = false;
      setBusy(null);
      setCompleted(true);
      try {
        if (response.orgId !== orgId) throw new Error("The organization changed; reopen the draft from its organization.");
        onCreated?.(response.id, response.pageIds[0]);
      } catch {
        setNotice(
          "Draft created successfully. Navigation did not complete; close this dialog and open the new draft from your pages list."
        );
      }
    }
  }
  function move(index: number, delta: number) {
    if (pending.current || saved.current) return;
    const next = [...selected];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    changed();
    setSelected(next);
  }

  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open) requestClose();
      }}
    >
      <DialogContent
        className="flex max-h-[92dvh] w-[calc(100vw-1rem)] max-w-[calc(100vw-1rem)] flex-col overflow-hidden p-0 sm:max-w-6xl"
        showCloseButton={false}
        onEscapeKeyDown={event => {
          if (committing) event.preventDefault();
        }}
        onInteractOutside={event => {
          if (committing) event.preventDefault();
        }}
      >
        <DialogHeader className="shrink-0 border-b border-gray-100 px-6 py-5">
          <DialogTitle className="flex items-center gap-2">
            <Sparkles size={20} className="text-[#24abbc]" /> {regeneration ? "Regenerate comparison page" : "Selected items + comparison"}
          </DialogTitle>
          <DialogDescription>
            {regeneration
              ? "Your selected items are retained. Add, remove or reorder them, regenerate the sales page, and review it before confirming replacement of the comparison sections only. Other page content and SEO stay unchanged; Save Page is required."
              : onApply
              ? "Choose trusted catalog items, generate comparison copy, then append only reviewed sections to your local editor draft. Existing content and SEO stay unchanged; Save Page is required to persist."
              : "Choose trusted catalog items, generate comparison copy, review every field, then create an inactive draft. Generation never writes a page."}
          </DialogDescription>
        </DialogHeader>
        {scopeQuery.error && <p role="alert" className="px-6 py-3 text-sm text-red-700">{scopeQuery.error.message} Comparison generation requires authoring permission and an active paid school plan.</p>}
        {!onApply && <p className="px-6 pt-3 text-sm text-[#0b1d35]">Standalone drafts use the existing funnel builder and require Pro or Enterprise to save and publish. Comparison blocks and course-page sections use the existing paid AI access rules.</p>}
        {standaloneSize > 60000 && <p role="alert" className="px-6 pt-3 text-sm text-red-700">This reviewed draft is too large for the existing standalone-page storage. Reduce the selected items or shorten summaries; your draft is retained and nothing has been saved.</p>}
        <div className="grid min-h-0 flex-1 gap-6 overflow-y-auto p-6 lg:grid-cols-[340px_1fr]">
          <div className="space-y-4">
            <fieldset disabled={locked} className="space-y-3">
              <CopyField
                label="Page title *"
                value={title}
                maxLength={255}
                onChange={value => {
                  setTitle(value);
                  changed();
                }}
              />
              <CopyField
                label="Content details"
                value={details}
                maxLength={12000}
                multiline
                onChange={value => {
                  setDetails(value);
                  changed();
                }}
              />
              <CopyField
                label="Audience"
                value={audience}
                maxLength={1000}
                onChange={value => {
                  setAudience(value);
                  changed();
                }}
              />
              <CopyField
                label="Page goal"
                value={goal}
                maxLength={1000}
                onChange={value => {
                  setGoal(value);
                  changed();
                }}
              />
            </fieldset>
            <div className="rounded-lg border border-cyan-100 bg-cyan-50/50 p-3">
              <p className="text-sm font-semibold text-[#0b1d35]">
                Catalog items ({selected.length}/12)
              </p>
              <p className="mt-1 text-xs text-[#0b1d35]">
                Select 2–12 unique items. IDs are distinct by type, so a course
                and product with the same numeric ID remain separate.
              </p>
              {!legacyResolved && (
                <div role="alert" className="mt-3 space-y-2 rounded border border-cyan-200 bg-white p-3 text-xs text-[#0b1d35]">
                  <p>Retained older comparison items are being matched to the current catalog. Unavailable or ambiguous items are never silently removed. Retry the catalog, or explicitly remove an old entry and choose its replacement.</p>
                  {legacyColumns.map((column, index) => {
                    const value = column as { label?: unknown } | null;
                    const label = typeof value?.label === "string" ? value.label : `Retained item ${index + 1}`;
                    return <div key={index} className="flex items-start justify-between gap-2"><span className="min-w-0 break-words">{label}</span><button type="button" disabled={locked} aria-label={`Remove retained ${label}`} onClick={() => removeLegacy(index)} className="shrink-0 rounded border border-cyan-200 px-2 py-1 text-[#0b1d35]">Remove</button></div>;
                  })}
                </div>
              )}
              <div className="mt-3 space-y-2">
                {selectedItems.map((item, index) => (
                  <div
                    key={`${item.type}:${item.id}`}
                    data-selected-catalog-item={`${item.type}:${item.id}`}
                    className="space-y-2 rounded-lg border border-cyan-100 bg-white p-3 text-xs"
                  >
                    {item.imageUrl && (
                      <div className="overflow-hidden rounded-md bg-black">
                        <img src={item.imageUrl} alt={item.title} loading="lazy" decoding="async" className="h-24 w-full object-contain object-center" />
                      </div>
                    )}
                    <div className="flex items-start gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-cyan-50 font-semibold text-[#0b1d35]">
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p
                          className="whitespace-normal break-words text-sm font-semibold leading-5 text-slate-900"
                          data-selected-item-title
                        >
                          {item.title}
                        </p>
                        <span className="mt-1 inline-block rounded border border-cyan-200 bg-cyan-50 px-2 py-0.5 font-medium text-[#0b1d35]">
                          {
                            {
                              course: "Course",
                              quiz: "Quiz",
                              product: "Product",
                              cohort: "Cohort",
                              download: "Download",
                            }[item.type]
                          }
                        </span>
                        <p
                          className="mt-1 line-clamp-2 break-words leading-5 text-slate-600"
                          title={item.description}
                        >
                          {item.description}
                        </p>
                      </div>
                    </div>
                    <div className="flex justify-end gap-1 border-t border-cyan-50 pt-2">
                      <button
                        type="button"
                        className="flex h-11 w-11 items-center justify-center rounded border border-cyan-100 text-[#0b1d35] hover:bg-cyan-50 disabled:opacity-40"
                        aria-label={`Move ${item.title} up`}
                        disabled={index === 0 || locked}
                        onClick={() => move(index, -1)}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="flex h-11 w-11 items-center justify-center rounded border border-cyan-100 text-[#0b1d35] hover:bg-cyan-50 disabled:opacity-40"
                        aria-label={`Move ${item.title} down`}
                        disabled={index === selectedItems.length - 1 || locked}
                        onClick={() => move(index, 1)}
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        className="flex h-11 w-11 items-center justify-center rounded border border-cyan-100 text-[#0b1d35] hover:bg-cyan-50 disabled:opacity-40"
                        aria-label={`Remove ${item.title}`}
                        disabled={locked}
                        onClick={() => remove({ type: item.type, id: item.id })}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <Button
              onClick={handleGenerate}
              disabled={locked || !validInput.success || !legacyResolved}
              className="min-h-11 w-full gap-2 bg-[#24abbc] text-[#0b1d35] hover:bg-[#4ad9e0]"
            >
              {busy === "generate" && (
                <Loader2 size={16} className="animate-spin" />
              )}
              {busy === "generate"
                ? "Generating…"
                : regeneration
                  ? "Regenerate comparison page"
                  : draft
                  ? "Generate new comparison draft"
                  : "Generate comparison draft"}
            </Button>
          </div>
          <div className="min-w-0 space-y-4">
            <section
              aria-label="Catalog browser"
              className="rounded-xl border border-gray-200 p-4"
            >
              <div
                role="tablist"
                aria-label="Catalog item type"
                className="flex flex-wrap gap-2"
              >
                {TYPES.map(option => (
                  <button
                    key={option.value}
                    type="button"
                    role="tab"
                    aria-selected={type === option.value}
                    onClick={() => setType(option.value)}
                    className={`min-h-11 rounded-md px-3 py-1.5 text-sm ${type === option.value ? "bg-[#24abbc] text-[#0b1d35]" : "bg-gray-100 text-gray-600"}`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <Input
                value={search}
                onChange={event => setSearch(event.target.value)}
                placeholder="Search catalog"
                aria-label="Search catalog"
                maxLength={200}
                className="mt-3"
              />
              <div className="mt-3 max-h-52 space-y-2 overflow-y-auto">
                {query.isLoading ? (
                  <p className="text-sm text-gray-500">Loading catalog…</p>
                ) : query.error ? (
                  <div role="alert" className="space-y-2 text-sm text-red-700">
                    <p>Could not load catalog: {query.error.message}</p>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        void query.refetch?.();
                      }}
                    >
                      Retry catalog
                    </Button>
                  </div>
                ) : items.length === 0 ? (
                  <p className="text-sm text-gray-500">No matching items.</p>
                ) : (
                  items.map(item => {
                    const checked = selected.some(
                      ref => ref.type === item.type && ref.id === item.id
                    );
                    return (
                      <label
                        key={`${item.type}:${item.id}`}
                        className="flex cursor-pointer items-start gap-3 rounded-md border border-gray-100 p-2 hover:bg-gray-50"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={
                            locked || (!checked && selected.length >= 12)
                          }
                          onChange={() => toggle(item)}
                          className="mt-1 accent-[#24abbc]"
                        />
                        {item.imageUrl && <img src={item.imageUrl} alt="" loading="lazy" className="h-12 w-12 shrink-0 rounded bg-black object-contain" />}
                        <span className="min-w-0">
                          <span className="block text-sm font-medium">
                            {item.title}
                          </span>
                          <span className="block text-xs text-gray-500">
                            {item.description}
                          </span>
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </section>
            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              >
                {error}
              </div>
            )}
            {notice && (
              <p role="status" className="text-sm text-[#0b1d35]">
                {notice}
              </p>
            )}
            {draft ? (
              <>
                {needsGeneration && (
                  <p
                    role="alert"
                    className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900"
                  >
                    Your selection or generation details changed. Generate a new
                    comparison before applying or creating. The previous draft
                    is preserved below.
                  </p>
                )}
                {(validation.error || preview.error) && (
                  <p role="alert" className="text-sm text-red-700">
                    {validation.error || preview.error}
                  </p>
                )}
                <fieldset disabled={locked} className="space-y-3">
                  <CopyField
                    label="Title"
                    value={draft.title}
                    onChange={value => updateDraft({ ...draft, title: value })}
                  />
                  <CopyField
                    label="SEO title"
                    value={draft.seoTitle}
                    onChange={value =>
                      updateDraft({ ...draft, seoTitle: value })
                    }
                  />
                  <CopyField
                    label="SEO description"
                    value={draft.seoDescription}
                    multiline
                    onChange={value =>
                      updateDraft({ ...draft, seoDescription: value })
                    }
                  />
                  <CopyField
                    label="SEO keywords"
                    value={draft.seoKeywords}
                    onChange={value =>
                      updateDraft({ ...draft, seoKeywords: value })
                    }
                  />
                  <CopyField
                    label="Headline"
                    value={draft.headline}
                    onChange={value =>
                      updateDraft({ ...draft, headline: value })
                    }
                  />
                  <CopyField
                    label="Introduction"
                    value={draft.introduction}
                    multiline
                    onChange={value =>
                      updateDraft({ ...draft, introduction: value })
                    }
                  />
                  <CopyField
                    label="Closing headline"
                    value={draft.closingHeadline}
                    onChange={value =>
                      updateDraft({ ...draft, closingHeadline: value })
                    }
                  />
                  <CopyField
                    label="Closing text"
                    value={draft.closingText}
                    multiline
                    onChange={value =>
                      updateDraft({ ...draft, closingText: value })
                    }
                  />
                  {draft.items.map((item, index) => (
                    <div key={`${item.type}:${item.id}`} className="space-y-1">
                      <CopyField
                        label={`${sources[index]?.title ?? `${item.type} #${item.id}`} summary`}
                        value={item.summary}
                        multiline
                        onChange={value =>
                          updateDraft({
                            ...draft,
                            items: draft.items.map((entry, i) =>
                              i === index ? { ...entry, summary: value } : entry
                            ),
                          })
                        }
                      />
                      <CopyField label={`${sources[index]?.title ?? item.type} feature bullets`} value={(item.featureBullets ?? []).join("\n")} multiline onChange={value => updateDraft({...draft, items:draft.items.map((entry,i)=>i === index ? {...entry,featureBullets:value.split("\n").filter(Boolean)} : entry)})} />
                      <p className="break-all text-xs text-[#0b1d35]">
                        Locked source link: {sources[index]?.href}
                      </p>
                    </div>
                  ))}
                </fieldset>
                {validation.draft && !preview.error && (
                  <div
                    inert
                    aria-label="Inert comparison preview"
                    onClickCapture={stopPreview}
                    onAuxClickCapture={stopPreview}
                    onKeyDownCapture={stopPreview}
                    onSubmitCapture={stopPreview}
                    className="pointer-events-none select-text rounded-xl border border-gray-200 p-4"
                  >
                    {preview.blocks.map(block => (
                      <BlockPreview
                        key={block.id}
                        block={block}
                      />
                    ))}
                  </div>
                )}
                <label className="flex min-h-11 items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={reviewed}
                    disabled={
                      locked ||
                      !canReview ||
                      (Boolean(onApply) && applyDisabled)
                    }
                    onChange={event => setReviewed(event.target.checked)}
                    className="mt-1 accent-[#24abbc]"
                  />
                  I have reviewed the generated comparison, source links, SEO,
                  and item summaries.
                </label>
              </>
            ) : (
              <div className="flex min-h-[300px] items-center justify-center rounded-xl border-2 border-dashed border-cyan-100 bg-cyan-50/30 p-8 text-center text-sm text-gray-500">
                Your comparison draft will appear here after selecting at least
                two items.
              </div>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-col gap-2 border-t border-gray-100 bg-gray-50 px-6 py-4 sm:flex-row sm:justify-between">
          <Button
            variant="outline"
            className="min-h-11"
            onClick={requestClose}
            disabled={committing}
          >
            Close
          </Button>
          <Button
            onClick={handleCreate}
            disabled={
              locked ||
              !canReview ||
              !reviewed ||
              standaloneBlocked ||
              (Boolean(onApply) && applyDisabled)
            }
            className="min-h-11 bg-[#24abbc] text-[#0b1d35] hover:bg-[#4ad9e0]"
          >
            {committing && <Loader2 size={16} className="animate-spin" />}
            {committing
              ? busy === "apply"
                ? "Applying…"
                : "Creating…"
              : completed
                ? onApply
                  ? "Comparison Applied"
                  : "Draft Created"
                : onApply
                  ? applyLabel
                  : "Create Comparison Landing Page"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
