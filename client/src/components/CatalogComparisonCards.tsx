import React, { useState } from "react";
import { ArrowUpRight, BookOpen, Check } from "lucide-react";
import {
  catalogLandingButtonUrlSchema,
  catalogLandingImageUrlSchema,
} from "@shared/catalogLanding";

type ComparisonColumn = {
  label?: string;
  badge?: string;
  imageUrl?: string;
  highlight?: boolean;
  buttonEnabled?: boolean;
  buttonText?: string;
  buttonLink?: string;
  description?: string;
  priceLabel?: string;
  featureBullets?: string[];
  itemRef?: unknown;
};
type ComparisonRow = {
  feature?: string;
  values?: Array<string | boolean | null>;
};

// Catalog copy and owner edits are React text, never executable HTML.
const text = (value: unknown): string =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";
const nonemptyText = (value: unknown): string =>
  text(value).trim() ? text(value) : "";
const object = (value: unknown): value is Record<string, any> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const color = (value: unknown): string | undefined =>
  typeof value === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value.trim())
    ? value.trim() : undefined;

function ResourceImage({ imageUrl, title }: { imageUrl?: string; title: string }) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  // This installation serves saved public URLs directly; no generated media or uploads.
  const parsed = catalogLandingImageUrlSchema.safeParse(imageUrl);
  const src = parsed.success ? parsed.data : null;
  return (
    <div className={`relative flex aspect-[16/10] w-full shrink-0 items-center justify-center overflow-hidden rounded-xl ${src && src !== failedSource ? "bg-[#0b1d35]" : "bg-[#eafbfd]"}`}>
      {src && src !== failedSource ? (
        <img src={src} alt={title} loading="lazy" decoding="async"
          className="h-full w-full bg-[#0b1d35] object-contain"
          onError={() => setFailedSource(src)} />
      ) : (
        <div role="img" aria-label={`Resource illustration for ${title}`}
          className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#eafbfd] via-white to-[#eafbfd] p-5 text-[#0b1d35]">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#24abbc]/20 bg-white shadow-sm">
            <BookOpen className="h-8 w-8 text-[var(--catalog-accent)]" aria-hidden="true" strokeWidth={1.5} />
          </span>
          <span className="text-xs font-medium tracking-wide">Explore this resource</span>
        </div>
      )}
    </div>
  );
}

/**
 * Snapshot ownership is checked without requiring an authenticated organization hook.
 * Known public school context additionally blocks a copied foreign module. Settings
 * own active-editor school isolation; this component never mutates saved snapshots.
 */
function matchesSchool(d: Record<string, any>, orgId?: number): boolean {
  const generation = object(d.catalogLandingGeneration) ? d.catalogLandingGeneration : undefined;
  const owners = [d.orgId, generation?.orgId].filter(value => value !== undefined);
  const sourceGroups = [d.catalogComparisonSources, generation?.items].filter(value => value !== undefined);
  for (const sources of sourceGroups) {
    if (!Array.isArray(sources) || sources.some(source => !object(source))) return false;
    owners.push(...sources.map(source => source.orgId));
  }
  if (owners.some(value => !Number.isSafeInteger(value) || value <= 0)) return false;
  if (owners.some(value => value !== owners[0])) return false;
  return orgId === undefined || owners.every(value => value === orgId);
}

