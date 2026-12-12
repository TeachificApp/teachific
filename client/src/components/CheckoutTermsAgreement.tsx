/**
 * Terms box for pages that start a school checkout from their own buy button.
 * Shows the school's additional terms and the agreement checkbox when the
 * school (or this item) asks buyers to accept terms before checkout.
 */
import { useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { sanitize } from "@/lib/sanitize";
import { schoolPolicyPath } from "@shared/checkoutTerms";

export default function CheckoutTermsAgreement({
  contentType, contentId, orgSlug, accepted, onAcceptedChange, onRequiredChange, showCheckbox = true, className,
}: {
  /** Checkout content type ("course", "download", …) or "other" for a school-level check. */
  contentType: string;
  contentId?: number | null;
  /** For page-builder blocks: the school, when the item isn't a catalog item. */
  orgSlug?: string;
  accepted?: boolean;
  onAcceptedChange?: (value: boolean) => void;
  /** Called with whether the buyer must accept before the buy button works. */
  onRequiredChange?: (required: boolean) => void;
  /** false = show the terms only (the page has its own consent checkbox). */
  showCheckbox?: boolean;
  className?: string;
}) {
  const { data } = trpc.checkoutTerms.forItem.useQuery(
    { contentType, ...(contentId ? { contentId } : {}), ...(orgSlug ? { orgSlug } : {}) },
    { retry: false },
  );
  useEffect(() => { onRequiredChange?.(data?.required === true); }, [data?.required]);
  if (!data?.required) return null;

  const hrefFor = (link: { kind: string; url: string | null }) =>
    link.kind === "url" ? (link.url ?? "#") : schoolPolicyPath(data.orgSlug, link.kind === "school_privacy" ? "privacy" : "terms");

  const sentence = data.showPolicies && data.links.length > 0 ? (
    <span>
      <span dangerouslySetInnerHTML={{ __html: sanitize(data.agreementText) }} />{" "}
      {data.links.map((link, i) => (
        <span key={i}>
          {i > 0 && " and "}
          <a href={hrefFor(link)} target="_blank" rel="noopener noreferrer" className="underline">{link.label}</a>
        </span>
      ))}
      {data.additionalTerms ? ", and the terms above." : "."}
    </span>
  ) : (
    <span>I have read and agree to the terms above.</span>
  );

  return (
    <div className={`space-y-2 text-left ${className ?? ""}`} data-testid="checkout-terms-agreement">
      {data.additionalTerms && (
        <div className="max-h-40 overflow-y-auto rounded-lg border bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 whitespace-pre-wrap">
          {data.additionalTerms}
        </div>
      )}
      {showCheckbox ? (
        <label className="flex items-start gap-2 text-xs text-slate-600 cursor-pointer">
          <input type="checkbox" className="mt-0.5" checked={!!accepted} onChange={(e) => onAcceptedChange?.(e.target.checked)} />
          {sentence}
        </label>
      ) : data.showPolicies && data.links.length > 0 ? (
        <p className="text-xs text-slate-600">
          Policies:{" "}
          {data.links.map((link, i) => (
            <span key={i}>{i > 0 && " · "}<a href={hrefFor(link)} target="_blank" rel="noopener noreferrer" className="underline">{link.label}</a></span>
          ))}
        </p>
      ) : null}
    </div>
  );
}
