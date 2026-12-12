import { useEffect, useId, useMemo, useState } from "react";
import { Tag, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

/**
 * Course Settings card for admin-only internal tags. Tags save as soon as they
 * are added or removed, are scoped to the active school, and are never shown
 * to learners. They power the tag filter on the course list.
 */
export function CourseInternalTagsPanel({ courseId }: { courseId: number }) {
  const listId = useId();
  const utils = trpc.useUtils();
  const { data, isLoading, error } = trpc.lmsAdmin.listCourseInternalTags.useQuery();
  const savedTags = useMemo(() => data?.byCourse?.[courseId] ?? [], [data, courseId]);
  const [tags, setTags] = useState<string[]>(savedTags);
  const [draft, setDraft] = useState("");
  useEffect(() => { setTags(savedTags); }, [savedTags]);

  const suggestions = useMemo(() => {
    const mine = new Set(tags.map((t) => t.toLowerCase()));
    return (data?.allTags ?? []).filter((t) => !mine.has(t.tag.toLowerCase()));
  }, [data, tags]);

  const save = trpc.lmsAdmin.setCourseInternalTags.useMutation({
    onSuccess: (r) => {
      setTags(r.tags);
      void utils.lmsAdmin.listCourseInternalTags.invalidate();
    },
    onError: (e) => {
      toast.error(`Couldn't save tags: ${e.message}`);
      setTags(savedTags);
    },
  });

  const commit = (next: string[]) => {
    setTags(next);
    save.mutate({ courseId, tags: next });
  };

  const addFromDraft = () => {
    const parts = draft.split(",").map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);
    setDraft("");
    if (!parts.length) return;
    const have = new Set(tags.map((t) => t.toLowerCase()));
    const additions: string[] = [];
    for (const part of parts) {
      const known = data?.allTags?.find((t) => t.tag.toLowerCase() === part.toLowerCase())?.tag ?? part;
      if (have.has(known.toLowerCase())) continue;
      have.add(known.toLowerCase());
      additions.push(known);
    }
    if (additions.length) commit([...tags, ...additions]);
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-2">
      <div>
        <p className="text-base font-semibold text-gray-900 flex items-center gap-1.5"><Tag className="w-4 h-4 text-gray-500" /> Internal Tags</p>
        <p className="text-xs text-gray-500 mt-0.5">For filtering the admin course lists only. Learners never see these tags.</p>
      </div>
      {isLoading ? (
        <p className="text-xs text-gray-400">Loading…</p>
      ) : error ? (
        <p className="text-xs text-red-500">Couldn't load tags: {error.message}</p>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {tags.length === 0 && <span className="text-xs text-gray-400">No tags yet.</span>}
            {tags.map((t) => (
              <span key={t} className="inline-flex items-center gap-1 rounded-full bg-gray-100 border border-gray-200 px-2 py-0.5 text-xs text-gray-700">
                <Tag className="w-3 h-3 text-gray-400" />
                {t}
                <button type="button" aria-label={`Remove tag ${t}`} className="text-gray-400 hover:text-red-500" onClick={() => commit(tags.filter((x) => x !== t))}>
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
          <input
            type="text"
            list={listId}
            value={draft}
            maxLength={200}
            aria-label="Add internal tag"
            placeholder="Add a tag and press Enter (comma-separate several)"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addFromDraft();
              } else if (e.key === "Backspace" && !draft && tags.length) {
                commit(tags.slice(0, -1));
              }
            }}
            onBlur={() => { if (draft.trim()) addFromDraft(); }}
            className="w-full px-3 py-1.5 text-sm border border-gray-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)] focus:border-transparent bg-white"
          />
          <datalist id={listId}>
            {suggestions.map((t) => <option key={t.tag} value={t.tag} />)}
          </datalist>
          {save.isPending && <p className="text-xs text-gray-400">Saving…</p>}
        </div>
      )}
    </div>
  );
}
