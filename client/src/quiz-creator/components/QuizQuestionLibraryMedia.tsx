import { useLayoutEffect, useMemo, useRef } from "react";
import { MediaLibraryPicker, type MediaItem } from "@/components/MediaLibraryPicker";
import { trpc } from "@/lib/trpc";
import { useQuizStore } from "../store/quizStore";
import type { QuizQuestion } from "../types/quiz";

type MediaTarget = "image" | "audio" | "video" | "feedbackImage" | "feedbackVideo" | "backgroundImageUrl";
const targets: { field: MediaTarget; label: string; accept: "image" | "audio" | "video" }[] = [
  { field: "image", label: "Question image", accept: "image" },
  { field: "audio", label: "Question audio", accept: "audio" },
  { field: "video", label: "Question video", accept: "video" },
  { field: "feedbackImage", label: "Feedback image", accept: "image" },
  { field: "feedbackVideo", label: "Feedback video", accept: "video" },
  { field: "backgroundImageUrl", label: "Background image", accept: "image" },
];

/** Reuse the persisted main-account school selection; never invent a fallback school. */
export function QuizQuestionLibraryMedia({ questionId }: { questionId: string }) {
  const { data: activeSchool, isLoading, isFetching, error } = trpc.orgs.getActiveOrg.useQuery(undefined, { staleTime: 0, refetchOnMount: "always" });
  const orgId = activeSchool?.orgId;
  const meta = useQuizStore(state => state.quiz.meta);
  const schoolReady = !!orgId && !isLoading && !isFetching && !error;
  const session = useMemo(() => ({ quizId: meta.id, cloudId: meta.cloudId, draftOrgId: meta.teachificOrgId, orgId, questionId }),
    [meta.id, meta.cloudId, meta.teachificOrgId, orgId, questionId, schoolReady]);
  // Old callbacks must not become valid again after an identity or school round trip.
  const liveSession = useRef<typeof session | null>(session);
  liveSession.current = session;
  useLayoutEffect(() => {
    liveSession.current = session;
    return () => { liveSession.current = null; };
  }, [session]);
  const sessionKey = JSON.stringify([meta.id, meta.cloudId ?? null, meta.teachificOrgId, orgId, questionId]);

  function currentDestination() {
    const current = useQuizStore.getState();
    if (!schoolReady || liveSession.current !== session || current.activeQuestionId !== questionId
      || current.quiz.meta.id !== session.quizId || current.quiz.meta.cloudId !== session.cloudId
      || current.quiz.meta.teachificOrgId !== session.draftOrgId
      || !current.quiz.questions.some(q => q.id === questionId)) return;
    return current;
  }
  function associateLocalDraft() {
    const current = currentDestination();
    // Only an explicitly adopted, genuinely local draft may acquire its first school.
    if (!current || !orgId || current.quiz.meta.cloudId != null || current.quiz.meta.teachificOrgId != null) return;
    current.updateMeta({ teachificOrgId: orgId });
  }
  function insert(target: MediaTarget, item: MediaItem) {
    const current = currentDestination();
    if (!current || !orgId || current.quiz.meta.teachificOrgId !== orgId) return;
    if (item.orgId !== undefined && item.orgId !== orgId) return;
    const media = { url: item.url, alt: item.altText || item.filename };
    const updates: Partial<QuizQuestion> = target === "backgroundImageUrl" ? { backgroundImageUrl: item.url }
      : target === "audio" ? { audio: { url: item.url, label: item.filename } }
      : target === "video" || target === "feedbackVideo" ? { [target]: { url: item.url, type: "file" } }
      : { [target]: media };
    current.updateQuestion(questionId, updates);
  }
  return <section aria-label="Question main-account Media Library" className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
    <p className="text-xs font-semibold text-foreground">Main-account Media Library</p>
    <p className="text-xs text-muted-foreground">Reuse media owned by your selected school. Selecting a file replaces only the named attachment; other question content is unchanged.</p>
    {isLoading || isFetching ? <p role="status" className="text-xs text-muted-foreground">Loading selected school…</p>
      : error ? <p role="alert" className="text-xs text-destructive">Selected school unavailable. Existing attachments are unchanged.</p>
      : !orgId ? <p className="text-xs text-muted-foreground">Select a school in the main account before opening its Media Library.</p>
      : meta.teachificOrgId == null && meta.cloudId != null ? <p role="alert" className="text-xs text-muted-foreground">This cloud draft has no verified school association. Reopen it from its owning school, or explicitly start/import a separate local draft. Your existing draft and attachments are unchanged.</p>
      : meta.teachificOrgId == null ? <div className="space-y-2">
        <p className="text-xs text-muted-foreground">This local draft is not associated with a school. Explicitly associate it with selected school #{orgId} before using its library. This marks the local draft as changed; it does not save or upload it.</p>
        <button key={sessionKey} type="button" onClick={associateLocalDraft} className="rounded-lg border border-border px-3 py-1.5 text-xs text-[var(--org-primary)] hover:bg-muted">Associate local draft with school #{orgId}</button>
      </div>
      : meta.teachificOrgId !== orgId ? <p role="alert" className="text-xs text-muted-foreground">This draft belongs to school #{meta.teachificOrgId}. Return to that school, or explicitly start/import a separate draft to use another school's library. Your existing draft and attachments are unchanged.</p>
      : <div key={sessionKey} className="flex flex-wrap gap-2">
        {targets.map(target => <MediaLibraryPicker key={target.field} orgId={orgId} accept={target.accept} onSelect={item => insert(target.field, item)} trigger={
          <button type="button" className="rounded-lg border border-border px-3 py-1.5 text-xs text-[var(--org-primary)] hover:bg-muted">{target.label} · Media Library</button>
        } />)}
      </div>}
  </section>;
}
