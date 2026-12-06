import { useEffect, useRef, useState } from "react";
import DOMPurify from "dompurify";
import { Loader2, Sparkles, ArrowLeft } from "lucide-react";
import { useLocation } from "wouter";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { useOrgScope } from "@/hooks/useOrgScope";
import { trpc } from "@/lib/trpc";
import RichTextEditor from "@/components/RichTextEditor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

type Props = {
  open: boolean;
  courseId: number;
  sectionId?: number;
  initialTitle: string;
  onBack: () => void;
  onClose: () => void;
  onCreated: (lesson: any) => void;
};
const tealAction = "min-h-11 bg-[var(--org-primary,#149096)] text-white hover:opacity-90";
export function course360NewLessonWordCount(html: string) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script,style").forEach(node => node.remove());
  return doc.body.innerHTML.replace(/<[^>]*>/g, " ").replace(/&(?:#\d+|#x[\da-f]+|[a-z]+);/gi, " ").match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
}

/** This is a creation option, not a new lesson type. A context change remounts
 * the local draft; observed actor/school/course/section/route ABA cannot revive it. */
export function Course360AiNewLessonDialog(props: Props) {
  const { user } = useAuth();
  const { orgId, ready, isOrgAdmin } = useOrgScope();
  const [route] = useLocation();
  const contextKey = `${user?.id ?? "guest"}:${user?.role ?? ""}:${orgId ?? "none"}:${ready}:${isOrgAdmin}:${props.courseId}:${props.sectionId ?? "top"}:${route}`;
  return <AiNewLessonDraft key={contextKey} {...props} orgId={orgId} allowed={!!user && ready && isOrgAdmin && !!orgId} />;
}

function AiNewLessonDraft({ open, courseId, sectionId, initialTitle, onBack, onClose, onCreated, orgId, allowed }: Props & { orgId: number | null; allowed: boolean }) {
  const [title, setTitle] = useState(initialTitle);
  const [notes, setNotes] = useState("");
  const [html, setHtml] = useState("");
  const [generatedWords, setGeneratedWords] = useState<number | null>(null);
  const [generating, setGenerating] = useState(false);
  const [creating, setCreating] = useState(false);
  const [creationUncertain, setCreationUncertain] = useState(false);
  const [leaveIntent, setLeaveIntent] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const mounted = useRef(false);
  const openRef = useRef(open);
  const request = useRef(0);
  const busy = useRef(false);
  const saved = useRef(false);
  // Synchronous epoch fences completion, including a close/reopen before effects.
  if (openRef.current !== open) { openRef.current = open; request.current += 1; }
  const generate = trpc.lmsAdmin.generateLessonContent.useMutation();
  const create = trpc.lmsAdmin.createLesson.useMutation({ retry: false });
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current += 1; }; }, []);
  useEffect(() => { if (!open && !saved.current) { busy.current = false; setGenerating(false); } }, [open]);
  const isCurrent = (id: number) => mounted.current && openRef.current && request.current === id;
  const discard = (back: boolean) => {
    if (creating || saved.current) return;
    request.current += 1;
    busy.current = false;
    setGenerating(false);
    if (back) onBack(); else onClose();
  };
  const leave = (back: boolean) => {
    if (creating || saved.current) return;
    if (html) { setLeaveIntent(back); return; }
    discard(back);
  };
  const handleGenerate = async () => {
    if (!allowed || !orgId || busy.current || saved.current || html || !title.trim() || notes.trim().length < 5) return;
    const prompt = `Lesson title: ${title.trim()}\n\nAudience, learning objectives, and instructions:\n${notes.trim()}`;
    if (prompt.length > 2000) { setError("Shorten the title or instructions to fit the 2,000-character prompt limit."); return; }
    const id = ++request.current;
    busy.current = true; setGenerating(true); setError("");
    try {
      const result = await generate.mutateAsync({ prompt, contentType: "lesson", newLessonTarget: { orgId, courseId, sectionId } });
      if (!isCurrent(id)) return;
      const clean = DOMPurify.sanitize(result.content);
      const words = course360NewLessonWordCount(clean);
      if (words < 1500) throw new Error("The full lesson did not reach 1,500 words. Please try again.");
      setHtml(clean); setGeneratedWords(words);
    } catch (cause) {
      if (isCurrent(id)) setError(cause instanceof Error ? cause.message : "AI generation failed. Your lesson has not been created. Please retry.");
    } finally {
      if (isCurrent(id)) { busy.current = false; setGenerating(false); }
    }
  };
  const handleCreate = async () => {
    if (!allowed || !orgId || busy.current || saved.current || creationUncertain || !title.trim() || course360NewLessonWordCount(html) === 0) return;
    const reviewedHtml = DOMPurify.sanitize(html);
    if (!course360NewLessonWordCount(reviewedHtml)) return;
    const reviewedTitle = title.trim();
    const id = ++request.current;
    busy.current = true; setCreating(true); setError("");
    try {
      const result = await create.mutateAsync({ courseId, sectionId, title: reviewedTitle, type: "text", aiDraft: { orgId, html: reviewedHtml } });
      if (!isCurrent(id)) return;
      saved.current = true;
      toast.success("AI lesson added as a draft");
      onCreated({ ...result, title: reviewedTitle, type: "text", courseId, sectionId: sectionId ?? null, content: reviewedHtml, lessonStatus: "draft", isPreview: false, requireVideoCompletion: 0, requireManualComplete: 0, durationMinutes: null, mediaAssetId: null });
    } catch (cause) {
      if (isCurrent(id)) {
        const code = (cause as { data?: { code?: string } } | null)?.data?.code;
        const definitelyRejected = ["BAD_REQUEST", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND", "CONFLICT", "PRECONDITION_FAILED", "PAYLOAD_TOO_LARGE", "UNPROCESSABLE_CONTENT", "TOO_MANY_REQUESTS"].includes(code ?? "");
        setCreationUncertain(!definitelyRejected);
        setError(definitelyRejected ? (cause instanceof Error ? cause.message : "The lesson could not be created. Your reviewed draft is still here.") : "We could not confirm whether the lesson was saved. To avoid creating a duplicate, check the course curriculum before starting another creation. Your reviewed text is still here to copy.");
      }
    } finally {
      if (isCurrent(id) && !saved.current) { busy.current = false; setCreating(false); }
    }
  };
  if (!open) return null;
  const words = html ? course360NewLessonWordCount(html) : 0;
  return (
    <>
    <Dialog open={open} onOpenChange={next => { if (!next) leave(false); }}>
      <DialogContent className="w-[calc(100%-1.5rem)] max-w-3xl sm:max-w-3xl max-h-[90dvh] overflow-y-auto" onEscapeKeyDown={event => { if (creating) event.preventDefault(); }} onInteractOutside={event => { if (creating) event.preventDefault(); }}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Sparkles className="h-5 w-5 text-[var(--org-primary,#149096)]" />AI Generate Lesson</DialogTitle>
          <DialogDescription>Create one editable text lesson{sectionId ? " in the selected section" : " at course level"}. Existing lessons are never replaced. Nothing is saved until you choose Create Draft Lesson.</DialogDescription>
        </DialogHeader>
        {!allowed ? <p role="alert" className="text-sm text-red-700">Select an organization you administer before generating a lesson.</p> : (
          <div className="space-y-4 min-w-0">
            <div className="space-y-1.5">
              <Label htmlFor="ai-new-lesson-title">Lesson title *</Label>
              <Input id="ai-new-lesson-title" value={title} maxLength={200} disabled={generating || creating} onChange={event => setTitle(event.target.value)} placeholder="For example: Introduction to effective communication" className="min-h-11" />
            </div>
            {!html ? <>
              <div className="space-y-1.5">
                <Label htmlFor="ai-new-lesson-notes">Topic, audience, and instructions *</Label>
                <Textarea id="ai-new-lesson-notes" value={notes} maxLength={1500} disabled={generating || creating} onChange={event => setNotes(event.target.value)} rows={6} className="resize-y min-h-36" placeholder="Describe the learners, what they should learn, key points, examples, and any details to include." />
                <p className="text-xs text-gray-500">{notes.length}/1,500 characters · At least 5 characters. The current course title and description provide additional context.</p>
              </div>
              <div className="rounded-lg border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-slate-700">Full lessons generate a minimum of <strong>1,500 words</strong>, including instructional sections, examples, and key takeaways. Review for accuracy before publishing.</div>
              <Button className={`${tealAction} w-full sm:w-auto`} disabled={generating || creating || !title.trim() || notes.trim().length < 5} onClick={handleGenerate}>
                {generating ? <><Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />Generating full lesson…</> : <><Sparkles className="mr-2 h-4 w-4" />Generate Lesson</>}
              </Button>
              {generating && <p role="status" className="text-sm text-gray-500">Writing a full lesson may take a minute. You can cancel; no lesson will be created.</p>}
            </> : <>
              <div className="space-y-1">
                <h3 className="font-medium text-sm">Review and edit your lesson</h3>
                <p className="text-xs text-gray-500" role="status">Generated {generatedWords?.toLocaleString()} words · Current edited draft: {words.toLocaleString()} words. You may freely shorten or expand your reviewed content.</p>
              </div>
              <fieldset disabled={creating} className={`min-w-0 ${creating ? "pointer-events-none opacity-70" : ""}`}>
                <RichTextEditor value={html} onChange={value => { if (!busy.current) setHtml(value); }} disabled={creating} courseId={courseId} minHeight={320} placeholder="Review and edit the generated lesson…" />
              </fieldset>
              <p className="text-xs text-gray-500">Creates a new <strong>draft</strong> lesson with editable content blocks. Review its settings and publish from the lesson editor when ready.</p>
            </>}
          </div>
        )}
        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700 break-words">{error}</p>}
        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="outline" className="min-h-11" disabled={creating} onClick={() => leave(true)}><ArrowLeft className="mr-2 h-4 w-4" />Creation options</Button>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button variant="outline" className="min-h-11" disabled={creating} onClick={() => leave(false)}>Cancel</Button>
            {html && <Button className={tealAction} disabled={!allowed || creating || creationUncertain || !title.trim() || words === 0} onClick={handleCreate}>{creating ? <><Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />Creating…</> : "Create Draft Lesson"}</Button>}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <AlertDialog open={leaveIntent !== null} onOpenChange={next => { if (!next) setLeaveIntent(null); }}>
      <AlertDialogContent className="w-[calc(100%-1.5rem)]">
        <AlertDialogHeader>
          <AlertDialogTitle>Discard this reviewed draft?</AlertDialogTitle>
          <AlertDialogDescription>Your generated text and edits have not been saved. Keep editing, or explicitly discard this draft to leave. Existing lessons are unchanged.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="min-h-11">Keep editing</AlertDialogCancel>
          <AlertDialogAction className={tealAction} onClick={() => { const back = leaveIntent === true; setLeaveIntent(null); discard(back); }}>{leaveIntent ? "Discard and return" : "Discard and close"}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    </>
  );
}