/** Cards are opt-in at each mount; columns and source-fact rows remain editable data. */
export function CatalogComparisonCards({ d, blockId, orgId }: {
  d: Record<string, any>;
  blockId: string;
  orgId?: number;
}) {
  const columns: ComparisonColumn[] = Array.isArray(d.columns) ? d.columns : [];
  const rows: ComparisonRow[] = Array.isArray(d.rows) ? d.rows : [];
  // A local CSS variable honors inherited school branding without changing root tokens.
  const accent = color(d.accentColor) || "var(--org-primary, #24abbc)";
  const headingId = `catalog-comparison-cards-${blockId}`;
  const headline = nonemptyText(d.headline);
  // Tracks respond to editor container width, never truncate legacy resource arrays.
  const desktopColumns = columns.length <= 2 ? "" : columns.length === 3
    ? "@5xl/catalog-cards:grid-cols-3" : "@5xl/catalog-cards:grid-cols-4";
  if (!matchesSchool(d, orgId)) return null;

  return (
    <section aria-labelledby={headline ? headingId : undefined}
      aria-label={headline ? undefined : "Compare catalog resources"}
      className="min-w-0 max-w-full py-8 font-sans text-[#0b1d35] sm:py-12"
      style={{ backgroundColor: color(d.bgColor) || "#ffffff", "--catalog-accent": accent } as React.CSSProperties}>
      <div className="@container/catalog-cards mx-auto min-w-0 max-w-7xl px-4 sm:px-6">
        {(headline || nonemptyText(d.subtext)) && (
          <header className="mx-auto mb-8 max-w-3xl text-center [overflow-wrap:anywhere]">
            <div className="mx-auto mb-4 h-1 w-12 rounded-full" style={{ backgroundColor: accent }} />
            {headline && <h2 id={headingId} className="whitespace-pre-line text-2xl font-semibold leading-snug tracking-tight text-[#0b1d35] sm:text-3xl">{headline}</h2>}
            {nonemptyText(d.subtext) && <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-600">{text(d.subtext)}</p>}
          </header>
        )}
        {columns.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-[#24abbc]/30 bg-[#eafbfd] p-8 text-center text-sm text-[#0b1d35]">Select catalog resources to compare.</p>
        ) : (
          <div className={`grid auto-rows-fr grid-cols-1 items-stretch gap-5 ${columns.length > 1 ? "@xl/catalog-cards:grid-cols-2" : "mx-auto max-w-xl"} ${desktopColumns}`}>
            {columns.map((rawColumn, ci) => {
              const column: ComparisonColumn = object(rawColumn) ? rawColumn : {};
              const title = nonemptyText(column.label) || `Resource ${ci + 1}`;
              const titleId = `${headingId}-item-${ci}`;
              const unavailableId = `${titleId}-link-unavailable`;
              const metadataText = (pattern: RegExp) => {
                const row = rows.find(row => row && pattern.test(text(row.feature)));
                return nonemptyText(row?.values?.[ci]);
              };
              const description = nonemptyText(column.description) || metadataText(/^description$/i);
              const price = nonemptyText(column.priceLabel) || metadataText(/^(?:price|pricing|cost)$/i) || "See item details";
              const bullets = Array.isArray(column.featureBullets)
                ? column.featureBullets.filter(bullet => typeof bullet === "string" && bullet.trim()) : [];
              const link = catalogLandingButtonUrlSchema.safeParse(column.buttonLink);
              const buttonText = nonemptyText(column.buttonText) || "View item details";
              const highlighted = column.highlight === true;
              const buttonClass = "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-center text-sm font-semibold leading-5 transition-opacity [overflow-wrap:anywhere] hover:opacity-85 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--catalog-accent)]";
              const buttonStyle = { backgroundColor: highlighted ? accent : "#fff", borderColor: accent, color: "#0b1d35" };
              return (
                <article key={ci} aria-labelledby={titleId} data-catalog-card={ci + 1}
                  data-highlighted={highlighted ? "true" : undefined}
                  className="flex h-full min-w-0 flex-col rounded-3xl border-2 bg-white p-5 text-[#0b1d35] [overflow-wrap:anywhere] sm:p-6"
                  style={{ borderColor: highlighted ? accent : "#e2e8f0", boxShadow: highlighted ? "0 12px 36px rgba(36,171,188,0.18)" : "0 4px 20px rgba(11,29,53,0.05)" }}>
                  <ResourceImage imageUrl={column.imageUrl} title={title} />
                  <div className="mt-5">
                    {nonemptyText(column.badge) && <span className="mb-3 inline-flex max-w-full whitespace-pre-line rounded-full bg-[#eafbfd] px-3 py-1 text-xs font-semibold leading-5 text-[#0b1d35]">{text(column.badge)}</span>}
                    <h3 id={titleId} className="whitespace-pre-line text-xl font-semibold leading-7 tracking-tight">{title}</h3>
                    {description && <p className="mt-3 whitespace-pre-line text-sm leading-6 text-slate-600">{description}</p>}
                    <p data-card-price className="mt-5 whitespace-pre-line text-2xl font-bold leading-tight tracking-tight">{price}</p>
                  </div>
                  {bullets.length > 0 && (
                    <ul aria-label={`Highlights for ${title}`} className="mt-6 space-y-3 border-t border-slate-100 pt-5">
                      {bullets.map((bullet, bi) => <li key={bi} className="flex min-w-0 items-start gap-2.5 text-sm leading-6">
                        <Check aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-[var(--catalog-accent)]" strokeWidth={3} />
                        <span className="min-w-0 whitespace-pre-line">{bullet}</span>
                      </li>)}
                    </ul>
                  )}
                  {rows.length > 0 && (
                    <details className="mt-6 border-t border-slate-100 pt-5">
                      <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-slate-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--catalog-accent)]">View resource details</summary>
                      <dl className="mt-3 space-y-3 text-sm leading-6">
                        {rows.map((row, ri) => {
                          const value = row?.values?.[ci];
                          return <div key={ri} className="min-w-0">
                            <dt className="whitespace-pre-line font-semibold text-slate-700">{text(row?.feature)}</dt>
                            <dd className="mt-0.5 whitespace-pre-line text-slate-600">
                              {value === true ? <span className="inline-flex items-center gap-1.5"><Check aria-hidden="true" className="h-4 w-4 text-[var(--catalog-accent)]" />Included</span>
                                : value === false ? <span>Not included</span>
                                : value == null || value === "" ? <span>Not specified</span> : text(value)}
                            </dd>
                          </div>;
                        })}
                      </dl>
                    </details>
                  )}
                  {column.buttonEnabled !== false && (
                    <footer className="mt-auto pt-7">
                      {link.success ? <a href={link.data} aria-label={`${buttonText}: ${title}`} className={buttonClass} style={buttonStyle}>
                        <span className="min-w-0">{buttonText}</span><ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                      </a> : <>
                        <button type="button" disabled aria-label={`${buttonText}: ${title}`} aria-describedby={unavailableId}
                          className={`${buttonClass} cursor-not-allowed border-slate-200 bg-[#eafbfd] text-slate-600`}>{buttonText}</button>
                        <p id={unavailableId} className="mt-2 text-center text-xs leading-5 text-slate-600">Item link unavailable.</p>
                      </>}
                    </footer>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
