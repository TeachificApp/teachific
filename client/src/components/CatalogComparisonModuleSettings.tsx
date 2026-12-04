import React, { useEffect, useId, useRef, useState } from "react";
import { z } from "zod";
import { useCourse360CatalogScope } from "@/hooks/useCourse360CatalogScope";
import { useCourse360CatalogTarget } from "@/hooks/useCourse360CatalogTarget";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { parseCatalogReviewSources } from "@shared/catalogReview";
import { createCatalogComparisonData, catalogComparisonFeatureBulletsSchema } from "@shared/catalogComparisonModule";
import {
  assertCatalogLandingRefsMatch,
  assertCatalogLandingSchool,
  catalogLandingButtonUrlSchema,
  catalogLandingImageUrlSchema,
  catalogLandingItemSchema,
  catalogLandingKey,
  catalogLandingRefSchema,
  catalogLandingTypeLabels,
  type CatalogLandingItem,
  type CatalogLandingRef,
} from "@shared/catalogLanding";

type Props = {
  data: Record<string, any>;
  onChange: (data: Record<string, any>) => void;
  blockId: string;
  courseId?: number;
  expectedOrgId?: number;
};

// This boundary is deliberately narrower than a page draft: Apply can replace
// only these card/metadata fields, never sibling blocks, page settings or SEO.
const generatedSchema = z.preprocess(
  value => {
    if (!value || typeof value !== "object" || Array.isArray(value))
      return value;
    const response = value as Record<string, unknown>;
    // Page-generation infrastructure names this sourceFingerprint; the isolated
    // module endpoint may expose the shorter fingerprint alias.
    return {
      ...response,
      fingerprint: response.fingerprint ?? response.sourceFingerprint,
    };
  },
  z.object({
    orgId: z.number().int().positive(),
    data: z.object({
      presentation: z.literal("catalog"),
      layout: z.literal("cards"),
      selectedItems: z.array(catalogLandingRefSchema).min(2).max(4),
      columns: z
        .array(
          z.object({
            label: z.string(),
            badge: z.string().optional(),
            imageUrl: catalogLandingImageUrlSchema.optional(),
            highlight: z.boolean().optional(),
            buttonEnabled: z.boolean().optional(),
            buttonText: z.string().optional(),
            buttonLink: catalogLandingButtonUrlSchema.optional(),
            description: z.string().optional(),
            priceLabel: z.string().optional(),
            featureBullets: catalogComparisonFeatureBulletsSchema.optional(),
            itemRef: catalogLandingRefSchema.optional(),
          })
        )
        .min(2)
        .max(4),
      rows: z.array(
        z.object({
          feature: z.string(),
          values: z.array(z.union([z.string(), z.boolean(), z.null()])),
        })
      ),
    }),
    sources: z.array(catalogLandingItemSchema).min(2).max(4),
    fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  })
);
type Generated = z.infer<typeof generatedSchema>;
type RequestContext = {
  orgId: number;
  token: number;
  blockId: string;
  snapshot: string;
  revision: number;
  selectionGeneration: number;
  items: CatalogLandingRef[];
  instructions: string;
};
type Review = Generated & { context: RequestContext };

function refsFrom(values: unknown): CatalogLandingRef[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  return values.flatMap(value => {
    const parsed = catalogLandingRefSchema.safeParse({
      type: value?.type,
      id: value?.id,
    });
    if (!parsed.success || seen.has(catalogLandingKey(parsed.data))) return [];
    seen.add(catalogLandingKey(parsed.data));
    return [parsed.data];
  });
}
function seedSelection(data: Props["data"]) {
  if (Array.isArray(data.selectedItems)) return refsFrom(data.selectedItems);
  const provenance = refsFrom(data.catalogLandingGeneration?.items);
  return provenance.length
    ? provenance
    : refsFrom((data.columns ?? []).map((column: any) => column?.itemRef));
}
function imageUrl(value: unknown) {
  const parsed = catalogLandingImageUrlSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}
