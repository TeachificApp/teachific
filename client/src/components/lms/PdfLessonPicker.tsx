/**
 * PdfLessonPicker — choose one or more PDFs; each becomes its own lesson.
 * Used when creating a course and from the course curriculum tab.
 */
import { useCallback, useRef, useState } from "react";
import { ArrowDown, ArrowUp, FileText, Loader2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { chunkedMediaUpload } from "@/lib/chunkedMediaUpload";
import { useOrgScope } from "@/hooks/useOrgScope";
import {
  formatPdfFileSize,
  isPdfFile,
  pdfLessonTitleFromFileName,
  PDF_LESSON_DEFAULT_SECTION_TITLE,
  PDF_LESSON_MAX_BYTES,
  PDF_LESSON_MAX_FILES,
} from "@shared/pdfLessons";

export interface PdfLessonDraft {
  key: string;
  file: File;
  title: string;
}

export function PdfLessonPicker({
  value,
  onChange,
  disabled,
  editable,
  onEditableChange,
}: {
  value: PdfLessonDraft[];
  onChange: (next: PdfLessonDraft[]) => void;
  disabled?: boolean;
  /** true → convert each PDF into editable blocks that keep its look; false → show the PDF itself. */
  editable?: boolean;
  onEditableChange?: (editable: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  const addFiles = useCallback((files: FileList | File[] | null) => {
    if (!files) return;
    const list = Array.from(files);
    const pdfs = list.filter(f => isPdfFile(f));
    if (pdfs.length < list.length) toast.error("Only PDF files can be added as lessons.");
    const tooBig = pdfs.filter(f => f.size > PDF_LESSON_MAX_BYTES);
    if (tooBig.length) toast.error(`${tooBig.map(f => f.name).join(", ")} ${tooBig.length === 1 ? "is" : "are"} over ${PDF_LESSON_MAX_BYTES / (1024 * 1024)} MB.`);
    const accepted = pdfs
      .filter(f => f.size <= PDF_LESSON_MAX_BYTES)
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      .map(file => ({ key: `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`, file, title: pdfLessonTitleFromFileName(file.name) }));
    const next = [...value, ...accepted];
    if (next.length > PDF_LESSON_MAX_FILES) toast.error(`You can add up to ${PDF_LESSON_MAX_FILES} PDFs at a time.`);
    onChange(next.slice(0, PDF_LESSON_MAX_FILES));
  }, [value, onChange]);

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= value.length) return;
    const next = [...value];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  return (
    <div className="space-y-2">
      <div
        role="button"
        tabIndex={0}
        aria-disabled={disabled}
        onClick={() => !disabled && inputRef.current?.click()}
        onKeyDown={e => { if (!disabled && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); inputRef.current?.click(); } }}
        onDragOver={e => { e.preventDefault(); if (!disabled) setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={e => { e.preventDefault(); setDragOver(false); if (!disabled) addFiles(e.dataTransfer.files); }}
        className={`flex flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed p-4 text-center transition-colors ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"} ${dragOver ? "border-[var(--org-primary)] bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)]" : "border-gray-300 hover:border-[var(--org-primary)]"}`}
      >
        <Upload className="w-5 h-5 text-gray-500" />
        <p className="text-sm text-gray-700">Drop PDFs here or <span className="text-[var(--org-primary)] font-medium">browse</span></p>
        <p className="text-xs text-gray-500">Each PDF becomes its own lesson, in the order listed below.</p>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="hidden"
          onChange={e => { addFiles(e.target.files); e.target.value = ""; }}
        />
      </div>
      {onEditableChange && (
        <label className="flex items-start gap-2 rounded-md border border-gray-200 bg-gray-50 p-2 text-xs text-gray-700 cursor-pointer">
          <input type="checkbox" className="mt-0.5 accent-[var(--org-primary)]" checked={editable !== false} disabled={disabled} onChange={e => onEditableChange(e.target.checked)} />
          <span><strong>Convert to editable content</strong> that keeps the PDF's headings, colours, boxes, lists and pictures. Turn off to show each PDF as-is in a viewer. The original PDF stays downloadable either way.</span>
        </label>
      )}
      {value.length > 0 && (
        <ol className="space-y-1.5">
          {value.map((item, i) => (
            <li key={item.key} className="flex items-center gap-2 rounded-md border border-gray-200 bg-white px-2 py-1.5">
              <span className="w-5 text-right text-xs text-gray-400">{i + 1}.</span>
              <FileText className="w-4 h-4 shrink-0 text-red-500" />
              <div className="min-w-0 flex-1">
                <Input
                  value={item.title}
                  disabled={disabled}
                  aria-label={`Lesson title for ${item.file.name}`}
                  onChange={e => onChange(value.map(v => v.key === item.key ? { ...v, title: e.target.value } : v))}
                  className="h-7 text-sm"
                />
                <p className="mt-0.5 truncate text-[11px] text-gray-400">{item.file.name} · {formatPdfFileSize(item.file.size)}</p>
              </div>
              <Button type="button" size="icon" variant="ghost" className="h-7 w-7" disabled={disabled || i === 0} onClick={() => move(i, -1)} aria-label="Move up"><ArrowUp className="w-3.5 h-3.5" /></Button>
              <Button type="button" size="icon" variant="ghost" className="h-7 w-7" disabled={disabled || i === value.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ArrowDown className="w-3.5 h-3.5" /></Button>
              <Button type="button" size="icon" variant="ghost" className="h-7 w-7" disabled={disabled} onClick={() => onChange(value.filter(v => v.key !== item.key))} aria-label="Remove"><X className="w-3.5 h-3.5" /></Button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** Uploads the PDFs, then creates one lesson per PDF in the course. */
export function usePdfLessonCreator() {
  const { orgId } = useOrgScope();
  const createPdfLessons = trpc.lmsAdmin.createPdfLessons.useMutation();
  const convertPdfLesson = trpc.lmsAdmin.convertPdfLesson.useMutation();
  const [progress, setProgress] = useState<string | null>(null);

  const run = useCallback(async (args: { courseId: number; drafts: PdfLessonDraft[]; sectionId?: number; sectionTitle?: string; topLevel?: boolean; editable?: boolean }) => {
    if (!orgId) throw new Error("Choose a school before uploading PDFs.");
    const uploaded: { title: string; fileUrl: string; fileName: string; fileSize: number; blocks?: any[] }[] = [];
    const notConverted: string[] = [];
    try {
      for (let i = 0; i < args.drafts.length; i++) {
        const draft = args.drafts[i];
        const label = `Uploading PDF ${i + 1} of ${args.drafts.length}`;
        setProgress(`${label}…`);
        const result = await chunkedMediaUpload({
          file: draft.file,
          orgId,
          folder: "lms-media",
          contentType: "application/pdf",
          onProgress: pct => setProgress(`${label} (${pct}%)`),
        });
        let blocks: any[] | undefined;
        if (args.editable !== false) {
          setProgress(`Converting PDF ${i + 1} of ${args.drafts.length} into editable content…`);
          try {
            const converted = await convertPdfLesson.mutateAsync({ courseId: args.courseId, fileUrl: result.url, fileName: draft.file.name });
            if (converted.blocks?.length) blocks = converted.blocks;
            else notConverted.push(`${draft.file.name}${converted.reason ? ` (${converted.reason})` : ""}`);
          } catch (e) {
            notConverted.push(`${draft.file.name}${e instanceof Error ? ` (${e.message})` : ""}`);
          }
        }
        uploaded.push({
          title: draft.title.trim() || pdfLessonTitleFromFileName(draft.file.name),
          fileUrl: result.url,
          fileName: draft.file.name,
          fileSize: result.fileSize ?? draft.file.size,
          blocks,
        });
      }
      setProgress("Creating lessons…");
      const created = await createPdfLessons.mutateAsync({
        courseId: args.courseId,
        sectionId: args.sectionId,
        sectionTitle: args.sectionTitle,
        topLevel: args.topLevel,
        lessons: uploaded,
      });
      if (notConverted.length) {
        toast.warning(`Shown as the original PDF instead of editable content: ${notConverted.join("; ")}`, { duration: 12000 });
      }
      return created;
    } finally {
      setProgress(null);
    }
  }, [orgId, createPdfLessons, convertPdfLesson]);

  return { run, progress, isRunning: progress !== null };
}

/** Curriculum-tab dialog: add a new section with one lesson per PDF. */
export function AddPdfLessonsDialog({ open, courseId, sections = [], onClose, onCreated }: { open: boolean; courseId: number; sections?: { id: number; title: string }[]; onClose: () => void; onCreated: () => void }) {
  const [drafts, setDrafts] = useState<PdfLessonDraft[]>([]);
  const [target, setTarget] = useState<string>("new");
  const [editable, setEditable] = useState(true);
  const [sectionTitle, setSectionTitle] = useState(PDF_LESSON_DEFAULT_SECTION_TITLE);
  const creator = usePdfLessonCreator();

  const close = () => {
    if (creator.isRunning) return;
    setDrafts([]);
    setSectionTitle(PDF_LESSON_DEFAULT_SECTION_TITLE);
    setTarget("new");
    onClose();
  };

  const submit = async () => {
    try {
      const result = await creator.run(target === "new"
        ? { courseId, drafts, editable, sectionTitle: sectionTitle.trim() || undefined }
        : { courseId, drafts, editable, sectionId: Number(target) });
      toast.success(`Added ${result.lessonIds.length} lesson${result.lessonIds.length === 1 ? "" : "s"} from PDFs`);
      setDrafts([]);
      setSectionTitle(PDF_LESSON_DEFAULT_SECTION_TITLE);
      setTarget("new");
      onCreated();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not add the PDF lessons.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={o => { if (!o) close(); }}>
      <DialogContent className="max-w-xl max-h-[90vh] flex flex-col">
        <DialogHeader><DialogTitle>Add Lessons from PDFs</DialogTitle></DialogHeader>
        <div className="flex-1 overflow-y-auto space-y-4 py-2">
          {sections.length > 0 && (
            <div>
              <Label className="text-sm" htmlFor="pdf-lessons-target">Add lessons to</Label>
              <select
                id="pdf-lessons-target"
                value={target}
                onChange={e => setTarget(e.target.value)}
                disabled={creator.isRunning}
                className="mt-1 w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="new">A new section</option>
                {sections.map(s => <option key={s.id} value={String(s.id)}>End of “{s.title}”</option>)}
              </select>
            </div>
          )}
          {target === "new" && (
            <div>
              <Label className="text-sm">Section title</Label>
              <Input value={sectionTitle} onChange={e => setSectionTitle(e.target.value)} disabled={creator.isRunning} className="mt-1" />
              <p className="mt-1 text-xs text-gray-500">A new section is added to the end of the course with one lesson per PDF.</p>
            </div>
          )}
          <p className="text-xs text-gray-500">New lessons use the same banner style as the course's existing lessons, so a copied course keeps its formatting.</p>
          <PdfLessonPicker value={drafts} onChange={setDrafts} disabled={creator.isRunning} editable={editable} onEditableChange={setEditable} />
        </div>
        <DialogFooter className="pt-4 border-t">
          <Button variant="outline" onClick={close} disabled={creator.isRunning}>Cancel</Button>
          <Button className="bg-[var(--org-primary)] hover:opacity-90 text-white" disabled={!drafts.length || creator.isRunning} onClick={submit}>
            {creator.isRunning ? <><Loader2 className="w-4 h-4 mr-1 animate-spin" /> {creator.progress}</> : `Add ${drafts.length || ""} Lesson${drafts.length === 1 ? "" : "s"}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
