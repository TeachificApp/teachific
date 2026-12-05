import { useEffect, useMemo } from "react";
import { trpc } from "@/lib/trpc";
import { Course360PublicCollectionShell, Course360PublicCourseCards, publicCollectionImage, usePublicCollectionScope } from "@/components/Course360PublicCollectionShell";

function useHiddenCollectionNoIndex(hidden: boolean) {
  useEffect(() => {
    if (!hidden) return;
    const existing = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const meta = existing ?? document.createElement("meta");
    const previous = existing?.getAttribute("content");
    meta.name = "robots";
    meta.content = "noindex, nofollow";
    if (!existing) document.head.appendChild(meta);
    return () => {
      if (!existing) meta.remove();
      else if (previous == null) meta.removeAttribute("content");
      else meta.setAttribute("content", previous);
    };
  }, [hidden]);
}

export default function Course360CollectionPage() {
  const scope = usePublicCollectionScope();
  return <Course360PublicCollectionShell orgSlug={scope.orgSlug} href={scope.href}><CollectionDetail key={`${scope.key}:${scope.id}`} scope={scope} /></Course360PublicCollectionShell>;
}

function CollectionDetail({ scope }: { scope: ReturnType<typeof usePublicCollectionScope> }) {
  const input = useMemo(() => ({ ...scope.input, id: scope.id ?? 0 }), [scope.input, scope.id]);
  const query = trpc.lmsPublic.getCollection.useQuery(input, { enabled: scope.id !== null, retry: false });
  const collection = !query.isError && query.data?.isPublished !== false ? query.data : undefined;
  useHiddenCollectionNoIndex(collection?.directoryVisibility === "hidden");
  const back = <nav aria-label="Collection navigation" className="mb-8 flex flex-wrap gap-5 text-sm">
    <a href={scope.href("/education-library")} className="rounded text-[var(--org-primary)] underline focus-visible:ring-2 focus-visible:ring-[var(--org-primary)]">Back to Education Library</a>
    <a href={scope.href("/collections")} className="rounded text-[var(--org-primary)] underline focus-visible:ring-2 focus-visible:ring-[var(--org-primary)]">Browse Collections</a>
  </nav>;
  if (scope.id === null || query.isError || (!query.isLoading && !collection)) return <>{back}<section className="rounded-xl border border-border bg-card p-8 text-card-foreground"><h1 className="text-2xl font-semibold">Collection unavailable</h1><p role="alert" className="mt-3 text-muted-foreground">This collection may not be published or may not be available at this school. Return to the Education Library to browse available learning.</p></section></>;
  if (query.isLoading || !collection) return <>{back}<p role="status" className="py-12 text-muted-foreground">Loading collection…</p></>;
  const image = publicCollectionImage(collection.coverImageUrl);
  return <>
    {back}
    <section className="mb-10 overflow-hidden rounded-xl border border-border bg-card text-card-foreground">
      {image && <img src={image} alt="" className="max-h-72 w-full object-cover" />}
      <div className="border-l-4 border-[var(--org-primary)] p-6 sm:p-8">
        {collection.label && <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{collection.label}</p>}
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{collection.title}</h1>
        {collection.description && <p className="mt-4 max-w-3xl text-muted-foreground">{collection.description}</p>}
      </div>
    </section>
    <section aria-labelledby="collection-courses-heading">
      <h2 id="collection-courses-heading" className="mb-5 text-2xl font-semibold">Courses in this collection</h2>
      {collection.courses?.length ? <Course360PublicCourseCards courses={collection.courses} href={scope.href} /> : <p className="rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">There are no public courses in this collection yet.</p>}
      <p className="mt-5 text-xs text-muted-foreground">Viewing a collection does not grant course access. Individual course enrollment and access requirements apply.</p>
    </section>
  </>;
}