function TextField({
  label,
  value,
  onChange,
  multiline = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
}) {
  const id = useId();
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block text-xs font-medium text-slate-600">
        {label}
      </label>
      {multiline ? (
        <Textarea
          id={id}
          value={value}
          onChange={event => onChange(event.target.value)}
          className="text-sm"
        />
      ) : (
        <Input
          id={id}
          value={value}
          onChange={event => onChange(event.target.value)}
          className="min-h-11 text-sm"
        />
      )}
    </div>
  );
}

/** The key resets all local selections/requests when a settings panel changes blocks. */
export function CatalogComparisonModuleSettings(props: Props) {
  const scope = useCourse360CatalogScope(props.expectedOrgId);
  const target = useCourse360CatalogTarget([props.expectedOrgId, props.courseId, props.blockId]);
  if (!scope.ready || !scope.orgId) return <p role="status" className="text-sm text-slate-600">Select the active organization before comparing items.</p>;
  return <CatalogComparisonSettingsBody key={`${scope.key}:${target.key}`} {...props} orgId={scope.orgId} isScopeCurrent={() => target.isCurrent() && (scope.isCurrent?.() ?? scope.ready)} />;
}

function CatalogComparisonSettingsBody({ data, onChange, blockId, courseId, orgId, isScopeCurrent }: Props & {orgId:number;isScopeCurrent:()=>boolean}) {
  const initial = useRef(data.orgId === orgId ? seedSelection(data) : []);
  const [open, setOpen] = useState(true);
  const [confirmed, setConfirmed] = useState(false);
  const [applying, setApplying] = useState(false);
  const applyingRef = useRef(false);
  const [selected, setSelected] = useState(() => initial.current.slice(0, 4));
  const [search, setSearch] = useState("");
  const [type, setType] = useState("all");
  const [instructions, setInstructions] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const mounted = useRef(false);
  const operation = useRef(0);
  const pending = useRef<number | null>(null);
  const selectionGeneration = useRef(0);
  const selectedRef = useRef(selected);
  const instructionsRef = useRef(instructions);
  selectedRef.current = selected;
  instructionsRef.current = instructions;
  const snapshot = JSON.stringify(data);
  const latest = useRef({ blockId, data, onChange, snapshot, revision: 0 });
  // Observe value changes, not merely prop identity. Even edit-then-revert makes
  // an older request stale; equivalent parent rerenders do not lose a selection.
  latest.current = {
    blockId,
    data,
    onChange,
    snapshot,
    revision:
      latest.current.revision + (latest.current.snapshot === snapshot ? 0 : 1),
  };
  const cache = useRef(new Map<string, CatalogLandingItem>());
  const scopeQuery = trpc.catalogComparison.scope.useQuery({ expectedOrgId: orgId }, { staleTime: 0 });
  const query = trpc.catalogComparison.listCatalogLandingItems.useQuery(
    { expectedOrgId: orgId, search: search.trim() || undefined },
    { enabled: open && !!scopeQuery.data && !scopeQuery.error }
  );
  const generate = trpc.catalogComparison.generateCatalogComparisonFeatures.useMutation();
  const validate = trpc.catalogComparison.validateReview.useMutation();
  // Cache only public catalog metadata. A refetch must never reseed selection,
  // replace manual edits, or call the parent's onChange/Save handler.
  for (const raw of [
    ...(data.orgId === orgId ? data.catalogComparisonSources ?? data.catalogLandingGeneration?.items ?? [] : []),
    ...(query.data ?? []),
  ]) {
    const parsed = catalogLandingItemSchema.safeParse(raw);
    if (parsed.success && parsed.data.orgId === orgId)
      cache.current.set(catalogLandingKey(parsed.data), parsed.data);
  }
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      operation.current += 1;
      pending.current = null;
    };
  }, []);

  function current(context: RequestContext) {
    return (
      mounted.current &&
      isScopeCurrent() &&
      context.orgId === orgId &&
      operation.current === context.token &&
      latest.current.blockId === context.blockId &&
      latest.current.snapshot === context.snapshot &&
      latest.current.revision === context.revision &&
      selectionGeneration.current === context.selectionGeneration &&
      JSON.stringify(selectedRef.current) === JSON.stringify(context.items) &&
      instructionsRef.current === context.instructions
    );
  }
  function invalidate(message: string | null = null) {
    operation.current += 1;
    pending.current = null;
    setBusy(false);
    setConfirmed(false);
    setReview(null);
    setError(null);
    setNotice(message);
  }
  function select(next: CatalogLandingRef[]) {
    selectionGeneration.current += 1;
    selectedRef.current = next;
    setSelected(next);
    invalidate();
  }
  function toggle(ref: CatalogLandingRef) {
    const previous = selectedRef.current;
    const key = catalogLandingKey(ref);
    if (previous.some(value => catalogLandingKey(value) === key))
      select(previous.filter(value => catalogLandingKey(value) !== key));
    else if (previous.length < 4)
      select([...previous, { type: ref.type, id: ref.id }]);
  }
  function move(index: number, delta: number) {
    const next = [...selectedRef.current];
    if (index + delta < 0 || index + delta >= next.length) return;
    [next[index], next[index + delta]] = [next[index + delta], next[index]];
    select(next);
  }
  function editColumn(index: number, patch: Record<string, unknown>) {
    invalidate();
    const live = latest.current;
    const columns = Array.isArray(live.data.columns) ? live.data.columns : [];
    live.onChange({
      ...live.data,
      columns: columns.map((column: any, i: number) =>
        i === index ? { ...column, ...patch } : column
      ),
    });
  }
  async function generateFeatures() {
    if (
      applyingRef.current || !scopeQuery.data || !!scopeQuery.error ||
      pending.current !== null ||
      selectedRef.current.length < 2 ||
      selectedRef.current.length > 4
    )
      return;
    const context: RequestContext = {
      orgId,
      token: ++operation.current,
      blockId: latest.current.blockId,
      snapshot: latest.current.snapshot,
      revision: latest.current.revision,
      selectionGeneration: selectionGeneration.current,
      items: selectedRef.current.map(ref => ({ ...ref })),
      instructions: instructionsRef.current,
    };
    pending.current = context.token;
    setBusy(true);
    setReview(null);
    setError(null);
    setNotice(null);
    try {
      const response = await generate.mutateAsync({
        expectedOrgId: orgId, input: { items: context.items,
        ...(context.instructions.trim()
          ? { instructions: context.instructions.trim() }
          : {}),
        },
      });
      if (!current(context)) {
        if (mounted.current && operation.current === context.token)
          setNotice(
            "This block changed during generation. Its current content is unchanged; generate again to review a fresh draft."
          );
        return;
      }
      const result = generatedSchema.parse(response);
      if (result.orgId !== orgId) throw new Error("The organization changed. Generate again.");
      assertCatalogLandingSchool(result.sources, orgId, scopeQuery.data?.baseUrl);
      assertCatalogLandingRefsMatch(context.items, result.sources);
      assertCatalogLandingRefsMatch(context.items, result.data.selectedItems);
      if (
        result.data.columns.length !== context.items.length ||
        result.data.rows.some(row => row.values.length !== context.items.length)
      )
        throw new Error(
          "The draft does not match the selected cards. Please generate again."
        );
      const canonical = createCatalogComparisonData(result.sources);
      result.data.columns.forEach((column, index) => {
        const sourceColumn = canonical.columns[index];
        if (column.buttonLink !== sourceColumn.buttonLink || column.imageUrl !== sourceColumn.imageUrl ||
            column.priceLabel !== sourceColumn.priceLabel || column.label !== sourceColumn.label ||
            column.badge !== sourceColumn.badge || column.description !== sourceColumn.description)
          throw new Error("Generated item facts, images, prices and destinations must match the reviewed catalog sources.");
        if (column.itemRef)
          assertCatalogLandingRefsMatch(
            [context.items[index]],
            [column.itemRef]
          );
        column.itemRef = { ...context.items[index] };
      });
      if (JSON.stringify(result.data.rows) !== JSON.stringify(canonical.rows))
        throw new Error("Generated source facts do not match the reviewed catalog.");
      setReview({ ...result, context });
    } catch (failure) {
      if (current(context))
        setError(
          `Could not generate features: ${failure instanceof z.ZodError ? "The response was incomplete. Please retry." : failure instanceof Error ? failure.message : "Please retry."} Your selection and current block content are retained.`
        );
    } finally {
      if (mounted.current && operation.current === context.token) {
        pending.current = null;
        setBusy(false);
      }
    }
  }
  const reviewCurrent = review !== null && current(review.context);
  async function apply() {
    if (!review || !confirmed || !current(review.context) || applyingRef.current) return;
    const captured = review;
    applyingRef.current = true;
    setApplying(true);
    try {
      const response = await validate.mutateAsync({ expectedOrgId: orgId, items: captured.context.items,
        sourceFingerprint: captured.fingerprint, ...(courseId ? {targetCourseId:courseId} : {}) });
      if (!current(captured.context)) return;
      const checked = parseCatalogReviewSources(response, { orgId, items:captured.context.items,
        sourceFingerprint:captured.fingerprint, baseUrl:scopeQuery.data?.baseUrl });
      const live = latest.current;
      const replacement = captured.data;
      invalidate("Applied to this editor draft only. Use your editor’s save controls to save.");
      live.onChange({ ...live.data, orgId, presentation: "catalog", layout: "cards", catalogModule: true,
        catalogComparisonSources: structuredClone(checked.sources),
        selectedItems: replacement.selectedItems.map(ref => ({ ...ref })),
        columns: replacement.columns.map(column => ({ ...column, featureBullets: column.featureBullets ? [...column.featureBullets] : undefined })),
        rows: replacement.rows.map(row => ({ ...row, values: [...row.values] })),
        accentColor: live.data.accentColor || checked.accentColor || "#24abbc" });
    } catch (failure) {
      if (current(captured.context)) setError(failure instanceof Error ? failure.message : "Review is stale. Generate again; current content is retained.");
    } finally { applyingRef.current = false; if (mounted.current) setApplying(false); }
  }
  const shown = (query.data ?? []).filter(
    item =>
      item.orgId === orgId && (type === "all" || item.type === type) &&
      (!search.trim() ||
        `${item.title} ${catalogLandingTypeLabels[item.type]}`
          .toLowerCase()
          .includes(search.trim().toLowerCase()))
  );
  const columns: Record<string, any>[] = Array.isArray(data.columns)
    ? data.columns
    : [];
  function titleFor(ref: CatalogLandingRef) {
    return (
      cache.current.get(catalogLandingKey(ref))?.title ??
      (data.orgId === orgId ? columns : []).find(
        column =>
          column.itemRef &&
          catalogLandingKey(column.itemRef) === catalogLandingKey(ref)
      )?.label ??
      `${catalogLandingTypeLabels[ref.type]} #${ref.id}`
    );
  }

  return (
    <details
      open={open}
      onToggle={event => setOpen(event.currentTarget.open)}
      data-catalog-comparison-block={blockId}
      className="rounded-lg border border-cyan-200 bg-cyan-50/30 p-3"
    >
      <summary className="cursor-pointer text-sm font-semibold text-[#0b1d35]">
        Catalog comparison cards
      </summary>
      <div className="mt-3 space-y-4">
        <p className="text-xs leading-relaxed text-slate-600">
          Choose 2–4 products, downloads, courses, quizzes or cohorts for this
          block only. Generate features to review an in-memory draft; selection
          and generation do not change current content. Apply updates this block
          in the editor. Use your editor’s save controls.
        </p>
        {scopeQuery.error && <p role="alert" className="text-sm text-red-700">{scopeQuery.error.message} AI comparison requires an active paid school plan and authoring permission.</p>}
        {data.orgId && data.orgId !== orgId && <p role="status" className="text-sm text-amber-900">This copied comparison belongs to another organization. Its current content is retained. Select items from this organization and explicitly apply a new comparison.</p>}
        {initial.current.length > 4 && (
          <p className="text-xs text-amber-900">
            This older block has more than four linked items. Only the first
            four are staged here; all existing content is retained until you
            explicitly apply a replacement.
          </p>
        )}
        <section aria-label="Catalog browser" className="space-y-2">
          <Input
            aria-label="Search catalog"
            placeholder="Search catalog"
            maxLength={200}
            value={search}
            onChange={event => setSearch(event.target.value)}
          />
          <label className="flex items-center gap-2 text-xs text-slate-600">
            Item type
            <select
              aria-label="Catalog item type"
              value={type}
              onChange={event => setType(event.target.value)}
              className="min-w-0 rounded border bg-white p-1"
            >
              <option value="all">All types</option>
              {Object.entries(catalogLandingTypeLabels).map(
                ([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                )
              )}
            </select>
          </label>
          <div
            className="max-h-64 space-y-2 overflow-y-auto rounded border bg-white p-2"
            aria-label="Catalog results"
          >
            {query.isLoading ? (
              <p className="text-xs text-slate-500">Loading catalog…</p>
            ) : query.error ? (
              <div role="alert" className="space-y-2 text-xs text-red-700">
                <p>Could not load catalog: {query.error.message}</p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    void query.refetch();
                  }}
                >
                  Retry catalog
                </Button>
              </div>
            ) : shown.length === 0 ? (
              <p className="text-xs text-slate-500">No matching items.</p>
            ) : (
              shown.map(item => {
                const key = catalogLandingKey(item);
                const checked = selected.some(
                  ref => catalogLandingKey(ref) === key
                );
                const thumbnail = imageUrl(item.imageUrl);
                return (
                  <label
                    key={key}
                    className="flex cursor-pointer items-center gap-2 rounded border p-2 text-xs"
                  >
                    <input
                      type="checkbox"
                      aria-label={`Select ${catalogLandingTypeLabels[item.type]}: ${item.title}`}
                      checked={checked}
                      disabled={!checked && selected.length >= 4}
                      onChange={() => toggle(item)}
                      className="accent-[#24abbc]"
                    />
                    {thumbnail ? (
                      <img
                        src={thumbnail}
                        alt=""
                        loading="lazy"
                        className="h-12 w-12 shrink-0 rounded bg-slate-50 object-contain"
                      />
                    ) : (
                      <span
                        aria-hidden="true"
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded bg-slate-100 text-slate-500"
                      >
                        —
                      </span>
                    )}
                    <span className="min-w-0 break-words">
                      <span className="block font-medium text-slate-900">
                        {item.title}
                      </span>
                      <span className="text-slate-500">
                        {catalogLandingTypeLabels[item.type]}
                      </span>
                    </span>
                  </label>
                );
              })
            )}
          </div>
        </section>
        <section aria-label="Selected catalog items" className="space-y-2">
          <p className="text-xs font-semibold text-[#0b1d35]" aria-live="polite">
            Selected items ({selected.length}/4) · minimum 2
          </p>
          {selected.map((ref, index) => {
            const title = titleFor(ref);
            const thumbnail = imageUrl(
              cache.current.get(catalogLandingKey(ref))?.imageUrl
            );
            return (
              <div
                key={catalogLandingKey(ref)}
                data-selected-catalog-item={catalogLandingKey(ref)}
                className="flex items-start gap-2 rounded border border-cyan-100 bg-white p-2"
              >
                {thumbnail && (
                  <img
                    src={thumbnail}
                    alt=""
                    loading="lazy"
                    className="h-10 w-10 shrink-0 rounded object-contain"
                  />
                )}
                <span className="min-w-0 flex-1 break-words text-xs">
                  <strong>
                    {index + 1}. {title}
                  </strong>
                  <span className="block text-slate-500">
                    {catalogLandingTypeLabels[ref.type]}
                  </span>
                </span>
                <div className="flex shrink-0 gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon" className="h-11 w-11"
                    aria-label={`Move ${title} up`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    ↑
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon" className="h-11 w-11"
                    aria-label={`Move ${title} down`}
                    disabled={index === selected.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    ↓
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon" className="h-11 w-11"
                    aria-label={`Remove ${catalogLandingTypeLabels[ref.type]}: ${title}`}
                    onClick={() =>
                      select(
                        selectedRef.current.filter(
                          item =>
                            catalogLandingKey(item) !== catalogLandingKey(ref)
                        )
                      )
                    }
                  >
                    ×
                  </Button>
                </div>
              </div>
            );
          })}
        </section>
        <label className="block space-y-1 text-xs font-medium text-slate-600">
          Feature instructions (optional)
          <Textarea
            aria-label="Feature instructions"
            maxLength={2000}
            value={instructions}
            onChange={event => {
              instructionsRef.current = event.target.value;
              selectionGeneration.current += 1;
              setInstructions(event.target.value);
              invalidate();
            }}
            placeholder="Audience, tone, or features to emphasize"
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            className="min-h-11 bg-[#24abbc] text-[#0b1d35] hover:bg-[#4ad9e0]"
            disabled={busy || applying || !!scopeQuery.error || !scopeQuery.data || selected.length < 2 || selected.length > 4}
            onClick={() => {
              void generateFeatures();
            }}
          >
            {busy
              ? "Generating features…"
              : error
                ? "Retry generation"
                : "Generate features"}
          </Button>
          {(busy || review) && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="min-h-11"
              disabled={applying}
              onClick={() =>
                invalidate(
                  "Draft cancelled. Your selection is retained and current block content is unchanged."
                )
              }
            >
              Cancel
            </Button>
          )}
        </div>
        {error && (
          <p role="alert" className="text-xs text-red-700">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="text-xs text-[#0b1d35]">
            {notice}
          </p>
        )}
        {review && (
          <section
            aria-label="Generated comparison draft"
            className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3"
          >
            <h4 className="text-sm font-semibold text-slate-900">
              Review generated cards
            </h4>
            <p className="text-xs text-amber-900">
              Applying replaces only this block's current selected card content
              and comparison metadata. Current content is retained until you
              apply. Other blocks and page settings are never changed.
            </p>
            {!reviewCurrent && (
              <p role="alert" className="text-xs text-red-700">
                This block changed after generation. Generate again before
                applying; your manual edits are unchanged.
              </p>
            )}
            <div className="grid min-w-0 gap-3 sm:grid-cols-2">
              {review.data.columns.map((column, index) => (
                <article
                  key={catalogLandingKey(review.data.selectedItems[index])}
                  className="min-w-0 space-y-2 rounded-lg border bg-white p-3 text-xs"
                >
                  {imageUrl(column.imageUrl) && (
                    <img
                      src={imageUrl(column.imageUrl)}
                      alt={column.label}
                      loading="lazy"
                      className="h-28 w-full rounded bg-slate-50 object-contain"
                    />
                  )}
                  {column.badge && (
                    <p className="font-medium text-[#0b1d35]">{column.badge}</p>
                  )}
                  <h5 className="break-words text-sm font-semibold">
                    {column.label}
                  </h5>
                  {column.description && (
                    <p className="whitespace-pre-wrap break-words">
                      {column.description}
                    </p>
                  )}
                  {column.priceLabel && (
                    <p className="font-medium">{column.priceLabel}</p>
                  )}
                  <ul className="list-disc space-y-1 pl-4">
                    {(column.featureBullets ?? []).map((feature, i) => (
                      <li key={i} className="whitespace-pre-wrap break-words">
                        {feature}
                      </li>
                    ))}
                  </ul>
                  {column.buttonEnabled && (
                    <p className="break-all text-[#0b1d35]">
                      {column.buttonText || "View item details"}:{" "}
                      {column.buttonLink}
                    </p>
                  )}
                </article>
              ))}
            </div>
            <label className="flex min-h-11 items-start gap-2 text-xs">
              <input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} disabled={!reviewCurrent || applying} />
              I confirm replacing only this block’s comparison cards with the reviewed draft. Other content is unchanged.
            </label>
            <Button
              type="button"
              size="sm"
              className="min-h-11 bg-[#24abbc] text-[#0b1d35] hover:bg-[#4ad9e0]"
              disabled={!reviewCurrent || busy || applying || !confirmed}
              onClick={() => { void apply(); }}
            >
              {applying ? "Checking sources…" : "Apply to this block"}
            </Button>
          </section>
        )}
        <TextField label="Comparison heading" value={data.headline ?? ""} onChange={value => { invalidate(); latest.current.onChange({...latest.current.data, headline:value}); }} />
        <TextField label="Comparison introduction" value={data.subtext ?? ""} multiline onChange={value => { invalidate(); latest.current.onChange({...latest.current.data, subtext:value}); }} />
        {columns.length > 0 && (
          <section
            aria-label="Current card content"
            className="space-y-3 border-t border-cyan-100 pt-3"
          >
            <p className="text-xs text-slate-600">
              Edit current cards directly below. These edits update this block's
              editor draft, not the generated preview. Titles, highlighting and buttons are editable below. Saved facts remain in the expandable comparison details.
            </p>
            {columns.map((column, index) => (
              <div
                key={index}
                className="space-y-2 rounded border bg-white p-3"
              >
                <h4 className="break-words text-xs font-semibold text-slate-800">
                  {column.label || `Card ${index + 1}`}
                </h4>
                <TextField label={`Card ${index + 1} title`} value={column.label ?? ""} onChange={value => editColumn(index, {label:value})} />
                <label className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" checked={column.highlight === true} onChange={event => editColumn(index,{highlight:event.target.checked})} />Highlight card {index + 1}</label>
                <label className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" checked={column.buttonEnabled !== false} onChange={event => editColumn(index,{buttonEnabled:event.target.checked})} />Show card {index + 1} button</label>
                <TextField label={`Card ${index + 1} button text`} value={column.buttonText ?? ""} onChange={value => editColumn(index,{buttonText:value})} />
                <TextField label={`Card ${index + 1} button link`} value={column.buttonLink ?? ""} onChange={value => editColumn(index,{buttonLink:value})} />
                <TextField
                  label={`Card ${index + 1} image URL`}
                  value={column.imageUrl ?? ""}
                  onChange={value => editColumn(index, { imageUrl: value })}
                />
                <TextField
                  label={`Card ${index + 1} description`}
                  value={column.description ?? ""}
                  multiline
                  onChange={value => editColumn(index, { description: value })}
                />
                <TextField
                  label={`Card ${index + 1} price`}
                  value={column.priceLabel ?? ""}
                  onChange={value => editColumn(index, { priceLabel: value })}
                />
                <TextField
                  label={`Card ${index + 1} badge`}
                  value={column.badge ?? ""}
                  onChange={value => editColumn(index, { badge: value })}
                />
                <p className="text-xs font-medium text-slate-600">
                  Feature bullets
                </p>
                {(Array.isArray(column.featureBullets)
                  ? column.featureBullets
                  : []
                ).map((feature: string, i: number) => (
                  <div key={i} className="flex items-end gap-2">
                    <div className="min-w-0 flex-1">
                      <TextField
                        label={`Card ${index + 1} feature ${i + 1}`}
                        value={feature}
                        onChange={value =>
                          editColumn(index, {
                            featureBullets: column.featureBullets.map(
                              (entry: string, j: number) =>
                                j === i ? value : entry
                            ),
                          })
                        }
                      />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon" className="h-11 w-11"
                      aria-label={`Remove card ${index + 1} feature ${i + 1}`}
                      onClick={() =>
                        editColumn(index, {
                          featureBullets: column.featureBullets.filter(
                            (_: string, j: number) => j !== i
                          ),
                        })
                      }
                    >
                      ×
                    </Button>
                  </div>
                ))}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="min-h-11"
                  onClick={() =>
                    editColumn(index, {
                      featureBullets: [...(column.featureBullets ?? []), ""],
                    })
                  }
                >
                  Add feature to card {index + 1}
                </Button>
              </div>
            ))}
          </section>
        )}
      </div>
    </details>
  );
}
