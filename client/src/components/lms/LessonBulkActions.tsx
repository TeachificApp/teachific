/**
 * Multi-select + bulk actions for lessons in the course curriculum editor.
 *
 * - useLessonSelection: selection state with shift-click range select over the
 *   curriculum's display order; drops ids that disappear after a refetch.
 * - SelectAllCheckbox: tri-state checkbox for a section / course-level group.
 * - LessonBulkActionsBar: sticky bar shown while lessons are selected
 *   (publish, draft, preview on/off, move to section, copy, delete).
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Copy, Eye, EyeOff, FolderInput, Loader2, Trash2, X, CheckCircle, FileText } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useOrgScope } from "@/hooks/useOrgScope";
import { builderRowsForOrg } from "@/components/lessonBuilderState";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export type LessonSelection = ReturnType<typeof useLessonSelection>;

export function useLessonSelection(orderedIds: number[]) {
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const anchorRef = useRef<number | null>(null);
  const idsKey = orderedIds.join(",");

  // Forget lessons that no longer exist (deleted, moved out by a refetch, etc.)
  useEffect(() => {
    setSelected(prev => {
      if (prev.size === 0) return prev;
      const valid = new Set(orderedIds);
      const next = new Set(Array.from(prev).filter(id => valid.has(id)));
      return next.size === prev.size ? prev : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  /** Toggle one lesson. With shift held, applies the new state to every lesson between it and the last one clicked. */
  const toggle = useCallback((id: number, shiftKey = false) => {
    setSelected(prev => {
      const next = new Set(prev);
      const checked = !prev.has(id);
      const anchor = anchorRef.current;
      const from = anchor === null ? -1 : orderedIds.indexOf(anchor);
      const to = orderedIds.indexOf(id);
      if (shiftKey && from !== -1 && to !== -1) {
        const [a, b] = from < to ? [from, to] : [to, from];
        for (const rangeId of orderedIds.slice(a, b + 1)) checked ? next.add(rangeId) : next.delete(rangeId);
      } else {
        checked ? next.add(id) : next.delete(id);
      }
      return next;
    });
    anchorRef.current = id;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  const setMany = useCallback((ids: number[], checked: boolean) => {
    setSelected(prev => {
      const next = new Set(prev);
      for (const id of ids) checked ? next.add(id) : next.delete(id);
      return next;
    });
  }, []);

  const clear = useCallback(() => { setSelected(new Set()); anchorRef.current = null; }, []);

  /** Selected ids in curriculum display order. */
  const orderedSelection = useMemo(() => orderedIds.filter(id => selected.has(id)), [idsKey, selected]); // eslint-disable-line react-hooks/exhaustive-deps

  return { selected, orderedSelection, toggle, setMany, clear, allIds: orderedIds };
}

export function SelectAllCheckbox({ ids, selection, label, className }: { ids: number[]; selection: LessonSelection; label: string; className?: string }) {
  const count = ids.filter(id => selection.selected.has(id)).length;
  const state: boolean | "indeterminate" = ids.length > 0 && count === ids.length ? true : count > 0 ? "indeterminate" : false;
  return (
    <Checkbox
      aria-label={label}
      title={label}
      disabled={ids.length === 0}
      checked={state}
      onCheckedChange={() => selection.setMany(ids, state !== true)}
      className={`data-[state=indeterminate]:bg-[var(--org-primary,#0f766e)] data-[state=indeterminate]:border-[var(--org-primary,#0f766e)] data-[state=indeterminate]:text-white data-[state=checked]:bg-[var(--org-primary,#0f766e)] data-[state=checked]:border-[var(--org-primary,#0f766e)] ${className ?? ""}`}
    />
  );
}

export function LessonRowCheckbox({ lessonId, title, selection }: { lessonId: number; title: string; selection: LessonSelection }) {
  return (
    <Checkbox
      aria-label={`Select lesson ${title}`}
      checked={selection.selected.has(lessonId)}
      // Handle the click ourselves so shift-click can select a range.
      onClick={e => { e.preventDefault(); selection.toggle(lessonId, e.shiftKey); }}
      className="data-[state=checked]:bg-[var(--org-primary,#0f766e)] data-[state=checked]:border-[var(--org-primary,#0f766e)]"
    />
  );
}

type SectionOption = { id: number; title: string };

export function LessonBulkActionsBar({ courseId, sections, selection, onDone }: {
  courseId: number;
  sections: SectionOption[];
  selection: LessonSelection;
  onDone: () => void;
}) {
  const ids = selection.orderedSelection;
  const [copyOpen, setCopyOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const plural = (n: number) => `${n} lesson${n === 1 ? "" : "s"}`;

  const finish = (message: string, keepSelection = true) => {
    toast.success(message);
    if (!keepSelection) selection.clear();
    onDone();
  };
  const fail = (e: { message: string }) => { toast.error(e.message); onDone(); };

  const bulkUpdate = trpc.lmsAdmin.bulkUpdateLessons.useMutation({ onError: fail });
  const bulkDelete = trpc.lmsAdmin.bulkDeleteLessons.useMutation({ onError: fail });
  const bulkMove = trpc.lmsAdmin.bulkMoveLessons.useMutation({ onError: fail });
  const bulkCopy = trpc.lmsAdmin.bulkCopyLessons.useMutation({ onError: fail });
  const busy = bulkUpdate.isPending || bulkDelete.isPending || bulkMove.isPending || bulkCopy.isPending;

  if (ids.length === 0) return null;

  const update = (patch: { lessonStatus?: "published" | "draft"; isPreview?: boolean }, message: string) =>
    bulkUpdate.mutate({ courseId, lessonIds: ids, ...patch }, { onSuccess: () => finish(message) });

  return (
    <>
      <div
        role="toolbar"
        aria-label="Bulk lesson actions"
        className="sticky top-2 z-30 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--org-primary,#0f766e)] bg-white px-3 py-2 shadow-lg"
      >
        <span className="text-sm font-semibold text-gray-800 mr-1">{plural(ids.length)} selected</span>
        <Button size="sm" variant="outline" className="h-8 text-xs" disabled={busy} onClick={() => update({ lessonStatus: "published" }, `Published ${plural(ids.length)}`)}>
          <CheckCircle className="w-3.5 h-3.5 mr-1" /> Publish
        </Button>
        <Button size="sm" variant="outline" className="h-8 text-xs" disabled={busy} onClick={() => update({ lessonStatus: "draft" }, `Set ${plural(ids.length)} as draft`)}>
          <FileText className="w-3.5 h-3.5 mr-1" /> Set as draft
        </Button>
        <Button size="sm" variant="outline" className="h-8 text-xs" disabled={busy} onClick={() => update({ isPreview: true }, `Made ${plural(ids.length)} free preview`)}>
          <Eye className="w-3.5 h-3.5 mr-1" /> Set as preview
        </Button>
        <Button size="sm" variant="outline" className="h-8 text-xs" disabled={busy} onClick={() => update({ isPreview: false }, `Removed preview from ${plural(ids.length)}`)}>
          <EyeOff className="w-3.5 h-3.5 mr-1" /> Remove preview
        </Button>
        <Select
          value=""
          disabled={busy}
          onValueChange={v => {
            const targetSectionId = v === "__top__" ? null : Number(v);
            const name = targetSectionId === null ? "course level" : sections.find(s => s.id === targetSectionId)?.title ?? "section";
            bulkMove.mutate({ courseId, lessonIds: ids, targetSectionId }, { onSuccess: () => finish(`Moved ${plural(ids.length)} to ${name}`) });
          }}
        >
          <SelectTrigger className="h-8 w-auto text-xs gap-1" aria-label="Move to section">
            <FolderInput className="w-3.5 h-3.5" />
            <SelectValue placeholder="Move to section" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__top__">Course level (no section)</SelectItem>
            {sections.map(s => <SelectItem key={s.id} value={String(s.id)}>{s.title}</SelectItem>)}
          </SelectContent>
        </Select>
        <Button size="sm" variant="outline" className="h-8 text-xs" disabled={busy} onClick={() => setCopyOpen(true)}>
          <Copy className="w-3.5 h-3.5 mr-1" /> Copy
        </Button>
        <Button size="sm" variant="outline" className="h-8 text-xs text-red-600 border-red-200 hover:bg-red-50" disabled={busy} onClick={() => setConfirmDelete(true)}>
          <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete
        </Button>
        {busy && <Loader2 className="w-4 h-4 animate-spin text-gray-400" />}
        <Button size="sm" variant="ghost" className="h-8 text-xs ml-auto text-gray-500" onClick={selection.clear}>
          <X className="w-3.5 h-3.5 mr-1" /> Clear
        </Button>
      </div>

      {confirmDelete && (
        <Dialog open onOpenChange={() => setConfirmDelete(false)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Delete {plural(ids.length)}?</DialogTitle>
              <DialogDescription>
                This permanently deletes the selected lessons and any student progress on them. This can't be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setConfirmDelete(false)}>Cancel</Button>
              <Button
                className="bg-red-600 hover:bg-red-700 text-white"
                disabled={bulkDelete.isPending}
                onClick={() => bulkDelete.mutate({ courseId, lessonIds: ids }, {
                  onSuccess: () => { setConfirmDelete(false); finish(`Deleted ${plural(ids.length)}`, false); },
                })}
              >
                {bulkDelete.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Trash2 className="w-4 h-4 mr-2" />}
                Delete {plural(ids.length)}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {copyOpen && (
        <BulkCopyLessonsDialog
          count={ids.length}
          currentCourseId={courseId}
          pending={bulkCopy.isPending}
          onClose={() => setCopyOpen(false)}
          onCopy={(targetCourseId, targetSectionId) => bulkCopy.mutate(
            { courseId, lessonIds: ids, targetCourseId, targetSectionId },
            { onSuccess: () => { setCopyOpen(false); finish(`Copied ${plural(ids.length)}`); } },
          )}
        />
      )}
    </>
  );
}

function BulkCopyLessonsDialog({ count, currentCourseId, pending, onClose, onCopy }: {
  count: number;
  currentCourseId: number;
  pending: boolean;
  onClose: () => void;
  onCopy: (targetCourseId: number, targetSectionId: number | null) => void;
}) {
  const { orgId } = useOrgScope();
  const { data: coursesResp } = trpc.lmsAdmin.listCourses.useQuery({ status: "all", type: "all", page: 1, pageSize: 200 }, { enabled: !!orgId });
  const courses = builderRowsForOrg(coursesResp?.courses, orgId)
    .filter((c: any) => c.type === "course" || c.type === "quiz" || c.type === "cohort")
    .sort((a: any, b: any) => (a.id === currentCourseId ? -1 : b.id === currentCourseId ? 1 : 0));
  const [courseId, setCourseId] = useState(currentCourseId);
  const [sectionId, setSectionId] = useState<number | null>(null);
  const { data: target } = trpc.lmsAdmin.getCourse.useQuery({ id: courseId });
  const sectionValid = sectionId === null || !!target?.sections?.some((s: any) => s.id === sectionId);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Copy {count} lesson{count === 1 ? "" : "s"}</DialogTitle>
          <DialogDescription>
            Choose where the copies go. Copies in this course get “(Copy)” added to their titles.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1">
            <label className="text-sm font-medium text-gray-700">Destination course</label>
            <Select value={String(courseId)} onValueChange={v => { setCourseId(Number(v)); setSectionId(null); }}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Select course" /></SelectTrigger>
              <SelectContent>
                {courses.length === 0 && <SelectItem value={String(currentCourseId)}>This course</SelectItem>}
                {courses.map((c: any) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.title}{c.id === currentCourseId ? " (this course)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-gray-700">Destination section</label>
            <Select value={sectionId === null ? "__top__" : String(sectionId)} onValueChange={v => setSectionId(v === "__top__" ? null : Number(v))}>
              <SelectTrigger className="w-full"><SelectValue placeholder="Course level (no section)" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__top__">Course level (no section)</SelectItem>
                {(target?.sections ?? []).map((s: any) => <SelectItem key={s.id} value={String(s.id)}>{s.title}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={pending || !target || !sectionValid} onClick={() => onCopy(courseId, sectionId)}>
            {pending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Copy className="w-4 h-4 mr-2" />}
            Copy {count} lesson{count === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
