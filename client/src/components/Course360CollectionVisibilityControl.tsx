import { useId, useState } from "react";
import { trpc } from "@/lib/trpc";
import { getOrgBaseUrlFromOrg } from "@/lib/orgUrl";
import type { Course360CollectionScope } from "@/hooks/useCourse360CollectionScope";

export type CollectionDirectoryVisibility = "listed" | "hidden";
export function collectionDirectoryVisibility(value: unknown): CollectionDirectoryVisibility {
  return value === "hidden" ? "hidden" : "listed";
}

export function Course360CollectionVisibilityControl({ value, onChange, disabled = false }: {
  value: CollectionDirectoryVisibility;
  onChange: (value: CollectionDirectoryVisibility) => void;
  disabled?: boolean;
}) {
  const name = useId();
  return (
    <fieldset disabled={disabled} className="space-y-2 rounded-lg border border-border bg-muted/20 p-3 text-foreground">
      <legend className="px-1 text-sm font-semibold">Education Library directory</legend>
      {(["listed", "hidden"] as const).map(option => (
        <label key={option} className="flex cursor-pointer items-start gap-2 rounded-md p-1 focus-within:ring-2 focus-within:ring-[var(--org-primary)]">
          <input type="radio" name={name} value={option} checked={value === option} onChange={() => onChange(option)} className="mt-1 accent-[var(--org-primary)]" />
          <span><span className="block text-sm font-medium">{option === "listed" ? "Listed" : "Hidden"}</span>
            <span className="block text-xs text-muted-foreground">{option === "listed" ? "Appears in this school's Collections directory when published." : "Not in the directory. Available only by direct link when published."}</span>
          </span>
        </label>
      ))}
      <p className="text-xs text-muted-foreground">Independent of publishing. Draft collections are unavailable in the directory and by direct link. Course access and enrollment do not change.</p>
    </fieldset>
  );
}

export function Course360CollectionVisibilityBadge({ value }: { value: unknown }) {
  const hidden = collectionDirectoryVisibility(value) === "hidden";
  return <span className={`rounded border px-2 py-0.5 text-xs ${hidden ? "border-slate-300 text-slate-600" : "border-teal-700 text-teal-700"}`}>{hidden ? "Hidden" : "Listed"}</span>;
}

export function Course360CollectionDirectLinks({ collection, scope }: {
  collection: { id: number; isPublished?: boolean };
  scope: Course360CollectionScope;
}) {
  const [status, setStatus] = useState("");
  // Branding lookup is never authorization. Scope comes only from the protected fresh RPC.
  const organization = trpc.orgs.myContext.useQuery(undefined, { enabled: scope.ready, staleTime: 0, refetchOnMount: "always" });
  const org = organization.data?.org;
  const href = org?.id === scope.input.orgId && org.slug ? `${getOrgBaseUrlFromOrg(org)}/collections/${collection.id}` : null;
  if (collection.isPublished === false || !scope.ready || !href) return null;
  const copy = async () => {
    if (!scope.isCurrent()) return;
    try {
      await navigator.clipboard.writeText(href);
      if (scope.isCurrent()) setStatus("Direct link copied");
    } catch {
      if (scope.isCurrent()) setStatus("Could not copy. Open the direct link and copy its address.");
    }
  };
  return <span className="flex flex-wrap items-center gap-2 text-xs">
    <button type="button" onClick={copy} className="rounded px-1 py-1 text-[var(--org-primary)] underline focus-visible:ring-2 focus-visible:ring-[var(--org-primary)]">Copy direct link</button>
    <a href={href} target="_blank" rel="noopener noreferrer" onClick={event => { if (!scope.isCurrent()) event.preventDefault(); }} className="rounded px-1 py-1 text-[var(--org-primary)] underline focus-visible:ring-2 focus-visible:ring-[var(--org-primary)]">Open direct link</a>
    <span role="status">{status}</span>
  </span>;
}
