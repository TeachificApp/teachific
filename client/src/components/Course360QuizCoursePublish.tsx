import { useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { useQuizStore } from "@/quiz-creator/store/quizStore";
import { useQuizCurrentCloudSave } from "@/quiz-creator/lib/useQuizCurrentCloudSave";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Destination = { id: number; orgId: number; title: string; sections: { id: number; courseId: number; orgId: number; title: string }[] };
function sameSchool(rows: Destination[] | undefined, orgId: number | null | undefined) {
  return (rows ?? []).filter(row => Number.isSafeInteger(orgId) && orgId! > 0 && row.orgId === orgId);
}

/** Separate from share-link publication: creates one explicit native lesson, never a ZIP iframe. */
export function Course360QuizCoursePublish() {
  const [open, setOpen] = useState(false);
  return <>
    <div className="flex flex-wrap items-center gap-3 border-b bg-white px-4 py-2 text-xs">
      <button type="button" onClick={() => setOpen(true)} className="min-h-11 rounded-lg bg-[#24abbc] px-4 font-semibold text-[#0b1d35]">Add quiz to a course</button>
      <span className="text-slate-600">Native course delivery · your selected school only</span>
    </div>
    {open && <CourseAssignment onClose={() => setOpen(false)} />}
  </>;
}

function CourseAssignment({ onClose }: { onClose: () => void }) {
  const { quiz } = useQuizStore();
  const { saveCurrent } = useQuizCurrentCloudSave();
  const [courseId, setCourseId] = useState<number | null>(null), [sectionId, setSectionId] = useState<number | null>(null);
  const [pending, setPending] = useState(false), [error, setError] = useState<string | null>(null), [created, setCreated] = useState<number | null>(null);
  const locked = useRef(false), mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const status = trpc.billing.getAppSubscription.useQuery({ product: "quiz_creator", mode: "web" }, { retry: false, staleTime: 0, refetchOnMount: "always" });
  const orgId = status.data?.orgId;
  const scope = useRef(orgId); scope.current = orgId;
  const destinations = trpc.lmsAdmin.listCoursesWithSections.useQuery(undefined, { enabled: !!orgId && status.data?.isActive === true, retry: false, staleTime: 0, refetchOnMount: "always" });
  const cloudId = quiz.meta.cloudId;
  const publication = trpc.quizMaker.getPublishStatus.useQuery({ quizId: cloudId! }, { enabled: !!cloudId && !!orgId, retry: false, staleTime: 0, refetchOnMount: "always" });
  const mutation = trpc.lmsAdmin.createLesson.useMutation();
  const courses = sameSchool(destinations.data as Destination[] | undefined, orgId);
  const course = courses.find(row => row.id === courseId);
  const sections = (course?.sections ?? []).filter(row => row.orgId === orgId && row.courseId === courseId);
  const unsupported = !!quiz.meta.branchingEnabled || !!quiz.meta.drawConfig?.enabled;
  const ready = !!orgId && status.data?.isActive === true && !!cloudId && publication.data?.isPublished === true && !!course && (sectionId === null || sections.some(row => row.id === sectionId)) && !unsupported && !created;
  useEffect(() => { setCourseId(null); setSectionId(null); setCreated(null); setError(null); }, [orgId]);
  async function assign() {
    if (locked.current || !ready || !courseId || !cloudId || !orgId) return;
    locked.current = true; setPending(true); setError(null);
    const school = orgId, originalQuiz = quiz.meta.id;
    try {
      const savedId = await saveCurrent();
      const freshScope = await status.refetch();
      const freshDestinations = await destinations.refetch();
      const freshPublication = await publication.refetch();
      const freshCourse = sameSchool(freshDestinations.data as Destination[] | undefined, school).find(row => row.id === courseId);
      const live = useQuizStore.getState();
      if (!mounted.current || scope.current !== school || freshScope.data?.orgId !== school || freshScope.data?.isActive !== true || savedId !== cloudId || live.quiz.meta.id !== originalQuiz || live.isDirty) throw new Error("The school or quiz changed. Your draft is retained; reopen this action before adding a lesson.");
      if (!freshCourse || (sectionId !== null && !freshCourse.sections.some(row => row.id === sectionId && row.orgId === school && row.courseId === courseId))) throw new Error("The course or section changed. Reload destinations before continuing.");
      if (!freshPublication.data?.isPublished || live.quiz.meta.branchingEnabled || live.quiz.meta.drawConfig?.enabled) throw new Error("Publish a supported quiz first. Native course branching and question draws are not supported yet.");
      await mutation.mutateAsync({ courseId, ...(sectionId === null ? {} : { sectionId }), title: live.quiz.meta.title, type: "quiz", standaloneQuizId: savedId });
      if (mounted.current && scope.current === school) setCreated(courseId);
    } catch (failure) {
      if (mounted.current) setError(failure instanceof Error ? failure.message : "The quiz could not be added. Your original quiz and course are unchanged.");
    } finally { locked.current = false; if (mounted.current) setPending(false); }
  }
  return <Dialog open onOpenChange={value => { if (!value && !locked.current) onClose(); }}>
    <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
      <DialogHeader><DialogTitle>Add Quiz Creator quiz to a course</DialogTitle><DialogDescription>This creates a new native quiz lesson in your selected school. It does not publish the course, replace a lesson or import a SCORM ZIP.</DialogDescription></DialogHeader>
      <p className="text-sm">School #{orgId ?? "—"} · {quiz.meta.title}</p>
      {(status.isLoading || destinations.isLoading || publication.isLoading) && <p role="status">Loading current school and publication status…</p>}
      {(status.error || destinations.error || publication.error) && <p role="alert">{status.error?.message || destinations.error?.message || publication.error?.message}</p>}
      {!cloudId || publication.data?.isPublished !== true ? <p className="text-sm text-amber-900">Save and publish this quiz first using the existing Publish/share action. A draft cannot be assigned for enrolled delivery.</p> : <p className="text-sm text-slate-600">Published quiz · native enrolled delivery</p>}
      {unsupported && <p role="alert">Disable branching and question draws before native course assignment. Your advanced configuration is preserved.</p>}
      <label className="space-y-1 text-sm">Course<select value={courseId ?? ""} disabled={pending || !!created} onChange={event => { setCourseId(event.target.value ? Number(event.target.value) : null); setSectionId(null); }} className="block min-h-11 w-full rounded-lg border p-2"><option value="">Select a course</option>{courses.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}</select></label>
      <label className="space-y-1 text-sm">Section<select value={sectionId ?? ""} disabled={pending || !course || !!created} onChange={event => setSectionId(event.target.value ? Number(event.target.value) : null)} className="block min-h-11 w-full rounded-lg border p-2"><option value="">Course top level</option>{sections.map(row => <option key={row.id} value={row.id}>{row.title}</option>)}</select></label>
      {!destinations.isLoading && orgId && !courses.length && <p className="text-sm">No courses are available in this school. Create a course in LMS management first.</p>}
      {error && <p role="alert">{error}</p>}
      {created && <p role="status">Quiz lesson added. Review the curriculum and course publication settings before enrolling learners. <a className="underline" href={`/lms/courses/${created}/curriculum`}>Open course curriculum</a></p>}
      <div className="flex flex-wrap gap-3"><button type="button" disabled={!ready || pending} onClick={() => { void assign(); }} className="min-h-11 rounded-lg bg-[#24abbc] px-4 font-semibold text-[#0b1d35] disabled:opacity-50">{pending ? "Saving and adding…" : "Add as a new quiz lesson"}</button><button type="button" disabled={pending} onClick={onClose} className="min-h-11 rounded-lg border px-4">Close</button></div>
    </DialogContent>
  </Dialog>;
}
