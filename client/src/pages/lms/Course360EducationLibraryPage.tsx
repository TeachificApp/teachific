import { useMemo, useState } from "react";
import { BookOpen, FolderOpen } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Course360PublicCollectionShell, Course360PublicCourseCards, publicCollectionImage, usePublicCollectionScope } from "@/components/Course360PublicCollectionShell";

type PublicCollection = { id: number; title: string; description?: string | null; label?: string | null; coverImageUrl?: string | null; isPublished?: boolean; directoryVisibility?: string; courseCount?: number };

/** Defensive rendering complements (never replaces) the server's listed-only filter. */
export function Course360CollectionsDirectory({ collections, href }: { collections: PublicCollection[]; href: (path: string) => string }) {
  const listed = collections.filter(collection => collection.isPublished !== false && collection.directoryVisibility !== "hidden");
  if (!listed.length) return <p className="rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">No collections are listed yet. Courses remain available in the catalog.</p>;
  return <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
    {listed.map(collection => {
      const image = publicCollectionImage(collection.coverImageUrl);
      return <article key={collection.id} className="overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-sm">
        {image ? <img src={image} alt="" loading="lazy" className="aspect-[3/1] w-full object-cover" /> : <div className="flex h-24 items-center gap-3 bg-muted px-5 text-[var(--org-primary)]"><FolderOpen aria-hidden="true" className="h-8 w-8" /><span className="text-xs font-semibold uppercase tracking-wider">Collection</span></div>}
        <div className="space-y-3 p-5">
          {collection.label && <p className="text-xs font-medium text-muted-foreground">{collection.label}</p>}
          <h3 className="text-lg font-semibold"><a href={href(`/collections/${collection.id}`)} className="rounded hover:underline focus-visible:ring-2 focus-visible:ring-[var(--org-primary)]">{collection.title}</a></h3>
          {collection.description && <p className="line-clamp-2 text-sm text-muted-foreground">{collection.description}</p>}
          <p className="text-xs text-muted-foreground">{collection.courseCount ?? 0} public course{collection.courseCount === 1 ? "" : "s"}</p>
          <a href={href(`/collections/${collection.id}`)} className="inline-block rounded text-sm font-semibold text-[var(--org-primary)] underline focus-visible:ring-2 focus-visible:ring-[var(--org-primary)]">Explore collection</a>
        </div>
      </article>;
    })}
  </div>;
}

export default function Course360EducationLibraryPage() {
  const scope = usePublicCollectionScope();
  return <Course360PublicCollectionShell orgSlug={scope.orgSlug} href={scope.href}><EducationLibrary key={scope.key} scope={scope} /></Course360PublicCollectionShell>;
}

function EducationLibrary({ scope }: { scope: ReturnType<typeof usePublicCollectionScope> }) {
  const [page, setPage] = useState(1);
  const [type, setType] = useState<"all" | "course" | "quiz" | "download" | "cohort">("all");
  const input = useMemo(() => ({ ...scope.input, page, pageSize: 12, ...(type === "all" ? {} : { type }) }), [scope.input, page, type]);
  // The normal catalog remains its existing API, not a collection-only replacement.
  const courses = trpc.lmsPublic.listCourses.useQuery(input, { retry: false });
  const collections = trpc.lmsPublic.listCollections.useQuery(scope.input, { retry: false });
  return <>
    <section className="mb-10 border-l-4 border-[var(--org-primary)] pl-5">
      <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">Explore your school's learning</p>
      <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Education Library</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">Browse the public course catalog or explore collections curated by your school. Course access and enrollment requirements still apply.</p>
    </section>
    <section aria-labelledby="collections-heading" className="mb-12 scroll-mt-8" id="collections">
      <div className="mb-5 flex items-center gap-3"><FolderOpen aria-hidden="true" className="h-6 w-6 text-[var(--org-primary)]" /><h2 id="collections-heading" className="text-2xl font-semibold">Collections</h2></div>
      {collections.isError ? <p role="alert" className="rounded-lg border border-border p-5">Collections could not be loaded. Please reload to try again.</p> : collections.isLoading ? <p role="status" className="py-8 text-muted-foreground">Loading collections…</p> : <Course360CollectionsDirectory collections={collections.data ?? []} href={scope.href} />}
    </section>
    <section aria-labelledby="courses-heading" id="courses">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3"><BookOpen aria-hidden="true" className="h-6 w-6 text-[var(--org-primary)]" /><h2 id="courses-heading" className="text-2xl font-semibold">Course catalog</h2></div>
        <label className="flex items-center gap-2 text-sm">Content type
          <select className="rounded-lg border border-border bg-background px-3 py-2 text-foreground focus-visible:ring-2 focus-visible:ring-[var(--org-primary)]" value={type} onChange={event => { setType(event.target.value as typeof type); setPage(1); }}>
            <option value="all">All types</option><option value="course">Courses</option><option value="quiz">Quizzes</option><option value="download">Downloads</option><option value="cohort">Cohorts</option>
          </select>
        </label>
      </div>
      {courses.isError ? <p role="alert" className="rounded-lg border border-border p-5">The course catalog could not be loaded. Please reload to try again.</p> : courses.isLoading ? <p role="status" className="py-8 text-muted-foreground">Loading course catalog…</p> : !courses.data?.courses.length ? <p className="rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">No public courses are available in this view yet.</p> : <Course360PublicCourseCards courses={courses.data.courses} href={scope.href} />}
      {!courses.isLoading && !courses.isError && <nav aria-label="Course catalog pagination" className="mt-6 flex items-center justify-end gap-4 text-sm">
        <button className="rounded border border-border px-3 py-2 disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-[var(--org-primary)]" disabled={page === 1} onClick={() => setPage(value => value - 1)}>Previous</button>
        <span>Page {page}</span>
        <button className="rounded border border-border px-3 py-2 disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-[var(--org-primary)]" disabled={page * 12 >= (courses.data?.total ?? 0)} onClick={() => setPage(value => value + 1)}>Next</button>
      </nav>}
    </section>
  </>;
}
