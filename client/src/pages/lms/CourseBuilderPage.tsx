/**
 * LMSAdmin.tsx
 * Platform Admin — LMS LMS Management management panel.
 *
 * Tabs:
 *   Courses      — list, create, edit, delete
 *   Enrollments  — view, add, remove
 *   Groups       — group seat management
 *   Instructors  — create, edit instructor profiles
 *   Affiliates   — affiliate codes, commission, payout tracking
 *   Orders       — order history
 *   Analytics    — overview stats
 */
import React, { useState, useEffect, useCallback, useRef } from "react";
import { cn } from "@/lib/utils";
import { getOrgBaseUrl } from "@/lib/orgUrl";
import {
  DndContext, DragOverlay, closestCenter, PointerSensor, KeyboardSensor, useSensor, useSensors, type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy, useSortable, arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { Course360AiStructureControls } from "@/components/Course360AiStructureControls";
import { Course360AiNewLessonDialog } from "@/components/Course360AiNewLessonDialog";
import { PdfLessonPicker, usePdfLessonCreator, AddPdfLessonsDialog, type PdfLessonDraft } from "@/components/lms/PdfLessonPicker";
import { Course360IntegratedSources, Course360IntegratedDraftReview, useCourse360IntegratedSources, course360IntegratedSourceInput, requireCourse360IntegratedReview } from "@/components/Course360AiIntegratedReview";
import { requireLandingDraftBlocks, landingAiErrorMessage } from "@/lib/landingAiDraft";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Card, CardContent } from "@/components/ui/card";
import RichTextEditor from "@/components/RichTextEditor";
import {
  BookOpen, ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Clock, Copy, Download, Edit2, HelpCircle, Pencil, Plus, Trash2,
  Users, DollarSign, BarChart2, GripVertical, CheckCircle, AlertCircle, AlertTriangle,
  Link as LinkIcon, UserCheck, ArrowLeft, Upload, ImageIcon,
  Sparkles, Loader2, Eye, EyeOff, Save, X, FolderOpen, Monitor, Video, FileText, CheckSquare, Settings2,
  User, Lock, ListChecks, Award, PlayCircle, ArrowRight, UserPlus, RefreshCw,
  Package, Layers, Globe, Radio, Tag, LayoutGrid, ShoppingBag, GraduationCap, TrendingUp,
  Layout as LayoutTemplate, Database,
  Hash, Shield, Flag, Pin, Megaphone, Bell, MessageSquare, Star, Zap, XCircle,
  Repeat, Film, CalendarRange, ExternalLink, Link2, Mail, Activity, Search,
} from "lucide-react";
import { Link, useLocation } from "wouter";
import { EmbedSnippetPanel } from "@/components/EmbedSnippetPanel";
import { useAuth } from "@/_core/hooks/useAuth";
import LessonEffectEditor from "@/components/LessonEffectEditor";
import { LMSSalesTab } from "@/components/LMSSalesTab";
import CheckoutPageEditor from "@/components/CheckoutPageEditor";
import DigitalDownloadsAdmin from "./DigitalDownloadsAdmin";
import PhysicalProductsAdmin from "./PhysicalProductsAdmin";
import OrderBumpsAdmin from "./OrderBumpsAdmin";
import CertificateTemplatesAdmin from "./CertificateTemplatesAdmin";
import LessonBlockEditor from "@/components/LessonBlockEditor";
import AssignmentBlockEditor from "@/components/AssignmentBlockEditor";
import ResponsiveEditorPanel from "@/components/ResponsiveEditorPanel";
import { Block, BlockType, BlockPreview } from "@/components/BlockPreview";
import { builderRowsForOrg, compareBuilderLibraryOrder, parseLessonBuilderBlocks } from "@/components/lessonBuilderState";
import { BLOCK_CATALOG, CATALOG_CATEGORIES, BlockSettings, SortableBlock, uid } from "@/pages/admin/LandingPageBuilder";
import { useLearnLink } from "@/hooks/useLearnLink";
import { getAdminUrl } from "@/hooks/useSubdomain";
import { PublishDomainSelect } from "@/components/PublishDomainSelect";
import WebinarsPage from "@/pages/admin/WebinarsPage";
import MembershipsPage from "@/pages/products/MembershipsPage";
import BundlesPage from "@/pages/products/BundlesPage";
import CmeFormTab from "@/components/CmeFormTab";
import { useOrgScope } from "@/hooks/useOrgScope";
import { useOrgPlan } from "@/hooks/useOrgPlan";
import UpgradePromptDialog from "@/components/UpgradePromptDialog";
import { AiSourceFileReview, type AiSourceReviewFile } from "@/components/AiSourceFileReview";
import {
  getCohortGroupParticipantCampaignPath,
  getCourseParticipantCampaignPath,
} from "@/lib/courseParticipantEmailHandoff";
/** Convenience alias used in LandingPageEditor */
function useOpenLearnLink() {
  const { openLearnLink } = useLearnLink();
  return openLearnLink;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const STATUS_COLORS: Record<string, string> = {
  draft: "bg-gray-100 text-gray-600",
  public: "bg-green-100 text-green-700",
  hidden: "bg-yellow-100 text-yellow-700",
  private: "bg-blue-100 text-blue-700",
  archived: "bg-red-100 text-red-600",
};

const TYPE_ICONS: Record<string, React.ReactNode> = {
  course: <BookOpen className="w-4 h-4" />,
  quiz: <HelpCircle className="w-4 h-4" />,
  download: <Download className="w-4 h-4" />,
  cohort: <Users className="w-4 h-4" />,
  video: <Video className="w-4 h-4" />,
  text: <FileText className="w-4 h-4" />,
  embed: <Monitor className="w-4 h-4" />,
  video_text: <Video className="w-4 h-4" />,
};

const LESSON_TYPE_LABELS: Record<string, string> = {
  text: "Text",
  video: "Video",
  video_text: "Video + Text",
  embed: "Multimedia Embed",
  quiz: "Quiz",
  download: "Download / File",
};

// ─── SSO-aware link button for course list ───────────────────────────────────
/** @param slug - either a bare slug ("my-course") or a full path ("my-course/overview") */
function SsoLearnLinkButton({ slug, label }: { slug: string; label?: string }) {
  const { openLearnLink } = useLearnLink();
  const path = slug.startsWith("/") ? slug : `/courses/${slug}`;
  return (
    <Button size="sm" variant="ghost" className="h-7 text-xs text-gray-500 hover:bg-gray-50"
      onClick={() => openLearnLink(path)}
    >
      <LinkIcon className="w-3 h-3" />{label && <span className="ml-1">{label}</span>}
    </Button>
  );
}

// ─── Course / Quiz / Download List Tab ──────────────────────────────────────

function SortableCourseRow({ course, onEdit, onDuplicate, onDelete }: { course: any; onEdit: (id: number) => void; onDuplicate: (id: number) => void; onDelete: (id: number, title: string) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: course.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 };
  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-3 bg-white rounded-lg border border-gray-200 px-4 py-3 hover:border-[var(--org-primary)] transition-colors">
      <button {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-500 touch-none" title="Drag to reorder">
        <GripVertical className="w-4 h-4" />
      </button>
      <span className="text-gray-400">{TYPE_ICONS[course.type]}</span>
      <div className="flex-1 min-w-0">
        <p className="font-medium text-gray-900 text-sm truncate">{course.title}</p>
        <p className="text-xs text-gray-400">{course.type} · {course.isFree ? "Free" : `$${Number(course.price).toFixed(2)}`}</p>
      </div>
      <Badge className={`text-xs ${STATUS_COLORS[course.status]}`}>{course.status}</Badge>
      <Button size="sm" variant="ghost" className="h-7 text-xs text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]" onClick={() => onEdit(course.id)}>
        <Edit2 className="w-3 h-3 mr-1" /> Edit
      </Button>
      <SsoLearnLinkButton slug={course.slug} />
      <Button size="sm" variant="ghost" className="h-7 text-xs text-blue-500 hover:bg-blue-50" title="Duplicate" onClick={() => onDuplicate(course.id)}>
        <Copy className="w-3 h-3" />
      </Button>
      <Button size="sm" variant="ghost" className="h-7 text-red-400 hover:bg-red-50" onClick={() => onDelete(course.id, course.title)}>
        <Trash2 className="w-3 h-3" />
      </Button>
    </div>
  );
}

function CoursesTab({ onEdit, typeFilter = "course" }: { onEdit: (id: number) => void; typeFilter?: "course" | "quiz" | "download" | "cohort" }) {
  const { orgId } = useOrgScope();
  const utils = trpc.useUtils();
  const [createOpen, setCreateOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [localCourses, setLocalCourses] = useState<any[]>([]);
  const [reorderMode, setReorderMode] = useState(false);
  const [activeDragId, setActiveDragId] = useState<number | null>(null);

  const typeLabel = typeFilter === "quiz" ? "Quiz" : typeFilter === "download" ? "Download" : typeFilter === "cohort" ? "Cohort" : "Course";
  const typeLabelPlural = typeFilter === "quiz" ? "quizzes" : typeFilter === "download" ? "downloads" : typeFilter === "cohort" ? "cohorts" : "courses";

  // Fetch one bounded batch; pagination below is local, not a second server offset.
  const { data, isLoading, error, refetch } = trpc.lmsAdmin.listCourses.useQuery({ status: statusFilter as any, type: typeFilter, page: 1, pageSize: 200 }, { enabled: !!orgId });

  // Sync local courses from server data
  const prevDataRef = useRef<any>(null);
  const prevOrgRef = useRef<number | null>(null);
  useEffect(() => {
    if (prevOrgRef.current !== orgId) {
      prevOrgRef.current = orgId;
      prevDataRef.current = null;
      setLocalCourses([]);
      setPage(1);
    }
    if (data?.courses && data.courses !== prevDataRef.current) {
      prevDataRef.current = data.courses;
      // Sort by libraryOrder asc, then createdAt desc (mirrors server)
      const sorted = builderRowsForOrg(data.courses, orgId).sort(compareBuilderLibraryOrder);
      setLocalCourses(sorted);
    }
  }, [data?.courses, orgId]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const reorderCourses = trpc.lmsAdmin.reorderCourses.useMutation({
    onSuccess: () => {
      toast.success("Library order saved");
      void utils.lmsAdmin.listCourses.invalidate();
      void utils.lms.listCourses.invalidate();
      void utils.lms.getCollection.invalidate();
    },
    onError: e => { toast.error(`Failed to save order: ${e.message}`); refetch(); },
  });

  const handleDragEnd = (event: DragEndEvent) => {
    setActiveDragId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = localCourses.findIndex((c: any) => c.id === active.id);
    const newIndex = localCourses.findIndex((c: any) => c.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const reordered = arrayMove(localCourses, oldIndex, newIndex);
    setLocalCourses(reordered);
    // Persist: assign 1-based positions
    reorderCourses.mutate({
      courses: reordered.map((c: any, i: number) => ({ id: c.id, libraryOrder: i + 1 })),
    });
  };

  const deleteCourse = trpc.lmsAdmin.deleteCourse.useMutation({
    onSuccess: () => { toast.success("Course deleted"); refetch(); },
    onError: e => toast.error(`Error: ${e.message}`),
  });
  const duplicateCourse = trpc.lmsAdmin.duplicateCourse.useMutation({
    onSuccess: (d) => { toast.success(`Duplicated as "${d.title}"`); refetch(); },
    onError: e => toast.error(`Error: ${e.message}`),
  });

  const activeCourse = activeDragId ? localCourses.find((c: any) => c.id === activeDragId) : null;

  // Paginate locally when not in reorder mode
  const pageSize = 20;
  const displayCourses = reorderMode ? localCourses : localCourses.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          {!reorderMode && (
            <Select value={statusFilter} onValueChange={v => { setStatusFilter(v); setPage(1); }}>
              <SelectTrigger className="w-36 h-8 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="public">Public</SelectItem>
                <SelectItem value="hidden">Hidden</SelectItem>
                <SelectItem value="private">Private</SelectItem>
                <SelectItem value="archived">Archived</SelectItem>
              </SelectContent>
            </Select>
          )}
          {data && <span className="text-sm text-gray-500">{data.total} {data.total !== 1 ? typeLabelPlural : typeLabel.toLowerCase()}</span>}
          {reorderMode && <span className="text-xs text-[var(--org-primary)] font-medium">Drag rows to set library display order</span>}
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant={reorderMode ? "default" : "outline"} className={reorderMode ? "h-8 hover:" : "h-8"} onClick={() => setReorderMode(r => !r)}>
            <GripVertical className="w-3 h-3 mr-1" /> {reorderMode ? "Done Reordering" : "Reorder"}
          </Button>
          {!reorderMode && (
            <Button size="sm" className=" hover: h-8" onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4 mr-1" /> New {typeLabel}
            </Button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-lg" />)}</div>
      ) : error ? (
        <div className="text-center py-12 text-red-500">
          <AlertCircle className="w-10 h-10 mx-auto mb-2 opacity-50" />
          <p className="font-medium">Failed to load {typeLabelPlural}</p>
          <p className="text-sm text-gray-400 mt-1">{error.message}</p>
          <Button size="sm" variant="outline" className="mt-3" onClick={() => refetch()}>Retry</Button>
        </div>
      ) : reorderMode ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={e => setActiveDragId(e.active.id as number)} onDragEnd={handleDragEnd}>
          <SortableContext items={localCourses.map((c: any) => c.id)} strategy={verticalListSortingStrategy}>
            <div className="space-y-2">
              {localCourses.map((c: any) => (
                <SortableCourseRow key={c.id} course={c} onEdit={onEdit}
                  onDuplicate={id => duplicateCourse.mutate({ id })}
                  onDelete={(id, title) => { if (confirm(`Delete "${title}"?`)) deleteCourse.mutate({ id }); }}
                />
              ))}
            </div>
          </SortableContext>
          <DragOverlay>
            {activeCourse && (
              <div className="flex items-center gap-3 bg-white rounded-lg border-2 border-[var(--org-primary)] shadow-lg px-4 py-3">
                <GripVertical className="w-4 h-4 text-[var(--org-primary)]" />
                <span className="text-gray-400">{TYPE_ICONS[activeCourse.type]}</span>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900 text-sm truncate">{activeCourse.title}</p>
                </div>
              </div>
            )}
          </DragOverlay>
        </DndContext>
      ) : (
        <div className="space-y-2">
          {displayCourses.map((c: any) => (
            <SortableCourseRow key={c.id} course={c} onEdit={onEdit}
              onDuplicate={id => duplicateCourse.mutate({ id })}
              onDelete={(id, title) => { if (confirm(`Delete "${title}"?`)) deleteCourse.mutate({ id }); }}
            />
          ))}
          {displayCourses.length === 0 && (
            <div className="text-center py-12 text-gray-400">
              <BookOpen className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p>No {typeLabelPlural} yet. Create your first {typeLabel.toLowerCase()}.</p>
            </div>
          )}
        </div>
      )}

      {!reorderMode && localCourses.length > pageSize && (
        <div className="flex justify-center gap-2">
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
          <Button size="sm" variant="outline" disabled={page * pageSize >= localCourses.length} onClick={() => setPage(p => p + 1)}>Next</Button>
        </div>
      )}

      <CreateCourseDialog open={createOpen} onClose={() => setCreateOpen(false)} onCreated={id => { setCreateOpen(false); onEdit(id); refetch(); }} defaultType={typeFilter} />
    </div>
  );
}

// ─── Create Course Dialog ─────────────────────────────────────────────────────

function CreateCourseDialog({ open, onClose, onCreated, defaultType = "course" }: { open: boolean; onClose: () => void; onCreated: (id: number) => void; defaultType?: "course" | "quiz" | "download" | "cohort" }) {
  const { orgId } = useOrgScope();
  const sources = useCourse360IntegratedSources(orgId);
  const [aiStructureMode, setAiStructureMode] = useState<"manual" | "ai">("manual");
  const [aiShellId, setAiShellId] = useState<number | null>(null);
  const [isApplyingDraft, setIsApplyingDraft] = useState(false);
  const draftApplyBusy = useRef(false);
  const [mode, setMode] = useState<"manual" | "ai">("manual");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [type, setType] = useState<"course" | "quiz" | "download" | "cohort">(defaultType);
  const [pricingType, setPricingType] = useState<"free"|"one_time"|"subscription"|"payment_plan">("one_time");
  const [price, setPrice] = useState("");
  const [subscriptionInterval, setSubscriptionInterval] = useState<"monthly"|"quarterly"|"annual">("monthly");
  const [downPayment, setDownPayment] = useState("");
  const [installmentCount, setInstallmentCount] = useState("");
  const [installmentAmount, setInstallmentAmount] = useState("");
  const [installmentIntervalDays, setInstallmentIntervalDays] = useState("30");
  const [pdfDrafts, setPdfDrafts] = useState<PdfLessonDraft[]>([]);
  const [pdfEditable, setPdfEditable] = useState(true);
  const pdfCreator = usePdfLessonCreator();
  const pdfLessonsAllowed = type === "course" || type === "cohort";

  // AI Generate state
  const [aiTopics, setAiTopics] = useState("");
  const [aiAudience, setAiAudience] = useState("");
  const [aiDifficulty, setAiDifficulty] = useState<"beginner"|"intermediate"|"advanced">("intermediate");
  const [aiDuration, setAiDuration] = useState("");
  const [aiPreview, setAiPreview] = useState<any>(null);
  const [aiStep, setAiStep] = useState<"input"|"preview">("input");
  const [aiModuleCount, setAiModuleCount] = useState(5);
  const [aiLessonsPerModule, setAiLessonsPerModule] = useState(4);
  const [aiStarterContent, setAiStarterContent] = useState("");
  const [aiGenerateQuizzes, setAiGenerateQuizzes] = useState(true);
  useEffect(() => { setAiShellId(null); setAiPreview(null); setAiStep("input"); }, [orgId]);
  const [aiGenerateCourseQuiz, setAiGenerateCourseQuiz] = useState(false);

  const create = trpc.lmsAdmin.createCourse.useMutation({
    onSuccess: (data) => { if (mode === "manual" && !(pdfLessonsAllowed && pdfDrafts.length)) { toast.success("Course created!"); onCreated(data.id); } },
    onError: e => toast.error(`Error: ${e.message}`),
  });

  const aiGenerate = trpc.lmsAdmin.aiGenerateCourse.useMutation({
    onSuccess: (data) => { setAiPreview(data.generated); setAiStep("preview"); },
    onError: e => toast.error(`AI generation failed: ${e.message}`),
  });

  const aiCommit = trpc.lmsAdmin.aiCommitCourse.useMutation({
    onSuccess: () => toast.success("Content applied!"),
    onError: e => toast.error(`Error: ${e.message}`),
  });

  const handleAiCreate = async () => {
    if (draftApplyBusy.current) return;
    const productType = type === "quiz" ? "quiz" : "course";
    try { requireCourse360IntegratedReview(aiPreview, productType); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Review the draft before creating."); return; }
    draftApplyBusy.current = true;
    setIsApplyingDraft(true);
    try {
      // Keep a failed shell for retry; do not create duplicate courses or delete authored work.
      const id = aiShellId ?? (await create.mutateAsync({
        title: aiPreview.title, subtitle: aiPreview.subtitle || undefined,
        type, pricingType: "free", isFree: true, price: 0,
      })).id;
      setAiShellId(id);
      if (type !== "download") await aiCommit.mutateAsync({ courseId: id, productType, generated: aiPreview });
      toast.success(`${productLabel} created with AI content!`);
      setAiShellId(null);
      setAiPreview(null);
      setAiStep("input");
      onCreated(id);
    } catch { toast.error("The AI draft could not be applied. Your preview is retained; retry applying it to the same course."); }
    finally { draftApplyBusy.current = false; setIsApplyingDraft(false); }
  };

  const productLabel = type === "quiz" ? "Quiz" : type === "download" ? "Download" : type === "cohort" ? "Cohort" : "Course";

  const handlePdfDraftsChange = (next: PdfLessonDraft[]) => {
    // Pre-fill the title from the first PDF so a single-PDF course needs no typing.
    if (!title.trim() && next.length > 0 && pdfDrafts.length === 0) setTitle(next[0].title);
    setPdfDrafts(next);
  };

  const handleManualCreate = async () => {
    let courseId: number;
    try {
      courseId = (await create.mutateAsync({
        title: title.trim(), subtitle: subtitle.trim() || undefined,
        type, pricingType,
        isFree: pricingType === "free",
        price: pricingType === "free" ? 0 : parseFloat(price || "0"),
        subscriptionInterval: pricingType === "subscription" ? subscriptionInterval : undefined,
        downPayment: pricingType === "payment_plan" ? parseFloat(downPayment || "0") : undefined,
        installmentCount: pricingType === "payment_plan" ? parseInt(installmentCount || "0") : undefined,
        installmentAmount: pricingType === "payment_plan" ? parseFloat(installmentAmount || "0") : undefined,
        installmentIntervalDays: pricingType === "payment_plan" ? parseInt(installmentIntervalDays || "30") : undefined,
      })).id;
    } catch { return; /* reported by the mutation's onError */ }
    if (!(pdfLessonsAllowed && pdfDrafts.length)) return;
    try {
      const result = await pdfCreator.run({ courseId, drafts: pdfDrafts, editable: pdfEditable });
      toast.success(`${productLabel} created with ${result.lessonIds.length} PDF lesson${result.lessonIds.length === 1 ? "" : "s"}!`);
    } catch (e) {
      // The course already exists: open it so the PDFs can be re-added from Curriculum, rather than creating a duplicate.
      toast.error(`${productLabel} created, but the PDF lessons could not be added: ${e instanceof Error ? e.message : "upload failed"}. Use Curriculum → Add Lessons from PDFs to retry.`);
    }
    setPdfDrafts([]);
    onCreated(courseId);
  };

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Create New {productLabel}</DialogTitle>
          <div className="flex gap-2 mt-3">
            <Button size="sm" variant={mode === "manual" ? "default" : "outline"} onClick={() => setMode("manual")} className={mode === "manual" ? " hover:" : ""}>
              Manual
            </Button>
            <Button size="sm" variant={mode === "ai" ? "default" : "outline"} onClick={() => setMode("ai")} className={mode === "ai" ? " hover:" : ""}>
              <Sparkles className="w-4 h-4 mr-1" /> Quick AI Draft
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto">
          {mode === "manual" ? (
            <div className="space-y-4 py-2">
              <div>
                <Label className="text-sm">Title *</Label>
                <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Course title" className="mt-1" />
              </div>
              <div>
                <Label className="text-sm">Subtitle</Label>
                <Input value={subtitle} onChange={e => setSubtitle(e.target.value)} placeholder="Short description" className="mt-1" />
              </div>
              {pdfLessonsAllowed && (
                <div>
                  <Label className="text-sm">Lessons from PDFs (optional)</Label>
                  <div className="mt-1">
                    <PdfLessonPicker value={pdfDrafts} onChange={handlePdfDraftsChange} disabled={pdfCreator.isRunning || create.isPending} editable={pdfEditable} onEditableChange={setPdfEditable} />
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-sm">Type</Label>
                  <Select value={type} onValueChange={v => setType(v as any)}>
                    <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="course">Course</SelectItem>
                      <SelectItem value="quiz">Quiz</SelectItem>
                      <SelectItem value="download">Download</SelectItem>
                      <SelectItem value="cohort">Cohort</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label className="text-sm">Pricing Type</Label>
                <Select value={pricingType} onValueChange={v => setPricingType(v as any)}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="free">Free</SelectItem>
                    <SelectItem value="one_time">One-Time Purchase</SelectItem>
                    <SelectItem value="subscription">Subscription</SelectItem>
                    <SelectItem value="payment_plan">Payment Plan</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {pricingType === "one_time" && (
                <div>
                  <Label className="text-sm">Price (USD)</Label>
                  <div className="relative mt-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
                    <Input value={price} onChange={e => setPrice(e.target.value)} placeholder="0.00" className="pl-7" type="number" min="0" step="0.01" />
                  </div>
                </div>
              )}
              {pricingType === "subscription" && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label className="text-sm">Price per Period (USD)</Label>
                    <div className="relative mt-1">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
                      <Input value={price} onChange={e => setPrice(e.target.value)} placeholder="0.00" className="pl-7" type="number" min="0" step="0.01" />
                    </div>
                  </div>
                  <div>
                    <Label className="text-sm">Billing Interval</Label>
                    <Select value={subscriptionInterval} onValueChange={v => setSubscriptionInterval(v as any)}>
                      <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="monthly">Monthly</SelectItem>
                        <SelectItem value="quarterly">Quarterly</SelectItem>
                        <SelectItem value="annual">Annual</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}
              {pricingType === "payment_plan" && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-sm">Down Payment (USD)</Label>
                      <div className="relative mt-1">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
                        <Input value={downPayment} onChange={e => setDownPayment(e.target.value)} placeholder="0.00" className="pl-7" type="number" min="0" step="0.01" />
                      </div>
                    </div>
                    <div>
                      <Label className="text-sm">Total Price (USD)</Label>
                      <div className="relative mt-1">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
                        <Input value={price} onChange={e => setPrice(e.target.value)} placeholder="0.00" className="pl-7" type="number" min="0" step="0.01" />
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <Label className="text-sm"># Installments</Label>
                      <Input value={installmentCount} onChange={e => setInstallmentCount(e.target.value)} placeholder="3" className="mt-1" type="number" min="1" />
                    </div>
                    <div>
                      <Label className="text-sm">Amount Each (USD)</Label>
                      <div className="relative mt-1">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
                        <Input value={installmentAmount} onChange={e => setInstallmentAmount(e.target.value)} placeholder="0.00" className="pl-7" type="number" min="0" step="0.01" />
                      </div>
                    </div>
                    <div>
                      <Label className="text-sm">Every (days)</Label>
                      <Input value={installmentIntervalDays} onChange={e => setInstallmentIntervalDays(e.target.value)} placeholder="30" className="mt-1" type="number" min="1" />
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            // AI Generate mode
            <div className="py-2">
              {aiStep === "input" ? (
                <div className="space-y-4">
                  <div className="bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] border border-[color:color-mix(in_srgb,var(--org-primary)_35%,transparent)] rounded-lg p-3">
                    <p className="text-sm text-[var(--org-primary)] flex items-start gap-2">
                      <Sparkles className="w-4 h-4" />
                      <span>Generate a {type === "quiz" ? "quiz with questions" : "course shell with curriculum, lesson drafts, quizzes, and landing-page copy"}. After creating a course, use <strong>Curriculum → AI Generate Course</strong> for rich editable lesson blocks and automatic visuals.</span>
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-sm">Product Type</Label>
                      <Select value={type === "download" ? "course" : type} onValueChange={v => setType(v as any)}>
                        <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="course">Course</SelectItem>
                          <SelectItem value="quiz">Quiz</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div>
                    <Label className="text-sm">Topics / Subject Matter *</Label>
                    <textarea
                      value={aiTopics}
                      onChange={e => setAiTopics(e.target.value)}
                      placeholder={type === "quiz" ? "e.g. Project management fundamentals, work planning, risk assessment, and stakeholder communication" : "e.g. Digital marketing foundations, customer research, content planning, and campaign measurement"}
                      className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-h-[100px] resize-none"
                    />
                    <p className="text-xs text-gray-500 mt-1">Be specific — include the concepts, skills, examples, and outcomes you want covered.</p>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-sm">Target Audience (optional)</Label>
                      <Input value={aiAudience} onChange={e => setAiAudience(e.target.value)} placeholder="e.g. New managers" className="mt-1" />
                    </div>
                    <div>
                      <Label className="text-sm">Difficulty</Label>
                      <Select value={aiDifficulty} onValueChange={v => setAiDifficulty(v as any)}>
                        <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="beginner">Beginner</SelectItem>
                          <SelectItem value="intermediate">Intermediate</SelectItem>
                          <SelectItem value="advanced">Advanced</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <Course360IntegratedSources sources={sources} />
                  {type !== "quiz" && (
                    <>
                      <Course360AiStructureControls
                        mode={aiStructureMode} moduleCount={aiModuleCount} lessonsPerModule={aiLessonsPerModule}
                        onModeChange={setAiStructureMode} onModuleCountChange={setAiModuleCount} onLessonsPerModuleChange={setAiLessonsPerModule}
                        disabled={aiGenerate.isPending || sources.isUploading}
                      />
                      <div className="flex items-center gap-2 p-2 bg-gray-50 dark:bg-gray-900 rounded-md border">
                        <input
                          type="checkbox"
                          id="aiGenerateQuizzes"
                          checked={aiGenerateQuizzes}
                          onChange={e => setAiGenerateQuizzes(e.target.checked)}
                          className="accent-[var(--org-primary)] w-4 h-4"
                        />
                        <label htmlFor="aiGenerateQuizzes" className="text-sm cursor-pointer">
                          Generate a <strong>5-question quiz</strong> after each lesson
                        </label>
                      </div>
                      {type === "course" && (
                        <div className="flex items-center gap-2 p-2 bg-gray-50 dark:bg-gray-900 rounded-md border">
                          <input
                            type="checkbox"
                            id="aiGenerateCourseQuiz"
                            checked={aiGenerateCourseQuiz}
                            onChange={e => setAiGenerateCourseQuiz(e.target.checked)}
                            className="accent-[var(--org-primary)] w-4 h-4"
                          />
                          <label htmlFor="aiGenerateCourseQuiz" className="text-sm cursor-pointer">
                            Add a <strong>5-question course assessment</strong> at the end of the course
                          </label>
                        </div>
                      )}
                      <div>
                        <Label className="text-sm">Starter Content / Outline (optional)</Label>
                        <textarea
                          value={aiStarterContent}
                          onChange={e => setAiStarterContent(e.target.value)}
                          placeholder="Paste your existing outline, notes, syllabus, or any content you want the AI to use as the foundation. The AI will follow your structure and terminology."
                          className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-h-[120px] resize-none"
                        />
                        <p className="text-xs text-gray-500 mt-1">Optional — provide an existing outline, syllabus, or notes to guide the AI.</p>
                      </div>
                      <div>
                        <Label className="text-sm">Estimated Duration (minutes, optional)</Label>
                        <Input value={aiDuration} onChange={e => setAiDuration(e.target.value)} placeholder="e.g. 120" className="mt-1" type="number" min="5" />
                      </div>
                    </>
                  )}
                </div>
              ) : (
                // Preview step
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-sm flex items-center gap-2"><Eye className="w-4 h-4" /> Preview Generated Content</h3>
                    <Button size="sm" variant="outline" onClick={() => setAiStep("input")}>← Back to Edit</Button>
                  </div>
                  <div className="bg-gray-50 dark:bg-gray-900 rounded-lg p-4 space-y-3 text-sm max-h-[50vh] overflow-y-auto">
                    <div>
                      <span className="font-semibold text-[var(--org-primary)]">Title:</span>
                      <Input value={aiPreview?.title ?? ""} onChange={e => setAiPreview((p: any) => ({ ...p, title: e.target.value }))} className="mt-1" />
                    </div>
                    <div>
                      <span className="font-semibold text-[var(--org-primary)]">Subtitle:</span>
                      <Input value={aiPreview?.subtitle ?? ""} onChange={e => setAiPreview((p: any) => ({ ...p, subtitle: e.target.value }))} className="mt-1" />
                    </div>
                    {type !== "quiz" && Array.isArray(aiPreview?.sections) && (() => {
                      const totalLessons = aiPreview.sections.reduce((a: number, s: any) => a + (s.lessons?.length ?? 0), 0);
                      const totalQuizzes = aiPreview.sections.reduce((a: number, s: any) =>
                        a + (s.lessons?.filter((l: any) => l.quiz?.questions?.length > 0).length ?? 0), 0);
                      return (
                        <div>
                          <div className="flex items-center gap-3 mb-2">
                            <span className="font-semibold text-[var(--org-primary)]">Curriculum</span>
                            <span className="text-xs bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] text-[var(--org-primary)] px-2 py-0.5 rounded-full">{aiPreview.sections.length} modules</span>
                            <span className="text-xs bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded-full">{totalLessons} lessons</span>
                            {totalQuizzes > 0 && <span className="text-xs bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] text-[var(--org-primary)] px-2 py-0.5 rounded-full">{totalQuizzes} quizzes</span>}
                          </div>
                          <div className="mt-2 space-y-2">
                            {aiPreview.sections.map((sec: any, si: number) => (
                              <div key={si} className="border rounded p-2">
                                <div className="font-medium text-xs text-gray-700 dark:text-gray-300 mb-1">{si + 1}. {sec.title}</div>
                                <div className="pl-3 space-y-1">
                                  {sec.lessons?.map((les: any, li: number) => (
                                    <div key={li} className="text-xs text-gray-500">
                                      <div className="flex items-center gap-1">
                                        <span className="text-gray-400">{li + 1}.</span>
                                        <span className="font-medium text-gray-700 dark:text-gray-300">{les.title}</span>
                                        <span className="ml-auto text-gray-400 shrink-0">{les.durationMinutes ? `${les.durationMinutes}m` : ""}</span>
                                        {les.quiz?.questions?.length > 0 && <span className="text-[var(--org-primary)] shrink-0">+quiz</span>}
                                      </div>
                                      {les.content && (
                                        <div className="mt-0.5 pl-4 text-gray-400 line-clamp-2">{les.content.replace(/<[^>]+>/g, " ")}</div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                    {type === "quiz" && Array.isArray(aiPreview?.questions) && (
                      <div>
                        <span className="font-semibold text-[var(--org-primary)]">Questions ({aiPreview.questions.length}):</span>
                        <div className="mt-2 space-y-2">
                          {aiPreview.questions.slice(0, 5).map((q: any, qi: number) => (
                            <div key={qi} className="border rounded p-2 text-xs">
                              <div className="font-medium">{qi + 1}. {q.question}</div>
                              <div className="mt-1 text-gray-500">{q.options?.join(" · ")}</div>
                              <div className="text-[var(--org-primary)] mt-1">✓ {q.correctAnswer}</div>
                            </div>
                          ))}
                          {aiPreview.questions.length > 5 && <div className="text-xs text-gray-400">+ {aiPreview.questions.length - 5} more questions…</div>}
                        </div>
                      </div>
                    )}
                    {type === "course" && Array.isArray(aiPreview?.courseQuiz?.questions) && (
                      <div>
                        <span className="font-semibold text-[var(--org-primary)]">Course Assessment ({aiPreview.courseQuiz.questions.length} questions):</span>
                        <div className="mt-2 space-y-2">
                          {aiPreview.courseQuiz.questions.slice(0, 5).map((q: any, qi: number) => (
                            <div key={qi} className="border rounded p-2 text-xs">
                              <div className="font-medium">{qi + 1}. {q.question}</div>
                              <div className="mt-1 text-gray-500">{q.options?.join(" · ")}</div>
                              <div className="text-[var(--org-primary)] mt-1">✓ {q.correctAnswer}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {aiPreview?.landingPage && (
                      <div>
                        <span className="font-semibold text-[var(--org-primary)]">Landing Page:</span>
                        <div className="mt-1 text-xs text-gray-600 dark:text-gray-400 space-y-1">
                          <div><strong>Hero:</strong> {aiPreview.landingPage.heroTitle}</div>
                          <div><strong>Subtitle:</strong> {aiPreview.landingPage.heroSubtitle}</div>
                        </div>
                      </div>
                    )}
                  </div>
                  <Course360IntegratedDraftReview draft={aiPreview} onChange={setAiPreview} />
                  <p className="text-xs text-gray-500">You can edit all content after creation. For full editable lesson blocks and automatic visuals, open the course and select Curriculum → AI Generate Course.</p>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="pt-4 border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          {mode === "manual" ? (
            <Button
              className="bg-[var(--org-primary)] hover:opacity-90 text-white"
              disabled={!title.trim() || create.isPending || pdfCreator.isRunning}
              onClick={() => { void handleManualCreate(); }}
            >
              {pdfCreator.isRunning ? <><Loader2 className="w-4 h-4 mr-1 animate-spin" /> {pdfCreator.progress}</> : create.isPending ? <><Loader2 className="w-4 h-4 mr-1 animate-spin" /> Creating...</> : pdfLessonsAllowed && pdfDrafts.length ? `Create ${productLabel} with ${pdfDrafts.length} Lesson${pdfDrafts.length === 1 ? "" : "s"}` : `Create ${productLabel}`}
            </Button>
          ) : aiStep === "input" ? (
            <Button
              className="bg-[var(--org-primary)] hover:opacity-90 text-white"
              disabled={(!aiTopics.trim() && !aiStarterContent.trim() && !sources.sourceFiles.length) || aiGenerate.isPending || sources.isUploading || isApplyingDraft}
              onClick={() => aiGenerate.mutate({
                topics: aiTopics.trim(),
                productType: type === "quiz" ? "quiz" : "course",
                targetAudience: aiAudience.trim() || undefined,
                difficultyLevel: aiDifficulty,
                estimatedDurationMinutes: aiDuration ? parseInt(aiDuration) : undefined,
                structureMode: aiStructureMode,
                sourceFiles: course360IntegratedSourceInput(sources.sourceFiles),
                moduleCount: aiModuleCount,
                lessonsPerModule: aiLessonsPerModule,
                starterContent: aiStarterContent.trim() || undefined,
                generateQuizzes: aiGenerateQuizzes,
                generateCourseQuiz: type === "course" && aiGenerateCourseQuiz,
              })}
            >
              {aiGenerate.isPending ? <><Loader2 className="w-4 h-4 mr-1 animate-spin" /> Generating...</> : <><Sparkles className="w-4 h-4 mr-1" /> Generate Draft Preview</>}
            </Button>
          ) : (
            <Button
              className="bg-[var(--org-primary)] hover:opacity-90 text-white"
              disabled={create.isPending || aiCommit.isPending || isApplyingDraft || !aiPreview}
              onClick={handleAiCreate}
            >
              {(create.isPending || aiCommit.isPending) ? <><Loader2 className="w-4 h-4 mr-1 animate-spin" /> Creating...</> : <><Sparkles className="w-4 h-4 mr-1" /> Create Quick AI Draft</>}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Lesson Row ──────────────────────────────────────────────────────────────

function SortableLessonRow({ lesson, onEdit, onQuiz, onDelete, onCopy, onMoveUp, onMoveDown, onToggleStatus, onToggleCountTowardCompletion }: {
  lesson: any;
  onEdit: (lesson: any) => void;
  onQuiz: (lesson: any) => void;
  onDelete: (id: number) => void;
  onCopy?: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onToggleStatus?: (id: number, newStatus: "published" | "draft") => void;
  onToggleCountTowardCompletion?: (id: number, newValue: boolean) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: lesson.id });
  const style: React.CSSProperties = {
    transform: transform ? `translate3d(${transform.x}px,${transform.y}px,0)` : undefined,
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 50 : undefined,
    position: 'relative',
  };
  return (
    <div ref={setNodeRef} style={style} className="flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50 bg-white">
      <button {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing touch-none p-0.5 rounded hover:bg-gray-100" title="Drag to reorder">
        <GripVertical className="w-4 h-4 text-gray-400" />
      </button>
      <div className="flex flex-col gap-0">
        <button disabled={!onMoveUp} onClick={onMoveUp} className="w-4 h-4 flex items-center justify-center text-gray-300 hover:text-[var(--org-primary)] disabled:opacity-20 disabled:cursor-not-allowed" title="Move up"><ChevronUp className="w-3 h-3" /></button>
        <button disabled={!onMoveDown} onClick={onMoveDown} className="w-4 h-4 flex items-center justify-center text-gray-300 hover:text-[var(--org-primary)] disabled:opacity-20 disabled:cursor-not-allowed" title="Move down"><ChevronDown className="w-3 h-3" /></button>
      </div>
      <span className="text-gray-400">{TYPE_ICONS[lesson.type] ?? <FileText className="w-4 h-4" />}</span>
      <span className="text-sm text-gray-700 flex-1">{lesson.title}</span>
      <span className="text-xs text-gray-400">{LESSON_TYPE_LABELS[lesson.type] ?? lesson.type}</span>
      {onToggleStatus ? (
        <button
          title={lesson.lessonStatus === "draft" ? "Draft — click to publish" : "Published — click to set as draft"}
          onClick={() => onToggleStatus(lesson.id, lesson.lessonStatus === "draft" ? "published" : "draft")}
          className={`text-xs font-semibold px-2 py-0.5 rounded border transition-colors ${
            lesson.lessonStatus === "draft"
              ? "text-amber-600 border-amber-300 bg-amber-50 hover:bg-amber-100"
              : "text-gray-400 border-gray-200 bg-white hover:bg-amber-50 hover:text-amber-600 hover:border-amber-300"
          }`}
        >
          {lesson.lessonStatus === "draft" ? "Draft" : "Published"}
        </button>
      ) : (
        lesson.lessonStatus === "draft" && <Badge variant="outline" className="text-xs text-amber-600 border-amber-300 bg-amber-50">Draft</Badge>
      )}
      {lesson.isPreview && <Badge variant="outline" className="text-xs text-[var(--org-primary)] border-[var(--org-primary)]">Preview</Badge>}
      {lesson.requireVideoCompletion === 1 && <Badge variant="outline" className="text-xs text-orange-600 border-orange-300">Video req.</Badge>}
      {lesson.requireManualComplete === 1 && <Badge variant="outline" className="text-xs text-blue-600 border-blue-300">Manual</Badge>}
      {onToggleCountTowardCompletion && (
        <button
          title={lesson.countTowardCompletion !== false && lesson.countTowardCompletion !== 0 ? "Counts toward completion — click to exclude" : "Excluded from completion — click to include"}
          onClick={() => {
            const current = lesson.countTowardCompletion !== false && lesson.countTowardCompletion !== 0;
            onToggleCountTowardCompletion(lesson.id, !current);
          }}
          className={`text-xs font-semibold px-2 py-0.5 rounded border transition-colors ${
            lesson.countTowardCompletion !== false && lesson.countTowardCompletion !== 0
              ? "text-[var(--org-primary)] border-[var(--org-primary)] bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)]"
              : "text-gray-400 border-gray-200 bg-white hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] hover:text-[var(--org-primary)] hover:border-[var(--org-primary)]"
          }`}
        >
          {lesson.countTowardCompletion !== false && lesson.countTowardCompletion !== 0 ? "Counts" : "Excluded"}
        </button>
      )}
      {lesson.type === "quiz" && (
        <Button size="sm" variant="ghost" className="h-7 text-xs text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]" onClick={() => onQuiz(lesson)}>
          <HelpCircle className="w-3 h-3 mr-1" /> Quiz
        </Button>
      )}
      {onCopy && (
        <Button size="sm" variant="ghost" className="h-7 text-xs text-blue-500 hover:bg-blue-50" title="Copy to another course" onClick={onCopy}>
          <Copy className="w-3 h-3" />
        </Button>
      )}
      <Button size="sm" variant="ghost" className="h-7 text-xs text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]" onClick={() => onEdit(lesson)}>
        <Edit2 className="w-3 h-3" />
      </Button>
      <Button size="sm" variant="ghost" className="h-7 text-red-400 hover:bg-red-50" onClick={() => onDelete(lesson.id)}>
        <Trash2 className="w-3 h-3" />
      </Button>
    </div>
  );
}

// ─── Sortable Section Row ────────────────────────────────────────────────────

function SortableSectionRow({ section, children, onAddLesson, onDrip, onDelete, onCopyModule, onMoveUp, onMoveDown, onRenameSection, onSaveAsTemplate }: {
  section: any;
  children: React.ReactNode;
  onAddLesson: () => void;
  onDrip: () => void;
  onDelete: () => void;
  onCopyModule?: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onRenameSection?: (newTitle: string) => void;
  onSaveAsTemplate?: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: section.id });
  const style: React.CSSProperties = {
    transform: transform ? `translate3d(${transform.x}px,${transform.y}px,0)` : undefined,
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 50 : undefined,
    position: 'relative',
  };
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState(section.title);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const commitRename = () => {
    const trimmed = titleDraft.trim();
    if (trimmed && trimmed !== section.title && onRenameSection) onRenameSection(trimmed);
    setEditingTitle(false);
  };
  return (
    <div ref={setNodeRef} style={style} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      <div className="flex items-center gap-3 px-4 py-3 bg-gray-50 border-b border-gray-200">
        <button {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing touch-none p-0.5 rounded hover:bg-gray-100" title="Drag to reorder section">
          <GripVertical className="w-4 h-4 text-gray-400" />
        </button>
        <div className="flex flex-col gap-0">
          <button disabled={!onMoveUp} onClick={onMoveUp} className="w-4 h-4 flex items-center justify-center text-gray-300 hover:text-[var(--org-primary)] disabled:opacity-20 disabled:cursor-not-allowed" title="Move up"><ChevronUp className="w-3 h-3" /></button>
          <button disabled={!onMoveDown} onClick={onMoveDown} className="w-4 h-4 flex items-center justify-center text-gray-300 hover:text-[var(--org-primary)] disabled:opacity-20 disabled:cursor-not-allowed" title="Move down"><ChevronDown className="w-3 h-3" /></button>
        </div>
        {editingTitle ? (
          <input
            ref={titleInputRef}
            value={titleDraft}
            onChange={e => setTitleDraft(e.target.value)}
            onBlur={commitRename}
            onKeyDown={e => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') { setEditingTitle(false); setTitleDraft(section.title); } }}
            className="flex-1 font-medium text-sm text-gray-800 bg-white border border-[var(--org-primary)] rounded px-2 py-0.5 focus:outline-none focus:ring-1 focus:ring-[var(--org-primary)]"
            autoFocus
          />
        ) : (
          <span
            className="font-medium text-sm text-gray-800 flex-1 cursor-pointer hover:text-[var(--org-primary)] group/title flex items-center gap-1"
            title="Click pencil or double-click to rename"
            onDoubleClick={() => { setTitleDraft(section.title); setEditingTitle(true); }}
          >
            <span>{section.title}</span>
            <button
              type="button"
              className="shrink-0 cursor-pointer"
              onClick={(e) => { e.stopPropagation(); setTitleDraft(section.title); setEditingTitle(true); }}
              title="Rename section"
            >
              <Pencil className="w-3 h-3 text-gray-300 group-hover/title:text-[var(--org-primary)] transition-colors hover:text-[var(--org-primary)]" />
            </button>
          </span>
        )}
        <Button size="sm" variant="ghost" className="h-7 text-xs text-[var(--org-primary)]" onClick={onAddLesson}>
          <Plus className="w-3 h-3 mr-1" /> Add Lesson
        </Button>
        <Button size="sm" variant="ghost" className="h-7 text-xs text-gray-500 hover:bg-gray-100" title="Drip schedule" onClick={onDrip}>
          <Clock className="w-3 h-3 mr-1" />{(section.dripDays ?? 0) > 0 ? `+${section.dripDays}d` : "Drip"}
        </Button>
        {onCopyModule && (
          <Button size="sm" variant="ghost" className="h-7 text-xs text-blue-500 hover:bg-blue-50" title="Copy module to another course" onClick={onCopyModule}>
            <Copy className="w-3 h-3 mr-1" /> Copy
          </Button>
        )}
        {onSaveAsTemplate && (
          <Button size="sm" variant="ghost" className="h-7 text-xs text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]" title="Save section as reusable template" onClick={onSaveAsTemplate}>
            <Save className="w-3 h-3 mr-1" /> Template
          </Button>
        )}
        <Button size="sm" variant="ghost" className="h-7 text-red-400 hover:bg-red-50" onClick={onDelete}>
          <Trash2 className="w-3 h-3" />
        </Button>
      </div>
      {children}
    </div>
  );
}

// ─── Course Editor ────────────────────────────────────────────────────────────
function CourseEditor({ courseId, onBack }: { courseId: number; onBack: () => void }) {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const { data: course, isLoading, refetch } = trpc.lmsAdmin.getCourse.useQuery({ id: courseId });
  // CME feature flag — only show CME tab if org has CME enabled (platform admins always see it)
  const { user: authUser } = useAuth();
  const { orgs: scopedOrgs, orgId } = useOrgScope();
  const isPlatformAdmin = authUser?.role === "site_admin" || authUser?.role === "site_owner";
  const courseOrganization = (scopedOrgs as any[]).find((org: any) => org.id === (course as any)?.orgId);
  const cmeEnabled = isPlatformAdmin || (courseOrganization?.cmeEnabled ?? false);
  // Use org-scoped learn link so preview opens on the org's own subdomain
  const { openLearnLink } = useLearnLink(
    (course as any)?.orgSlug,
    (course as any)?.orgCustomDomain,
    (course as any)?.orgDomainVerificationStatus,
  );
  const initialTab = (() => { try { return new URLSearchParams(window.location.search).get("tab") ?? "settings"; } catch { return "settings"; } })();
  const [activeTab, setActiveTab] = useState(initialTab);
  // Track which tabs have been visited to lazy-mount heavy editors
  const [visitedTabs, setVisitedTabs] = useState<Set<string>>(new Set([initialTab]));
  const handleTabChange = (tab: string) => {
    setActiveTab(tab);
    setVisitedTabs(prev => { const next = new Set(prev); next.add(tab); return next; });
  };
  const [addSectionOpen, setAddSectionOpen] = useState(false);
  const [addPdfLessonsOpen, setAddPdfLessonsOpen] = useState(false);
  const [addLessonSection, setAddLessonSection] = useState<number | null>(null);
  const [addLessonAtCourseLevel, setAddLessonAtCourseLevel] = useState(false);
  const [aiCourseGenOpen, setAiCourseGenOpen] = useState(false);
  const [editLesson, setEditLesson] = useState<any>(null);
  // No pendingLessonId needed — AddLessonDialog now passes the full lesson object directly
  const [quizLesson, setQuizLesson] = useState<any>(null);
  const [importMediaSection, setImportMediaSection] = useState<number | null>(null);
  const [editSectionDrip, setEditSectionDrip] = useState<{ id: number; title: string; dripDays: number } | null>(null);

  const updateSection = trpc.lmsAdmin.updateSection.useMutation({
    onSuccess: (_data, vars) => { if (vars.dripDays !== undefined) { toast.success("Drip schedule saved"); setEditSectionDrip(null); } refetch(); },
    onError: e => toast.error(`Error: ${e.message}`),
  });

  const updateCourse = trpc.lmsAdmin.updateCourse.useMutation({
    onSuccess: () => { toast.success("Saved"); refetch(); },
    onError: e => toast.error(`Error: ${e.message}`),
  });

  // Publish dialog state — shown when admin changes status to 'public' and there are draft lessons
  const [publishDialog, setPublishDialog] = useState<{ pendingData: any } | null>(null);
  const bulkSetLessonStatus = trpc.lmsAdmin.bulkSetLessonStatus.useMutation();
  const updateLessonStatus = trpc.lmsAdmin.updateLesson.useMutation({
    onSuccess: () => refetch(),
    onError: e => toast.error(`Error: ${e.message}`),
  });
  const updateCountTowardCompletion = trpc.lmsAdmin.updateLesson.useMutation({
    onError: e => toast.error(`Error: ${e.message}`),
  });
  const handleToggleCountTowardCompletion = (lessonId: number, newValue: boolean) => {
    // Optimistic update in local state
    setLocalTopLessons(prev => prev.map((l: any) => l.id === lessonId ? { ...l, countTowardCompletion: newValue } : l));
    setLocalSections(prev => prev.map((s: any) => ({
      ...s,
      lessons: (s.lessons ?? []).map((l: any) => l.id === lessonId ? { ...l, countTowardCompletion: newValue } : l),
    })));
    updateCountTowardCompletion.mutate({ id: lessonId, countTowardCompletion: newValue });
  };

  const handleSaveCourseSettings = (data: any) => {
    const allLessonsFlat = [
      ...(course?.topLevelLessons ?? []),
      ...(course?.sections ?? []).flatMap((s: any) => s.lessons ?? []),
    ];
    const draftCount = allLessonsFlat.filter((l: any) => l.lessonStatus === "draft").length;
    // If publishing (status → public) and there are draft lessons, show dialog
    if (data.status === "public" && course?.status !== "public" && draftCount > 0) {
      setPublishDialog({ pendingData: data });
    } else {
      updateCourse.mutate({ id: courseId, ...data });
    }
  };

  const deleteSection = trpc.lmsAdmin.deleteSection.useMutation({
    onSuccess: () => refetch(),
    onError: e => toast.error(`Error: ${e.message}`),
  });

  const deleteLesson = trpc.lmsAdmin.deleteLesson.useMutation({
    onSuccess: () => refetch(),
    onError: e => toast.error(`Error: ${e.message}`),
  });

  const updateLandingPage = trpc.lmsAdmin.updateLandingPage.useMutation({
    onSuccess: () => toast.success("Landing page saved"),
    onError: e => toast.error(`Error: ${e.message}`),
  });

  // Local state for optimistic DnD reordering
  const [localSections, setLocalSections] = useState<any[]>([]);
  const [localTopLessons, setLocalTopLessons] = useState<any[]>([]);
  const [activeDragId, setActiveDragId] = useState<number | null>(null);
  const [copyLessonTarget, setCopyLessonTarget] = useState<any | null>(null);
  const [copyModuleTarget, setCopyModuleTarget] = useState<any | null>(null);
  const [saveAsTemplateSection, setSaveAsTemplateSection] = useState<any | null>(null);

  useEffect(() => {
    if (course) {
      setLocalSections(course.sections ?? []);
      setLocalTopLessons(course.topLevelLessons ?? []);
    }
  }, [course]);

  const reorderLessons = trpc.lmsAdmin.reorderLessons.useMutation({
    onError: (e) => { toast.error(`Reorder failed: ${e.message}`); refetch(); },
  });

  const reorderSections = trpc.lmsAdmin.reorderSections.useMutation({
    onError: (e) => { toast.error(`Reorder failed: ${e.message}`); refetch(); },
  });

  const moveLesson = trpc.lmsAdmin.moveLesson.useMutation({
    onSuccess: () => { toast.success("Lesson moved"); refetch(); },
    onError: (e) => { toast.error(`Move failed: ${e.message}`); refetch(); },
  });

  const copyLesson = trpc.lmsAdmin.copyLesson.useMutation({
    onSuccess: () => { toast.success("Lesson copied successfully"); refetch(); },
    onError: (e) => toast.error(`Copy failed: ${e.message}`),
  });

  const copyModule = trpc.lmsAdmin.copyModule.useMutation({
    onSuccess: () => { toast.success("Module copied successfully"); refetch(); },
    onError: (e) => toast.error(`Copy failed: ${e.message}`),
  });

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragStart = useCallback((event: any) => {
    setActiveDragId(event.active.id as number);
  }, []);

  // Unified drag end: handles section reorder, lesson reorder within section, and cross-section move
  const handleUnifiedDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    setActiveDragId(null);
    if (!over || active.id === over.id) return;

    const activeId = active.id as number;
    const overId = over.id as number;

    // Check if active is a section
    const activeSectionIdx = localSections.findIndex(s => s.id === activeId);
    if (activeSectionIdx !== -1) {
      // Section reorder
      const overSectionIdx = localSections.findIndex(s => s.id === overId);
      if (overSectionIdx !== -1) {
        setLocalSections(prev => {
          const reordered = arrayMove(prev, activeSectionIdx, overSectionIdx);
          reorderSections.mutate({ sections: reordered.map((s, i) => ({ id: s.id, position: i })) });
          return reordered;
        });
      }
      return;
    }

    // Active is a lesson — find which section it's in
    const findLessonSection = (lessonId: number) => {
      for (const sec of localSections) {
        if (sec.lessons.some((l: any) => l.id === lessonId)) return sec.id as number;
      }
      if (localTopLessons.some(l => l.id === lessonId)) return null;
      return undefined;
    };

    const sourceSectionId = findLessonSection(activeId);
    if (sourceSectionId === undefined) return; // not found

    // Determine target section: over could be a lesson or a section header
    const overIsSection = localSections.some(s => s.id === overId);
    let targetSectionId: number | null;
    if (overIsSection) {
      targetSectionId = overId;
    } else {
      targetSectionId = findLessonSection(overId) ?? null;
    }

    if (sourceSectionId === targetSectionId) {
      // Same section reorder
      if (sourceSectionId === null) {
        setLocalTopLessons(prev => {
          const oldIndex = prev.findIndex(l => l.id === activeId);
          const newIndex = prev.findIndex(l => l.id === overId);
          if (oldIndex === -1 || newIndex === -1) return prev;
          const reordered = arrayMove(prev, oldIndex, newIndex);
          reorderLessons.mutate({ lessons: reordered.map((l, i) => ({ id: l.id, position: i })) });
          return reordered;
        });
      } else {
        setLocalSections(prev => {
          const secIdx = prev.findIndex(s => s.id === sourceSectionId);
          if (secIdx === -1) return prev;
          const lessons = prev[secIdx].lessons;
          const oldIndex = lessons.findIndex((l: any) => l.id === activeId);
          const newIndex = lessons.findIndex((l: any) => l.id === overId);
          if (oldIndex === -1 || newIndex === -1) return prev;
          const reordered = arrayMove(lessons, oldIndex, newIndex);
          reorderLessons.mutate({ lessons: reordered.map((l: any, i: number) => ({ id: l.id, position: i })) });
          const newSections = [...prev];
          newSections[secIdx] = { ...prev[secIdx], lessons: reordered };
          return newSections;
        });
      }
    } else {
      // Cross-section move — optimistic update
      let movedLesson: any;
      setLocalSections(prev => {
        const newSections = prev.map(sec => {
          if (sec.id === sourceSectionId) {
            const lessons = sec.lessons.filter((l: any) => l.id !== activeId);
            movedLesson = sec.lessons.find((l: any) => l.id === activeId);
            return { ...sec, lessons };
          }
          if (sec.id === targetSectionId && movedLesson) {
            return { ...sec, lessons: [...sec.lessons, { ...movedLesson, sectionId: targetSectionId }] };
          }
          return sec;
        });
        return newSections;
      });
      if (sourceSectionId === null) {
        setLocalTopLessons(prev => {
          movedLesson = prev.find(l => l.id === activeId);
          return prev.filter(l => l.id !== activeId);
        });
      }
      moveLesson.mutate({ lessonId: activeId, targetSectionId, courseId });
    }
  }, [localSections, localTopLessons, reorderLessons, reorderSections, moveLesson, courseId]);

  if (isLoading) return <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>;
  if (!course) return <div className="text-gray-500">Course not found</div>;
  if (!orgId || course.orgId !== orgId) return <div role="alert" className="text-gray-500">Choose the organization that owns this course before editing it.</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button size="sm" variant="ghost" onClick={onBack} className="text-gray-500 hover:text-gray-700 h-8">
          <ArrowLeft className="w-4 h-4 mr-1" /> Back
        </Button>
        <h2 className="font-semibold text-gray-900 text-lg truncate flex-1">{course.title}</h2>
        <Badge className="text-xs bg-gray-100 text-gray-600 border border-gray-200 capitalize">{course.type}</Badge>
        <Badge className={`text-xs ${STATUS_COLORS[course.status]}`}>{course.status}</Badge>
        <Button
          size="sm" variant="outline"
          className="h-8 text-xs text-[var(--org-primary)] border-[var(--org-primary)]"
          onClick={() => openLearnLink(`/courses/${course.slug}/player`)}
        >
          <Eye className="w-3 h-3 mr-1" /> Preview Course
        </Button>
        <Button size="sm" variant="outline" className="h-8 text-xs text-[var(--org-primary)] border-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]"
          onClick={() => openLearnLink(`/courses/${course.slug}/player?preview=student`)}
        >
          <Users className="w-3 h-3 mr-1" /> Preview as Student
        </Button>
      </div>

      <Tabs value={activeTab} onValueChange={handleTabChange}>
        <TabsList className="bg-gray-100">
          <TabsTrigger value="settings" className="text-xs">Settings</TabsTrigger>
          {course.type === "cohort" && (
            <TabsTrigger value="cohort" className="text-xs">Cohort</TabsTrigger>
          )}
          <TabsTrigger value="curriculum" className="text-xs">
            {course.type === "quiz" ? "Questions" : course.type === "download" ? "Files" : "Curriculum"}
          </TabsTrigger>
          <TabsTrigger value="landing" className="text-xs">Landing Page</TabsTrigger>
          <TabsTrigger value="overview" className="text-xs">Course Overview</TabsTrigger>
          <TabsTrigger value="instructors" className="text-xs">Instructors</TabsTrigger>
          <TabsTrigger value="users" className="text-xs">Students</TabsTrigger>
          <TabsTrigger value="analytics" className="text-xs">Analytics</TabsTrigger>
          <TabsTrigger value="sales" className="text-xs">Sales</TabsTrigger>
          <TabsTrigger value="checkout_page" className="text-xs">Checkout Page</TabsTrigger>
          <TabsTrigger value="embed" className="text-xs">Embed</TabsTrigger>
          {cmeEnabled && <TabsTrigger value="cme" className="text-xs">CME</TabsTrigger>}
        </TabsList>

        {/* Settings Tab */}
        <TabsContent value="settings" className="mt-4 space-y-4">
          <CourseSettingsForm course={course} activeOrgId={orgId} onSave={handleSaveCourseSettings} saving={updateCourse.isPending} />
          <AffiliateCoursePanel courseId={courseId} />
        </TabsContent>

        {/* Curriculum Tab */}
        <TabsContent value="curriculum" className="mt-4">
          <div className="space-y-4">
            {/* Quick-add buttons at the top */}
            <div className="flex gap-2 flex-wrap items-center">
              <Button size="sm" variant="outline" className="border-dashed border-[var(--org-primary)] text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]" onClick={() => setAddLessonAtCourseLevel(true)}>
                <Plus className="w-4 h-4 mr-1" /> Add Lesson (No Section)
              </Button>
              <Button size="sm" variant="outline" className="border-dashed border-gray-300 text-gray-600 hover:bg-gray-50" onClick={() => setAddSectionOpen(true)}>
                <Plus className="w-4 h-4 mr-1" /> Add Section
              </Button>
              <Button size="sm" variant="outline" className="border-dashed border-gray-300 text-gray-600 hover:bg-gray-50" onClick={() => setAddPdfLessonsOpen(true)}>
                <FileText className="w-4 h-4 mr-1" /> Add Lessons from PDFs
              </Button>
              <Button size="sm" className="bg-[var(--org-primary)] hover:opacity-90 text-white border-0 shadow-sm" onClick={() => setAiCourseGenOpen(true)}>
                <Sparkles className="w-4 h-4 mr-1" /> AI Generate Course
              </Button>
            </div>
            {/* Single unified DndContext for all drag operations */}
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={handleDragStart}
              onDragEnd={handleUnifiedDragEnd}
            >
              {/* Top-level lessons (no section) */}
              {localTopLessons.length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                  <div className="flex items-center gap-3 px-4 py-3 bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] border-b border-[color:color-mix(in_srgb,var(--org-primary)_35%,transparent)]">
                    <span className="font-medium text-sm text-[var(--org-primary)] flex-1">Course-Level Lessons</span>
                    <span className="text-xs text-[var(--org-primary)]">Not inside any section</span>
                  </div>
                  <SortableContext items={localTopLessons.map((l: any) => l.id)} strategy={verticalListSortingStrategy}>
                    <div className="divide-y divide-gray-100">
                      {localTopLessons.map((lesson: any, li: number) => (
                        <SortableLessonRow
                          key={lesson.id} lesson={lesson}
                          onEdit={setEditLesson} onQuiz={setQuizLesson}
                          onCopy={() => setCopyLessonTarget(lesson)}
                          onDelete={id => { if (confirm(`Delete lesson "${lesson.title}"?`)) deleteLesson.mutate({ id }); }}
                          onToggleStatus={(id, newStatus) => updateLessonStatus.mutate({ id, lessonStatus: newStatus })}
                          onToggleCountTowardCompletion={handleToggleCountTowardCompletion}
                          onMoveUp={li > 0 ? () => setLocalTopLessons(prev => { const r = arrayMove(prev, li, li - 1); reorderLessons.mutate({ lessons: r.map((l: any, i: number) => ({ id: l.id, position: i })) }); return r; }) : undefined}
                          onMoveDown={li < localTopLessons.length - 1 ? () => setLocalTopLessons(prev => { const r = arrayMove(prev, li, li + 1); reorderLessons.mutate({ lessons: r.map((l: any, i: number) => ({ id: l.id, position: i })) }); return r; }) : undefined}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </div>
              )}

              {/* Sections */}
              <SortableContext items={localSections.map((s: any) => s.id)} strategy={verticalListSortingStrategy}>
                <div className="space-y-4">
                  {localSections.map((section: any, si: number) => (
                    <SortableSectionRow
                      key={section.id}
                      section={section}
                      onAddLesson={() => setAddLessonSection(section.id)}
                      onDrip={() => setEditSectionDrip({ id: section.id, title: section.title, dripDays: section.dripDays ?? 0 })}
                      onCopyModule={() => setCopyModuleTarget(section)}
                      onSaveAsTemplate={() => setSaveAsTemplateSection(section)}
                      onDelete={() => { if (confirm(`Delete section "${section.title}" and all its lessons?`)) deleteSection.mutate({ id: section.id }); }}
                      onMoveUp={si > 0 ? () => setLocalSections(prev => { const r = arrayMove(prev, si, si - 1); reorderSections.mutate({ sections: r.map((s: any, i: number) => ({ id: s.id, position: i })) }); return r; }) : undefined}
                      onMoveDown={si < localSections.length - 1 ? () => setLocalSections(prev => { const r = arrayMove(prev, si, si + 1); reorderSections.mutate({ sections: r.map((s: any, i: number) => ({ id: s.id, position: i })) }); return r; }) : undefined}
                      onRenameSection={(newTitle) => {
                        // Optimistic update — update title immediately in local state
                        setLocalSections(prev => prev.map(s => s.id === section.id ? { ...s, title: newTitle } : s));
                        updateSection.mutate({ id: section.id, title: newTitle });
                      }}
                    >
                      <SortableContext items={section.lessons.map((l: any) => l.id)} strategy={verticalListSortingStrategy}>
                        <div className="divide-y divide-gray-100">
                          {section.lessons.map((lesson: any, li: number) => (
                            <SortableLessonRow
                              key={lesson.id} lesson={lesson}
                              onEdit={setEditLesson} onQuiz={setQuizLesson}
                              onCopy={() => setCopyLessonTarget(lesson)}
                              onDelete={id => { if (confirm(`Delete lesson "${lesson.title}"?`)) deleteLesson.mutate({ id }); }}
                              onToggleStatus={(id, newStatus) => updateLessonStatus.mutate({ id, lessonStatus: newStatus })}
                              onToggleCountTowardCompletion={handleToggleCountTowardCompletion}
                              onMoveUp={li > 0 ? () => setLocalSections(prev => { const secs = [...prev]; const lessons = arrayMove(secs[si].lessons, li, li - 1); secs[si] = { ...secs[si], lessons }; reorderLessons.mutate({ lessons: lessons.map((l: any, i: number) => ({ id: l.id, position: i })) }); return secs; }) : undefined}
                              onMoveDown={li < section.lessons.length - 1 ? () => setLocalSections(prev => { const secs = [...prev]; const lessons = arrayMove(secs[si].lessons, li, li + 1); secs[si] = { ...secs[si], lessons }; reorderLessons.mutate({ lessons: lessons.map((l: any, i: number) => ({ id: l.id, position: i })) }); return secs; }) : undefined}
                            />
                          ))}
                          {section.lessons.length === 0 && (
                            <div className="px-4 py-3 text-xs text-gray-400 italic">No lessons yet — drag a lesson here or click Add Lesson.</div>
                          )}
                        </div>
                      </SortableContext>
                    </SortableSectionRow>
                  ))}
                </div>
              </SortableContext>

              <DragOverlay>
                {activeDragId ? (
                  <div className="bg-white border border-[var(--org-primary)] rounded-lg px-4 py-2 shadow-xl text-sm text-[var(--org-primary)] font-medium opacity-90 cursor-grabbing">
                    Moving...
                  </div>
                ) : null}
              </DragOverlay>
            </DndContext>

            <div className="flex gap-2 flex-wrap">
              <Button size="sm" variant="outline" className="border-dashed border-[var(--org-primary)] text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]" onClick={() => setAddLessonAtCourseLevel(true)}>
                <Plus className="w-4 h-4 mr-1" /> Add Lesson (No Section)
              </Button>
              <Button size="sm" variant="outline" className="border-dashed border-gray-300 text-gray-600 hover:bg-gray-50" onClick={() => setAddSectionOpen(true)}>
                <Plus className="w-4 h-4 mr-1" /> Add Section
              </Button>
            </div>
          </div>
        </TabsContent>

        {/* Landing Page Tab — lazy-mounted on first visit to avoid parsing the large builder on load */}
        <TabsContent value="landing" className="mt-4">
          <LandingPageEditor courseId={courseId} courseType={course.type} />
        </TabsContent>

        {/* Course Overview Tab — lazy-mounted on first visit */}
        <TabsContent value="overview" className="mt-4">
          {visitedTabs.has("overview") ? (
            <CourseOverviewEditor
              courseId={courseId}
              courseSlug={course.slug}
              courseTitle={course.title}
              courseThumbnail={course.thumbnailUrl ?? null}
              sections={course.sections ?? []}
              topLevelLessons={course.topLevelLessons ?? []}
              initialBlocks={course.courseOverviewBlocks ? (typeof course.courseOverviewBlocks === "string" ? JSON.parse(course.courseOverviewBlocks) : course.courseOverviewBlocks) : []}
              initialTopBlocks={course.courseOverviewTopBlocks ? (typeof course.courseOverviewTopBlocks === "string" ? JSON.parse(course.courseOverviewTopBlocks) : course.courseOverviewTopBlocks) : []}
              initialBottomBlocks={course.courseOverviewBottomBlocks ? (typeof course.courseOverviewBottomBlocks === "string" ? JSON.parse(course.courseOverviewBottomBlocks) : course.courseOverviewBottomBlocks) : []}
              hideProgress={course.hideProgress ?? false}
              onSaved={() => refetch()}
            />
          ) : (
            <div className="flex items-center justify-center h-32 text-gray-400 text-sm">Loading Overview editor…</div>
          )}
        </TabsContent>

        {/* Instructors Tab */}
        <TabsContent value="instructors" className="mt-4">
          <CourseInstructorsEditor courseId={courseId} courseInstructors={course.courseInstructors} onSaved={() => refetch()} />
        </TabsContent>

        {/* Students Tab */}
        <TabsContent value="users" className="mt-4">
          <CourseUsersTab courseId={courseId} courseType={course.type} />
        </TabsContent>

        {/* Analytics Tab */}
        <TabsContent value="analytics" className="mt-4">
          <CourseAnalyticsTab courseId={courseId} />
        </TabsContent>
        <TabsContent value="sales" className="mt-4">
          <LMSSalesTab courseId={courseId} />
        </TabsContent>
        <TabsContent value="checkout_page" className="mt-4">
          {visitedTabs.has("checkout_page") && orgId && (
            <CheckoutPageEditor
              contentType="course"
              contentId={courseId}
              orgId={orgId}
              primaryColor={course.primaryColor ?? "#179ca3"}
              accentColor={course.accentColor ?? "#0d9488"}
              contentSlug={course.slug}
            />
          )}
        </TabsContent>
        {/* Cohort Tab — only visible for cohort type */}
        <TabsContent value="cohort" className="mt-4">
          <CohortTab courseId={courseId} />
        </TabsContent>
        {/* Embed Tab */}
        <TabsContent value="embed" className="mt-4">
          <div className="max-w-2xl space-y-2">
            <h3 className="text-base font-semibold">Embed this Course</h3>
            <p className="text-sm text-muted-foreground mb-4">
              Copy the snippet below to embed this course on any external website, LMS, or intranet.
            </p>
            <EmbedSnippetPanel
              contentUrl={`/school/courses/${course.slug}`}
              title={course.title}
              defaultHeight={700}
            />
          </div>
                </TabsContent>
        {/* CME Tab */}
        <TabsContent value="cme" className="mt-4">
          <CmeFormTab
            courseId={courseId}
            productType={course.type === "quiz" ? "course" : (course.type as any) ?? "course"}
            orgId={course.orgId ?? undefined}
            productTitle={course.title}
            creditHours={(course as any).creditHours ?? null}
          />
        </TabsContent>
      </Tabs>
      {/* Dialogs */}
      <AddSectionDialog open={addSectionOpen} courseId={courseId} onClose={() => setAddSectionOpen(false)} onCreated={(newSection) => {
        setAddSectionOpen(false);
        // Optimistic append — immediately show the new section without waiting for refetch
        setLocalSections(prev => [...prev, { ...newSection, position: prev.length, lessons: [], isPreview: false, dripDays: 0 }]);
        refetch();
      }} />
      <AddPdfLessonsDialog open={addPdfLessonsOpen} courseId={courseId} sections={(localSections as any[]).map((s: any) => ({ id: s.id, title: s.title }))} onClose={() => setAddPdfLessonsOpen(false)} onCreated={() => { setAddPdfLessonsOpen(false); refetch(); }} />
      {editSectionDrip && (
        <SectionDripDialog
          section={editSectionDrip}
          onClose={() => setEditSectionDrip(null)}
          onSave={(dripDays) => updateSection.mutate({ id: editSectionDrip.id, dripDays })}
        />
      )}
      {addLessonSection && (
        <AddLessonDialog courseId={courseId} sectionId={addLessonSection} onClose={() => setAddLessonSection(null)} onCreated={(lesson) => { setAddLessonSection(null); refetch(); setEditLesson(lesson); }} onPdfLessonsCreated={() => { setAddLessonSection(null); refetch(); }} />
      )}
      {addLessonAtCourseLevel && (
        <AddLessonDialog courseId={courseId} sectionId={undefined} onClose={() => setAddLessonAtCourseLevel(false)} onCreated={(lesson) => { setAddLessonAtCourseLevel(false); refetch(); setEditLesson(lesson); }} onPdfLessonsCreated={() => { setAddLessonAtCourseLevel(false); refetch(); }} />
      )}
      {importMediaSection && (
        <ImportMediaAsLessonDialog sectionId={importMediaSection} courseId={courseId} onClose={() => setImportMediaSection(null)} onCreated={() => { setImportMediaSection(null); refetch(); }} />
      )}
      {editLesson && (() => {
        // Build a flat ordered list of all lessons in the course for prev/next navigation
        const flatLessons: any[] = [
          ...localTopLessons,
          ...localSections.flatMap((s: any) => s.lessons ?? []),
        ];
        const currentIdx = flatLessons.findIndex((l: any) => l.id === editLesson.id);
        const prevLessonNav = currentIdx > 0 ? flatLessons[currentIdx - 1] : null;
        const nextLessonNav = currentIdx >= 0 && currentIdx < flatLessons.length - 1 ? flatLessons[currentIdx + 1] : null;
        return (
          <LessonEditorPage
            lesson={editLesson}
            onClose={() => setEditLesson(null)}
            onSaved={() => { refetch(); }}
            onSavedAndClose={() => { setEditLesson(null); refetch(); }}
            prevLesson={prevLessonNav}
            nextLesson={nextLessonNav}
            onNavigateLesson={(l: any) => { refetch(); setEditLesson(l); }}
          />
        );
      })()}
      {quizLesson && (
        <QuizBuilderDialog lesson={quizLesson} onClose={() => setQuizLesson(null)} />
      )}
      {copyLessonTarget && (
        <CopyLessonDialog
          lesson={copyLessonTarget}
          currentCourseId={courseId}
          onClose={() => setCopyLessonTarget(null)}
          onCopy={(targetCourseId, targetSectionId) => {
            copyLesson.mutate({ lessonId: copyLessonTarget.id, targetCourseId, targetSectionId });
            setCopyLessonTarget(null);
          }}
        />
      )}
      {copyModuleTarget && (
        <CopyModuleDialog
          section={copyModuleTarget}
          currentCourseId={courseId}
          onClose={() => setCopyModuleTarget(null)}
          onCopy={(targetCourseId) => {
            copyModule.mutate({ sectionId: copyModuleTarget.id, targetCourseId });
            setCopyModuleTarget(null);
          }}
        />
      )}
      {saveAsTemplateSection && (
        <SaveSectionTemplateDialog
          section={saveAsTemplateSection}
          onClose={() => setSaveAsTemplateSection(null)}
        />
      )}
      {aiCourseGenOpen && (
        <AICourseGeneratorDialog
          courseId={courseId}
          courseTitle={course.title}
          initialCourseDescription={course.description ?? course.subtitle ?? ""}
          onClose={() => setAiCourseGenOpen(false)}
          onGenerated={() => { setAiCourseGenOpen(false); refetch(); }}
        />
      )}

      {/* Publish Dialog — shown when publishing a course that has draft lessons */}
      {publishDialog && (() => {
        const allLessonsFlat = [
          ...(course?.topLevelLessons ?? []),
          ...(course?.sections ?? []).flatMap((s: any) => s.lessons ?? []),
        ];
        const draftCount = allLessonsFlat.filter((l: any) => l.lessonStatus === "draft").length;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
            <div className="bg-white rounded-xl shadow-2xl p-6 w-full max-w-md mx-4 space-y-4">
              <h2 className="text-lg font-bold text-gray-900">Publish Course</h2>
              <p className="text-sm text-gray-600">
                This course has <strong>{draftCount} draft {draftCount === 1 ? "lesson" : "lessons"}</strong> that won’t be visible to enrolled learners. How would you like to proceed?
              </p>
              <div className="space-y-3">
                <button
                  className="w-full text-left border border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] rounded-lg px-4 py-3 hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] transition-colors group"
                  onClick={async () => {
                    await bulkSetLessonStatus.mutateAsync({ courseId, lessonStatus: "published", onlyDrafts: true });
                    updateCourse.mutate({ id: courseId, ...publishDialog.pendingData });
                    setPublishDialog(null);
                  }}
                >
                  <p className="text-sm font-semibold text-[var(--org-primary)] group-hover:opacity-80">Publish all lessons</p>
                  <p className="text-xs text-gray-500 mt-0.5">All {draftCount} draft {draftCount === 1 ? "lesson" : "lessons"} will be published and visible to enrolled learners.</p>
                </button>
                <button
                  className="w-full text-left border border-gray-200 rounded-lg px-4 py-3 hover:bg-gray-50 transition-colors group"
                  onClick={() => {
                    updateCourse.mutate({ id: courseId, ...publishDialog.pendingData });
                    setPublishDialog(null);
                  }}
                >
                  <p className="text-sm font-semibold text-gray-700 group-hover:text-gray-900">Keep draft lessons hidden</p>
                  <p className="text-xs text-gray-500 mt-0.5">The course will be published, but the {draftCount} draft {draftCount === 1 ? "lesson" : "lessons"} will remain hidden from learners.</p>
                </button>
              </div>
              <div className="flex justify-end pt-1">
                <button
                  className="text-sm text-gray-400 hover:text-gray-600 underline"
                  onClick={() => setPublishDialog(null)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

// ─── Course Settings Form ─────────────────────────────────────────────────────

function CertTemplateSelector({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const { data: templates = [] } = trpc.lmsAdmin.listCertificateTemplates.useQuery();
  return (
    <Select
      value={value ? String(value) : "_default"}
      onValueChange={v => onChange(v === "_default" ? null : Number(v))}
    >
      <SelectTrigger className="h-8 text-xs mt-1">
        <SelectValue placeholder="Default template" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="_default">Default template</SelectItem>
        {templates.map((t: any) => (
          <SelectItem key={t.id} value={String(t.id)}>
            {t.name}{t.isDefault ? " ★" : ""}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function CourseSettingsForm({ course, activeOrgId, onSave, saving }: { course: any; activeOrgId: number | null; onSave: (data: any) => void; saving: boolean }) {
  const courseBaseUrl = getOrgBaseUrl(course.orgSlug, course.orgCustomDomain, course.orgDomainVerificationStatus);
  const { can: canUsePlanFeature, isLoading: isPlanLoading } = useOrgPlan(activeOrgId);
  const canUseRestrictedVisibility = canUsePlanFeature("hiddenPrivateCourses");
  const [showRestrictedVisibilityUpgrade, setShowRestrictedVisibilityUpgrade] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const handleCoverFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10_000_000) { toast.error("Image must be under 10 MB"); return; }
    if (!activeOrgId) { toast.error("Select an organization before uploading a cover image"); return; }
    e.target.value = "";
    setUploadingCover(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "course-covers");
      fd.append("orgId", String(activeOrgId));
      const res = await fetch("/api/media-upload", { method: "POST", credentials: "include", body: fd });
      if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.error ?? "Upload failed"); }
      const { url } = await res.json();
      setCoverImageUrl(url);
      toast.success("Cover image uploaded");
    } catch (err: any) {
      toast.error(`Upload failed: ${err.message}`);
    } finally {
      setUploadingCover(false);
    }
  };

  const [title, setTitle] = useState(course.title);
  const [subtitle, setSubtitle] = useState(course.subtitle ?? "");
  const [description, setDescription] = useState(course.description ?? "");
  const [status, setStatus] = useState(course.status);
  const handleStatusChange = (nextStatus: string) => {
    if ((nextStatus === "hidden" || nextStatus === "private") && !canUseRestrictedVisibility) {
      setShowRestrictedVisibilityUpgrade(true);
      return;
    }
    setStatus(nextStatus);
  };
  const [courseType, setCourseType] = useState<"course" | "quiz" | "download" | "cohort">(course.type ?? "course");
  const [enrollmentCloseDate, setEnrollmentCloseDate] = useState<string>(
    course.enrollmentCloseDate ? new Date(course.enrollmentCloseDate).toISOString().split("T")[0] : ""
  );
  const [pricingType, setPricingType] = useState<"free"|"one_time"|"subscription"|"payment_plan"|"trial_then_subscription">(course.pricingType ?? (course.isFree ? "free" : "one_time"));
  const [price, setPrice] = useState(String(Number(course.price).toFixed(2)));
  const [subscriptionInterval, setSubscriptionInterval] = useState<"monthly"|"quarterly"|"annual">(course.subscriptionInterval ?? "monthly");
  const [trialDays, setTrialDays] = useState(String(course.trialDays ?? ""));
  const [accessDurationDays, setAccessDurationDays] = useState(String(course.accessDurationDays ?? ""));
  const [downPayment, setDownPayment] = useState(String(Number(course.downPayment ?? 0).toFixed(2)));
  const [installmentCount, setInstallmentCount] = useState(String(course.installmentCount ?? ""));
  const [installmentAmount, setInstallmentAmount] = useState(String(Number(course.installmentAmount ?? 0).toFixed(2)));
  const [installmentIntervalDays, setInstallmentIntervalDays] = useState(String(course.installmentIntervalDays ?? 30));
  const [hasCertificate, setHasCertificate] = useState(course.hasCertificate);
  const [certificateTemplateId, setCertificateTemplateId] = useState<number | null>((course as any).certificateTemplateId ?? null);
  const [creditHours, setCreditHours] = useState<string>((course as any).creditHours ?? "");
  const [certificateTitleOverride, setCertificateTitleOverride] = useState<string>((course as any).certificateTitleOverride ?? "");
  const [isFeatured, setIsFeatured] = useState(course.isFeatured ?? false);
  const [isDrip, setIsDrip] = useState(course.isDrip ?? false);
  const [hideProgress, setHideProgress] = useState(course.hideProgress ?? false);
  const [showProgressPercent, setShowProgressPercent] = useState((course as any).showProgressPercent ?? true);
  const [showLessonIcons, setShowLessonIcons] = useState((course as any).showLessonIcons ?? true);
  const [showInstructor, setShowInstructor] = useState(course.showInstructor ?? false);
  const [showInLibrary, setShowInLibrary] = useState(course.showInLibrary ?? true);
  const [sendEnrollmentEmail, setSendEnrollmentEmail] = useState(course.sendEnrollmentEmail ?? true);
  const [welcomeEmailEnabled, setWelcomeEmailEnabled] = useState(false);
  const [completionEmailEnabled, setCompletionEmailEnabled] = useState(false);
  const [upsellEnabled, setUpsellEnabled] = useState(false);
  const [defaultMarkComplete, setDefaultMarkComplete] = useState<boolean>(course.defaultMarkComplete !== 0);
  const [playerTheme, setPlayerTheme] = useState<"light" | "dark">(course.playerTheme ?? "light");
  const [playerColor, setPlayerColor] = useState(course.playerColor ?? "#00b4b4");
  const [inheritOrganizationTheme, setInheritOrganizationTheme] = useState<boolean>(course.inheritOrganizationTheme ?? true);
  // Purchase Terms Override
  const [purchaseTermsAgreement, setPurchaseTermsAgreement] = useState<string>((course as any).purchaseTermsAgreement ?? "");
  const [enrollmentClosed, setEnrollmentClosed] = useState<boolean>((course as any).enrollmentClosed ?? false);
  const [purchaseTermsLink1Label, setPurchaseTermsLink1Label] = useState<string>((course as any).purchaseTermsLink1Label ?? "");
  const [purchaseTermsLink1Url, setPurchaseTermsLink1Url] = useState<string>((course as any).purchaseTermsLink1Url ?? "");
  const [purchaseTermsLink2Label, setPurchaseTermsLink2Label] = useState<string>((course as any).purchaseTermsLink2Label ?? "");
  const [purchaseTermsLink2Url, setPurchaseTermsLink2Url] = useState<string>((course as any).purchaseTermsLink2Url ?? "");
  // Custom labels — parse from JSON string stored in DB
  const initLabels = (() => { try { return course.customLabels ? JSON.parse(course.customLabels) : {}; } catch { return {}; } })();
  const [labelLesson, setLabelLesson] = useState<string>(initLabels.lesson ?? "");
  const [labelSection, setLabelSection] = useState<string>(initLabels.section ?? "");
  const [labelMarkComplete, setLabelMarkComplete] = useState<string>(initLabels.markComplete ?? "");
  const [labelNextLesson, setLabelNextLesson] = useState<string>(initLabels.nextLesson ?? "");
  const [labelPrevLesson, setLabelPrevLesson] = useState<string>(initLabels.prevLesson ?? "");
  const [labelSubmitQuiz, setLabelSubmitQuiz] = useState<string>(initLabels.submitQuiz ?? "");
  const [labelCourseModules, setLabelCourseModules] = useState<string>(initLabels.courseModules ?? "");
  const [labelCompleted, setLabelCompleted] = useState<string>(initLabels.completed ?? "");
  const buildCustomLabels = () => {
    const obj: Record<string, string> = {};
    if (labelLesson.trim()) obj.lesson = labelLesson.trim();
    if (labelSection.trim()) obj.section = labelSection.trim();
    if (labelMarkComplete.trim()) obj.markComplete = labelMarkComplete.trim();
    if (labelNextLesson.trim()) obj.nextLesson = labelNextLesson.trim();
    if (labelPrevLesson.trim()) obj.prevLesson = labelPrevLesson.trim();
    if (labelSubmitQuiz.trim()) obj.submitQuiz = labelSubmitQuiz.trim();
    if (labelCourseModules.trim()) obj.courseModules = labelCourseModules.trim();
    if (labelCompleted.trim()) obj.completed = labelCompleted.trim();
    return Object.keys(obj).length > 0 ? JSON.stringify(obj) : null;
  };
  const [coverImageUrl, setCoverImageUrl] = useState(course.coverImageUrl ?? "");
  const [slug, setSlug] = useState(course.slug ?? "");
  const [metaTitle, setMetaTitle] = useState(course.metaTitle ?? "");
  const [metaDescription, setMetaDescription] = useState(course.metaDescription ?? "");
  const [publishDomain, setPublishDomain] = useState<string>((course as any).publishDomain ?? "");
  // Color scheme
  const [primaryColor, setPrimaryColor] = useState(course.primaryColor ?? "#0d9488");
  const [accentColor, setAccentColor] = useState(course.accentColor ?? "#0f766e");
  const [gradientStart, setGradientStart] = useState(course.gradientFrom ?? "");
  const [gradientEnd, setGradientEnd] = useState(course.gradientTo ?? "");
  const [gradientDirection, setGradientDirection] = useState(course.gradientDirection ?? "to right");
  const [useGradient, setUseGradient] = useState(!!(course.gradientFrom && course.gradientTo));
  const updateCourseSettings = trpc.lmsGroup.updateCourseSettings.useMutation({
    onSuccess: () => toast.success("URL & SEO settings saved"),
    onError: (e) => toast.error(e.message),
  });
  const { data: afterPurchaseSettings } = trpc.lmsAdmin.getAfterPurchase.useQuery({ courseId: course.id });
  const saveLifecycleAutomation = trpc.lmsAdmin.updateAfterPurchase.useMutation({
    onSuccess: () => toast.success("Course automation saved"),
    onError: (error) => toast.error(error.message),
  });
  const [availabilityStatus, setAvailabilityStatus] = useState<"open" | "waitlist" | "presale" | "enrollment_closed">("open");
  const [presaleHeading, setPresaleHeading] = useState("");
  const [presaleBody, setPresaleBody] = useState("");
  const [presaleCtaLabel, setPresaleCtaLabel] = useState("");
  const [presaleCtaUrl, setPresaleCtaUrl] = useState("");
  const [waitlistEnabled, setWaitlistEnabled] = useState(false);
  const [waitlistHeading, setWaitlistHeading] = useState("");
  const [waitlistBody, setWaitlistBody] = useState("");
  const [waitlistSuccessMessage, setWaitlistSuccessMessage] = useState("");
  const { data: courseAvailability } = trpc.contentAvailability.getAvailability.useQuery({
    productType: "course",
    productId: course.id,
  });
  const saveAvailability = trpc.contentAvailability.setAvailability.useMutation({
    onSuccess: () => toast.success("Course availability saved"),
    onError: (error) => toast.error(error.message),
  });
  const { data: courseWaitlistSettings } = trpc.lmsAdmin.getCourseWaitlistSettings.useQuery({ courseId: course.id });
  const saveWaitlistSettings = trpc.lmsAdmin.updateCourseWaitlistSettings.useMutation({
    onSuccess: () => toast.success("Course waitlist settings saved"),
    onError: (error) => toast.error(error.message),
  });
  useEffect(() => {
    if (!courseAvailability) return;
    setAvailabilityStatus(courseAvailability.status as "open" | "waitlist" | "presale" | "enrollment_closed");
    setPresaleHeading(courseAvailability.presaleHeading ?? "");
    setPresaleBody(courseAvailability.presaleBody ?? "");
    setPresaleCtaLabel(courseAvailability.presaleCtaLabel ?? "");
    setPresaleCtaUrl(courseAvailability.presaleCtaUrl ?? "");
  }, [courseAvailability]);
  useEffect(() => {
    if (!afterPurchaseSettings) return;
    setWelcomeEmailEnabled(afterPurchaseSettings.welcomeEmailEnabled ?? true);
    setCompletionEmailEnabled(afterPurchaseSettings.completionEmailEnabled ?? false);
    setUpsellEnabled(afterPurchaseSettings.upsellEnabled ?? false);
  }, [afterPurchaseSettings]);
  useEffect(() => {
    if (!courseWaitlistSettings) return;
    setWaitlistEnabled(courseWaitlistSettings.waitlistEnabled ?? false);
    setWaitlistHeading(courseWaitlistSettings.waitlistHeading ?? "");
    setWaitlistBody(courseWaitlistSettings.waitlistBody ?? "");
    setWaitlistSuccessMessage(courseWaitlistSettings.waitlistSuccessMessage ?? "");
  }, [courseWaitlistSettings]);

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-5">
      {/* Top Save Button */}
      <div className="flex justify-end pb-2 border-b border-gray-100">
        <Button
          className="bg-[var(--org-primary)] hover:opacity-90 text-white"
          disabled={saving}
          onClick={() => onSave({
            title: title.trim(), subtitle: subtitle.trim() || undefined,
            description: description || undefined, status, type: courseType,
            enrollmentCloseDate: courseType === "cohort" ? (enrollmentCloseDate || null) : null,
            pricingType,
            isFree: pricingType === "free",
            hasCertificate,
            certificateTemplateId: certificateTemplateId ?? undefined,
            creditHours: creditHours.trim() || null,
            certificateTitleOverride: certificateTitleOverride.trim() || null,
            isFeatured,
            isDrip,
            hideProgress,
            showProgressPercent,
            showLessonIcons,
            showInstructor,
            showInLibrary,
            price: pricingType === "free" ? 0 : parseFloat(price || "0"),
            subscriptionInterval: pricingType === "subscription" ? subscriptionInterval : null,
            downPayment: pricingType === "payment_plan" ? parseFloat(downPayment || "0") : null,
            installmentCount: pricingType === "payment_plan" ? parseInt(installmentCount || "0") : null,
            installmentAmount: pricingType === "payment_plan" ? parseFloat(installmentAmount || "0") : null,
            installmentIntervalDays: pricingType === "payment_plan" ? parseInt(installmentIntervalDays || "30") : null,
            trialDays: pricingType === "trial_then_subscription" ? (trialDays ? parseInt(trialDays) : null) : null,
            accessDurationDays: accessDurationDays ? parseInt(accessDurationDays) : null,
            coverImageUrl: coverImageUrl.trim() || undefined,
            inheritOrganizationTheme,
            primaryColor: primaryColor || null,
            accentColor: accentColor || null,
            gradientFrom: useGradient ? (gradientStart || null) : null,
            gradientTo: useGradient ? (gradientEnd || null) : null,
            gradientDirection: gradientDirection || null,
            sendEnrollmentEmail,
            defaultMarkComplete,
            playerTheme,
            playerColor: playerColor || null,
            customLabels: buildCustomLabels(),
            enrollmentClosed,
          })}
        >
          {saving ? "Saving..." : "Save Settings"}
        </Button>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <Label className="text-sm">Title *</Label>
          <Input value={title} onChange={e => setTitle(e.target.value)} className="mt-1" />
        </div>
        <div>
          <Label className="text-sm">Subtitle</Label>
          <Input value={subtitle} onChange={e => setSubtitle(e.target.value)} className="mt-1" />
        </div>
        <div>
          <Label className="text-sm">Status</Label>
          <Select value={status} onValueChange={handleStatusChange}>
            <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="public">Public</SelectItem>
              <SelectItem value="hidden" disabled={!isPlanLoading && !canUseRestrictedVisibility && status !== "hidden"}>Hidden — Pro+</SelectItem>
              <SelectItem value="private" disabled={!isPlanLoading && !canUseRestrictedVisibility && status !== "private"}>Private (invite only) — Pro+</SelectItem>
              <SelectItem value="archived">Archived</SelectItem>
            </SelectContent>
          </Select>
          {!isPlanLoading && !canUseRestrictedVisibility && (
            <button
              type="button"
              onClick={() => setShowRestrictedVisibilityUpgrade(true)}
              className="mt-1 text-xs font-medium text-[var(--org-primary)] hover:underline"
            >
              Hidden and private visibility is available on Pro and Enterprise.
            </button>
          )}
        </div>
        <div>
          <Label className="text-sm">Content Type</Label>
          <Select value={courseType} onValueChange={v => setCourseType(v as "course" | "quiz" | "download" | "cohort")}>
            <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="course">Course — appears in Courses section</SelectItem>
              <SelectItem value="quiz">Quiz — appears in Quizzes section</SelectItem>
              <SelectItem value="download">Download — appears in Downloads section</SelectItem>
              <SelectItem value="cohort">Cohort — live/coaching program with sessions &amp; assignments</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-gray-400 mt-1">Changing this moves the content to a different section of the Education Library.</p>
        </div>
      {courseType === "cohort" && (
        <div>
          <Label className="text-sm">Enrollment Close Date</Label>
          <Input
            type="date"
            value={enrollmentCloseDate}
            onChange={e => setEnrollmentCloseDate(e.target.value)}
            className="mt-1"
          />
          <p className="text-xs text-gray-400 mt-1">Leave blank to keep enrollment open indefinitely. After this date, new students cannot enroll.</p>
        </div>
      )}
      <div className="flex items-center gap-3 p-3 rounded-lg border border-orange-200 bg-orange-50">
        <Switch
          id="enrollment-closed-switch"
          checked={enrollmentClosed}
          onCheckedChange={setEnrollmentClosed}
        />
        <div>
          <Label htmlFor="enrollment-closed-switch" className="text-sm font-medium text-orange-800 cursor-pointer">Enrollment Closed</Label>
          <p className="text-xs text-orange-600 mt-0.5">When enabled, new students cannot enroll in this course. Existing enrollments are not affected.</p>
        </div>
      </div>
      <div className="md:col-span-2 rounded-lg border border-[color:color-mix(in_srgb,var(--org-primary)_35%,transparent)] bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)] p-4 space-y-4">
        <div>
          <Label className="text-sm font-semibold text-[var(--org-primary)]">Enrollment Availability</Label>
          <p className="text-xs text-[var(--org-primary)] mt-1">This setting applies only to this organization’s course. Existing student access is never changed.</p>
        </div>
        <Select value={availabilityStatus} onValueChange={(value) => setAvailabilityStatus(value as typeof availabilityStatus)}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="open">Open — learners can enroll</SelectItem>
            <SelectItem value="waitlist">Waitlist — collect interest before enrollment opens</SelectItem>
            <SelectItem value="presale">Pre-sale — allow purchase before release</SelectItem>
            <SelectItem value="enrollment_closed">Enrollment Closed — prevent new enrollments</SelectItem>
          </SelectContent>
        </Select>
        <div className="rounded-md border border-gray-200 bg-white p-3 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <Label className="text-sm font-medium text-gray-700">Course waitlist configuration</Label>
              <p className="text-xs text-gray-400 mt-0.5">Use this independent setting to prepare the waitlist messaging before or while the course availability is set to Waitlist.</p>
            </div>
            <Switch checked={waitlistEnabled} onCheckedChange={setWaitlistEnabled} />
          </div>
          {waitlistEnabled && (
            <div className="space-y-3 border-t border-gray-100 pt-3">
              <div>
                <Label className="text-xs">Waitlist heading</Label>
                <Input className="mt-1" value={waitlistHeading} onChange={(event) => setWaitlistHeading(event.target.value)} placeholder="Join the waitlist" />
              </div>
              <div>
                <Label className="text-xs">Waitlist message</Label>
                <Textarea className="mt-1" value={waitlistBody} onChange={(event) => setWaitlistBody(event.target.value)} placeholder="Be the first to know when enrollment opens." />
              </div>
              <div>
                <Label className="text-xs">Success message</Label>
                <Input className="mt-1" value={waitlistSuccessMessage} onChange={(event) => setWaitlistSuccessMessage(event.target.value)} placeholder="You are on the waitlist." />
              </div>
            </div>
          )}
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="border-[var(--org-primary)] text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]"
              disabled={saveWaitlistSettings.isPending}
              onClick={() => saveWaitlistSettings.mutate({
                courseId: course.id,
                waitlistEnabled,
                waitlistHeading: waitlistHeading.trim() || null,
                waitlistBody: waitlistBody.trim() || null,
                waitlistSuccessMessage: waitlistSuccessMessage.trim() || null,
              })}
            >
              {saveWaitlistSettings.isPending ? "Saving waitlist…" : "Save Waitlist"}
            </Button>
          </div>
        </div>
        {availabilityStatus === "presale" && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div>
              <Label className="text-xs">Pre-sale confirmation heading</Label>
              <Input className="mt-1" value={presaleHeading} onChange={(event) => setPresaleHeading(event.target.value)} placeholder="Thank you for enrolling." />
            </div>
            <div>
              <Label className="text-xs">Optional post-enrollment CTA label</Label>
              <Input className="mt-1" value={presaleCtaLabel} onChange={(event) => setPresaleCtaLabel(event.target.value)} placeholder="Learn more" />
            </div>
            <div className="md:col-span-2">
              <Label className="text-xs">Pre-sale confirmation message</Label>
              <Textarea className="mt-1" value={presaleBody} onChange={(event) => setPresaleBody(event.target.value)} placeholder="You will be granted access once this course opens." />
            </div>
            <div className="md:col-span-2">
              <Label className="text-xs">Optional post-enrollment CTA URL</Label>
              <Input className="mt-1" type="url" value={presaleCtaUrl} onChange={(event) => setPresaleCtaUrl(event.target.value)} placeholder="https://" />
            </div>
          </div>
        )}
        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            className="border-[var(--org-primary)] text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]"
            disabled={saveAvailability.isPending}
            onClick={() => saveAvailability.mutate({
              productType: "course",
              productId: course.id,
              status: availabilityStatus,
              presaleHeading: presaleHeading.trim() || null,
              presaleBody: presaleBody.trim() || null,
              presaleCtaLabel: presaleCtaLabel.trim() || null,
              presaleCtaUrl: presaleCtaUrl.trim() || null,
            })}
          >
            {saveAvailability.isPending ? "Saving availability…" : "Save Availability"}
          </Button>
        </div>
      </div>
      </div>

      {/* Cover Image */}
      <div>
        <Label className="text-sm">Course Card Photo</Label>
        <div className="mt-2 flex items-start gap-4">
          {/* Preview */}
          <div className="w-32 h-20 rounded-lg border-2 border-dashed border-gray-200 bg-gray-50 overflow-hidden flex items-center justify-center flex-shrink-0">
            {coverImageUrl ? (
              <img src={coverImageUrl} alt="Cover" className="w-full h-full object-cover" />
            ) : (
              <span className="text-xs text-gray-400 text-center px-2">No image</span>
            )}
          </div>
          <div className="flex-1 space-y-2">
            {/* Upload button */}
            <label className="cursor-pointer">
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={handleCoverFileChange} disabled={uploadingCover} />
              <span className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs font-medium transition-colors ${
                uploadingCover
                  ? "border-gray-200 text-gray-400 bg-gray-50 cursor-not-allowed"
                  : "border-[var(--org-primary)] text-[var(--org-primary)] bg-white hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] cursor-pointer"
              }`}>
                <Upload className="w-3 h-3" />
                {uploadingCover ? "Uploading..." : "Upload Photo"}
              </span>
            </label>
            {/* URL fallback */}
            <Input value={coverImageUrl} onChange={e => setCoverImageUrl(e.target.value)} placeholder="Or paste image URL..." className="text-xs h-8" />
            <p className="text-xs text-gray-400">Recommended: 800×500 px, JPG or PNG, max 8 MB. Displayed as the card thumbnail in the Education Library.</p>
          </div>
        </div>
      </div>

      {/* Pricing */}
      <div className="border border-gray-200 rounded-lg p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-gray-700">Pricing</h3>
          {course.slug && (
            <button
              onClick={() => {
                const url = `${courseBaseUrl}/courses/${course.slug}?checkout=1`;
                navigator.clipboard.writeText(url).then(() => toast.success("Main checkout link copied!"));
              }}
              className="flex items-center gap-1 text-xs text-blue-500 hover:text-blue-700 px-2 py-1 rounded border border-blue-200 hover:bg-blue-50 transition-colors"
              title={`Copy main checkout link`}
            >
              <Link2 className="w-3 h-3" />
              Copy checkout link
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <Label className="text-sm">Pricing Type</Label>
            <Select value={pricingType} onValueChange={v => setPricingType(v as any)}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="free">Free</SelectItem>
                <SelectItem value="one_time">One-Time Purchase</SelectItem>
                <SelectItem value="subscription">Subscription</SelectItem>
                <SelectItem value="trial_then_subscription">Free Trial → Subscription</SelectItem>
                <SelectItem value="payment_plan">Payment Plan</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {pricingType !== "subscription" && pricingType !== "trial_then_subscription" && (
          <div>
            <Label className="text-sm">Content Access Duration</Label>
            <Select
              value={accessDurationDays === "" ? "lifetime" : accessDurationDays}
              onValueChange={v => setAccessDurationDays(v === "lifetime" ? "" : v)}
            >
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="lifetime">Full Lifetime Access</SelectItem>
                <SelectItem value="30">30 Days</SelectItem>
                <SelectItem value="60">60 Days</SelectItem>
                <SelectItem value="90">90 Days</SelectItem>
                <SelectItem value="180">180 Days (6 months)</SelectItem>
                <SelectItem value="365">365 Days (1 year)</SelectItem>
                <SelectItem value="custom">Custom…</SelectItem>
              </SelectContent>
            </Select>
            {accessDurationDays !== "" && !(["30","60","90","180","365"].includes(accessDurationDays)) && (
              <Input
                value={accessDurationDays}
                onChange={e => setAccessDurationDays(e.target.value)}
                placeholder="Days (e.g. 120)"
                className="mt-1 h-8 text-sm"
                type="number" min="1"
              />
            )}
          </div>
          )}
        </div>
        {pricingType === "one_time" && (
          <div className="w-40">
            <Label className="text-sm">Price (USD)</Label>
            <div className="relative mt-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
              <Input value={price} onChange={e => setPrice(e.target.value)} className="pl-7" type="number" min="0" step="0.01" />
            </div>
          </div>
        )}
        {pricingType === "subscription" && (
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-sm">Price per Period (USD)</Label>
              <div className="relative mt-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
                <Input value={price} onChange={e => setPrice(e.target.value)} className="pl-7" type="number" min="0" step="0.01" />
              </div>
            </div>
            <div>
              <Label className="text-sm">Billing Interval</Label>
              <Select value={subscriptionInterval} onValueChange={v => setSubscriptionInterval(v as any)}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="quarterly">Quarterly</SelectItem>
                  <SelectItem value="annual">Annual</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
        {pricingType === "trial_then_subscription" && (
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label className="text-sm">Price After Trial (USD / period)</Label>
              <div className="relative mt-1">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
                <Input value={price} onChange={e => setPrice(e.target.value)} className="pl-7" type="number" min="0" step="0.01" />
              </div>
            </div>
            <div>
              <Label className="text-sm">Billing Interval</Label>
              <Select value={subscriptionInterval} onValueChange={v => setSubscriptionInterval(v as any)}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="quarterly">Quarterly</SelectItem>
                  <SelectItem value="annual">Annual</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-sm">Free Trial Length (days)</Label>
              <Input value={trialDays} onChange={e => setTrialDays(e.target.value)} placeholder="e.g. 7" className="mt-1" type="number" min="1" />
              <p className="text-xs text-gray-400 mt-1">Student gets free access for this many days, then is charged.</p>
            </div>
          </div>
        )}
        {pricingType === "payment_plan" && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-sm">Down Payment (USD)</Label>
                <div className="relative mt-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
                  <Input value={downPayment} onChange={e => setDownPayment(e.target.value)} className="pl-7" type="number" min="0" step="0.01" />
                </div>
              </div>
              <div>
                <Label className="text-sm">Total Price (USD)</Label>
                <div className="relative mt-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
                  <Input value={price} onChange={e => setPrice(e.target.value)} className="pl-7" type="number" min="0" step="0.01" />
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <Label className="text-sm"># Installments</Label>
                <Input value={installmentCount} onChange={e => setInstallmentCount(e.target.value)} placeholder="3" className="mt-1" type="number" min="1" />
              </div>
              <div>
                <Label className="text-sm">Amount Each (USD)</Label>
                <div className="relative mt-1">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500 text-sm">$</span>
                  <Input value={installmentAmount} onChange={e => setInstallmentAmount(e.target.value)} className="pl-7" type="number" min="0" step="0.01" />
                </div>
              </div>
              <div>
                <Label className="text-sm">Every (days)</Label>
                <Input value={installmentIntervalDays} onChange={e => setInstallmentIntervalDays(e.target.value)} placeholder="30" className="mt-1" type="number" min="1" />
              </div>
            </div>
          </div>
        )}

        {/* Additional Pricing Options */}
        <CoursePricingOptionsEditor courseId={course.id} courseSlug={course.slug} courseBaseUrl={courseBaseUrl} />
      </div>

            <div className="flex items-center gap-2">
        <Switch checked={hasCertificate} onCheckedChange={setHasCertificate} id="cert-switch" />
        <Label htmlFor="cert-switch" className="text-sm">Certificate of completion</Label>
      </div>
      {hasCertificate && (
        <div className="ml-6 mt-2 space-y-2">
          <div>
            <Label className="text-xs text-muted-foreground">Certificate Template</Label>
            <CertTemplateSelector value={certificateTemplateId} onChange={setCertificateTemplateId} />
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">Certificate Course Title</Label>
            <Input
              className="mt-1 h-8 text-sm"
              placeholder={`Defaults to: ${course.title}`}
              value={certificateTitleOverride}
              onChange={e => setCertificateTitleOverride(e.target.value)}
            />
            <p className="text-xs text-muted-foreground mt-0.5">The course title printed on the certificate. Leave blank to use the main course title.</p>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground">CME/CE Credit Hours (optional)</Label>
            <Input
              className="mt-1 h-8 text-sm w-32"
              placeholder="e.g. 1.5"
              inputMode="decimal"
              pattern="[0-9]*(\.[0-9]+)?"
              value={creditHours}
              onChange={e => {
                const v = e.target.value;
                // Allow digits and a single decimal point only
                if (v === "" || /^\d*\.?\d*$/.test(v)) setCreditHours(v);
              }}
            />
            <p className="text-xs text-muted-foreground mt-0.5">Decimals allowed (e.g. 0.5, 1.25). Shown on the issued certificate. Leave blank to omit.</p>
          </div>
        </div>
      )}
      <div className="flex items-center gap-2">
        <Switch checked={isFeatured} onCheckedChange={setIsFeatured} id="featured-switch" />
        <Label htmlFor="featured-switch" className="text-sm">Featured on LMS Home Page</Label>
      </div>
      <div className="flex items-start gap-2">
        <Switch checked={showInLibrary} onCheckedChange={setShowInLibrary} id="show-in-library-switch" className="mt-0.5" />
        <div>
          <Label htmlFor="show-in-library-switch" className="text-sm">Show in Education Library</Label>
          <p className="text-xs text-gray-400 mt-0.5">When enabled, this item will appear in the public Education Library. Disable to hide it from the library while keeping it accessible by direct URL.</p>
        </div>
      </div>
      <div className="flex items-start gap-2">
        <Switch checked={isDrip} onCheckedChange={setIsDrip} id="drip-switch" className="mt-0.5" />
        <div>
          <Label htmlFor="drip-switch" className="text-sm">Enable drip content</Label>
          <p className="text-xs text-gray-400 mt-0.5">When enabled, sections and lessons can be scheduled to unlock a set number of days after enrollment. Configure per-section timing using the Drip button on each section.</p>
        </div>
      </div>
      <div className="flex items-start gap-2">
        <Switch checked={hideProgress} onCheckedChange={setHideProgress} id="hide-progress-switch" className="mt-0.5" />
        <div>
          <Label htmlFor="hide-progress-switch" className="text-sm">Hide course progress</Label>
          <p className="text-xs text-gray-400 mt-0.5">When enabled, the progress bar and completion percentage will not be shown to students in the course player or overview page.</p>
        </div>
      </div>
      <div className="flex items-start gap-2">
        <Switch checked={showProgressPercent} onCheckedChange={setShowProgressPercent} id="show-progress-percent-switch" className="mt-0.5" disabled={hideProgress} />
        <div>
          <Label htmlFor="show-progress-percent-switch" className="text-sm">Show completion percentage</Label>
          <p className="text-xs text-gray-400 mt-0.5">Display the learner’s numeric completion percentage beside the progress bar. The progress bar remains visible when this is disabled.</p>
        </div>
      </div>
      <div className="flex items-start gap-2">
        <Switch checked={showLessonIcons} onCheckedChange={setShowLessonIcons} id="show-lesson-icons-switch" className="mt-0.5" />
        <div>
          <Label htmlFor="show-lesson-icons-switch" className="text-sm">Show lesson status icons</Label>
          <p className="text-xs text-gray-400 mt-0.5">Show lesson numbers, completion checks, and lesson-type icons in the student course sidebar. Turn off for a text-forward navigation style.</p>
        </div>
      </div>
      <div className="flex items-start gap-2">
        <Switch checked={showInstructor} onCheckedChange={setShowInstructor} id="show-instructor-switch" className="mt-0.5" />
        <div>
          <Label htmlFor="show-instructor-switch" className="text-sm">Show instructor profile in lesson sidebar</Label>
          <p className="text-xs text-gray-400 mt-0.5">When enabled, the instructor bio and avatar will appear in the Lesson Info panel of the course player. Individual lessons can override this setting.</p>
        </div>
      </div>

      <div>
        <Label className="text-sm">Description (rich text)</Label>
        <div className="mt-1">
          <RichTextEditor value={description} onChange={setDescription} />
        </div>
      </div>

      {/* Color Scheme Section */}
      <div className="border border-gray-200 rounded-lg p-4 space-y-4 bg-gray-50">
        <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">🎨 Course Color Scheme</h3>
        <p className="text-xs text-gray-500">Choose whether learner-facing screens follow this organization’s theme or use this course’s saved color override.</p>
        <div className="flex items-start gap-3 rounded-lg border border-[color:color-mix(in_srgb,var(--org-primary)_28%,transparent)] bg-white p-3">
          <Switch checked={inheritOrganizationTheme} onCheckedChange={setInheritOrganizationTheme} id="inherit-organization-theme-switch" className="mt-0.5" />
          <div>
            <Label htmlFor="inherit-organization-theme-switch" className="text-sm">Use organization learner theme</Label>
            <p className="mt-0.5 text-xs text-gray-500">Recommended. Updates to your organization’s learner colors apply automatically. Turn this off to use the saved course colors below; they are preserved either way.</p>
          </div>
        </div>
        <div className={`grid grid-cols-2 gap-4 transition-opacity ${inheritOrganizationTheme ? "opacity-60" : ""}`}>
          <div>
            <Label className="text-sm">Primary Color</Label>
            <div className="mt-1 flex items-center gap-2">
              <input type="color" value={primaryColor} onChange={e => setPrimaryColor(e.target.value)} disabled={inheritOrganizationTheme} className="w-10 h-9 rounded border border-gray-300 cursor-pointer p-0.5 disabled:cursor-not-allowed" />
              <Input value={primaryColor} onChange={e => setPrimaryColor(e.target.value)} disabled={inheritOrganizationTheme} placeholder="#0d9488" className="flex-1 font-mono text-xs" maxLength={20} />
            </div>
          </div>
          <div>
            <Label className="text-sm">Accent Color</Label>
            <div className="mt-1 flex items-center gap-2">
              <input type="color" value={accentColor} onChange={e => setAccentColor(e.target.value)} disabled={inheritOrganizationTheme} className="w-10 h-9 rounded border border-gray-300 cursor-pointer p-0.5 disabled:cursor-not-allowed" />
              <Input value={accentColor} onChange={e => setAccentColor(e.target.value)} disabled={inheritOrganizationTheme} placeholder="#0f766e" className="flex-1 font-mono text-xs" maxLength={20} />
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Switch checked={useGradient} onCheckedChange={setUseGradient} disabled={inheritOrganizationTheme} id="use-gradient-switch" />
          <Label htmlFor="use-gradient-switch" className="text-sm">Use gradient header</Label>
        </div>
        {!inheritOrganizationTheme && useGradient && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-sm">Gradient Start</Label>
                <div className="mt-1 flex items-center gap-2">
                  <input type="color" value={gradientStart || "#0d9488"} onChange={e => setGradientStart(e.target.value)} className="w-10 h-9 rounded border border-gray-300 cursor-pointer p-0.5" />
                  <Input value={gradientStart} onChange={e => setGradientStart(e.target.value)} placeholder="#0d9488" className="flex-1 font-mono text-xs" maxLength={20} />
                </div>
              </div>
              <div>
                <Label className="text-sm">Gradient End</Label>
                <div className="mt-1 flex items-center gap-2">
                  <input type="color" value={gradientEnd || "#0f766e"} onChange={e => setGradientEnd(e.target.value)} className="w-10 h-9 rounded border border-gray-300 cursor-pointer p-0.5" />
                  <Input value={gradientEnd} onChange={e => setGradientEnd(e.target.value)} placeholder="#0f766e" className="flex-1 font-mono text-xs" maxLength={20} />
                </div>
              </div>
            </div>
            <div>
              <Label className="text-sm">Gradient Direction</Label>
              <select value={gradientDirection} onChange={e => setGradientDirection(e.target.value)} className="mt-1 w-full text-sm border border-gray-200 rounded-md p-2 focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]">
                <option value="to right">Left → Right</option>
                <option value="to left">Right → Left</option>
                <option value="to bottom">Top → Bottom</option>
                <option value="to top">Bottom → Top</option>
                <option value="to bottom right">Top-Left → Bottom-Right</option>
                <option value="to bottom left">Top-Right → Bottom-Left</option>
              </select>
            </div>
            <div className="rounded-lg overflow-hidden h-12 border border-gray-200" style={{ background: `linear-gradient(${gradientDirection}, ${gradientStart || primaryColor}, ${gradientEnd || accentColor})` }}>
              <div className="h-full flex items-center justify-center text-white text-xs font-medium opacity-80">Preview</div>
            </div>
          </div>
        )}
      </div>

      {/* URL & SEO Section */}
      <div className="border border-gray-200 rounded-lg p-4 space-y-4 bg-gray-50">
        <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2"><LinkIcon className="w-4 h-4 text-[var(--org-primary)]" /> URL &amp; SEO Settings</h3>
        <div>
          <Label className="text-sm">URL Slug</Label>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-xs text-gray-400 whitespace-nowrap">/learn/</span>
            <Input value={slug} onChange={e => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-"))} placeholder="course-url-slug" className="flex-1" />
          </div>
          <p className="text-xs text-gray-400 mt-1">Lowercase letters, numbers, and hyphens only. Changing this will break existing links.</p>
        </div>
        <div>
          <Label className="text-sm">Meta Title (SEO)</Label>
          <Input value={metaTitle} onChange={e => setMetaTitle(e.target.value)} placeholder="Leave blank to use course title" className="mt-1" maxLength={255} />
        </div>
        <div>
          <Label className="text-sm">Meta Description (SEO)</Label>
          <textarea value={metaDescription} onChange={e => setMetaDescription(e.target.value)} placeholder="Brief description for search engines (150–160 characters)" className="mt-1 w-full text-sm border border-gray-200 rounded-md p-2 resize-none h-20 focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]" maxLength={500} />
        </div>
        <div>
          <Label className="text-sm">Publish Domain Override</Label>
          <PublishDomainSelect value={publishDomain} onChange={setPublishDomain} />
          <p className="text-xs text-gray-400 mt-1">Override the default publish domain for this course only. Leave blank to use the global default set in LMS Settings.</p>
        </div>
        <Button size="sm" variant="outline" className="border-[var(--org-primary)] text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]"
          disabled={updateCourseSettings.isPending}
          onClick={() => updateCourseSettings.mutate({ courseId: course.id, slug: slug.trim() || course.slug, metaTitle: metaTitle.trim() || null, metaDescription: metaDescription.trim() || null, status, hasCertificate, certificateTemplateId, isFeatured, publishDomain: publishDomain || null })}
        >
          {updateCourseSettings.isPending ? "Saving..." : "Save URL & SEO"}
        </Button>
      </div>

      {/* Enrollment Email Toggle */}
      <div className="border border-gray-200 rounded-lg p-4 space-y-3 bg-gray-50">
        <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
          <span className="text-base">📧</span> Enrollment Notifications
        </h3>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-700">Send enrollment welcome email</p>
            <p className="text-xs text-gray-400 mt-0.5">Send a welcome email to students when they enroll in this course. Platform-level setting must also be enabled.</p>
          </div>
          <Switch checked={sendEnrollmentEmail} onCheckedChange={setSendEnrollmentEmail} />
        </div>
        <div className="border-t border-gray-200 pt-3 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-gray-700">After-purchase automation</p>
            <p className="text-xs text-gray-400 mt-0.5">Configure welcome and completion emails, thank-you content, upsells, and post-purchase redirects for this course.</p>
          </div>
          <Link href={`/lms/courses/${course.id}/after_purchase`} className="shrink-0">
            <Button type="button" size="sm" variant="outline" className="border-[var(--org-primary)] text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]">
              Configure
            </Button>
          </Link>
        </div>
        <div className="border-t border-gray-200 pt-3 space-y-3">
          <div>
            <p className="text-sm font-medium text-gray-700">Lifecycle automation</p>
            <p className="text-xs text-gray-400 mt-0.5">Enable the course-level welcome email, completion email, and post-purchase upsell. Use Configure for message content and offer details.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="flex items-center justify-between gap-2 rounded-md border border-gray-200 bg-white p-3">
              <Label className="text-xs font-medium text-gray-700">Welcome email</Label>
              <Switch checked={welcomeEmailEnabled} onCheckedChange={setWelcomeEmailEnabled} />
            </div>
            <div className="flex items-center justify-between gap-2 rounded-md border border-gray-200 bg-white p-3">
              <Label className="text-xs font-medium text-gray-700">Completion email</Label>
              <Switch checked={completionEmailEnabled} onCheckedChange={setCompletionEmailEnabled} />
            </div>
            <div className="flex items-center justify-between gap-2 rounded-md border border-gray-200 bg-white p-3">
              <Label className="text-xs font-medium text-gray-700">Upsell offer</Label>
              <Switch checked={upsellEnabled} onCheckedChange={setUpsellEnabled} />
            </div>
          </div>
          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="border-[var(--org-primary)] text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]"
              disabled={saveLifecycleAutomation.isPending}
              onClick={() => saveLifecycleAutomation.mutate({ courseId: course.id, welcomeEmailEnabled, completionEmailEnabled, upsellEnabled })}
            >
              {saveLifecycleAutomation.isPending ? "Saving…" : "Save Automation"}
            </Button>
          </div>
        </div>
      </div>
      {/* Player Experience */}
      <div className="border border-gray-200 rounded-lg p-4 space-y-4 bg-gray-50">
        <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
          <span className="text-base">🎨</span> Player Experience
        </h3>
        {/* Mark Lessons Complete */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-700">Show “Mark Complete” button</p>
            <p className="text-xs text-gray-400 mt-0.5">Show the Mark Complete button on all lessons by default. Can be overridden per lesson.</p>
          </div>
          <Switch checked={defaultMarkComplete} onCheckedChange={setDefaultMarkComplete} />
        </div>
        {/* Player Theme */}
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-700">Player Theme</p>
            <p className="text-xs text-gray-400 mt-0.5">Choose the color theme for the course player interface.</p>
          </div>
          <div className="flex gap-1 border rounded-lg p-1 bg-white">
            {(["light", "dark"] as const).map(t => (
              <button key={t} onClick={() => setPlayerTheme(t)} disabled={inheritOrganizationTheme}
                className={`px-3 py-1 text-xs rounded-md font-medium transition-colors capitalize ${
                  playerTheme === t ? "bg-[var(--org-primary)] text-white shadow" : "text-gray-500 hover:text-gray-700"
                } ${inheritOrganizationTheme ? "cursor-not-allowed opacity-50" : ""}`}
              >
                {t === "light" ? "☀️ Light" : "🌙 Dark"}
              </button>
            ))}
          </div>
        </div>
      </div>
      {/* Video Player Color */}
      <div className="border border-gray-200 rounded-lg p-4 space-y-3 bg-gray-50">
        <div>
          <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
            <span className="text-base">🎨</span> Video Player Color
          </h3>
          <p className="text-xs text-gray-400 mt-0.5">
            Colors the play button, progress bar and controls on uploaded videos in this course. Teal is the default.
            {inheritOrganizationTheme && " This course uses the school theme, so videos follow the school's brand color."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {VIDEO_PLAYER_COLOR_PRESETS.map(p => (
            <button
              key={p.value}
              type="button"
              title={p.label}
              aria-label={`${p.label} player color`}
              onClick={() => setPlayerColor(p.value)}
              disabled={inheritOrganizationTheme}
              className={`h-7 w-7 rounded-full border-2 shadow-sm transition-transform hover:scale-110 disabled:cursor-not-allowed disabled:opacity-50 ${playerColor.toLowerCase() === p.value ? "border-gray-800 ring-2 ring-offset-1 ring-gray-300" : "border-white"}`}
              style={{ backgroundColor: p.value }}
            />
          ))}
        </div>
        <div className="flex items-center gap-2">
          <input type="color" value={/^#[0-9a-f]{6}$/i.test(playerColor) ? playerColor : DEFAULT_PLAYER_COLOR} onChange={e => setPlayerColor(e.target.value)} disabled={inheritOrganizationTheme} className="w-10 h-9 rounded border border-gray-300 cursor-pointer p-0.5 disabled:cursor-not-allowed" />
          <Input value={playerColor} onChange={e => setPlayerColor(e.target.value)} disabled={inheritOrganizationTheme} placeholder={DEFAULT_PLAYER_COLOR} className="flex-1 font-mono text-xs" maxLength={20} />
          <button onClick={() => setPlayerColor(primaryColor)} disabled={inheritOrganizationTheme} className="text-xs text-[var(--org-primary)] hover:underline whitespace-nowrap px-2 disabled:cursor-not-allowed disabled:opacity-50">Use primary</button>
          <button onClick={() => setPlayerColor(DEFAULT_PLAYER_COLOR)} disabled={inheritOrganizationTheme} className="text-xs text-gray-500 hover:underline whitespace-nowrap px-1 disabled:cursor-not-allowed disabled:opacity-50">Reset to teal</button>
        </div>
        <VideoPlayerPreview playerColor={inheritOrganizationTheme ? "var(--org-primary, #00b4b4)" : playerColor} className="max-w-xs shadow" />
      </div>
      {/* Custom Labels */}
      <div className="border border-gray-200 rounded-lg p-4 space-y-4 bg-gray-50">
        <div>
          <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
            <span className="text-base">🏷️</span> Custom Text Labels
          </h3>
          <p className="text-xs text-gray-400 mt-1">Override default terminology shown to students in the course player and curriculum. Leave blank to use the default.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label className="text-xs text-gray-600">"Lesson" label</Label>
            <Input value={labelLesson} onChange={e => setLabelLesson(e.target.value)} placeholder="Lesson" className="mt-1 text-sm h-8" />
          </div>
          <div>
            <Label className="text-xs text-gray-600">"Module" / Section label</Label>
            <Input value={labelSection} onChange={e => setLabelSection(e.target.value)} placeholder="Module" className="mt-1 text-sm h-8" />
          </div>
          <div>
            <Label className="text-xs text-gray-600">"Course Modules" sidebar header</Label>
            <Input value={labelCourseModules} onChange={e => setLabelCourseModules(e.target.value)} placeholder="Course Modules" className="mt-1 text-sm h-8" />
          </div>
          <div>
            <Label className="text-xs text-gray-600">"Mark Complete" button</Label>
            <Input value={labelMarkComplete} onChange={e => setLabelMarkComplete(e.target.value)} placeholder="Mark Complete" className="mt-1 text-sm h-8" />
          </div>
          <div>
            <Label className="text-xs text-gray-600">"Completed" badge</Label>
            <Input value={labelCompleted} onChange={e => setLabelCompleted(e.target.value)} placeholder="Completed" className="mt-1 text-sm h-8" />
          </div>
          <div>
            <Label className="text-xs text-gray-600">"Next Lesson" button</Label>
            <Input value={labelNextLesson} onChange={e => setLabelNextLesson(e.target.value)} placeholder="Next Lesson" className="mt-1 text-sm h-8" />
          </div>
          <div>
            <Label className="text-xs text-gray-600">"Prev" button</Label>
            <Input value={labelPrevLesson} onChange={e => setLabelPrevLesson(e.target.value)} placeholder="Prev" className="mt-1 text-sm h-8" />
          </div>
          <div>
            <Label className="text-xs text-gray-600">"Submit Quiz" button</Label>
            <Input value={labelSubmitQuiz} onChange={e => setLabelSubmitQuiz(e.target.value)} placeholder="Submit Quiz" className="mt-1 text-sm h-8" />
          </div>
        </div>
      </div>
      {/* Purchase Terms Override */}
      <div className="border border-gray-200 rounded-lg p-4 space-y-4 bg-gray-50">
        <div>
          <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
            <span className="text-base">📋</span> Purchase Terms Override
          </h3>
          <p className="text-xs text-gray-500 mt-1">Override the checkout terms checkbox text for this course only. Leave all fields blank to use the platform-level default.</p>
        </div>
        <div>
          <Label className="text-xs text-gray-600">Agreement sentence</Label>
          <Textarea
            value={purchaseTermsAgreement}
            onChange={e => setPurchaseTermsAgreement(e.target.value)}
            placeholder="e.g. I have reviewed and agree to the"
            className="mt-1 text-sm"
            rows={3}
            maxLength={2048}
          />
          <p className="text-xs text-gray-400 mt-1">Text shown before the links in the checkout agreement checkbox. Supports basic HTML (e.g. &lt;strong&gt;, &lt;em&gt;, &lt;a&gt;).</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <Label className="text-xs text-gray-600">Link 1 label</Label>
            <Input value={purchaseTermsLink1Label} onChange={e => setPurchaseTermsLink1Label(e.target.value)} placeholder="e.g. Terms of Service" className="mt-1 text-sm h-8" />
          </div>
          <div>
            <Label className="text-xs text-gray-600">Link 1 URL</Label>
            <Input value={purchaseTermsLink1Url} onChange={e => setPurchaseTermsLink1Url(e.target.value)} placeholder="https://example.com/terms" className="mt-1 text-sm h-8" />
          </div>
          <div>
            <Label className="text-xs text-gray-600">Link 2 label</Label>
            <Input value={purchaseTermsLink2Label} onChange={e => setPurchaseTermsLink2Label(e.target.value)} placeholder="e.g. Privacy Policy" className="mt-1 text-sm h-8" />
          </div>
          <div>
            <Label className="text-xs text-gray-600">Link 2 URL</Label>
            <Input value={purchaseTermsLink2Url} onChange={e => setPurchaseTermsLink2Url(e.target.value)} placeholder="https://example.com/privacy" className="mt-1 text-sm h-8" />
          </div>
        </div>
      </div>
      <Button
        className="bg-[var(--org-primary)] hover:opacity-90 text-white"
        disabled={saving}
        onClick={() => onSave({
          title: title.trim(), subtitle: subtitle.trim() || undefined,
          description: description || undefined, status,
          pricingType,
          isFree: pricingType === "free",
          hasCertificate,
          certificateTemplateId,
          creditHours: creditHours.trim() || null,
          certificateTitleOverride: certificateTitleOverride.trim() || null,
          isFeatured,
          isDrip,
          hideProgress,
          showProgressPercent,
          showLessonIcons,
          showInstructor,
          showInLibrary,
          price: pricingType === "free" ? 0 : parseFloat(price || "0"),
          subscriptionInterval: pricingType === "subscription" ? subscriptionInterval : null,
          downPayment: pricingType === "payment_plan" ? parseFloat(downPayment || "0") : null,
          installmentCount: pricingType === "payment_plan" ? parseInt(installmentCount || "0") : null,
          installmentAmount: pricingType === "payment_plan" ? parseFloat(installmentAmount || "0") : null,
          installmentIntervalDays: pricingType === "payment_plan" ? parseInt(installmentIntervalDays || "30") : null,
          trialDays: pricingType === "trial_then_subscription" ? (trialDays ? parseInt(trialDays) : null) : null,
          accessDurationDays: accessDurationDays ? parseInt(accessDurationDays) : null,
          coverImageUrl: coverImageUrl.trim() || undefined,
          inheritOrganizationTheme,
          primaryColor: primaryColor || null,
          accentColor: accentColor || null,
                    gradientFrom: useGradient ? (gradientStart || null) : null,
          gradientTo: useGradient ? (gradientEnd || null) : null,
          gradientDirection: gradientDirection || null,
          sendEnrollmentEmail,
          playerTheme,
          playerColor: playerColor || null,
          customLabels: buildCustomLabels(),
          purchaseTermsAgreement: purchaseTermsAgreement.trim() || null,
          purchaseTermsLink1Label: purchaseTermsLink1Label.trim() || null,
          purchaseTermsLink1Url: purchaseTermsLink1Url.trim() || null,
          purchaseTermsLink2Label: purchaseTermsLink2Label.trim() || null,
          purchaseTermsLink2Url: purchaseTermsLink2Url.trim() || null,
        })}
      >
        {saving ? "Saving..." : "Save Settings"}
      </Button>
      <UpgradePromptDialog
        open={showRestrictedVisibilityUpgrade}
        onClose={() => setShowRestrictedVisibilityUpgrade(false)}
        requiredPlan="pro"
        featureName="Hidden & Private Course Visibility"
        featureDescription="Keep a course available only through its direct link or limit access to invited learners. Existing restricted courses are never changed by this upgrade prompt."
      />
    </div>
  );
}

// ─── Affiliate Course Panel ─────────────────────────────────────────────────
function AffiliateCoursePanel({ courseId }: { courseId: number }) {
  const { data, isLoading, refetch } = trpc.lmsAdmin.getAffiliateCourseSettings.useQuery({ courseId });
  const save = trpc.lmsAdmin.setAffiliateCourseSettings.useMutation({
    onSuccess: () => { toast.success("Affiliate settings saved"); refetch(); },
    onError: e => toast.error(e.message),
  });
  const [enabled, setEnabled] = useState<boolean>(false);
  const [pctOverride, setPctOverride] = useState<string>("");
  // Sync state when data loads
  useEffect(() => {
    if (data) {
      setEnabled(data.affiliateEnabled);
      setPctOverride(data.commissionPctOverride != null ? String(data.commissionPctOverride) : "");
    }
  }, [data]);
  if (isLoading) return <Skeleton className="h-20 w-full" />;
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-gray-800">Affiliate Tracking</p>
          <p className="text-xs text-gray-500 mt-0.5">Allow affiliates to earn commission on sales of this course</p>
        </div>
        <Switch checked={enabled} onCheckedChange={v => {
          setEnabled(v);
          save.mutate({ courseId, affiliateEnabled: v, commissionPctOverride: pctOverride ? parseInt(pctOverride) : null });
        }} />
      </div>
      {enabled && (
        <div className="flex items-center gap-3 pt-1 border-t border-gray-100">
          <div className="flex-1">
            <Label className="text-xs text-gray-600">Commission % Override</Label>
            <p className="text-xs text-gray-400 mt-0.5">Leave blank to use each affiliate's default rate</p>
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="number" min="0" max="100"
              value={pctOverride}
              onChange={e => setPctOverride(e.target.value)}
              placeholder="Default"
              className="w-24 h-8 text-sm"
            />
            <span className="text-sm text-gray-500">%</span>
            <Button size="sm" variant="outline" className="h-8 text-xs"
              disabled={save.isPending}
              onClick={() => save.mutate({ courseId, affiliateEnabled: enabled, commissionPctOverride: pctOverride ? parseInt(pctOverride) : null })}>
              Save
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Free Preview Link Panel ──────────────────────────────────────────────────
function FreePreviewLinkPanel({ courseId }: { courseId: number }) {
  const { data, isLoading } = trpc.lmsAdmin.getCourseFreePreviewLessons.useQuery({ courseId });
  const [copied, setCopied] = useState(false);
  if (isLoading) return null;
  if (!data || data.lessons.length === 0) return null;
  const previewUrl = `${getOrgBaseUrl(data.orgSlug, data.orgCustomDomain, data.orgDomainVerificationStatus)}/courses/${data.courseSlug}?free_preview=1`;
  const handleCopy = () => {
    navigator.clipboard.writeText(previewUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };
  return (
    <div className="rounded-xl border border-green-200 bg-green-50 p-4 space-y-3">
      <div className="flex items-center gap-2">
        <PlayCircle className="w-4 h-4 text-green-700" />
        <h3 className="text-sm font-semibold text-green-800">Free Preview Registration Link</h3>
        <span className="ml-auto text-xs text-green-600 font-medium">{data.lessons.length} preview lesson{data.lessons.length !== 1 ? 's' : ''}</span>
      </div>
      <p className="text-xs text-green-700">Share this link so students can register and access the free preview lessons without purchasing the full course.</p>
      <div className="space-y-1">
        {data.lessons.map((l: any) => (
          <div key={l.id} className="flex items-center gap-2 text-xs text-green-800">
            <Eye className="w-3 h-3 text-green-500 shrink-0" />
            <span className="truncate">{l.title}</span>
            {l.previewMode === 'preview_hide_after_purchase' && <span className="shrink-0 text-green-500 italic">(hides after purchase)</span>}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <input readOnly value={previewUrl} className="flex-1 text-xs bg-white border border-green-300 rounded-md px-3 py-1.5 text-green-900 font-mono truncate focus:outline-none" onClick={e => (e.target as HTMLInputElement).select()} />
        <Button size="sm" variant="outline" className="border-green-400 text-green-700 hover:bg-green-100 shrink-0 h-8" onClick={handleCopy}>
          {copied ? <><CheckCircle className="w-3 h-3 mr-1" /> Copied!</> : <><Copy className="w-3 h-3 mr-1" /> Copy</>}
        </Button>
      </div>
    </div>
  );
}

// ─── Landing Page Editor ──────────────────────────────────────────────────────

function LandingPageEditor({ courseId, courseType }: { courseId: number; courseType?: string }) {
  const [, setLocation] = useLocation();
  const navigate = setLocation;
  const openLearnLink = useOpenLearnLink();
  const { data: course } = trpc.lmsAdmin.getCourse.useQuery({ courseId });
  const aiGenerateLandingPage = trpc.lmsAdmin.aiGenerateLandingPage.useMutation({
    onSuccess: (result) => {
      try {
        const blocks = requireLandingDraftBlocks(result.blocks);
        sessionStorage.setItem(`landing-page-ai-draft:${courseId}`, JSON.stringify(blocks));
      } catch (error) {
        toast.error(landingAiErrorMessage(error));
        return;
      }
      toast.success("Landing page draft generated. Review it before saving.");
      setTimeout(() => navigate(`/lms/courses/${courseId}/landing-builder?t=${Date.now()}`), 600);
    },
    onError: e => toast.error(`AI error: ${landingAiErrorMessage(e)}`),
  });

  const typeLabel = courseType === "download" ? "download" : courseType === "quiz" ? "quiz" : "course";

  return (
    <div className="space-y-4">
      {/* Status banner */}
      <div className="bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] border border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] rounded-xl p-4 flex items-start gap-3">
        <LayoutTemplate className="w-5 h-5 text-[var(--org-primary)] flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-medium text-[var(--org-primary)]">Landing Page Builder</p>
          <p className="text-xs text-[var(--org-primary)] mt-0.5">
            Use the full builder to design your {typeLabel} landing page with blocks, images, pricing sections, and more.
          </p>
        </div>
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <button
          onClick={() => navigate(`/lms/courses/${courseId}/landing-builder`)}
          className="flex items-center gap-3 p-4 bg-white border border-gray-200 rounded-xl hover:border-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] transition-colors text-left"
        >
          <div className="w-9 h-9 bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] rounded-lg flex items-center justify-center flex-shrink-0">
            <LayoutTemplate className="w-5 h-5 text-[var(--org-primary)]" />
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-800">Open Full Builder</p>
            <p className="text-xs text-gray-500">Edit blocks, layout, pricing, CTAs</p>
          </div>
        </button>
        <button
          onClick={() => openLearnLink(`/courses/${course?.slug}?preview=admin`)}
          className="flex items-center gap-3 p-4 bg-white border border-gray-200 rounded-xl hover:border-blue-400 hover:bg-blue-50 transition-colors text-left"
        >
          <div className="w-9 h-9 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
            <Eye className="w-5 h-5 text-blue-600" />
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-800">Preview Landing Page</p>
            <p className="text-xs text-gray-500">See how it looks to visitors</p>
          </div>
        </button>
      </div>

      {/* AI Generate */}
      <div className="bg-white border border-[var(--org-primary)] rounded-xl p-5">
        <div className="flex items-start gap-3 mb-4">
          <div className="w-9 h-9 bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] rounded-lg flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-5 h-5 text-[var(--org-primary)]" />
          </div>
          <div>
            <p className="text-sm font-semibold text-gray-800">AI Generate Landing Page</p>
            <p className="text-xs text-gray-500 mt-0.5">
              The AI will create a block-based landing-page draft from your {typeLabel} details. Review it in the builder, then select Save Page to apply it.
            </p>
          </div>
        </div>
        <Button
          className="bg-[var(--org-primary)] hover:opacity-90 text-white gap-2 w-full"
          disabled={aiGenerateLandingPage.isPending}
          onClick={() => aiGenerateLandingPage.mutate({ courseId })}
        >
          {aiGenerateLandingPage.isPending
            ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating landing page...</>
            : <><Sparkles className="w-4 h-4" /> Generate Landing Page with AI</>}
        </Button>
        {aiGenerateLandingPage.isPending && (
          <p className="text-xs text-[var(--org-primary)] text-center mt-2">This may take 15–30 seconds while the AI builds your page...</p>
        )}
      </div>
    </div>
  );
}

// ─── Course Overview Editor ─────────────────────────────────────────────────

function CourseOverviewEditor({
  courseId,
  courseSlug,
  courseTitle,
  courseThumbnail,
  sections,
  topLevelLessons,
  initialBlocks,
  initialTopBlocks,
  initialBottomBlocks,
  hideProgress,
  onSaved,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
}: {
  courseId: number;
  courseSlug: string;
  courseTitle: string;
  courseThumbnail: string | null;
  sections: any[];
  topLevelLessons: any[];
  initialBlocks: Block[];
  initialTopBlocks: Block[];
  initialBottomBlocks: Block[];
  hideProgress: boolean;
  onSaved: () => void;
}) {
  // Three block zones: main (between progress bar and curriculum), top (above progress bar), bottom (below curriculum)
  const [activeZone, setActiveZone] = useState<"main" | "top" | "bottom">("main");
  const [blocks, setBlocks] = useState<Block[]>(initialBlocks);
  const [topBlocks, setTopBlocks] = useState<Block[]>(initialTopBlocks);
  const [bottomBlocks, setBottomBlocks] = useState<Block[]>(initialBottomBlocks);
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState(CATALOG_CATEGORIES[0]);
  const [pickerTab, setPickerTab] = useState<"catalog" | "templates">("catalog");
  const [tplSearch, setTplSearch] = useState("");
  const { data: blockTemplates, isLoading: tplLoading } = trpc.blockTemplates.list.useQuery(
    { search: tplSearch || undefined },
    { enabled: addMenuOpen && pickerTab === "templates" }
  );
  const [previewMode, setPreviewMode] = useState(false);
  const [saving, setSaving] = useState(false);

  // Helpers to get/set the active zone's blocks
  const activeBlocks = activeZone === "main" ? blocks : activeZone === "top" ? topBlocks : bottomBlocks;
  const setActiveBlocks = (fn: (prev: Block[]) => Block[]) => {
    if (activeZone === "main") setBlocks(fn);
    else if (activeZone === "top") setTopBlocks(fn);
    else setBottomBlocks(fn);
  };

  const updateCourse = trpc.lmsAdmin.updateCourse.useMutation();

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateCourse.mutateAsync({
        id: courseId,
        courseOverviewBlocks: JSON.stringify(blocks),
        courseOverviewTopBlocks: JSON.stringify(topBlocks),
        courseOverviewBottomBlocks: JSON.stringify(bottomBlocks),
      });
      toast.success("Course Overview saved!");
      onSaved();
    } catch (e: any) {
      toast.error(`Save failed: ${e.message}`);
    } finally {
      setSaving(false);
    }
  };

  const addBlock = (type: BlockType, initialData?: Record<string, any>) => {
    const catalog = BLOCK_CATALOG.find(c => c.type === type);
    if (!catalog) return;
    const newBlock: Block = { id: uid(), type, data: { ...catalog.defaultData, ...(initialData ?? {}) } };
    setActiveBlocks(bs => [...bs, newBlock]);
    setSelectedBlockId(newBlock.id);
    setAddMenuOpen(false);
  };

  const updateBlock = (id: string, data: Record<string, any>) => {
    setActiveBlocks(bs => bs.map(b => b.id === id ? { ...b, data: { ...b.data, ...data } } : b));
  };

  const deleteBlock = (id: string) => {
    setActiveBlocks(bs => bs.filter(b => b.id !== id));
    if (selectedBlockId === id) setSelectedBlockId(null);
  };

  const duplicateBlock = (id: string) => {
    const idx = activeBlocks.findIndex(b => b.id === id);
    if (idx < 0) return;
    const copy: Block = { ...activeBlocks[idx], id: uid() };
    setActiveBlocks(bs => [...bs.slice(0, idx + 1), copy, ...bs.slice(idx + 1)]);
    setSelectedBlockId(copy.id);
  };

  const moveBlock = (id: string, dir: -1 | 1) => {
    setActiveBlocks(bs => {
      const idx = bs.findIndex(b => b.id === id);
      const newIdx = idx + dir;
      if (newIdx < 0 || newIdx >= bs.length) return bs;
      return arrayMove(bs, idx, newIdx);
    });
  };

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setActiveBlocks(bs => {
        const oldIdx = bs.findIndex(b => b.id === active.id);
        const newIdx = bs.findIndex(b => b.id === over.id);
        return arrayMove(bs, oldIdx, newIdx);
      });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeZone]);

  const selectedBlock = activeBlocks.find(b => b.id === selectedBlockId) ?? null;

  const ZONE_LABELS: Record<"main" | "top" | "bottom", { label: string; desc: string; color: string }> = {
    top: { label: "Top Zone", desc: "Above progress bar", color: "var(--org-primary)" },
    main: { label: "Main Zone", desc: "Between progress bar and curriculum", color: "var(--org-primary)" },
    bottom: { label: "Bottom Zone", desc: "Below curriculum outline", color: "var(--org-primary)" },
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-wrap gap-2 items-center justify-between px-5 py-3 bg-gray-50 border-b border-gray-200">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[var(--org-primary)] font-bold text-sm">Course Overview Page Builder</span>
          <span className="text-gray-400 text-xs">Shown to enrolled students at /learn/{courseSlug}/overview</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SsoLearnLinkButton slug={`${courseSlug}/overview`} />
          <Button
            size="sm"
            variant="outline"
            onClick={() => setPreviewMode(p => !p)}
            className={cn("text-xs h-7", previewMode ? "border-[var(--org-primary)] text-[var(--org-primary)] bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]" : "text-gray-500 hover:text-[var(--org-primary)]")}
          >
            {previewMode ? <EyeOff className="w-3 h-3 mr-1" /> : <Eye className="w-3 h-3 mr-1" />}
            {previewMode ? "Edit" : "Preview"}
          </Button>
          {!previewMode && (
            <Button size="sm" className=" hover: text-xs h-7" onClick={() => setAddMenuOpen(true)}>
              <Plus className="w-3 h-3 mr-1" /> Add Block
            </Button>
          )}
          <Button size="sm" className=" hover: text-xs h-7 font-semibold" onClick={handleSave} disabled={saving}>
            <Save className="w-3 h-3 mr-1" />{saving ? "Saving..." : "Save"}
          </Button>
        </div>
      </div>

      {/* Zone Selector Tabs */}
      <div className="flex border-b border-gray-200 bg-gray-50">
        {(["top", "main", "bottom"] as const).map(zone => {
          const z = ZONE_LABELS[zone];
          const count = zone === "top" ? topBlocks.length : zone === "main" ? blocks.length : bottomBlocks.length;
          return (
            <button
              key={zone}
              onClick={() => { setActiveZone(zone); setSelectedBlockId(null); }}
              className={cn(
                "flex-1 px-4 py-2.5 text-xs font-semibold transition-colors border-b-2",
                activeZone === zone
                  ? "border-current text-white"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:bg-gray-100"
              )}
              style={activeZone === zone ? { background: z.color, borderColor: z.color } : {}}
            >
              {z.label}
              <span className={cn("ml-1.5 px-1.5 py-0.5 rounded-full text-[10px]", activeZone === zone ? "bg-white/20" : "bg-gray-200 text-gray-600")}>
                {count}
              </span>
              <span className={cn("block text-[10px] font-normal mt-0.5", activeZone === zone ? "text-white/80" : "text-gray-400")}>{z.desc}</span>
            </button>
          );
        })}
      </div>

      <div className="relative flex min-h-0 overflow-hidden" style={{ minHeight: 600 }}>
        {/* Canvas — full WYSIWYG page preview */}
        <div className="flex-1 overflow-y-auto bg-gray-100">
          {/* ── Read-only page chrome: Header ── */}
          <div className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between gap-4 opacity-70 pointer-events-none select-none">
            <div className="flex items-center gap-3 min-w-0">
              <div className="min-w-0">
                <p className="text-xs text-gray-500 uppercase tracking-wide">Course Overview</p>
                <h1 className="font-bold text-gray-900 text-base leading-tight truncate">{courseTitle}</h1>
              </div>
            </div>
            <div className="shrink-0">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[var(--org-primary)] text-white text-xs font-medium">
                Start <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>

          <div className="max-w-4xl mx-auto px-6 py-6 space-y-5">
            {/* ── Top Zone (above progress bar) ── */}
            <div className={cn("rounded-xl border-2 overflow-hidden bg-white", activeZone === "top" ? "border-[var(--org-primary)]" : "border-dashed border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)]")}>
              <div className="px-4 py-2 flex items-center justify-between" style={{ background: activeZone === "top" ? "var(--org-primary)" : "color-mix(in_srgb, var(--org-primary) 10%, transparent)" }}>
                <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: activeZone === "top" ? "#fff" : "var(--org-primary)" }}>🔝 Top Zone — Above Progress Bar</span>
                {activeZone !== "top" && <button onClick={() => { setActiveZone("top"); setSelectedBlockId(null); }} className="text-[10px] text-[var(--org-primary)] hover:opacity-80 font-medium">Edit this zone</button>}
              </div>
              {topBlocks.length === 0 && activeZone !== "top" ? (
                <div className="text-center text-gray-400 py-4 text-xs italic">No blocks in Top Zone</div>
              ) : activeZone === "top" ? (
                previewMode ? (
                  <div>
                    {topBlocks.map(block => <div key={block.id}><BlockPreview block={block} /></div>)}
                    {topBlocks.length === 0 && <div className="text-center text-gray-400 py-8 text-sm">No content blocks yet.</div>}
                  </div>
                ) : (
                  <div className="p-3">
                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                      <SortableContext items={topBlocks.map(b => b.id)} strategy={verticalListSortingStrategy}>
                        {topBlocks.map((block, idx) => (
                          <SortableBlock key={block.id} block={block} isSelected={block.id === selectedBlockId}
                            onSelect={() => setSelectedBlockId(block.id === selectedBlockId ? null : block.id)}
                            onDelete={() => deleteBlock(block.id)} onDuplicate={() => duplicateBlock(block.id)}
                            onMoveUp={idx > 0 ? () => moveBlock(block.id, -1) : undefined}
                            onMoveDown={idx < topBlocks.length - 1 ? () => moveBlock(block.id, 1) : undefined}
                          />
                        ))}
                      </SortableContext>
                    </DndContext>
                    <button onClick={() => setAddMenuOpen(true)} className="w-full border-2 border-dashed border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] hover:border-[var(--org-primary)] rounded-xl py-3 text-[var(--org-primary)] hover:opacity-80 text-sm flex items-center justify-center gap-2 transition-colors mt-2">
                      <Plus className="w-4 h-4" /> Add Block to Top Zone
                    </button>
                  </div>
                )
              ) : (
                <div>
                  {topBlocks.map(block => <div key={block.id}><BlockPreview block={block} /></div>)}
                </div>
              )}
            </div>

            {/* ── Read-only: Progress bar — only shown when hideProgress is false AND at least one lesson has requireManualComplete ── */}
            {(() => {
              const allLessonsFlat = [...(topLevelLessons ?? []), ...(sections ?? []).flatMap((s: any) => s.lessons ?? [])];
              const hasAnyManualComplete = allLessonsFlat.some((l: any) => l.requireManualComplete === 1 || l.requireManualComplete === true);
              if (hideProgress || !hasAnyManualComplete) return null;
              return (
            <div className="bg-white rounded-xl border border-gray-200 p-5 opacity-60 pointer-events-none select-none">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-700">Your Progress</span>
                <span className="text-sm font-bold text-[var(--org-primary)]">0%</span>
              </div>
              <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-[var(--org-primary)] rounded-full" style={{ width: "0%" }} />
              </div>
              <p className="text-xs text-gray-500 mt-2">0 of {[...(topLevelLessons ?? []), ...(sections ?? []).flatMap((s: any) => s.lessons ?? [])].length} lessons completed</p>
            </div>
              );
            })()}

            {/* ── Main Zone (between progress bar and curriculum) ── */}
            <div className={cn("rounded-xl border-2 overflow-hidden bg-white", activeZone === "main" ? "border-[var(--org-primary)]" : "border-dashed border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)]")}>
              <div className="px-4 py-2 bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] border-b border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] flex items-center justify-between" style={{ background: activeZone === "main" ? "var(--org-primary)" : undefined }}>
                <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: activeZone === "main" ? "#fff" : "var(--org-primary)" }}>✏️ Main Zone — Between Progress Bar and Curriculum</span>
                {activeZone !== "main" && <button onClick={() => { setActiveZone("main"); setSelectedBlockId(null); }} className="text-[10px] text-[var(--org-primary)] hover:opacity-80 font-medium">Edit this zone</button>}
              </div>
              {blocks.length === 0 && activeZone !== "main" ? (
                <div className="text-center text-gray-400 py-4 text-xs italic">No blocks in Main Zone</div>
              ) : activeZone === "main" ? (
                previewMode ? (
                  <div>
                    {blocks.map(block => <div key={block.id}><BlockPreview block={block} /></div>)}
                    {blocks.length === 0 && <div className="text-center text-gray-400 py-8 text-sm">No content blocks yet.</div>}
                  </div>
                ) : (
                  <div className="p-3">
                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                      <SortableContext items={blocks.map(b => b.id)} strategy={verticalListSortingStrategy}>
                        {blocks.map((block, idx) => (
                          <SortableBlock key={block.id} block={block} isSelected={block.id === selectedBlockId}
                            onSelect={() => setSelectedBlockId(block.id === selectedBlockId ? null : block.id)}
                            onDelete={() => deleteBlock(block.id)} onDuplicate={() => duplicateBlock(block.id)}
                            onMoveUp={idx > 0 ? () => moveBlock(block.id, -1) : undefined}
                            onMoveDown={idx < blocks.length - 1 ? () => moveBlock(block.id, 1) : undefined}
                          />
                        ))}
                      </SortableContext>
                    </DndContext>
                    <button onClick={() => setAddMenuOpen(true)} className="w-full border-2 border-dashed border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] hover:border-[var(--org-primary)] rounded-xl py-3 text-[var(--org-primary)] hover:opacity-80 text-sm flex items-center justify-center gap-2 transition-colors mt-2">
                      <Plus className="w-4 h-4" /> Add Block to Main Zone
                    </button>
                  </div>
                )
              ) : (
                <div>
                  {blocks.map(block => <div key={block.id}><BlockPreview block={block} /></div>)}
                </div>
              )}
            </div>

            {/* ── Read-only: Curriculum outline ── */}
            <div className="opacity-60 pointer-events-none select-none">
              <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                <ListChecks className="w-5 h-5 text-[var(--org-primary)]" /> Course Curriculum
              </h2>
              {(topLevelLessons ?? []).length > 0 && (
                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden mb-3 shadow-sm">
                  {(topLevelLessons ?? []).map((lesson: any) => (
                    <div key={lesson.id} className="flex items-center gap-3 px-4 py-3 border-b border-gray-100 last:border-b-0">
                      <PlayCircle className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      <span className="text-sm text-gray-700">{lesson.title}</span>
                      {lesson.durationMinutes && <span className="text-[10px] text-gray-400 ml-auto">{lesson.durationMinutes}m</span>}
                    </div>
                  ))}
                </div>
              )}
              {(sections ?? []).map((section: any) => (
                <div key={section.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden mb-3 shadow-sm">
                  <div className="flex items-center gap-3 px-5 py-4 bg-gray-50 border-b border-gray-200">
                    <BookOpen className="w-4 h-4 text-[var(--org-primary)] shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900 text-sm">{section.title}</p>
                      <p className="text-[10px] text-gray-500">{(section.lessons ?? []).length} lessons</p>
                    </div>
                    <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" />
                  </div>
                  <div>
                    {(section.lessons ?? []).slice(0, 3).map((lesson: any) => (
                      <div key={lesson.id} className="flex items-center gap-3 px-4 py-3 border-b border-gray-100 last:border-b-0">
                        <PlayCircle className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span className="text-sm text-gray-700">{lesson.title}</span>
                        {lesson.durationMinutes && <span className="text-[10px] text-gray-400 ml-auto">{lesson.durationMinutes}m</span>}
                      </div>
                    ))}
                    {(section.lessons ?? []).length > 3 && (
                      <div className="px-4 py-2 text-xs text-gray-400 italic">+{(section.lessons ?? []).length - 3} more lessons…</div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* ── Bottom Zone (below curriculum) ── */}
            <div className={cn("rounded-xl border-2 overflow-hidden bg-white", activeZone === "bottom" ? "border-blue-400" : "border-dashed border-blue-200")}>
              <div className="px-4 py-2 flex items-center justify-between" style={{ background: activeZone === "bottom" ? "#0891b2" : "#eff6ff" }}>
                <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: activeZone === "bottom" ? "#fff" : "#0891b2" }}>🔚 Bottom Zone — Below Curriculum</span>
                {activeZone !== "bottom" && <button onClick={() => { setActiveZone("bottom"); setSelectedBlockId(null); }} className="text-[10px] text-blue-500 hover:text-blue-700 font-medium">Edit this zone</button>}
              </div>
              {bottomBlocks.length === 0 && activeZone !== "bottom" ? (
                <div className="text-center text-gray-400 py-4 text-xs italic">No blocks in Bottom Zone</div>
              ) : activeZone === "bottom" ? (
                previewMode ? (
                  <div>
                    {bottomBlocks.map(block => <div key={block.id}><BlockPreview block={block} /></div>)}
                    {bottomBlocks.length === 0 && <div className="text-center text-gray-400 py-8 text-sm">No content blocks yet.</div>}
                  </div>
                ) : (
                  <div className="p-3">
                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
                      <SortableContext items={bottomBlocks.map(b => b.id)} strategy={verticalListSortingStrategy}>
                        {bottomBlocks.map((block, idx) => (
                          <SortableBlock key={block.id} block={block} isSelected={block.id === selectedBlockId}
                            onSelect={() => setSelectedBlockId(block.id === selectedBlockId ? null : block.id)}
                            onDelete={() => deleteBlock(block.id)} onDuplicate={() => duplicateBlock(block.id)}
                            onMoveUp={idx > 0 ? () => moveBlock(block.id, -1) : undefined}
                            onMoveDown={idx < bottomBlocks.length - 1 ? () => moveBlock(block.id, 1) : undefined}
                          />
                        ))}
                      </SortableContext>
                    </DndContext>
                    <button onClick={() => setAddMenuOpen(true)} className="w-full border-2 border-dashed border-blue-200 hover:border-blue-400 rounded-xl py-3 text-blue-500 hover:text-blue-700 text-sm flex items-center justify-center gap-2 transition-colors mt-2">
                      <Plus className="w-4 h-4" /> Add Block to Bottom Zone
                    </button>
                  </div>
                )
              ) : (
                <div>
                  {bottomBlocks.map(block => <div key={block.id}><BlockPreview block={block} /></div>)}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Block settings */}
        {!previewMode && selectedBlock && (
          <ResponsiveEditorPanel selectionKey={selectedBlockId} title="Block settings" desktopWidth={288} className="bg-white border-l border-gray-200">
            <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between bg-gray-50">
              <span className="text-gray-700 text-xs font-bold uppercase tracking-wide">Block Settings</span>
              <button onClick={() => setSelectedBlockId(null)} aria-label="Close block settings" className="text-gray-400 hover:text-gray-700"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-3">
              <BlockSettings block={selectedBlock} onChange={data => updateBlock(selectedBlock.id, data)} courseId={courseId} />
            </div>
          </ResponsiveEditorPanel>
        )}
      </div>

      {/* Block Picker Modal */}
      <Dialog open={addMenuOpen} onOpenChange={open => { setAddMenuOpen(open); if (!open) { setTplSearch(""); setPickerTab("catalog"); } }}>
        <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
          <DialogHeader className="shrink-0">
            <DialogTitle className="text-[var(--org-primary)] flex items-center gap-2"><Plus className="w-5 h-5" /> Add Content Block</DialogTitle>
          </DialogHeader>
          {/* Top-level tabs */}
          <div className="flex gap-1 border-b border-gray-200 shrink-0 overflow-x-auto pb-px">
            <button onClick={() => setPickerTab("catalog")} className={cn("px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors", pickerTab === "catalog" ? "text-[var(--org-primary)] border-b-2 border-[var(--org-primary)]" : "text-gray-500 hover:text-gray-700")}>Block Catalog</button>
            <button onClick={() => setPickerTab("templates")} className={cn("px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors", pickerTab === "templates" ? "text-[var(--org-primary)] border-b-2 border-[var(--org-primary)]" : "text-gray-500 hover:text-gray-700")}>Saved Templates</button>
          </div>
          {pickerTab === "catalog" && (
            <>
              <div className="flex gap-1 border-b border-gray-100 shrink-0 overflow-x-auto bg-gray-50">
                {CATALOG_CATEGORIES.map(cat => (
                  <button
                    key={cat}
                    onClick={() => setActiveCategory(cat)}
                    className={cn(
                      "px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors",
                      activeCategory === cat ? "text-[var(--org-primary)] border-b-2 border-[var(--org-primary)] bg-white" : "text-gray-500 hover:text-gray-700"
                    )}
                  >{cat}</button>
                ))}
              </div>
              <div className="flex-1 overflow-y-auto">
                <div className="grid grid-cols-2 gap-2 p-3">
                  {BLOCK_CATALOG.filter(b => b.category === activeCategory).map(item => (
                    <button
                      key={item.type}
                      onClick={() => { addBlock(item.type); setAddMenuOpen(false); }}
                      className="flex items-start gap-2 p-3 rounded-lg border border-gray-200 hover:border-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_5%,transparent)] text-left transition-colors group"
                    >
                      <span className="text-lg shrink-0">{item.icon}</span>
                      <div>
                        <p className="text-xs font-semibold text-gray-800 group-hover:text-[var(--org-primary)]">{item.label}</p>
                        <p className="text-[10px] text-gray-400 mt-0.5">{(item as any).description ?? item.label}</p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
          {pickerTab === "templates" && (
            <div className="flex-1 overflow-y-auto p-3">
              <div className="relative mb-3">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
                <input value={tplSearch} onChange={e => setTplSearch(e.target.value)} placeholder="Search saved templates…" className="w-full pl-8 pr-3 h-8 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-[var(--org-primary)]" />
              </div>
              {tplLoading ? (
                <p className="text-xs text-gray-400 text-center py-6">Loading…</p>
              ) : !blockTemplates?.length ? (
                <div className="flex flex-col items-center justify-center py-10 gap-2 text-gray-400">
                  <Layers className="w-8 h-8 opacity-30" />
                  <p className="text-xs">No saved block templates yet. Save blocks as templates from the lesson editor.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {blockTemplates.map((tpl: any) => {
                    let blockData: Record<string, any> = {};
                    try { blockData = typeof tpl.blockData === "string" ? JSON.parse(tpl.blockData) : (tpl.blockData ?? {}); } catch { /* ignore */ }
                    const catalogEntry = BLOCK_CATALOG.find(c => c.type === tpl.blockType);
                    return (
                      <div key={tpl.id} className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg border border-gray-100 hover:border-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_5%,transparent)] group transition-colors">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {catalogEntry && <span className="shrink-0 text-[var(--org-primary)]" style={{ fontSize: 14 }}>{catalogEntry.icon}</span>}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-gray-700 truncate">{tpl.name}</p>
                            {tpl.description && <p className="text-xs text-gray-400 truncate">{tpl.description}</p>}
                          </div>
                        </div>
                        <button onClick={() => { addBlock(tpl.blockType, blockData); setAddMenuOpen(false); }}
                          className="shrink-0 px-2.5 py-1 text-xs bg-[var(--org-primary)] text-white rounded-lg hover:opacity-90 transition-colors">Add</button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Course Instructors Editor ────────────────────────────────────────────────

function CourseInstructorsEditor({ courseId, courseInstructors, onSaved }: { courseId: number; courseInstructors: any[]; onSaved: () => void }) {
  
  const { data: allInstructors, refetch: refetchInstructors } = trpc.lmsAdmin.listInstructors.useQuery();
  const [assignments, setAssignments] = useState<Array<{ instructorId: number; revenueSharePct: number; isPrimary: boolean }>>(
    courseInstructors.map(ci => ({ instructorId: ci.instructorId, revenueSharePct: ci.revenueSharePct, isPrimary: ci.isPrimary }))
  );
  const [createOpen, setCreateOpen] = useState(false);

  const setCourseInstructors = trpc.lmsAdmin.setCourseInstructors.useMutation({
    onSuccess: () => { toast.success("Instructors saved"); onSaved(); },
    onError: e => toast.error(`Error: ${e.message}`),
  });

  const createInstructor = trpc.lmsAdmin.createInstructor.useMutation({
    onSuccess: (data) => {
      toast.success("Instructor profile created");
      setCreateOpen(false);
      refetchInstructors();
      // Auto-assign the newly created instructor
      setAssignments(a => [...a, { instructorId: data.id, revenueSharePct: 0, isPrimary: a.length === 0 }]);
    },
    onError: e => toast.error(`Error: ${e.message}`),
  });

  const addAssignment = () => {
    const available = (allInstructors ?? []).find((i: any) => !assignments.find(a => a.instructorId === i.id));
    if (available) {
      setAssignments(a => [...a, { instructorId: available.id, revenueSharePct: 0, isPrimary: assignments.length === 0 }]);
    } else {
      // No existing instructors available — open create dialog
      setCreateOpen(true);
    }
  };

  return (
    <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
      {/* Existing assignments */}
      <div className="space-y-3">
        {assignments.map((a, idx) => {
          const ins = (allInstructors ?? []).find((i: any) => i.id === a.instructorId);
          return (
            <div key={idx} className="flex items-center gap-3 p-3 rounded-lg border border-gray-200">
              <Select value={String(a.instructorId)} onValueChange={v => setAssignments(prev => prev.map((x, i) => i === idx ? { ...x, instructorId: parseInt(v) } : x))}>
                <SelectTrigger className="w-48 h-8 text-sm"><SelectValue placeholder="Select instructor" /></SelectTrigger>
                <SelectContent>
                  {(allInstructors ?? []).map((i: any) => <SelectItem key={i.id} value={String(i.id)}>{i.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <div className="flex items-center gap-1">
                <Input type="number" min="0" max="100" value={a.revenueSharePct} onChange={e => setAssignments(prev => prev.map((x, i) => i === idx ? { ...x, revenueSharePct: parseInt(e.target.value) || 0 } : x))} className="w-16 h-8 text-sm text-center" />
                <span className="text-xs text-gray-500">% rev share</span>
              </div>
              <div className="flex items-center gap-2">
                <Switch checked={a.isPrimary} onCheckedChange={v => setAssignments(prev => prev.map((x, i) => ({ ...x, isPrimary: i === idx ? v : false })))} id={`primary-${idx}`} />
                <Label htmlFor={`primary-${idx}`} className="text-xs">Primary</Label>
              </div>
              <Button size="sm" variant="ghost" className="h-7 text-red-400 ml-auto" onClick={() => setAssignments(prev => prev.filter((_, i) => i !== idx))}>
                <Trash2 className="w-3 h-3" />
              </Button>
            </div>
          );
        })}
      </div>

      {/* Action buttons */}
      <div className="flex gap-3 flex-wrap">
        <Button size="sm" variant="outline" className="border-dashed border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]" onClick={addAssignment}>
          <Plus className="w-4 h-4 mr-1" /> {(allInstructors ?? []).length > 0 ? "Add Instructor" : "Create & Add Instructor"}
        </Button>
        {(allInstructors ?? []).length > 0 && (
          <Button size="sm" variant="outline" className="border-dashed border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]" onClick={() => setCreateOpen(true)}>
            <Plus className="w-4 h-4 mr-1" /> Create New Profile
          </Button>
        )}
        <Button size="sm" className=" hover:" disabled={setCourseInstructors.isPending} onClick={() => setCourseInstructors.mutate({ courseId, instructors: assignments })}>
          {setCourseInstructors.isPending ? "Saving..." : "Save"}
        </Button>
      </div>

      {/* Hint about global profiles */}
      <p className="text-xs text-gray-400">
        Instructor profiles are saved globally and can be reused across all courses. Manage all profiles from the <span className="font-medium text-[var(--org-primary)]">Instructors</span> tab in the main LMS admin view.
      </p>

      {/* Create Instructor Dialog */}
      {createOpen && <InstructorFormDialog title="New Instructor Profile" onClose={() => setCreateOpen(false)} onSave={data => createInstructor.mutate(data)} saving={createInstructor.isPending} />}
    </div>
  );
}

// ─── Import Media As Lesson Dialog ──────────────────────────────────────────

function ImportMediaAsLessonDialog({ sectionId, courseId, onClose, onCreated }: { sectionId: number; courseId: number; onClose: () => void; onCreated: () => void }) {
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "video" | "document" | "scorm" | "html">("all");
  const [selectedAsset, setSelectedAsset] = useState<any>(null);

  const { data: assets, isLoading } = trpc.mediaRepo.listAssets.useQuery({
    page: 1, pageSize: 30,
    search: search || undefined,
    mediaType: typeFilter === "all" ? undefined : typeFilter,
  });

  const importLesson = trpc.lmsAdmin.importMediaAssetAsLesson.useMutation({
    onSuccess: () => { toast.success("Lesson imported from Media Library!"); onCreated(); },
    onError: e => toast.error(`Import failed: ${e.message}`),
  });

  const lessonTypeForAsset = (asset: any) => {
    if (asset.mediaType === "video") return "video";
    if (asset.mediaType === "scorm") return "scorm";
    if (asset.mediaType === "html") return "html";
    return "download";
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><FolderOpen className="w-5 h-5 text-blue-600" /> Import from Media Library</DialogTitle>
        </DialogHeader>
        <div className="flex gap-2">
          <Input placeholder="Search assets..." value={search} onChange={e => setSearch(e.target.value)} className="flex-1" />
          <Select value={typeFilter} onValueChange={v => setTypeFilter(v as any)}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="video">Video</SelectItem>
              <SelectItem value="document">Document</SelectItem>
              <SelectItem value="scorm">SCORM</SelectItem>
              <SelectItem value="html">HTML</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex-1 overflow-y-auto space-y-2 min-h-0">
          {isLoading ? (
            Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)
          ) : assets?.assets?.length === 0 ? (
            <div className="text-center py-8 text-gray-400 text-sm">No assets found. Upload files to the Media Library first.</div>
          ) : (
            assets?.assets?.map((asset: any) => (
              <div
                key={asset.id}
                onClick={() => setSelectedAsset(asset)}
                className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                  selectedAsset?.id === asset.id
                    ? "border-blue-500 bg-blue-50 dark:bg-blue-950/30"
                    : "border-gray-200 hover:border-blue-300 hover:bg-gray-50"
                }`}
              >
                <div className="w-10 h-10 rounded bg-gray-100 flex items-center justify-center flex-shrink-0">
                  {asset.mediaType === "video" ? "🎬" : asset.mediaType === "scorm" ? "📦" : asset.mediaType === "html" ? "🌐" : "📄"}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-gray-800 truncate">{asset.title}</div>
                  <div className="text-xs text-gray-500 flex items-center gap-2">
                    <Badge variant="outline" className="text-xs capitalize">{asset.mediaType}</Badge>
                    {asset.folder && <span>{asset.folder.name}</span>}
                  </div>
                </div>
                {selectedAsset?.id === asset.id && <CheckCircle className="w-5 h-5 text-blue-600 flex-shrink-0" />}
              </div>
            ))
          )}
        </div>
        <DialogFooter className="pt-3 border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            className="bg-blue-600 hover:bg-blue-700 text-white"
            disabled={!selectedAsset || importLesson.isPending}
            onClick={() => importLesson.mutate({
              courseId,
              sectionId,
              mediaAssetId: selectedAsset.id,
              title: selectedAsset.title,
            })}
          >
            {importLesson.isPending ? <><Loader2 className="w-4 h-4 mr-1 animate-spin" /> Importing...</> : <><FolderOpen className="w-4 h-4 mr-1" /> Import as Lesson</>}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Add Section Dialog ───────────────────────────────────────────────────────

// ─── Section Drip Dialog ─────────────────────────────────────────────────────
function SectionDripDialog({ section, onClose, onSave }: { section: any; onClose: () => void; onSave: (dripDays: number | null) => void }) {
  const [dripDays, setDripDays] = useState<string>(section.dripDays ? String(section.dripDays) : "");
  const [saving, setSaving] = useState(false);
  const handleSave = () => {
    setSaving(true);
    const val = dripDays.trim() ? parseInt(dripDays) : null;
    onSave(val);
    toast.success(val ? `Drip set: unlocks ${val} day${val === 1 ? "" : "s"} after enrollment` : "Drip removed — section available immediately");
    onClose();
  };
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Clock className="w-4 h-4 text-[var(--org-primary)]" /> Drip Schedule</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <p className="text-sm text-gray-600">Set how many days after enrollment this section becomes available. Leave blank to make it available immediately.</p>
          <div>
            <Label className="text-sm">Section: <span className="font-semibold text-gray-800">{section.title}</span></Label>
          </div>
          <div>
            <Label className="text-sm">Unlock after (days)</Label>
            <div className="flex items-center gap-2 mt-1">
              <Input
                type="number"
                min="0"
                value={dripDays}
                onChange={e => setDripDays(e.target.value)}
                placeholder="e.g. 7"
                className="w-32"
              />
              <span className="text-sm text-gray-500">days after enrollment</span>
            </div>
            {dripDays && parseInt(dripDays) > 0 && (
              <p className="text-xs text-[var(--org-primary)] mt-1">Students enrolled today will unlock this on day {dripDays}.</p>
            )}
          </div>
          {section.dripDays > 0 && (
            <button
              className="text-xs text-red-500 hover:text-red-700 underline"
              onClick={() => { setDripDays(""); }}
            >
              Remove drip (unlock immediately)
            </button>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className=" hover:" disabled={saving} onClick={handleSave}>
            Save Drip
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
// ─── Save Section Template Dialog ───────────────────────────────────────────────
function SaveSectionTemplateDialog({ section, onClose }: { section: { id: number; title: string }; onClose: () => void }) {
  const [name, setName] = useState(section.title);
  const [description, setDescription] = useState("");
  const save = trpc.lmsAdmin.saveSectionTemplate.useMutation({
    onSuccess: () => { toast.success("Section saved as template"); onClose(); },
    onError: e => toast.error(`Error: ${e.message}`),
  });
  return (
    <Dialog open onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Save as Template</DialogTitle></DialogHeader>
        <p className="text-xs text-gray-500 mb-3">Save “{section.title}” as a reusable section template. All lessons will be included.</p>
        <div className="space-y-3">
          <div>
            <Label className="text-xs text-gray-600 mb-1 block">Template Name <span className="text-red-400">*</span></Label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Standard Module" autoFocus />
          </div>
          <div>
            <Label className="text-xs text-gray-600 mb-1 block">Description <span className="text-gray-400">(optional)</span></Label>
            <Input value={description} onChange={e => setDescription(e.target.value)} placeholder="Brief description of this template" />
          </div>
        </div>
        <DialogFooter className="mt-4">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className=" hover:" disabled={!name.trim() || save.isPending}
            onClick={() => save.mutate({ sectionId: section.id, name: name.trim(), description: description.trim() || undefined })}>
            {save.isPending ? "Saving…" : "Save Template"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Add Section Dialog ───────────────────────────────────────────────────────
function AddSectionDialog({ open, courseId, onClose, onCreated }: { open: boolean; courseId: number; onClose: () => void; onCreated: (section: { id: number; title: string }) => void }) {
  const { orgId } = useOrgScope();
  const [mode, setMode] = useState<"blank" | "template" | "course">("blank");
  const [title, setTitle] = useState("");
  // Template mode
  const [selectedTemplateId, setSelectedTemplateId] = useState<number | null>(null);
  const [templateTitle, setTemplateTitle] = useState("");
  // Course copy mode
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);
  const [selectedSectionId, setSelectedSectionId] = useState<number | null>(null);
  const [copyTitle, setCopyTitle] = useState("");

  const { data: allTemplates, isLoading: templatesLoading } = trpc.lmsAdmin.listSectionTemplates.useQuery(undefined, { enabled: !!orgId && open && mode === "template" });
  const { data: allCoursesWithSections, isLoading: coursesLoading } = trpc.lmsAdmin.listCoursesWithSections.useQuery(undefined, { enabled: !!orgId && open && mode === "course" });
  const templates = builderRowsForOrg(allTemplates as any[] | undefined, orgId);
  const coursesWithSections = builderRowsForOrg(allCoursesWithSections as any[] | undefined, orgId);

  const selectedCourse = coursesWithSections?.find(c => c.id === selectedCourseId);
  const selectedSection = selectedCourse?.sections.find((s: any) => s.id === selectedSectionId);

  const create = trpc.lmsAdmin.createSection.useMutation({
    onSuccess: (data) => { toast.success("Section added"); const t = title.trim(); setTitle(""); onCreated({ id: data.id, title: t }); },
    onError: e => toast.error(`Error: ${e.message}`),
  });
  const importTemplate = trpc.lmsAdmin.importSectionTemplate.useMutation({
    onSuccess: (data) => { toast.success(`Section "${data.title}" imported with ${data.lessonCount} lesson(s)`); setTemplateTitle(""); setSelectedTemplateId(null); onCreated({ id: data.sectionId, title: data.title }); },
    onError: e => toast.error(`Error: ${e.message}`),
  });
  const copySection = trpc.lmsAdmin.copySectionFromCourse.useMutation({
    onSuccess: (data) => { toast.success(`Section "${data.title}" copied with ${data.lessonCount} lesson(s)`); setCopyTitle(""); setSelectedSectionId(null); setSelectedCourseId(null); onCreated({ id: data.sectionId, title: data.title }); },
    onError: e => toast.error(`Error: ${e.message}`),
  });

  const isPending = create.isPending || importTemplate.isPending || copySection.isPending;

  function handleSubmit() {
    if (mode === "blank") {
      if (!title.trim()) return;
      create.mutate({ courseId, title: title.trim() });
    } else if (mode === "template") {
      if (selectedTemplateId === null || !templates.some(template => template.id === selectedTemplateId)) return;
      importTemplate.mutate({ courseId, templateId: selectedTemplateId, sectionTitle: templateTitle.trim() || undefined });
    } else {
      if (selectedSectionId === null || !selectedSection) return;
      copySection.mutate({ targetCourseId: courseId, sourceSectionId: selectedSectionId, sectionTitle: copyTitle.trim() || undefined });
    }
  }

  const canSubmit = !!orgId && (mode === "blank" ? !!title.trim() : mode === "template" ? templates.some(template => template.id === selectedTemplateId) : !!selectedSection);

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Add Section</DialogTitle></DialogHeader>

        {/* Mode selector */}
        <div className="flex gap-1 border rounded-lg p-1 bg-gray-50 mb-4">
          {(["blank", "template", "course"] as const).map(m => (
            <button key={m} onClick={() => setMode(m)}
              className={`flex-1 text-xs py-1.5 rounded-md font-medium transition-colors ${
                mode === m ? "bg-white shadow text-[var(--org-primary)] border border-gray-200" : "text-gray-500 hover:text-gray-700"
              }`}>
              {m === "blank" ? "Blank Section" : m === "template" ? "From Template" : "Copy from Course"}
            </button>
          ))}
        </div>

        {/* Blank */}
        {mode === "blank" && (
          <div>
            <Label className="text-xs text-gray-600 mb-1 block">Section Title</Label>
            <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Module 1: Introduction" autoFocus />
          </div>
        )}

        {/* From Template */}
        {mode === "template" && (
          <div className="space-y-3">
            {templatesLoading ? <p className="text-sm text-gray-400">Loading templates…</p> : !templates?.length ? (
              <p className="text-sm text-gray-500 py-4 text-center">No saved templates yet. Save a section as a template from the course builder.</p>
            ) : (
              <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                {templates.map(t => (
                  <button key={t.id} onClick={() => { setSelectedTemplateId(t.id); setTemplateTitle(t.sectionTitle); }}
                    className={`w-full text-left p-2.5 rounded-lg border text-sm transition-colors ${
                      selectedTemplateId === t.id ? "border-[var(--org-primary)] bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]" : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                    }`}>
                    <div className="font-medium text-gray-800">{t.name}</div>
                    <div className="text-xs text-gray-500 mt-0.5">{t.sectionTitle} · {t.lessonCount} lesson{t.lessonCount !== 1 ? "s" : ""}</div>
                    {t.description && <div className="text-xs text-gray-400 mt-0.5 truncate">{t.description}</div>}
                  </button>
                ))}
              </div>
            )}
            {selectedTemplateId && (
              <div>
                <Label className="text-xs text-gray-600 mb-1 block">Section Title <span className="text-gray-400">(optional override)</span></Label>
                <Input value={templateTitle} onChange={e => setTemplateTitle(e.target.value)} placeholder="Leave blank to use template default" className="h-8 text-sm" />
              </div>
            )}
          </div>
        )}

        {/* Copy from Course */}
        {mode === "course" && (
          <div className="space-y-3">
            {coursesLoading ? <p className="text-sm text-gray-400">Loading courses…</p> : (
              <>
                <div>
                  <Label className="text-xs text-gray-600 mb-1 block">Source Course</Label>
                  <Select value={selectedCourseId?.toString() ?? ""} onValueChange={v => { setSelectedCourseId(Number(v)); setSelectedSectionId(null); setCopyTitle(""); }}>
                    <SelectTrigger className="h-8 text-sm"><SelectValue placeholder="Choose a course…" /></SelectTrigger>
                    <SelectContent>
                      {coursesWithSections?.filter(c => c.id !== courseId).map(c => (
                        <SelectItem key={c.id} value={c.id.toString()}>{c.title}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {selectedCourse && (
                  <div>
                    <Label className="text-xs text-gray-600 mb-1 block">Section to Copy</Label>
                    {!selectedCourse.sections.length ? (
                      <p className="text-xs text-gray-400">This course has no sections.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                        {selectedCourse.sections.map(s => (
                          <button key={s.id} onClick={() => { setSelectedSectionId(s.id); setCopyTitle(s.title); }}
                            className={`w-full text-left px-3 py-2 rounded-lg border text-sm transition-colors ${
                              selectedSectionId === s.id ? "border-[var(--org-primary)] bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]" : "border-gray-200 hover:border-gray-300 hover:bg-gray-50"
                            }`}>
                            {s.title}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                {selectedSection && (
                  <div>
                    <Label className="text-xs text-gray-600 mb-1 block">Section Title in This Course <span className="text-gray-400">(optional override)</span></Label>
                    <Input value={copyTitle} onChange={e => setCopyTitle(e.target.value)} placeholder={selectedSection.title} className="h-8 text-sm" />
                  </div>
                )}
              </>
            )}
          </div>
        )}

        <DialogFooter className="mt-4">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className=" hover:" disabled={!canSubmit || isPending} onClick={handleSubmit}>
            {isPending ? "Adding…" : "Add Section"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Add Lesson Dialog ────────────────────────────────────────────────────────

// ─── Media Repository Picker Dialog ──────────────────────────────────────────

function MediaPickerDialog({ open, onClose, onSelect }: { open: boolean; onClose: () => void; onSelect: (asset: { id: number; title: string; s3Url: string; mediaType: string }) => void }) {
  const { orgId } = useOrgScope();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [mediaType, setMediaType] = useState<string>("all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading } = trpc.mediaRepo.listAssets.useQuery(
    { search: debouncedSearch || undefined, mediaType: mediaType !== "all" ? mediaType as any : undefined, page, pageSize: 20 },
    { enabled: open && !!orgId }
  );

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[85vh] flex flex-col">
        <DialogHeader><DialogTitle>Pick from Media Repository</DialogTitle></DialogHeader>
        <div className="flex gap-2 mb-3">
          <Input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search assets..." className="flex-1 h-8 text-sm" />
          <Select value={mediaType} onValueChange={v => { setMediaType(v); setPage(1); }}>
            <SelectTrigger className="w-36 h-8 text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="video">Video</SelectItem>
              <SelectItem value="pdf">PDF</SelectItem>
              <SelectItem value="image">Image</SelectItem>
              <SelectItem value="audio">Audio</SelectItem>
              <SelectItem value="document">Document</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex-1 overflow-y-auto space-y-1 min-h-0">
          {isLoading ? (
            Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12 w-full rounded" />)
          ) : (
            builderRowsForOrg(data?.assets, orgId).map((a: any) => (
              <button key={a.id} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg border border-gray-200 hover:border-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] transition-colors text-left"
                onClick={() => { onSelect({ id: a.id, title: a.title, s3Url: a.s3Url, mediaType: a.mediaType }); onClose(); }}>
                <span className="text-xs font-mono bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded uppercase">{a.mediaType}</span>
                <span className="text-sm text-gray-800 flex-1 truncate">{a.title}</span>
                {a.folder && <span className="text-xs text-gray-400 truncate max-w-[120px]">{a.folder}</span>}
              </button>
            ))
          )}
          {!isLoading && data?.assets?.length === 0 && (
            <p className="text-center py-8 text-gray-400 text-sm">No assets found.</p>
          )}
        </div>
        {(data?.total ?? 0) > 20 && (
          <div className="flex justify-center gap-2 pt-3 border-t border-gray-100">
            <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
            <Button size="sm" variant="outline" disabled={page * 20 >= (data?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Next</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}


// ─── AI Course Generator Dialog ───────────────────────────────────────────────
function AICourseGeneratorDialog({ courseId, courseTitle, initialCourseDescription, onClose, onGenerated }: {
  courseId: number;
  courseTitle: string;
  initialCourseDescription: string;
  onClose: () => void;
  onGenerated: () => void;
}) {
  const { orgId } = useOrgScope();
  const sources = useCourse360IntegratedSources(orgId);
  const [structureMode, setStructureMode] = useState<"manual" | "ai">("manual");
  const [prompt, setPrompt] = useState("");
  const [courseDescription, setCourseDescription] = useState(initialCourseDescription);
  const [numSections, setNumSections] = useState(4);
  const [numLessonsPerSection, setNumLessonsPerSection] = useState(3);
  const [includeUnsplashImages, setIncludeUnsplashImages] = useState(true);
  const [includeAiImages, setIncludeAiImages] = useState(true);
  const [preview, setPreview] = useState<any>(null);
  const [step, setStep] = useState<"prompt" | "generating" | "review" | "done">("prompt");
  const generate = trpc.lmsAdmin.generateCourseOutline.useMutation({
    onSuccess: (data) => {
      if (!data.preview) { toast.error("AI returned no reviewable draft. No curriculum was applied."); setStep("prompt"); return; }
      setPreview({ ...data.preview, title: data.preview.courseTitle });
      setStep("review");
    },
    onError: (e) => { toast.error(`AI generation failed: ${e.message}`); setStep("prompt"); },
  });
  const apply = trpc.lmsAdmin.aiCommitCourse.useMutation({
    onSuccess: () => { toast.success("Reviewed curriculum added. Existing lessons and course settings are unchanged."); setStep("done"); },
    onError: (e) => toast.error(`AI draft could not be applied: ${e.message}`),
  });
  const handleApply = () => {
    try { requireCourse360IntegratedReview(preview, "course"); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Review the complete draft."); return; }
    apply.mutate({ courseId, productType: "course", generated: preview, reviewedOutline: true, includeUnsplashImages, includeAiImages });
  };

  const handleGenerate = () => {
    if (!prompt.trim() && !courseDescription.trim() && !sources.sourceFiles.length) { toast.error("Enter topics or an outline, or add source files."); return; }
    setStep("generating");
    generate.mutate({
      courseId,
      prompt: prompt.trim() || "Use the supplied course sources and description to determine the subject and scope.",
      structureMode,
      previewOnly: true,
      courseDescription: courseDescription.trim() || undefined,
      numSections,
      numLessonsPerSection,
      includeUnsplashImages,
      includeAiImages,
      sourceFiles: course360IntegratedSourceInput(sources.sourceFiles),
    });
  };

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[var(--org-primary)]" />
            AI Course Generator
          </DialogTitle>
          <DialogDescription>
            Describe your course and AI will generate a complete curriculum with modules and lesson content.
          </DialogDescription>
        </DialogHeader>

        {step === "prompt" && (
          <div className="space-y-5 py-2">
            <div className="rounded-lg border border-[color:color-mix(in_srgb,var(--org-primary)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)] px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--org-primary)]">Generating for this course</p>
              <p className="mt-1 text-base font-semibold text-gray-900">{courseTitle}</p>
              <p className="mt-1 text-xs text-gray-600">The course title, description, and your details below are used together to create the curriculum.</p>
            </div>
            <div>
              <Label className="text-sm font-medium">Course Description</Label>
              <Textarea
                value={courseDescription}
                onChange={e => setCourseDescription(e.target.value)}
                placeholder="Describe the promise, audience, and outcomes for this course."
                className="mt-1.5 min-h-24 resize-y text-sm"
              />
              <p className="text-xs text-gray-400 mt-1">This starts with the saved course description. Edit it here to give this generation more context; changes here do not overwrite your course settings.</p>
            </div>
            <div>
              <Label className="text-sm font-medium">Topics, Notes & Required Details *</Label>
              <textarea
                value={prompt}
                onChange={e => setPrompt(e.target.value)}
                placeholder="e.g. Cover SEO, social media, email campaigns, and paid advertising for small-business owners. Include a practical planning exercise in every module and use a supportive, beginner-friendly tone."
                className="mt-1.5 w-full rounded-lg border border-gray-200 px-3 py-2.5 text-sm resize-none h-28 focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]"
              />
              <p className="text-xs text-gray-400 mt-1">Be specific — include topics, audience, skill level, voice, examples, required modules, and anything the course must avoid.</p>
            </div>
            <Course360IntegratedSources sources={sources} />
            <fieldset className="space-y-3" disabled={sources.isUploading || generate.isPending}>
              <legend className="text-sm font-medium">Curriculum structure</legend>
              <div className="flex gap-3 text-sm">
                <label><input type="radio" name="reviewed-outline-structure" checked={structureMode === "manual"} onChange={() => setStructureMode("manual")} className="mr-1.5" />Manual counts (exact)</label>
                <label><input type="radio" name="reviewed-outline-structure" checked={structureMode === "ai"} onChange={() => setStructureMode("ai")} className="mr-1.5" />AI-planned structure</label>
              </div>
              {structureMode === "ai" && <p className="text-xs text-gray-500">AI plans 1–20 modules with 1–10 lessons each from your outline and sources. Lesson counts may differ. Pro or Enterprise required.</p>}
            {structureMode === "manual" && <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-sm font-medium">Number of Modules</Label>
                <div className="flex items-center gap-3 mt-1.5">
                  <input
                    type="range" min={1} max={6} value={numSections}
                    onChange={e => setNumSections(Number(e.target.value))}
                    className="flex-1 accent-[var(--org-primary)]"
                  />
                  <span className="text-sm font-semibold text-[var(--org-primary)] w-6 text-center">{numSections}</span>
                </div>
              </div>
              <div>
                <Label className="text-sm font-medium">Lessons per Module</Label>
                <div className="flex items-center gap-3 mt-1.5">
                  <input
                    type="range" min={1} max={5} value={numLessonsPerSection}
                    onChange={e => setNumLessonsPerSection(Number(e.target.value))}
                    className="flex-1 accent-[var(--org-primary)]"
                  />
                  <span className="text-sm font-semibold text-[var(--org-primary)] w-6 text-center">{numLessonsPerSection}</span>
                </div>
              </div>
            </div>}
            </fieldset>
            <div className="bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] border border-[color:color-mix(in_srgb,var(--org-primary)_30%,transparent)] rounded-lg px-4 py-3 text-xs text-[var(--org-primary)]">
              <strong>This will preview:</strong> {structureMode === "manual" ? `${numSections} modules × ${numLessonsPerSection} lessons = ${numSections * numLessonsPerSection} lessons` : "an AI-planned curriculum"} with rich instructional content, takeaways, reflection prompts, and practice activities — all ready to edit.
            </div>
            <div className="rounded-lg border border-gray-200 divide-y divide-gray-100">
              <label className="flex items-start gap-3 px-4 py-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeUnsplashImages}
                  onChange={e => setIncludeUnsplashImages(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[var(--org-primary)]"
                />
                <span>
                  <span className="flex items-center gap-1.5 text-sm font-medium text-gray-800"><ImageIcon className="h-4 w-4 text-[var(--org-primary)]" /> Add curated Unsplash images</span>
                  <span className="mt-0.5 block text-xs text-gray-500">Adds a topic-matched visual block to each lesson. Every image remains editable or replaceable.</span>
                </span>
              </label>
              <label className="flex items-start gap-3 px-4 py-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeAiImages}
                  onChange={e => setIncludeAiImages(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[var(--org-primary)]"
                />
                <span>
                  <span className="flex items-center gap-1.5 text-sm font-medium text-gray-800"><Sparkles className="h-4 w-4 text-[var(--org-primary)]" /> Generate original AI module visuals</span>
                  <span className="mt-0.5 block text-xs text-gray-500">Creates one original, text-free 16:9 visual per module. If a visual cannot be generated, the lesson content and selected Unsplash images are still created.</span>
                </span>
              </label>
            </div>
          </div>
        )}

        {step === "generating" && (
          <div className="flex flex-col items-center justify-center py-16 gap-4">
            <div className="relative">
              <div className="w-16 h-16 rounded-full bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] flex items-center justify-center">
                <Sparkles className="w-8 h-8 text-[var(--org-primary)] animate-pulse" />
              </div>
            </div>
            <div className="text-center">
              <p className="font-semibold text-gray-800">Generating your course...</p>
              <p className="text-sm text-gray-500 mt-1">AI is preparing {structureMode === "manual" ? `${numSections * numLessonsPerSection} lessons` : "your planned curriculum"} for review. No lessons or images are created until you apply the preview.</p>
            </div>
            <Loader2 className="w-5 h-5 animate-spin text-[var(--org-primary)]" />
          </div>
        )}

        {step === "review" && preview && (
          <div className="space-y-3 py-2">
            <Course360IntegratedDraftReview draft={preview} onChange={setPreview} />
            <p className="text-xs text-gray-500">Apply appends the reviewed modules atomically and keeps the saved course title, description, landing page, and existing curriculum unchanged. Selected visuals are added only when you confirm.</p>
          </div>
        )}

        {step === "done" && preview && (
          <div className="space-y-4 py-2">
            <div className="bg-green-50 border border-green-200 rounded-lg px-4 py-3 flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-600 shrink-0" />
              <p className="text-sm text-green-700">
                <strong>{preview.sections.length} modules</strong> and <strong>{preview.sections.reduce((a, s) => a + s.lessons.length, 0)} lessons</strong> have been added to your course curriculum.
              </p>
            </div>
            {preview.visuals && (preview.visuals.curatedUnsplashImages > 0 || preview.visuals.generatedAiImages > 0) && (
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-gray-200 bg-white px-3 py-2">
                  <p className="text-xs text-gray-500">Curated Unsplash visuals</p>
                  <p className="text-lg font-semibold text-gray-900">{preview.visuals.curatedUnsplashImages}</p>
                </div>
                <div className="rounded-lg border border-gray-200 bg-white px-3 py-2">
                  <p className="text-xs text-gray-500">Original AI visuals</p>
                  <p className="text-lg font-semibold text-gray-900">{preview.visuals.generatedAiImages}</p>
                </div>
              </div>
            )}
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {preview.sections.map((section, si) => (
                <div key={si} className="border border-gray-200 rounded-lg overflow-hidden">
                  <div className="bg-gray-50 px-3 py-2 flex items-center gap-2">
                    <span className="text-xs font-bold text-gray-500 uppercase tracking-wide">Module {si + 1}</span>
                    <span className="text-sm font-semibold text-gray-800">{section.title}</span>
                  </div>
                  <div className="divide-y divide-gray-100">
                    {section.lessons.map((lesson, li) => (
                      <div key={li} className="px-3 py-1.5 flex items-center gap-2">
                        <span className="text-xs text-gray-400 w-5">{li + 1}.</span>
                        <span className="text-sm text-gray-700">{lesson.title}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <DialogFooter className="mt-2">
          {step === "prompt" && (
            <>
              <Button variant="outline" onClick={onClose}>Cancel</Button>
              <Button
                className="bg-[var(--org-primary)] hover:opacity-90 text-white"
                disabled={(!prompt.trim() && !courseDescription.trim() && !sources.sourceFiles.length) || sources.isUploading || generate.isPending}
                onClick={handleGenerate}
              >
                <Sparkles className="w-4 h-4 mr-1" /> Generate Draft Preview
              </Button>
            </>
          )}
          {step === "review" && (
            <>
              <Button variant="outline" disabled={apply.isPending} onClick={() => setStep("prompt")}>Back to Edit</Button>
              <Button className="bg-[var(--org-primary)] hover:opacity-90 text-white" disabled={apply.isPending} onClick={handleApply}>
                {apply.isPending ? <Loader2 className="w-4 h-4 mr-1 animate-spin" /> : <CheckCircle className="w-4 h-4 mr-1" />} Apply Reviewed Curriculum
              </Button>
            </>
          )}
          {step === "generating" && (
            <Button variant="outline" disabled>Please wait...</Button>
          )}
          {step === "done" && (
            <>
              <Button variant="outline" onClick={() => { setStep("prompt"); setPreview(null); }}>
                Generate Again
              </Button>
              <Button className="bg-[var(--org-primary)] hover:opacity-90 text-white" onClick={onGenerated}>
                <CheckCircle className="w-4 h-4 mr-1" /> View Curriculum
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
function AddLessonDialog({ courseId, sectionId, onClose, onCreated, onPdfLessonsCreated }: {
  courseId: number;
  sectionId?: number;
  onClose: () => void;
  onCreated: (lesson: any) => void;
  /** Called after "PDF lessons" adds one lesson per PDF (several lessons, so no single lesson to open). */
  onPdfLessonsCreated?: () => void;
}) {
  type LessonType = "text" | "video" | "video_text" | "embed" | "quiz" | "download" | "pdf";
  const [pdfDrafts, setPdfDrafts] = useState<PdfLessonDraft[]>([]);
  const [pdfEditable, setPdfEditable] = useState(true);
  const pdfCreator = usePdfLessonCreator();
  const [aiOpen, setAiOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [type, setType] = useState<LessonType>("text");
  const [standaloneQuizId, setStandaloneQuizId] = useState<string>("");
  const [isPreview, setIsPreview] = useState(false);
  const [content, setContent] = useState("");
  const [videoContent, setVideoContent] = useState("");
  const [embedUrl, setEmbedUrl] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("");
  const [requireVideoCompletion, setRequireVideoCompletion] = useState(false);
  // null = inherit from course default, true = always show, false = always hide
  const [requireManualComplete, setRequireManualComplete] = useState<boolean | null>(null);
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<{ id: number; title: string; s3Url: string; mediaType: string } | null>(null);
  const { orgId } = useOrgScope();
  const { data: allStandaloneQuizzes = [] } = trpc.quizMaker.listQuizzes.useQuery(undefined, { enabled: !!orgId });
  const standaloneQuizzes = builderRowsForOrg(allStandaloneQuizzes, orgId);

  const create = trpc.lmsAdmin.createLesson.useMutation({
    onSuccess: (data) => {
      toast.success("Lesson added");
      onCreated({
        id: data.id, title, type, content, videoContent, embedUrl,
        standaloneQuizId: type === "quiz" && standaloneQuizId ? Number(standaloneQuizId) : null,
        isPreview, durationMinutes: durationMinutes ? parseInt(durationMinutes) : null,
        requireVideoCompletion: requireVideoCompletion ? 1 : 0,
        requireManualComplete: requireManualComplete === null ? null : (requireManualComplete ? 1 : 0),
        contentBlocks: null, mediaAssetId: selectedAsset?.id ?? null,
      });
    },
    onError: e => toast.error(`Error: ${e.message}`),
  });

  const handleSelectAsset = (asset: { id: number; title: string; s3Url: string; mediaType: string }) => {
    setSelectedAsset(asset);
    setContent(asset.s3Url);
    if (!title.trim()) setTitle(asset.title);
  };

  const handleCreatePdfLessons = async () => {
    try {
      const result = await pdfCreator.run({ courseId, drafts: pdfDrafts, editable: pdfEditable, ...(sectionId ? { sectionId } : { topLevel: true }) });
      toast.success(`Added ${result.lessonIds.length} lesson${result.lessonIds.length === 1 ? "" : "s"} from PDFs`);
      setPdfDrafts([]);
      (onPdfLessonsCreated ?? onClose)();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not add the PDF lessons.");
    }
  };

  const handleCreate = () => {
    if (type === "pdf") { void handleCreatePdfLessons(); return; }
    if (!orgId || (standaloneQuizId && !standaloneQuizzes.some(quiz => quiz.id === Number(standaloneQuizId)))) return;
    create.mutate({
      courseId,
      sectionId,
      title: title.trim(),
      type,
      isPreview,
      content: (type === "text" || type === "video" || type === "download") ? (content || undefined) : undefined,
      videoContent: type === "video_text" ? (videoContent || undefined) : undefined,
      embedUrl: type === "embed" ? (embedUrl || undefined) : undefined,
      standaloneQuizId: type === "quiz" && standaloneQuizId ? Number(standaloneQuizId) : undefined,
      mediaAssetId: selectedAsset?.id ?? undefined,
      durationMinutes: durationMinutes ? parseInt(durationMinutes) : undefined,
      requireVideoCompletion,
      requireManualComplete: requireManualComplete ?? false,
    });
  };

  if (aiOpen) return <Course360AiNewLessonDialog open courseId={courseId} sectionId={sectionId} initialTitle={title} onBack={() => setAiOpen(false)} onClose={onClose} onCreated={onCreated} />;
  return (
    <>
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add Lesson{!sectionId ? " (Course Level)" : ""}</DialogTitle>
          {!sectionId && <p className="text-xs text-[var(--org-primary)] mt-1">This lesson will appear at the top level, not inside any section.</p>}
        </DialogHeader>
        <div className="space-y-4 py-2">
          <Button type="button" variant="outline" className="min-h-11 w-full border-cyan-300 text-[var(--org-primary,#149096)] hover:bg-cyan-50" disabled={create.isPending || pdfCreator.isRunning} onClick={() => setAiOpen(true)}><Sparkles className="mr-2 h-4 w-4" />AI Generate</Button>
          {type !== "pdf" && (
          <div>
            <Label className="text-sm">Title *</Label>
            <Input value={title} onChange={e => setTitle(e.target.value)} placeholder="Lesson title" className="mt-1" />
          </div>
          )}

          <div>
            <Label className="text-sm">Lesson type</Label>
            <Select value={type} onValueChange={value => {
              setType(value as LessonType);
              if (value !== "quiz") setStandaloneQuizId("");
            }}>
              <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="text">Text lesson</SelectItem>
                <SelectItem value="video">Video lesson</SelectItem>
                <SelectItem value="video_text">Video with text</SelectItem>
                <SelectItem value="embed">Embedded content</SelectItem>
                <SelectItem value="quiz">Quiz lesson</SelectItem>
                <SelectItem value="download">Download</SelectItem>
                <SelectItem value="pdf">PDF lesson(s), one per PDF</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {type === "pdf" && (
            <div className="space-y-1">
              <PdfLessonPicker value={pdfDrafts} onChange={setPdfDrafts} disabled={pdfCreator.isRunning} editable={pdfEditable} onEditableChange={setPdfEditable} />
              <p className="text-xs text-gray-500">Lessons are added to the end of {sectionId ? "this section" : "the course (no section)"} and use the course's existing lesson banner style.</p>
            </div>
          )}

          {type !== "pdf" && (<>
          {type === "quiz" && (
            <div className="rounded-lg border border-[color:color-mix(in_srgb,var(--org-primary)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)] p-3 space-y-2">
              <Label className="text-sm">Standalone Quiz Creator quiz</Label>
              <Select value={standaloneQuizId} onValueChange={value => setStandaloneQuizId(value === "legacy" ? "" : value)}>
                <SelectTrigger className="bg-white"><SelectValue placeholder="Create a new lesson quiz instead" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="legacy">Create a new lesson quiz</SelectItem>
                  {standaloneQuizzes.map((quiz: any) => (
                    <SelectItem key={quiz.id} value={String(quiz.id)}>{quiz.title}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-[var(--org-primary)]">Selecting an existing quiz keeps it in the current organization and displays it to learners in this lesson.</p>
            </div>
          )}

          <div>
            <Label className="text-sm">Duration (min)</Label>
            <Input value={durationMinutes} onChange={e => setDurationMinutes(e.target.value)} type="number" min="0" className="mt-1" />
          </div>

          {/* Preview toggle */}
          <div className="flex items-center gap-2">
            <Switch checked={isPreview} onCheckedChange={setIsPreview} id="add-preview-switch" />
            <Label htmlFor="add-preview-switch" className="text-sm">Free preview (requires login)</Label>
          </div>


          {/* Mark Complete override — 3-state: inherit / show / hide */}
          <div className="space-y-1">
            <p className="text-sm font-medium text-gray-700">"Mark Complete" button</p>
            <div className="flex gap-1 border rounded-lg p-1 bg-gray-50 w-fit">
              {([null, true, false] as const).map(v => (
                <button key={String(v)} onClick={() => setRequireManualComplete(v)}
                  className={`px-3 py-1 text-xs rounded-md font-medium transition-colors ${
                    requireManualComplete === v ? "bg-white shadow text-[var(--org-primary)] border border-gray-200" : "text-gray-500 hover:text-gray-700"
                  }`}>
                  {v === null ? "Inherit from course" : v ? "Always show" : "Always hide"}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-400">"Inherit from course" uses the course-level default setting.</p>
          </div>
          </>)}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={pdfCreator.isRunning}>Cancel</Button>
          <Button
            className="bg-[var(--org-primary)] hover:opacity-90 text-white"
            disabled={type === "pdf" ? (!pdfDrafts.length || pdfCreator.isRunning) : (!title.trim() || create.isPending)}
            onClick={handleCreate}
          >
            {type === "pdf"
              ? (pdfCreator.isRunning ? pdfCreator.progress : `Add ${pdfDrafts.length || ""} PDF Lesson${pdfDrafts.length === 1 ? "" : "s"}`)
              : (create.isPending ? "Adding..." : "Add Lesson")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <MediaPickerDialog open={mediaPickerOpen} onClose={() => setMediaPickerOpen(false)} onSelect={handleSelectAsset} />
    </>
  );
}

// ─── Full-Screen Lesson Editor Page ─────────────────────────────────────────

function CopyLessonDialog({
  lesson, currentCourseId, onClose, onCopy,
}: {
  lesson: any;
  currentCourseId: number;
  onClose: () => void;
  onCopy: (targetCourseId: number, targetSectionId: number | null) => void;
}) {
  const { orgId } = useOrgScope();
  const { data: coursesResp1 } = trpc.lmsAdmin.listCourses.useQuery({ status: "all", type: "all", page: 1, pageSize: 200 }, { enabled: !!orgId });
  // Filter to only courses and quizzes (exclude downloads), sorted: current course first
  const courses1 = builderRowsForOrg(coursesResp1?.courses, orgId).filter((c: any) => c.type === "course" || c.type === "quiz").sort((a: any, b: any) => (a.id === currentCourseId ? -1 : b.id === currentCourseId ? 1 : 0));
  const [selectedCourseId, setSelectedCourseId] = useState<number>(currentCourseId);
  const [selectedSectionId, setSelectedSectionId] = useState<number | null>(null);
  const validDestination = courses1.some(course => course.id === selectedCourseId);
  const { data: targetCourse } = trpc.lmsAdmin.getCourse.useQuery({ id: selectedCourseId }, { enabled: validDestination });

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Copy Lesson to Another Course</DialogTitle>
          <DialogDescription>Choose the destination course and section for “{lesson.title}”.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1">
            <label className="text-sm font-medium text-gray-700">Destination Course</label>
            <Select value={String(selectedCourseId)} onValueChange={v => { setSelectedCourseId(Number(v)); setSelectedSectionId(null); }}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select course" />
              </SelectTrigger>
              <SelectContent>
                {(courses1).map((c: any) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    <span className="flex items-center gap-2">
                      <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${c.type === "quiz" ? "bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] text-[var(--org-primary)]" : "bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] text-[var(--org-primary)]"}`}>{c.type === "quiz" ? "Quiz" : "Course"}</span>
                      <span>{c.title}</span>
                      {c.status !== "public" && <span className="text-xs text-gray-400">({c.status})</span>}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-sm font-medium text-gray-700">Destination Section <span className="text-gray-400 font-normal">(optional)</span></label>
            <Select value={selectedSectionId === null ? "__top__" : String(selectedSectionId)} onValueChange={v => setSelectedSectionId(v === "__top__" ? null : Number(v))}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Course level (no section)" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__top__">Course level (no section)</SelectItem>
                {(targetCourse?.sections ?? []).map((s: any) => (
                  <SelectItem key={s.id} value={String(s.id)}>{s.title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className=" hover:" disabled={!validDestination || !targetCourse || targetCourse.orgId !== orgId || (selectedSectionId !== null && !targetCourse.sections?.some((section: any) => section.id === selectedSectionId))} onClick={() => onCopy(selectedCourseId, selectedSectionId)}>
            <Copy className="w-4 h-4 mr-2" /> Copy Lesson
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CopyModuleDialog({
  section, currentCourseId, onClose, onCopy,
}: {
  section: any;
  currentCourseId: number;
  onClose: () => void;
  onCopy: (targetCourseId: number) => void;
}) {
  const { orgId } = useOrgScope();
  const { data: coursesResp2 } = trpc.lmsAdmin.listCourses.useQuery({ status: "all", type: "all", page: 1, pageSize: 200 }, { enabled: !!orgId });
  // Filter to only courses and quizzes (exclude downloads), sorted: current course first
  const courses2 = builderRowsForOrg(coursesResp2?.courses, orgId).filter((c: any) => c.type === "course" || c.type === "quiz").sort((a: any, b: any) => (a.id === currentCourseId ? -1 : b.id === currentCourseId ? 1 : 0));
  const [selectedCourseId, setSelectedCourseId] = useState<number>(currentCourseId);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Copy Module to Another Course</DialogTitle>
          <DialogDescription>
            Copy “{section.title}” and all its {section.lessons?.length ?? 0} lesson(s) to another course.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-1">
            <label className="text-sm font-medium text-gray-700">Destination Course</label>
            <Select value={String(selectedCourseId)} onValueChange={v => setSelectedCourseId(Number(v))}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select course" />
              </SelectTrigger>
              <SelectContent>
                {(courses2).map((c: any) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    <span className="flex items-center gap-2">
                      <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${c.type === "quiz" ? "bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] text-[var(--org-primary)]" : "bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] text-[var(--org-primary)]"}`}>{c.type === "quiz" ? "Quiz" : "Course"}</span>
                      <span>{c.title}</span>
                      {c.status !== "public" && <span className="text-xs text-gray-400">({c.status})</span>}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className=" hover:" disabled={!courses2.some(course => course.id === selectedCourseId)} onClick={() => onCopy(selectedCourseId)}>
            <Copy className="w-4 h-4 mr-2" /> Copy Module
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function LessonEditorPage({ lesson: lessonShallow, onClose, onSaved, onSavedAndClose, prevLesson, nextLesson, onNavigateLesson }: { lesson: any; onClose: () => void; onSaved: () => void; onSavedAndClose?: () => void; prevLesson?: any; nextLesson?: any; onNavigateLesson?: (lesson: any) => void }) {
  const blockEditorRef = React.useRef<import('@/components/LessonBlockEditor').LessonBlockEditorHandle>(null);
  // Fetch the FULL lesson record (including contentBlocks, content, videoContent).
  // The course list view intentionally strips heavy columns for performance, so we
  // must re-fetch the full row here before the editor can render existing blocks.
  const { data: fullLesson, isLoading: lessonLoading, error: lessonError, refetch: refetchLesson } = trpc.lmsAdmin.getLessonAdmin.useQuery(
    { lessonId: lessonShallow.id },
    { enabled: !!lessonShallow.id, staleTime: 0 }
  );
  // Use the full lesson once loaded; fall back to the shallow object while loading
  const lesson = fullLesson ?? lessonShallow;
  const parsedBlocks = React.useMemo(() => parseLessonBuilderBlocks(fullLesson?.contentBlocks), [fullLesson?.contentBlocks]);
  const hydratedLessonRef = useRef<number | null>(null);
  const savingRef = useRef(false);
  const settingsRevisionRef = useRef(0);

  const [activeTab, setActiveTab] = useState<"settings" | "content">("settings");
  const [contentVisited, setContentVisited] = useState(false);
  const [headerSaving, setHeaderSaving] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [contentDirty, setContentDirty] = useState(false);
  const [showDiscardDialog, setShowDiscardDialog] = useState(false);
  const markSettingsDirty = () => { settingsRevisionRef.current += 1; setIsDirty(true); };

  const handleCloseWithConfirm = () => {
    if (headerSaving || update.isPending) return;
    if (isDirty || contentDirty) {
      setShowDiscardDialog(true);
    } else {
      onClose();
    }
  };

  const handleHeaderSave = async (andClose = false) => {
    if (savingRef.current || !fullLesson || parsedBlocks.error) return;
    savingRef.current = true;
    setHeaderSaving(true);
    try {
      // Save both visited tabs atomically; tab visibility must never choose which draft survives.
      await handleSave(andClose);
    } catch {
      // The mutation reports the error; retain both drafts and their dirty state for retry.
    } finally {
      savingRef.current = false;
      setHeaderSaving(false);
    }
  };
  const [title, setTitle] = useState(lesson.title);
  const [lessonType, setLessonType] = useState<"video" | "text" | "quiz" | "download" | "embed" | "video_text">(lesson.type ?? "text");
  const [content, setContent] = useState(lesson.content ?? "");
  const [videoContent, setVideoContent] = useState(lesson.videoContent ?? "");
  const [embedUrl, setEmbedUrl] = useState(lesson.embedUrl ?? "");
  const [previewMode, setPreviewMode] = useState<"none" | "preview" | "preview_hide_after_purchase">(
    (lesson as any).previewMode ?? (lesson.isPreview ? "preview" : "none")
  );
  const [durationMinutes, setDurationMinutes] = useState(String(lesson.durationMinutes ?? ""));
    const [requireVideoCompletion, setRequireVideoCompletion] = useState(lesson.requireVideoCompletion === 1);
  // null = inherit from course default, true = always show, false = always hide
  const [requireManualComplete, setRequireManualComplete] = useState<boolean | null>(
    lesson.requireManualComplete === null || lesson.requireManualComplete === undefined ? null : lesson.requireManualComplete === 1
  );
  const [dripDays, setDripDays] = useState(String(lesson.dripDays ?? ""));
  const [showInstructor, setShowInstructor] = useState<"inherit" | "show" | "hide">(lesson.showInstructor ?? "inherit");
  const [isPrerequisite, setIsPrerequisite] = useState<boolean>(!!lesson.isPrerequisite);
  const [commentsEnabled, setCommentsEnabled] = useState<boolean>(!!(lesson as any).commentsEnabled);
  const [countTowardCompletion, setCountTowardCompletion] = useState<boolean>(lesson.countTowardCompletion !== false && lesson.countTowardCompletion !== 0);
  const [meetingLink, setMeetingLink] = useState<string>((lesson as any).meetingLink ?? "");
  const [liveStartAt, setLiveStartAt] = useState<string>((lesson as any).liveStartAt ? new Date((lesson as any).liveStartAt).toISOString().slice(0, 16) : "");
  const [liveEndAt, setLiveEndAt] = useState<string>((lesson as any).liveEndAt ? new Date((lesson as any).liveEndAt).toISOString().slice(0, 16) : "");
  const [mediaPickerOpen, setMediaPickerOpen] = useState(false);
  const [selectedAsset, setSelectedAsset] = useState<{ id: number; title: string; s3Url: string; mediaType: string } | null>(null);
  const [lessonStatus, setLessonStatus] = useState<"published" | "draft">((lesson as any).lessonStatus ?? "published");

  // Reset all lesson state when navigating to a different lesson
  useEffect(() => {
    hydratedLessonRef.current = null;
    setIsDirty(false);
    setContentDirty(false);
    setContentVisited(false);
    setActiveTab("settings");
    setSelectedAsset(null);
    setTitle(lessonShallow.title ?? "");
    setLessonType(lessonShallow.type ?? "text");
    setContent(lessonShallow.content ?? "");
    setVideoContent(lessonShallow.videoContent ?? "");
    setEmbedUrl(lessonShallow.embedUrl ?? "");
    setPreviewMode((lessonShallow as any).previewMode ?? (lessonShallow.isPreview ? "preview" : "none"));
    setDurationMinutes(String(lessonShallow.durationMinutes ?? ""));
    setRequireVideoCompletion(lessonShallow.requireVideoCompletion === 1);
    setRequireManualComplete(
      lessonShallow.requireManualComplete === null || lessonShallow.requireManualComplete === undefined ? null : lessonShallow.requireManualComplete === 1
    );
    setDripDays(String(lessonShallow.dripDays ?? ""));
    setShowInstructor(lessonShallow.showInstructor ?? "inherit");
    setIsPrerequisite(!!lessonShallow.isPrerequisite);
    setCommentsEnabled(!!(lessonShallow as any).commentsEnabled);
    setCountTowardCompletion(lessonShallow.countTowardCompletion !== false && lessonShallow.countTowardCompletion !== 0);
    setMeetingLink((lessonShallow as any).meetingLink ?? "");
    setLiveStartAt((lessonShallow as any).liveStartAt ? new Date((lessonShallow as any).liveStartAt).toISOString().slice(0, 16) : "");
    setLiveEndAt((lessonShallow as any).liveEndAt ? new Date((lessonShallow as any).liveEndAt).toISOString().slice(0, 16) : "");
    setLessonStatus((lessonShallow as any).lessonStatus ?? "published");
  }, [lessonShallow.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync state when full lesson data arrives (content/videoContent/embedUrl may be empty until then)
  useEffect(() => {
    if (fullLesson?.id === lessonShallow.id && hydratedLessonRef.current !== lessonShallow.id) {
      hydratedLessonRef.current = lessonShallow.id;
      setTitle(fullLesson.title ?? "");
      setLessonType(fullLesson.type ?? "text");
      setContent(fullLesson.content ?? "");
      setVideoContent(fullLesson.videoContent ?? "");
      setEmbedUrl(fullLesson.embedUrl ?? "");
      setPreviewMode(fullLesson.previewMode ?? (fullLesson.isPreview ? "preview" : "none"));
      setDurationMinutes(String(fullLesson.durationMinutes ?? ""));
      setRequireVideoCompletion(fullLesson.requireVideoCompletion === 1);
      setRequireManualComplete(fullLesson.requireManualComplete == null ? null : fullLesson.requireManualComplete === 1);
      setDripDays(String(fullLesson.dripDays ?? ""));
      setShowInstructor(fullLesson.showInstructor ?? "inherit");
      setIsPrerequisite(!!fullLesson.isPrerequisite);
      setCommentsEnabled(!!fullLesson.commentsEnabled);
      setCountTowardCompletion(fullLesson.countTowardCompletion !== false && fullLesson.countTowardCompletion !== 0);
      setMeetingLink(fullLesson.meetingLink ?? "");
      setLessonStatus(fullLesson.lessonStatus ?? "published");
      const localDateTime = (value: unknown) => {
        if (!value) return "";
        const date = new Date(value as string | number);
        return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      };
      setLiveStartAt(localDateTime(fullLesson.liveStartAt));
      setLiveEndAt(localDateTime(fullLesson.liveEndAt));
    }
  }, [fullLesson, lessonShallow.id]);

  // Fetch all lessons in this course for the prerequisite selector
  const { data: courseLessonsData } = trpc.lmsAdmin.getLessonsWithBlocks.useQuery(
    { courseId: lesson.courseId },
    { enabled: !!lesson.courseId }
  );
  // Also fetch all lessons (including those without blocks) — reuse getCourse
  const { data: courseData } = trpc.lmsAdmin.getCourse.useQuery(
    { id: lesson.courseId },
    { enabled: !!lesson.courseId }
  );
  const allCourseLessons = [
    ...(courseData?.topLevelLessons ?? []),
    ...(courseData?.sections ?? []).flatMap((s: any) => s.lessons ?? []),
  ].filter((l: any) => l.id !== lesson.id); // exclude self

  const update = trpc.lmsAdmin.updateLesson.useMutation({
    onSuccess: () => { toast.success("Lesson saved"); },
    onError: e => toast.error(`Error: ${e.message}`),
  });

  const handleSave = async (andClose = false) => {
    const revision = settingsRevisionRef.current;
    const savedBlocks = blockEditorRef.current?.getBlocks();
    await update.mutateAsync({
      id: lesson.id,
      title: title.trim(),
      type: lessonType,
      previewMode,
      durationMinutes: durationMinutes ? parseInt(durationMinutes) : null,
      // Auto-enable requireVideoCompletion when lesson is a prerequisite gate (video lessons only)
      requireVideoCompletion: (isPrerequisite && (lessonType === "video" || lessonType === "video_text")) ? true : requireVideoCompletion,
      requireManualComplete,
      dripDays: dripDays.trim() ? parseInt(dripDays) : null,
      showInstructor,
      isPrerequisite,
      commentsEnabled,
      countTowardCompletion,
      meetingLink: meetingLink.trim() || null,
      liveStartAt: liveStartAt ? new Date(liveStartAt).getTime() : null,
      liveEndAt: liveEndAt ? new Date(liveEndAt).getTime() : null,
      lessonStatus,
      content: (lessonType === "text" || lessonType === "video" || lessonType === "download" || lessonType === "video_text") ? (content || null) : undefined,
      videoContent: lessonType === "video_text" ? (videoContent || null) : undefined,
      embedUrl: lessonType === "embed" ? (embedUrl || null) : undefined,
      mediaAssetId: selectedAsset?.id ?? undefined,
      contentBlocks: savedBlocks ? JSON.stringify(savedBlocks) : undefined,
    });
    const settingsUnchanged = revision === settingsRevisionRef.current;
    const blocksUnchanged = !savedBlocks || blockEditorRef.current?.getBlocks() === savedBlocks;
    if (settingsUnchanged) setIsDirty(false);
    if (blocksUnchanged) setContentDirty(false);
    if (blocksUnchanged) blockEditorRef.current?.markSaved();
    if (andClose && settingsUnchanged && blocksUnchanged && onSavedAndClose) onSavedAndClose();
    else onSaved();
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3 px-3 sm:px-5 py-3 bg-white border-b border-gray-200 shrink-0">
        <button onClick={handleCloseWithConfirm} aria-label="Close lesson editor" className="text-gray-400 hover:text-gray-700 mr-1">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[var(--org-primary)] font-bold text-sm uppercase tracking-wide shrink-0">Edit Lesson</span>
            <span className="text-gray-300 text-sm shrink-0">·</span>
            <span className="text-gray-800 font-semibold text-sm truncate min-w-[15ch] max-w-[40vw]" title={lesson.title}>{lesson.title}</span>
          </div>
        </div>
        {/* Save / Close actions — always visible in header */}
        <div className="flex items-center gap-1.5 shrink-0 mr-2">
          <Button
            size="sm"
            variant="outline"
            className="border-gray-200 text-gray-500 hover:text-gray-800 hover:bg-gray-50 h-7 text-xs"
            onClick={handleCloseWithConfirm}
            title="Close without saving"
          >
            <X className="w-3 h-3 mr-1" /> Close
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="border-[var(--org-primary)] text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_5%,transparent)] h-7 text-xs font-semibold"
            disabled={headerSaving || update.isPending || !fullLesson || !!parsedBlocks.error}
            onClick={() => handleHeaderSave(false)}
          >
            <Save className="w-3 h-3 mr-1" />
            {(headerSaving || update.isPending) ? "Saving..." : "Save"}
          </Button>
          <Button
            size="sm"
            className="bg-[var(--org-primary)] hover:opacity-90 text-white h-7 text-xs font-semibold"
            disabled={headerSaving || update.isPending || !fullLesson || !!parsedBlocks.error}
            onClick={() => handleHeaderSave(true)}
          >
            {(headerSaving || update.isPending) ? "Saving..." : "Save & Close"}
          </Button>
        </div>
        {/* Tab switcher — always rendered with fixed width so prev/next never shift */}
        <div className="flex gap-1 shrink-0">
          <button
            onClick={() => setActiveTab("settings")}
            className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              activeTab === "settings" ? "bg-[var(--org-primary)] text-white" : "text-gray-500 hover:text-gray-800"
            }`}
          >
            Settings
          </button>
          <button
            onClick={() => { setContentVisited(true); setActiveTab("content"); }}
            className={`px-4 py-1.5 rounded-md text-xs font-semibold transition-colors ${
              activeTab === "content" ? "bg-[var(--org-primary)] text-white" : "text-gray-500 hover:text-gray-800"
            }`}
          >
            Lesson Editor
          </button>

        </div>
        {/* Prev / Next lesson navigation — always at far right, never shifts */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => { if (prevLesson && (!(isDirty || contentDirty) || window.confirm("Discard unsaved changes and open another lesson?"))) onNavigateLesson?.(prevLesson); }}
            disabled={!prevLesson || headerSaving || update.isPending}
            title={prevLesson ? `← ${prevLesson.title}` : "No previous lesson"}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-gray-500 hover:text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] border border-gray-200 hover:border-[var(--org-primary)] disabled:opacity-30 disabled:cursor-not-allowed transition-all"
          >
            <ChevronLeft className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden md:inline max-w-[110px] truncate">{prevLesson ? prevLesson.title : "Prev"}</span>
          </button>
          <button
            onClick={() => { if (nextLesson && (!(isDirty || contentDirty) || window.confirm("Discard unsaved changes and open another lesson?"))) onNavigateLesson?.(nextLesson); }}
            disabled={!nextLesson || headerSaving || update.isPending}
            title={nextLesson ? `${nextLesson.title} →` : "No next lesson"}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-gray-500 hover:text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] border border-gray-200 hover:border-[var(--org-primary)] disabled:opacity-30 disabled:cursor-not-allowed transition-all"
          >
            <span className="hidden md:inline max-w-[110px] truncate">{nextLesson ? nextLesson.title : "Next"}</span>
            <ChevronRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>
      </div>

      {/* Tab Content */}
      <>
      {activeTab === "settings" && (
      <div className="flex-1 overflow-y-auto">
      {lessonError && <p role="alert" className="p-4 text-sm text-red-600">{lessonError.message} <button type="button" onClick={() => refetchLesson()}>Retry</button></p>}
      <fieldset disabled={!fullLesson || headerSaving || update.isPending} onChangeCapture={markSettingsDirty} className="max-w-2xl mx-auto px-6 py-6">

        <div className="space-y-4">
          <div>
            <Label className="text-sm">Title</Label>
            <Input value={title} onChange={e => { setTitle(e.target.value); setIsDirty(true); }} className="mt-1" />
          </div>

          {/* Lesson Status — Published / Draft */}
          <div className="flex items-center justify-between border rounded-lg px-4 py-3 bg-gray-50">
            <div>
              <p className="text-sm font-medium text-gray-700">Lesson Status</p>
              <p className="text-xs text-gray-400 mt-0.5">
                {lessonStatus === "published"
                  ? "Visible to enrolled learners."
                  : "Hidden from learners — only admins can see this lesson."}
              </p>
            </div>
            <div className="flex gap-1 ml-4 shrink-0">
              <button
                onClick={() => { setLessonStatus("published"); setIsDirty(true); }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors ${
                  lessonStatus === "published"
                    ? "bg-[var(--org-primary)] text-white border-[var(--org-primary)]"
                    : "border-gray-200 text-gray-500 hover:border-[var(--org-primary)] hover:text-[var(--org-primary)]"
                }`}
              >
                Published
              </button>
              <button
                onClick={() => { setLessonStatus("draft"); setIsDirty(true); }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors ${
                  lessonStatus === "draft"
                    ? "bg-amber-500 text-white border-amber-500"
                    : "border-gray-200 text-gray-500 hover:border-amber-300 hover:text-amber-600"
                }`}
              >
                Draft
              </button>
            </div>
          </div>

          <div>
            <Label className="text-sm">Duration (min)</Label>
            <Input value={durationMinutes} onChange={e => { setDurationMinutes(e.target.value); setIsDirty(true); }} type="number" min="0" className="mt-1" />
          </div>

          {/* Preview mode selector */}
          <div className="border border-[color:color-mix(in_srgb,var(--org-primary)_30%,transparent)] rounded-lg p-4 space-y-3 bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)]">
            <Label className="text-sm font-semibold text-[var(--org-primary)]">Free Preview Setting</Label>
            <Select value={previewMode} onValueChange={(v) => { setPreviewMode(v as typeof previewMode); markSettingsDirty(); }}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Not a preview — enrolled users only</SelectItem>
                <SelectItem value="preview">Free preview — always visible to non-enrolled users</SelectItem>
                <SelectItem value="preview_hide_after_purchase">Free preview → hide after purchase</SelectItem>
              </SelectContent>
            </Select>
            {previewMode === "none" && (
              <p className="text-xs text-gray-500">This lesson is only accessible to enrolled students.</p>
            )}
            {previewMode === "preview" && (
              <p className="text-xs text-[var(--org-primary)]">Non-enrolled users can view this lesson as a free sample. Preview access supersedes drip and prerequisite rules.</p>
            )}
            {previewMode === "preview_hide_after_purchase" && (
              <p className="text-xs text-amber-700">Shown as a free teaser to non-enrolled users. Once a student purchases the course, this lesson is hidden — useful for "before you buy" teasers that shouldn't clutter the course after purchase.</p>
            )}
          </div>


                    {/* Mark Complete override — 3-state: inherit / show / hide */}
          <div className="space-y-1">
            <p className="text-sm font-medium text-gray-700">"Mark Complete" button</p>
            <div className="flex gap-1 border rounded-lg p-1 bg-gray-50 w-fit">
              {([null, true, false] as const).map(v => (
                <button key={String(v)} onClick={() => { setRequireManualComplete(v); markSettingsDirty(); }}
                  className={`px-3 py-1 text-xs rounded-md font-medium transition-colors ${
                    requireManualComplete === v ? "bg-white shadow text-[var(--org-primary)] border border-gray-200" : "text-gray-500 hover:text-gray-700"
                  }`}>
                  {v === null ? "Inherit from course" : v ? "Always show" : "Always hide"}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-400">"Inherit from course" uses the course-level default setting.</p>
          </div>

          {/* Comments toggle */}
          <div className="flex items-center gap-2">
            <Switch checked={commentsEnabled} onCheckedChange={value => { setCommentsEnabled(value); markSettingsDirty(); }} id="edit-comments-enabled" />
            <Label htmlFor="edit-comments-enabled" className="text-sm">Enable student discussion / comments on this lesson</Label>
          </div>
          {/* Count toward completion */}
          <div className="border border-gray-200 rounded-lg p-4 flex items-center justify-between bg-gray-50">
            <div className="space-y-0.5 flex-1 min-w-0 pr-4">
              <p className="text-sm font-semibold text-gray-800">Count toward completion</p>
              <p className="text-xs text-gray-500">When off, this lesson is excluded from the progress percentage and certificate eligibility check. Useful for optional or bonus lessons.</p>
            </div>
            <Switch
              checked={countTowardCompletion}
              onCheckedChange={v => { setCountTowardCompletion(v); setIsDirty(true); }}
              id="edit-count-toward-completion"
              className="shrink-0"
            />
          </div>
          {/* Live meeting link */}
          <div className="border border-[color:color-mix(in_srgb,var(--org-primary)_30%,transparent)] rounded-lg p-4 space-y-2 bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)]">
            <p className="text-sm font-semibold text-gray-700 flex items-center gap-1.5"><Video className="w-4 h-4 text-[var(--org-primary)]" /> Live Meeting Link (Zoom / Teams)</p>
            <p className="text-xs text-gray-500">Paste a Zoom or Teams meeting URL here. A "Join Live" button will appear next to this lesson on the enrolled course overview page only.</p>
            <Input
              type="url"
              value={meetingLink}
              onChange={e => setMeetingLink(e.target.value)}
              placeholder="https://zoom.us/j/... or https://teams.microsoft.com/..."
              className="text-sm"
            />
            {meetingLink && (
              <p className="text-xs text-[var(--org-primary)] flex items-center gap-1">
                <CheckCircle className="w-3 h-3" /> Join Live button will be shown on the course overview
              </p>
            )}
            {/* Scheduled start/end times for time-gated Join Live button */}
            {meetingLink && (
              <div className="space-y-2 pt-2 border-t border-[color:color-mix(in_srgb,var(--org-primary)_30%,transparent)]">
                <p className="text-xs font-medium text-gray-600 flex items-center gap-1"><Clock className="w-3 h-3" /> Schedule (optional — controls when Join Live button is visible)</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label className="text-xs text-gray-500">Session Start</Label>
                    <Input
                      type="datetime-local"
                      value={liveStartAt}
                      onChange={e => setLiveStartAt(e.target.value)}
                      className="text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-gray-500">Session End (optional)</Label>
                    <Input
                      type="datetime-local"
                      value={liveEndAt}
                      onChange={e => setLiveEndAt(e.target.value)}
                      className="text-xs"
                    />
                  </div>
                </div>
                <p className="text-xs text-gray-400">Button appears 15 min before start. If no end time is set, it hides 3 hours after start. Leave both blank to always show the button.</p>
              </div>
            )}
          </div>

          {/* Drip scheduling */}
          <div className="border border-gray-200 rounded-lg p-4 space-y-2 bg-gray-50">
            <p className="text-sm font-semibold text-gray-700 flex items-center gap-1.5"><Clock className="w-4 h-4 text-[var(--org-primary)]" /> Drip Schedule</p>
            <p className="text-xs text-gray-500">Optionally lock this lesson until a set number of days after enrollment. Leave blank to inherit section drip or be available immediately.</p>
            <div className="flex items-center gap-2">
              <Input
                type="number"
                min="0"
                value={dripDays}
                onChange={e => setDripDays(e.target.value)}
                placeholder="e.g. 3"
                className="w-28"
              />
              <span className="text-sm text-gray-500">days after enrollment</span>
              {dripDays && parseInt(dripDays) > 0 && (
                <button className="text-xs text-red-500 hover:text-red-700 underline ml-2" onClick={() => setDripDays("")}>Clear</button>
              )}
            </div>
            {dripDays && parseInt(dripDays) > 0 && (
              <p className="text-xs text-[var(--org-primary)]">Students enrolled today will unlock this lesson on day {dripDays}.</p>
            )}
          </div>
          {/* Instructor display override */}
          <div className="border border-gray-200 rounded-lg p-4 space-y-2 bg-gray-50">
            <p className="text-sm font-semibold text-gray-700 flex items-center gap-1.5">
              <User className="w-4 h-4 text-[var(--org-primary)]" /> Instructor Panel
            </p>
            <p className="text-xs text-gray-500">Override the course-level instructor panel setting for this specific lesson.</p>
            <Select value={showInstructor} onValueChange={(v: any) => { setShowInstructor(v); markSettingsDirty(); }}>
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="inherit">Inherit from course</SelectItem>
                <SelectItem value="show">Always show</SelectItem>
                <SelectItem value="hide">Always hide</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Prerequisite gate */}
          <div className="border border-orange-200 rounded-lg p-4 space-y-3 bg-orange-50">
            <p className="text-sm font-semibold text-orange-800 flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-orange-500" /> Prerequisite Gate
            </p>
            <div className="flex items-center gap-2">
              <Switch
                checked={isPrerequisite}
                onCheckedChange={v => {
                  setIsPrerequisite(v);
                  markSettingsDirty();
                  // Auto-enable requireVideoCompletion for video lessons when marked as prerequisite
                  void v;
                }}
                id="edit-is-prerequisite"
              />
              <Label htmlFor="edit-is-prerequisite" className="text-sm font-medium text-orange-900">Mark this lesson as a prerequisite</Label>
            </div>
            {isPrerequisite ? (
              <div className="text-xs text-orange-700 bg-orange-100 rounded-md px-3 py-2 space-y-1">
                <p className="font-semibold">🔒 Prerequisite gate active</p>
                <p>All lessons that appear <strong>after</strong> this one in the course will be locked until this lesson is completed.</p>
                {!requireManualComplete && (
                  <p className="text-orange-600">If no Mark Complete button is shown, the gate will be satisfied when the student <strong>opens</strong> this lesson.</p>
                )}
              </div>
            ) : (
              <p className="text-xs text-gray-500">When enabled, all subsequent lessons in the course are locked until this lesson is completed (or opened, if no Mark Complete button).</p>
            )}
          </div>

          {/* Effects section */}
          <div className="border-t pt-4">
            <p className="text-sm font-semibold text-[var(--org-primary)] mb-3 flex items-center gap-1.5"><Sparkles className="h-4 w-4" /> Lesson Effect</p>
            <LessonEffectEditor
              key={`effect-${lesson.id}`}
              lessonId={lesson.id}
              initialData={{
                effectEnabled: lesson.effectEnabled,
                effectTrigger: lesson.effectTrigger,
                effectBannerText: lesson.effectBannerText,
                effectBannerBgColor: lesson.effectBannerBgColor,
                effectBannerTextColor: lesson.effectBannerTextColor,
                effectBannerDuration: lesson.effectBannerDuration ?? 5,
                effectSound: lesson.effectSound,
                effectSoundUrl: lesson.effectSoundUrl,
                effectConfetti: lesson.effectConfetti,
                effectConfettiColors: lesson.effectConfettiColors,
                effectConfettiMode: (lesson as any).effectConfettiMode ?? "fall",
              }}
              onSaved={onSaved}
            />
          </div>
        </div>

      </fieldset>
      </div>
      )}

      {/* Lesson Editor Tab */}
      {contentVisited && (
        <div className={activeTab === "content" ? "flex-1 overflow-hidden flex flex-col" : "hidden"}>
          {/* Sub-toolbar: canvas actions */}
          <div className="flex flex-wrap items-center gap-2 px-4 py-2 bg-gray-50 border-b border-gray-200 shrink-0">
            <Button
              size="sm"
              className="bg-[var(--org-primary)] hover:opacity-90 text-white h-7 text-xs font-semibold"
              onClick={() => blockEditorRef.current?.openAddBlock()}
            >
              <Plus className="w-3 h-3 mr-1" /> Add Block
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="border-[var(--org-primary)] text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_5%,transparent)] h-7 text-xs font-semibold"
              onClick={() => blockEditorRef.current?.openSaveLessonTemplate()}
            >
              <LayoutTemplate className="w-3 h-3 mr-1" /> Save as Template
            </Button>
          </div>
          {lessonError || parsedBlocks.error ? (
            <div role="alert" className="p-4 text-sm text-red-600">{parsedBlocks.error || lessonError?.message}<Button variant="outline" size="sm" onClick={() => refetchLesson()}>Retry</Button></div>
          ) : !fullLesson ? (
            <div className="flex items-center justify-center flex-1 gap-2 text-gray-400">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-sm">Loading lesson content...</span>
            </div>
          ) : (
            <LessonBlockEditor
              ref={blockEditorRef}
              key={`blocks-${lesson.id}`}
              lessonId={lesson.id}
              courseId={lesson.courseId}
              courseSlug={courseData?.slug ?? ""}
              lessonTitle={lesson.title}
              initialBlocks={parsedBlocks.blocks}
              onDirtyChange={setContentDirty}
              parentSaving={headerSaving}
              onAutoSave={async () => {
                if (savingRef.current) throw new Error("A lesson save is already in progress");
                savingRef.current = true;
                setHeaderSaving(true);
                try { await handleSave(false); }
                finally { savingRef.current = false; setHeaderSaving(false); }
              }}
              onClose={() => setActiveTab("settings")}
              onSaved={onSaved}
              onSavedAndClose={onSaved}
              prevLesson={prevLesson}
              nextLesson={nextLesson}
              onNavigateLesson={target => { if (!(isDirty || contentDirty) || window.confirm("Discard unsaved changes and open another lesson?")) onNavigateLesson?.(target); }}
              embedded
            />
          )}
        </div>
      )}


      </>
      <MediaPickerDialog open={mediaPickerOpen} onClose={() => setMediaPickerOpen(false)} onSelect={asset => { setSelectedAsset(asset); setContent(asset.s3Url); markSettingsDirty(); }} />

      {/* Discard changes confirmation dialog */}
      <Dialog open={showDiscardDialog} onOpenChange={setShowDiscardDialog}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-500" /> Discard unsaved changes?
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-gray-600 py-2">You have unsaved changes to this lesson. If you close now, your changes will be lost.</p>
          <div className="flex gap-2 justify-end pt-2">
            <Button variant="outline" size="sm" onClick={() => setShowDiscardDialog(false)}>Keep Editing</Button>
            <Button size="sm" variant="outline" className="border-red-300 text-red-600 hover:bg-red-50" onClick={() => { setShowDiscardDialog(false); setIsDirty(false); onClose(); }}>Discard &amp; Close</Button>
            <Button size="sm" className=" hover:" onClick={() => { setShowDiscardDialog(false); handleHeaderSave(true); }}>Save &amp; Close</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── Quiz Builder Inline (embedded in LessonEditorPage Quiz tab) ─────────────

function QuizBuilderInline({ lesson, courseId }: { lesson: any; courseId?: number }) {
  const { data: quiz, isLoading: quizLoading, refetch } = trpc.lmsAdmin.getQuiz.useQuery({ lessonId: lesson.id });
  const [addingQuestion, setAddingQuestion] = useState(false);
  const [newQ, setNewQ] = useState({ question: "", type: "mcq" as "mcq" | "truefalse", options: ["", "", "", ""], correctAnswer: "", explanation: "" });

  // AI Generate state
  const [showAIPanel, setShowAIPanel] = useState(false);
  const [aiTopic, setAITopic] = useState("");
  const [aiCount, setAICount] = useState(10);
  const [aiDifficulty, setAIDifficulty] = useState<"beginner" | "intermediate" | "advanced">("intermediate");
  const [aiQType, setAIQType] = useState<"mcq" | "truefalse" | "mixed">("mcq");
  const [aiPreview, setAIPreview] = useState<Array<{ question: string; type: string; options: string[]; correctAnswer: string; explanation: string; selected: boolean }> | null>(null);
  const [selectedLessonIds, setSelectedLessonIds] = useState<number[]>([]);
  const [useFromLessons, setUseFromLessons] = useState(false);

  // Fetch course lessons for the lesson selector
  const { data: courseLessonList } = trpc.lmsAdmin.listCourseLessons.useQuery(
    { courseId: courseId! },
    { enabled: !!courseId && showAIPanel }
  );

  const updateQuiz = trpc.lmsAdmin.updateQuiz.useMutation({ onSuccess: () => { toast.success("Quiz settings saved"); refetch(); } });
  const addQuestion = trpc.lmsAdmin.addQuestion.useMutation({
    onSuccess: () => { toast.success("Question added"); setAddingQuestion(false); setNewQ({ question: "", type: "mcq", options: ["", "", "", ""], correctAnswer: "", explanation: "" }); refetch(); },
    onError: e => toast.error(`Error: ${e.message}`),
  });
  const deleteQuestion = trpc.lmsAdmin.deleteQuestion.useMutation({ onSuccess: () => refetch() });
  const aiGenerate = trpc.lmsAdmin.aiGenerateQuizQuestions.useMutation({
    onSuccess: (data) => { setAIPreview(data.questions.map(q => ({ ...q, selected: true }))); },
    onError: e => toast.error(`AI error: ${e.message}`),
  });
  const bulkInsert = trpc.lmsAdmin.bulkInsertQuizQuestions.useMutation({
    onSuccess: (data) => {
      toast.success(`${data.inserted} question${data.inserted === 1 ? "" : "s"} added`);
      setShowAIPanel(false);
      setAIPreview(null);
      setAITopic("");
      refetch();
    },
    onError: e => toast.error(`Error: ${e.message}`),
  });

  if (quizLoading) return <div className="flex items-center justify-center py-12 gap-2 text-gray-400 text-sm"><Loader2 className="w-4 h-4 animate-spin" /> Loading quiz...</div>;
  if (!quiz) return <div className="text-gray-400 text-sm py-8 text-center">No quiz found. Please try refreshing.</div>;

  return (
    <div className="space-y-5">
      {/* Quiz settings */}
      <div className="flex flex-wrap gap-4 p-4 bg-gray-50 rounded-lg border border-gray-200">
        <div className="flex items-center gap-2">
          <Label className="text-sm whitespace-nowrap">Passing score:</Label>
          <Input type="number" min="0" max="100" defaultValue={quiz.passingScore} className="w-16 h-7 text-sm text-center"
            onBlur={e => updateQuiz.mutate({ lessonId: lesson.id, passingScore: parseInt(e.target.value) })} />
          <span className="text-sm text-gray-500">%</span>
        </div>
        <div className="flex items-center gap-2">
          <Switch defaultChecked={quiz.allowRetakes} onCheckedChange={v => updateQuiz.mutate({ lessonId: lesson.id, allowRetakes: v })} id="inline-retakes" />
          <Label htmlFor="inline-retakes" className="text-sm">Allow retakes</Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch defaultChecked={quiz.showCorrectAnswers} onCheckedChange={v => updateQuiz.mutate({ lessonId: lesson.id, showCorrectAnswers: v })} id="inline-show-answers" />
          <Label htmlFor="inline-show-answers" className="text-sm">Show correct answers</Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch defaultChecked={!!(quiz as any).requirePassingToProgress} onCheckedChange={v => updateQuiz.mutate({ lessonId: lesson.id, requirePassingToProgress: v })} id="inline-require-passing" />
          <Label htmlFor="inline-require-passing" className="text-sm">Require passing to progress</Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch defaultChecked={!!(quiz as any).randomizeQuestions} onCheckedChange={v => updateQuiz.mutate({ lessonId: lesson.id, randomizeQuestions: v })} id="inline-rand-q" />
          <Label htmlFor="inline-rand-q" className="text-sm">Randomize questions</Label>
        </div>
        <div className="flex items-center gap-2">
          <Switch defaultChecked={!!(quiz as any).randomizeAnswers} onCheckedChange={v => updateQuiz.mutate({ lessonId: lesson.id, randomizeAnswers: v })} id="inline-rand-a" />
          <Label htmlFor="inline-rand-a" className="text-sm">Randomize answers</Label>
        </div>
        <div className="ml-auto">
          <Button size="sm" variant="outline" className="border-[var(--org-primary)] text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_5%,transparent)] gap-1.5" onClick={() => { setAIPreview(null); setShowAIPanel(p => !p); }}>
            <Sparkles className="w-3.5 h-3.5" /> AI Generate
          </Button>
        </div>
      </div>

      {/* AI Generate Panel */}
      {showAIPanel && (
        <div className="border border-[var(--org-primary)] rounded-xl p-5 bg-[color:color-mix(in_srgb,var(--org-primary)_6%,transparent)] space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[var(--org-primary)] flex items-center gap-2"><Sparkles className="w-4 h-4" /> AI Question Generator</h3>
            {courseId && <span className="text-xs text-[var(--org-primary)] bg-[color:color-mix(in_srgb,var(--org-primary)_15%,transparent)] px-2 py-0.5 rounded-full">Course context enabled</span>}
          </div>

          {!aiPreview ? (
            <div className="space-y-4">
              <div>
                <Label className="text-sm font-medium">Topic {!(useFromLessons && selectedLessonIds.length > 0) && <span className="text-red-500">*</span>}</Label>
                <Input value={aiTopic} onChange={e => setAITopic(e.target.value)} placeholder="e.g. Doppler physics, DVT diagnosis criteria, Normal fetal echo anatomy" className="mt-1" />
                <p className="text-xs text-gray-500 mt-1">{useFromLessons && selectedLessonIds.length > 0 ? "Optional when lessons are selected — the AI will use lesson content as context." : "Be specific — the AI will generate clinically accurate questions tailored to your topic."}</p>
              </div>
              {courseId && courseLessonList && courseLessonList.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Switch id="use-lessons" checked={useFromLessons} onCheckedChange={v => { setUseFromLessons(v); if (!v) setSelectedLessonIds([]); }} />
                    <Label htmlFor="use-lessons" className="text-sm font-medium cursor-pointer">Generate from specific lesson content</Label>
                  </div>
                  {useFromLessons && (
                    <div className="border border-[color:color-mix(in_srgb,var(--org-primary)_35%,transparent)] rounded-lg p-3 bg-white space-y-1 max-h-48 overflow-y-auto">
                      <div className="flex gap-2 mb-2">
                        <Button size="sm" variant="ghost" className="text-xs h-6 px-2" onClick={() => setSelectedLessonIds(courseLessonList.map(l => l.id))}>Select All</Button>
                        <Button size="sm" variant="ghost" className="text-xs h-6 px-2" onClick={() => setSelectedLessonIds([])}>Clear</Button>
                        <span className="text-xs text-gray-500 ml-auto self-center">{selectedLessonIds.length} selected</span>
                      </div>
                      {courseLessonList.map(l => (
                        <label key={l.id} className="flex items-center gap-2 cursor-pointer hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] rounded px-1 py-0.5">
                          <input type="checkbox" className="rounded" checked={selectedLessonIds.includes(l.id)} onChange={e => setSelectedLessonIds(prev => e.target.checked ? [...prev, l.id] : prev.filter(id => id !== l.id))} />
                          <span className="text-sm text-gray-700 truncate">{l.title}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label className="text-sm font-medium">Number of Questions</Label>
                  <Select value={String(aiCount)} onValueChange={v => setAICount(Number(v))}>
                    <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {[5, 10, 15, 20, 25, 30, 40, 50].map(n => (
                        <SelectItem key={n} value={String(n)}>{n} questions</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-sm font-medium">Difficulty</Label>
                  <Select value={aiDifficulty} onValueChange={v => setAIDifficulty(v as any)}>
                    <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="beginner">Beginner</SelectItem>
                      <SelectItem value="intermediate">Intermediate</SelectItem>
                      <SelectItem value="advanced">Advanced</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-sm font-medium">Question Type</Label>
                  <Select value={aiQType} onValueChange={v => setAIQType(v as any)}>
                    <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mcq">Multiple Choice</SelectItem>
                      <SelectItem value="truefalse">True / False</SelectItem>
                      <SelectItem value="mixed">Mixed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setShowAIPanel(false)}>Cancel</Button>
                <Button
                  className="bg-[var(--org-primary)] hover:opacity-90 text-white gap-2"
                  size="sm"
                  disabled={(!aiTopic.trim() && !(useFromLessons && selectedLessonIds.length > 0)) || aiGenerate.isPending}
                  onClick={() => aiGenerate.mutate({ quizId: quiz.id, topic: aiTopic.trim() || "based on selected lesson content", count: aiCount, difficulty: aiDifficulty, questionType: aiQType, courseId, lessonIds: useFromLessons && selectedLessonIds.length > 0 ? selectedLessonIds : undefined })}
                >
                  {aiGenerate.isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating...</> : <><Sparkles className="w-4 h-4" /> Generate {aiCount} Questions</>}
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-gray-600">{aiPreview.filter(q => q.selected).length} of {aiPreview.length} questions selected</p>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" className="text-xs h-7" onClick={() => setAIPreview(p => p!.map(q => ({ ...q, selected: true })))}>Select All</Button>
                  <Button size="sm" variant="ghost" className="text-xs h-7" onClick={() => setAIPreview(p => p!.map(q => ({ ...q, selected: false })))}>Deselect All</Button>
                  <Button size="sm" variant="ghost" className="text-xs h-7 text-[var(--org-primary)]" onClick={() => setAIPreview(null)}>← Back</Button>
                </div>
              </div>
              <div className="space-y-3 max-h-[40vh] overflow-y-auto pr-1">
                {aiPreview.map((q, qi) => (
                  <div key={qi} className={`border rounded-lg p-3 cursor-pointer transition-colors ${q.selected ? "border-[var(--org-primary)] bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)]" : "border-gray-200 bg-white opacity-60"}`}
                    onClick={() => setAIPreview(p => p!.map((item, i) => i === qi ? { ...item, selected: !item.selected } : item))}>
                    <div className="flex items-start gap-2">
                      <div className={`mt-0.5 w-4 h-4 rounded border flex-shrink-0 flex items-center justify-center text-xs ${q.selected ? "bg-[var(--org-primary)] border-[var(--org-primary)] text-white" : "border-gray-300"}`}>{q.selected ? "✓" : ""}</div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-800">{qi + 1}. {q.question}</p>
                        <div className="mt-1.5 space-y-0.5">
                          {(q.options ?? []).map((opt: string) => (
                            <p key={opt} className={`text-xs px-2 py-0.5 rounded ${opt === q.correctAnswer ? "bg-green-100 text-green-700 font-medium" : "text-gray-500"}`}>{opt === q.correctAnswer ? "✓ " : "○ "}{opt}</p>
                          ))}
                        </div>
                        {q.explanation && <p className="text-xs text-gray-400 mt-1 italic">{q.explanation}</p>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => { setShowAIPanel(false); setAIPreview(null); }}>Cancel</Button>
                <Button
                  className="bg-[var(--org-primary)] hover:opacity-90 text-white gap-2"
                  size="sm"
                  disabled={aiPreview.filter(q => q.selected).length === 0 || bulkInsert.isPending}
                  onClick={() => bulkInsert.mutate({
                    quizId: quiz.id,
                    questions: aiPreview.filter(q => q.selected).map(({ selected: _s, ...q }) => ({
                      question: q.question, type: q.type as "mcq" | "truefalse", options: q.options, correctAnswer: q.correctAnswer, explanation: q.explanation,
                    })),
                  })}
                >
                  {bulkInsert.isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Inserting...</> : <>Add {aiPreview.filter(q => q.selected).length} Questions to Quiz</>}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Questions list */}
      <div className="space-y-3">
        {(quiz.questions ?? []).map((q: any, qi: number) => {
          const options = q.options ? JSON.parse(q.options) : [];
          return (
            <div key={q.id} className="border border-gray-200 rounded-lg p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-gray-800">{qi + 1}. {q.question}</p>
                <Button size="sm" variant="ghost" className="h-6 text-red-400 flex-shrink-0" onClick={() => deleteQuestion.mutate({ id: q.id })}>
                  <Trash2 className="w-3 h-3" />
                </Button>
              </div>
              {options.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {options.map((opt: string) => (
                    <li key={opt} className={`text-xs px-2 py-1 rounded ${opt === q.correctAnswer ? "bg-green-50 text-green-700 font-medium" : "text-gray-500"}`}>
                      {opt === q.correctAnswer ? "✓ " : "○ "}{opt}
                    </li>
                  ))}
                </ul>
              )}
              {q.explanation && <p className="text-xs text-gray-400 mt-1 italic">{q.explanation}</p>}
            </div>
          );
        })}
      </div>

      {/* Add question */}
      {addingQuestion ? (
        <div className="border border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] rounded-lg p-4 space-y-3 bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]">
          <div>
            <Label className="text-sm">Question *</Label>
            <Input value={newQ.question} onChange={e => setNewQ(q => ({ ...q, question: e.target.value }))} className="mt-1" />
          </div>
          <div>
            <Label className="text-sm">Type</Label>
            <Select value={newQ.type} onValueChange={v => setNewQ(q => ({ ...q, type: v as any }))}>
              <SelectTrigger className="mt-1 w-36 h-8 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="mcq">Multiple Choice</SelectItem>
                <SelectItem value="truefalse">True / False</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {newQ.type === "mcq" && (
            <div className="space-y-2">
              <Label className="text-sm">Options</Label>
              {newQ.options.map((opt, oi) => (
                <Input key={oi} value={opt} onChange={e => setNewQ(q => { const o = [...q.options]; o[oi] = e.target.value; return { ...q, options: o }; })} placeholder={`Option ${oi + 1}`} className="h-8 text-sm" />
              ))}
            </div>
          )}
          <div>
            <Label className="text-sm">Correct Answer *</Label>
            {newQ.type === "truefalse" ? (
              <Select value={newQ.correctAnswer} onValueChange={v => setNewQ(q => ({ ...q, correctAnswer: v }))}>
                <SelectTrigger className="mt-1 w-32 h-8 text-sm"><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="True">True</SelectItem>
                  <SelectItem value="False">False</SelectItem>
                </SelectContent>
              </Select>
            ) : (
              <Input value={newQ.correctAnswer} onChange={e => setNewQ(q => ({ ...q, correctAnswer: e.target.value }))} placeholder="Must match one of the options exactly" className="mt-1" />
            )}
          </div>
          <div>
            <Label className="text-sm">Explanation (optional)</Label>
            <Input value={newQ.explanation} onChange={e => setNewQ(q => ({ ...q, explanation: e.target.value }))} className="mt-1" />
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setAddingQuestion(false)}>Cancel</Button>
            <Button size="sm" className=" hover:" disabled={!newQ.question.trim() || !newQ.correctAnswer.trim() || addQuestion.isPending}
              onClick={() => addQuestion.mutate({
                quizId: quiz.id, question: newQ.question.trim(), type: newQ.type,
                options: newQ.type === "mcq" ? newQ.options.filter(o => o.trim()) : undefined,
                correctAnswer: newQ.correctAnswer.trim(), explanation: newQ.explanation.trim() || undefined,
                position: (quiz.questions?.length ?? 0),
              })}>
              {addQuestion.isPending ? "Adding..." : "Add Question"}
            </Button>
          </div>
        </div>
      ) : (
        <Button size="sm" variant="outline" className="border-dashed border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]" onClick={() => setAddingQuestion(true)}>
          <Plus className="w-4 h-4 mr-1" /> Add Question
        </Button>
      )}
    </div>
  );
}

// ─── Quiz Builder Dialog ──────────────────────────────────────────────────────

function QuizBuilderDialog({ lesson, onClose }: { lesson: any; onClose: () => void }) {
  const courseId: number | undefined = lesson.courseId ?? undefined;
  const { data: quiz, refetch } = trpc.lmsAdmin.getQuiz.useQuery({ lessonId: lesson.id });
  const [addingQuestion, setAddingQuestion] = useState(false);
  const [newQ, setNewQ] = useState({ question: "", type: "mcq" as "mcq" | "truefalse", options: ["", "", "", ""], correctAnswer: "", explanation: "" });

  // AI Generate state
  const [showAIDialog, setShowAIDialog] = useState(false);
  const [aiTopic, setAITopic] = useState("");
  const [aiCount, setAICount] = useState(10);
  const [aiDifficulty, setAIDifficulty] = useState<"beginner" | "intermediate" | "advanced">("intermediate");
  const [aiQType, setAIQType] = useState<"mcq" | "truefalse" | "mixed">("mcq");
  const [aiPreview, setAIPreview] = useState<Array<{ question: string; type: string; options: string[]; correctAnswer: string; explanation: string; selected: boolean }> | null>(null);
  const [useFromLessons, setUseFromLessons] = useState(false);
  const [selectedLessonIds, setSelectedLessonIds] = useState<number[]>([]);

  // Fetch course lessons for lesson selector
  const { data: courseLessonList } = trpc.lmsAdmin.listCourseLessons.useQuery(
    { courseId: courseId! },
    { enabled: !!courseId && showAIDialog }
  );

  const updateQuiz = trpc.lmsAdmin.updateQuiz.useMutation({ onSuccess: () => { toast.success("Quiz settings saved"); refetch(); } });
  const addQuestion = trpc.lmsAdmin.addQuestion.useMutation({
    onSuccess: () => { toast.success("Question added"); setAddingQuestion(false); setNewQ({ question: "", type: "mcq", options: ["", "", "", ""], correctAnswer: "", explanation: "" }); refetch(); },
    onError: e => toast.error(`Error: ${e.message}`),
  });
  const deleteQuestion = trpc.lmsAdmin.deleteQuestion.useMutation({ onSuccess: () => refetch() });

  const aiGenerate = trpc.lmsAdmin.aiGenerateQuizQuestions.useMutation({
    onSuccess: (data) => {
      setAIPreview(data.questions.map(q => ({ ...q, selected: true })));
    },
    onError: e => toast.error(`AI error: ${e.message}`),
  });

  const bulkInsert = trpc.lmsAdmin.bulkInsertQuizQuestions.useMutation({
    onSuccess: (data) => {
      toast.success(`${data.inserted} question${data.inserted === 1 ? "" : "s"} added`);
      setShowAIDialog(false);
      setAIPreview(null);
      setAITopic("");
      setUseFromLessons(false);
      setSelectedLessonIds([]);
      refetch();
    },
    onError: e => toast.error(`Error: ${e.message}`),
  });

  return (
    <>
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle>Quiz Builder — {lesson.title}</DialogTitle>
            <Button size="sm" variant="outline" className="border-[var(--org-primary)] text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_5%,transparent)] gap-1.5" onClick={() => { setAIPreview(null); setShowAIDialog(true); }}>
              <Sparkles className="w-3.5 h-3.5" /> AI Generate
            </Button>
          </div>
        </DialogHeader>

        {quiz && (
          <div className="space-y-5">
            {/* Quiz settings */}
            <div className="flex flex-wrap gap-4 p-4 bg-gray-50 rounded-lg">
              <div className="flex items-center gap-2">
                <Label className="text-sm whitespace-nowrap">Passing score:</Label>
                <Input type="number" min="0" max="100" defaultValue={quiz.passingScore} className="w-16 h-7 text-sm text-center"
                  onBlur={e => updateQuiz.mutate({ lessonId: lesson.id, passingScore: parseInt(e.target.value) })} />
                <span className="text-sm text-gray-500">%</span>
              </div>
              <div className="flex items-center gap-2">
                <Switch defaultChecked={quiz.allowRetakes} onCheckedChange={v => updateQuiz.mutate({ lessonId: lesson.id, allowRetakes: v })} id="retakes" />
                <Label htmlFor="retakes" className="text-sm">Allow retakes</Label>
              </div>
              <div className="flex items-center gap-2">
                <Switch defaultChecked={quiz.showCorrectAnswers} onCheckedChange={v => updateQuiz.mutate({ lessonId: lesson.id, showCorrectAnswers: v })} id="show-answers" />
                <Label htmlFor="show-answers" className="text-sm">Show correct answers</Label>
              </div>
            </div>

            {/* Questions */}
            <div className="space-y-3">
              {(quiz.questions ?? []).map((q: any, qi: number) => {
                const options = q.options ? JSON.parse(q.options) : [];
                return (
                  <div key={q.id} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-medium text-gray-800">{qi + 1}. {q.question}</p>
                      <Button size="sm" variant="ghost" className="h-6 text-red-400 flex-shrink-0" onClick={() => deleteQuestion.mutate({ id: q.id })}>
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                    {options.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {options.map((opt: string) => (
                          <li key={opt} className={`text-xs px-2 py-1 rounded ${opt === q.correctAnswer ? "bg-green-50 text-green-700 font-medium" : "text-gray-500"}`}>
                            {opt === q.correctAnswer ? "✓ " : "○ "}{opt}
                          </li>
                        ))}
                      </ul>
                    )}
                    {q.explanation && <p className="text-xs text-gray-400 mt-1 italic">{q.explanation}</p>}
                  </div>
                );
              })}
            </div>

            {/* Add question */}
            {addingQuestion ? (
              <div className="border border-[var(--org-primary)] rounded-lg p-4 space-y-3 bg-[color:color-mix(in_srgb,var(--org-primary)_6%,transparent)]">
                <div>
                  <Label className="text-sm">Question *</Label>
                  <Input value={newQ.question} onChange={e => setNewQ(q => ({ ...q, question: e.target.value }))} className="mt-1" />
                </div>
                <div>
                  <Label className="text-sm">Type</Label>
                  <Select value={newQ.type} onValueChange={v => setNewQ(q => ({ ...q, type: v as any }))}>
                    <SelectTrigger className="mt-1 w-36 h-8 text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mcq">Multiple Choice</SelectItem>
                      <SelectItem value="truefalse">True / False</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {newQ.type === "mcq" && (
                  <div className="space-y-2">
                    <Label className="text-sm">Options</Label>
                    {newQ.options.map((opt, oi) => (
                      <Input key={oi} value={opt} onChange={e => setNewQ(q => { const o = [...q.options]; o[oi] = e.target.value; return { ...q, options: o }; })} placeholder={`Option ${oi + 1}`} className="h-8 text-sm" />
                    ))}
                  </div>
                )}
                <div>
                  <Label className="text-sm">Correct Answer *</Label>
                  {newQ.type === "truefalse" ? (
                    <Select value={newQ.correctAnswer} onValueChange={v => setNewQ(q => ({ ...q, correctAnswer: v }))}>
                      <SelectTrigger className="mt-1 w-32 h-8 text-sm"><SelectValue placeholder="Select" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="True">True</SelectItem>
                        <SelectItem value="False">False</SelectItem>
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input value={newQ.correctAnswer} onChange={e => setNewQ(q => ({ ...q, correctAnswer: e.target.value }))} placeholder="Must match one of the options exactly" className="mt-1" />
                  )}
                </div>
                <div>
                  <Label className="text-sm">Explanation (optional)</Label>
                  <Input value={newQ.explanation} onChange={e => setNewQ(q => ({ ...q, explanation: e.target.value }))} className="mt-1" />
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => setAddingQuestion(false)}>Cancel</Button>
                  <Button size="sm" className=" hover:" disabled={!newQ.question.trim() || !newQ.correctAnswer.trim() || addQuestion.isPending}
                    onClick={() => addQuestion.mutate({
                      quizId: quiz.id, question: newQ.question.trim(), type: newQ.type,
                      options: newQ.type === "mcq" ? newQ.options.filter(o => o.trim()) : undefined,
                      correctAnswer: newQ.correctAnswer.trim(), explanation: newQ.explanation.trim() || undefined,
                      position: (quiz.questions?.length ?? 0),
                    })}>
                    {addQuestion.isPending ? "Adding..." : "Add Question"}
                  </Button>
                </div>
              </div>
            ) : (
              <Button size="sm" variant="outline" className="border-dashed border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]" onClick={() => setAddingQuestion(true)}>
                <Plus className="w-4 h-4 mr-1" /> Add Question
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>

    {/* AI Generate Dialog */}
    {showAIDialog && quiz && (
      <Dialog open={true} onOpenChange={() => { setShowAIDialog(false); setAIPreview(null); setUseFromLessons(false); setSelectedLessonIds([]); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--org-primary)]" /> AI Generate Questions
            </DialogTitle>
          </DialogHeader>

          {!aiPreview ? (
            <div className="space-y-4">
              <div>
                <Label className="text-sm font-medium">Topic {!(useFromLessons && selectedLessonIds.length > 0) && <span className="text-red-500">*</span>}</Label>
                <Input
                  value={aiTopic}
                  onChange={e => setAITopic(e.target.value)}
                  placeholder="e.g. Doppler physics in vascular ultrasound, Normal fetal echo anatomy, DVT diagnosis criteria"
                  className="mt-1"
                />
                <p className="text-xs text-gray-400 mt-1">{useFromLessons && selectedLessonIds.length > 0 ? "Optional when lessons are selected — AI will use lesson content as context." : "Be specific — the AI will generate clinically accurate questions tailored to your topic."}</p>
              </div>

              {courseId && courseLessonList && courseLessonList.length > 0 && (
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Switch id="dlg-use-lessons" checked={useFromLessons} onCheckedChange={v => { setUseFromLessons(v); if (!v) setSelectedLessonIds([]); }} />
                    <Label htmlFor="dlg-use-lessons" className="text-sm font-medium cursor-pointer">Generate from specific lesson content</Label>
                  </div>
                  {useFromLessons && (
                    <div className="border border-[color:color-mix(in_srgb,var(--org-primary)_35%,transparent)] rounded-lg p-3 bg-white space-y-1 max-h-48 overflow-y-auto">
                      <div className="flex gap-2 mb-2">
                        <Button size="sm" variant="ghost" className="text-xs h-6 px-2" onClick={() => setSelectedLessonIds(courseLessonList.map(l => l.id))}>Select All</Button>
                        <Button size="sm" variant="ghost" className="text-xs h-6 px-2" onClick={() => setSelectedLessonIds([])}>Clear</Button>
                        <span className="text-xs text-gray-500 ml-auto self-center">{selectedLessonIds.length} selected</span>
                      </div>
                      {courseLessonList.map(l => (
                        <label key={l.id} className="flex items-center gap-2 cursor-pointer hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] rounded px-1 py-0.5">
                          <input type="checkbox" className="rounded" checked={selectedLessonIds.includes(l.id)} onChange={e => setSelectedLessonIds(prev => e.target.checked ? [...prev, l.id] : prev.filter(id => id !== l.id))} />
                          <span className="text-sm text-gray-700 truncate">{l.title}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <Label className="text-sm font-medium">Number of Questions</Label>
                  <Select value={String(aiCount)} onValueChange={v => setAICount(Number(v))}>
                    <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {[5, 10, 15, 20, 25, 30, 40, 50].map(n => (
                        <SelectItem key={n} value={String(n)}>{n} questions</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-sm font-medium">Difficulty</Label>
                  <Select value={aiDifficulty} onValueChange={v => setAIDifficulty(v as any)}>
                    <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="beginner">Beginner</SelectItem>
                      <SelectItem value="intermediate">Intermediate</SelectItem>
                      <SelectItem value="advanced">Advanced</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-sm font-medium">Question Type</Label>
                  <Select value={aiQType} onValueChange={v => setAIQType(v as any)}>
                    <SelectTrigger className="mt-1 h-9 text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="mcq">Multiple Choice</SelectItem>
                      <SelectItem value="truefalse">True / False</SelectItem>
                      <SelectItem value="mixed">Mixed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <Button variant="outline" onClick={() => setShowAIDialog(false)}>Cancel</Button>
                <Button
                  className="bg-[var(--org-primary)] hover:opacity-90 text-white gap-2"
                  disabled={(!aiTopic.trim() && !(useFromLessons && selectedLessonIds.length > 0)) || aiGenerate.isPending}
                  onClick={() => aiGenerate.mutate({ quizId: quiz.id, topic: aiTopic.trim() || "based on selected lesson content", count: aiCount, difficulty: aiDifficulty, questionType: aiQType, courseId, lessonIds: useFromLessons && selectedLessonIds.length > 0 ? selectedLessonIds : undefined })}
                >
                  {aiGenerate.isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating...</> : <><Sparkles className="w-4 h-4" /> Generate {aiCount} Questions</>}
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-sm text-gray-600">{aiPreview.filter(q => q.selected).length} of {aiPreview.length} questions selected</p>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" className="text-xs h-7" onClick={() => setAIPreview(p => p!.map(q => ({ ...q, selected: true })))}>Select All</Button>
                  <Button size="sm" variant="ghost" className="text-xs h-7" onClick={() => setAIPreview(p => p!.map(q => ({ ...q, selected: false })))}>Deselect All</Button>
                  <Button size="sm" variant="ghost" className="text-xs h-7 text-[var(--org-primary)]" onClick={() => setAIPreview(null)}>← Back</Button>
                </div>
              </div>

              <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-1">
                {aiPreview.map((q, qi) => {
                  const opts = q.options ?? [];
                  return (
                    <div
                      key={qi}
                      className={`border rounded-lg p-3 cursor-pointer transition-colors ${
                        q.selected ? "border-[var(--org-primary)] bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)]" : "border-gray-200 bg-white opacity-60"
                      }`}
                      onClick={() => setAIPreview(p => p!.map((item, i) => i === qi ? { ...item, selected: !item.selected } : item))}
                    >
                      <div className="flex items-start gap-2">
                        <div className={`mt-0.5 w-4 h-4 rounded border flex-shrink-0 flex items-center justify-center text-xs ${
                          q.selected ? "bg-[var(--org-primary)] border-[var(--org-primary)] text-white" : "border-gray-300"
                        }`}>{q.selected ? "✓" : ""}</div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-800">{qi + 1}. {q.question}</p>
                          <div className="mt-1.5 space-y-0.5">
                            {opts.map((opt: string) => (
                              <p key={opt} className={`text-xs px-2 py-0.5 rounded ${
                                opt === q.correctAnswer ? "bg-green-100 text-green-700 font-medium" : "text-gray-500"
                              }`}>{opt === q.correctAnswer ? "✓ " : "○ "}{opt}</p>
                            ))}
                          </div>
                          {q.explanation && <p className="text-xs text-gray-400 mt-1 italic">{q.explanation}</p>}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => { setShowAIDialog(false); setAIPreview(null); }}>Cancel</Button>
                <Button
                  className="bg-[var(--org-primary)] hover:opacity-90 text-white gap-2"
                  disabled={aiPreview.filter(q => q.selected).length === 0 || bulkInsert.isPending}
                  onClick={() => bulkInsert.mutate({
                    quizId: quiz.id,
                    questions: aiPreview.filter(q => q.selected).map(({ selected: _s, ...q }) => ({
                      question: q.question,
                      type: q.type as "mcq" | "truefalse",
                      options: q.options,
                      correctAnswer: q.correctAnswer,
                      explanation: q.explanation,
                    })),
                  })}
                >
                  {bulkInsert.isPending ? <><Loader2 className="w-4 h-4 animate-spin" /> Inserting...</> : <>Add {aiPreview.filter(q => q.selected).length} Questions to Quiz</>}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    )}
    </>
  );
}

// ─── Enrollments Tab ──────────────────────────────────────────────────────────

function EnrollmentsTab() {
  
  const [page, setPage] = useState(1);
  const [certTarget, setCertTarget] = useState<{ enrollmentId: number; userName: string } | null>(null);
  const { data, isLoading, refetch } = trpc.lmsAdmin.listEnrollments.useQuery({ page, pageSize: 20 });
  const removeEnrollment = trpc.lmsAdmin.removeEnrollment.useMutation({
    onSuccess: () => { toast.success("Enrollment removed"); refetch(); },
    onError: e => toast.error(`Error: ${e.message}`),
  });
  const manualIssueCertificate = trpc.lmsEnrollmentAdmin.manualIssueCertificate.useMutation({
    onSuccess: (res) => {
      if (res.alreadyExisted) toast.success("Certificate already exists — URL returned");
      else toast.success("Certificate issued successfully!");
      setCertTarget(null);
    },
    onError: e => toast.error(`Error: ${e.message}`),
  });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-sm text-gray-500">{data?.total ?? 0} enrollments</span>
      </div>
      {isLoading ? <Skeleton className="h-40 w-full" /> : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500">User</th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500">Course</th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500">Progress</th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500">Enrolled</th>
                <th className="px-4 py-2.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
	              {(data?.enrollments ?? []).map((e: any) => (
	                <tr key={e.id} className="hover:bg-gray-50">
	                  <td className="px-4 py-2.5">
	                    <button
	                      type="button"
	                      onClick={() => window.location.assign(`/admin/contacts?userId=${encodeURIComponent(String(e.userId ?? e.user?.id ?? ""))}`)}
	                      className="text-left group"
	                      title="Open organization contact profile"
	                    >
	                      <p className="font-medium text-gray-900 group-hover:text-[var(--org-primary)]">{e.user?.displayName ?? "Unknown"}</p>
	                      <p className="text-xs text-gray-400 group-hover:text-[var(--org-primary)]">{e.user?.email}</p>
	                    </button>
	                  </td>
                  <td className="px-4 py-2.5 text-gray-700">{e.course?.title ?? "—"}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <div className="w-20 bg-gray-200 rounded-full h-1.5">
                        <div className="bg-[var(--org-primary)] h-1.5 rounded-full" style={{ width: `${e.progressPct}%` }} />
                      </div>
                      <span className="text-xs text-gray-500">{e.progressPct}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-gray-400">{new Date(e.enrolledAt).toLocaleDateString()}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="ghost" className="h-6 text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)] text-xs" onClick={() => setCertTarget({ enrollmentId: e.id, userName: e.user?.displayName ?? "Learner" })}>
                        <Award className="w-3 h-3 mr-1" /> Cert
                      </Button>
                      <Button size="sm" variant="ghost" className="h-6 text-red-400 hover:bg-red-50" onClick={() => {
                        if (confirm("Remove this enrollment?")) removeEnrollment.mutate({ id: e.id });
                      }}>
                        <Trash2 className="w-3 h-3" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {(data?.enrollments ?? []).length === 0 && (
            <div className="text-center py-10 text-gray-400 text-sm">No enrollments yet</div>
          )}
        </div>
      )}
      {(data?.total ?? 0) > 20 && (
        <div className="flex justify-center gap-2">
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
          <Button size="sm" variant="outline" disabled={page * 20 >= (data?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Next</Button>
        </div>
      )}

      {/* Manual Certificate Issue Dialog */}
      {certTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setCertTarget(null)}>
          <div className="bg-white rounded-2xl shadow-2xl p-6 w-full max-w-sm mx-4" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-4">
              <Award className="w-5 h-5 text-[var(--org-primary)]" />
              <h3 className="font-semibold text-gray-900">Issue Certificate</h3>
            </div>
            <p className="text-sm text-gray-600 mb-5">Issue a certificate for <strong>{certTarget.userName}</strong>.</p>
            <div className="flex flex-col gap-2">
              <Button
                className="bg-[var(--org-primary)] hover:opacity-90 text-white"
                onClick={() => manualIssueCertificate.mutate({ enrollmentId: certTarget.enrollmentId, forceReissue: false })}
                disabled={manualIssueCertificate.isPending}
              >
                {manualIssueCertificate.isPending ? <><Loader2 className="w-3 h-3 mr-1 animate-spin" /> Issuing...</> : "Issue Certificate"}
              </Button>
              <Button
                variant="outline"
                onClick={() => manualIssueCertificate.mutate({ enrollmentId: certTarget.enrollmentId, forceReissue: true })}
                disabled={manualIssueCertificate.isPending}
              >
                {manualIssueCertificate.isPending ? <><Loader2 className="w-3 h-3 mr-1 animate-spin" /> Re-issuing...</> : "Re-issue Certificate"}
              </Button>
              <Button variant="ghost" className="text-gray-500" onClick={() => setCertTarget(null)}>Cancel</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Teams Tab ───────────────────────────────────────────────────────────────
function GroupSeatAssignPanel({ group, onRefetch }: { group: any; onRefetch: () => void }) {
  const [mode, setMode] = useState<"invite" | "existing">("existing");
  const [newEmail, setNewEmail] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedStudent, setSelectedStudent] = useState<any>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchQuery), 400);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // For multi-course teams, use the first course for student search; for legacy single-course use group.courseId
  const primaryCourseId = group.courses?.[0]?.courseId ?? group.courseId ?? 0;

  const { data: enrolledResults } = trpc.lmsAdmin.searchEnrolledStudents.useQuery(
    { courseId: primaryCourseId, query: debouncedSearch },
    { enabled: debouncedSearch.length >= 2 && primaryCourseId > 0 }
  );

  const assignSeat = trpc.lmsAdmin.assignSeat.useMutation({
    onSuccess: () => { toast.success("Invite seat assigned"); setNewEmail(""); onRefetch(); },
    onError: e => toast.error(e.message),
  });

  const moveStudent = trpc.lmsAdmin.assignExistingStudentToGroup.useMutation({
    onSuccess: (res) => {
      toast.success(res.alreadyEnrolled ? "Student moved into group" : "Student added to group (not yet enrolled in course)");
      setSelectedStudent(null); setSearchQuery(""); onRefetch();
    },
    onError: e => toast.error(e.message),
  });

  return (
    <div className="space-y-3">
      {/* Mode tabs */}
      <div className="flex rounded-lg border border-gray-200 overflow-hidden">
        <button
          className={`flex-1 py-1.5 text-xs font-medium transition-colors flex items-center justify-center gap-1 ${
            mode === "existing" ? "bg-[var(--org-primary)] text-white" : "bg-white text-gray-600 hover:bg-gray-50"
          }`}
          onClick={() => setMode("existing")}
        >
          <User className="w-3 h-3" /> Move Enrolled Student
        </button>
        <button
          className={`flex-1 py-1.5 text-xs font-medium transition-colors flex items-center justify-center gap-1 ${
            mode === "invite" ? "bg-[var(--org-primary)] text-white" : "bg-white text-gray-600 hover:bg-gray-50"
          }`}
          onClick={() => setMode("invite")}
        >
          <Mail className="w-3 h-3" /> Invite by Email
        </button>
      </div>

      {mode === "existing" ? (
        <div className="space-y-2">
          <Input
            placeholder="Search enrolled students by name or email…"
            value={searchQuery}
            onChange={e => { setSearchQuery(e.target.value); setSelectedStudent(null); }}
            className="h-8 text-sm"
          />
          {enrolledResults && enrolledResults.length > 0 && !selectedStudent && (
            <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 max-h-36 overflow-y-auto">
              {enrolledResults.map((u: any) => (
                <button key={u.userId} onClick={() => { setSelectedStudent(u); setSearchQuery(u.displayName || u.name || u.email); }}
                  className="w-full text-left px-3 py-2 hover:bg-gray-50 transition-colors">
                  <p className="text-xs font-medium text-gray-900">{u.displayName || u.name}</p>
                  <p className="text-xs text-gray-400">{u.email}</p>
                </button>
              ))}
            </div>
          )}
          {debouncedSearch.length >= 2 && enrolledResults?.length === 0 && !selectedStudent && (
            <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded px-3 py-2">No enrolled students match "{debouncedSearch}"</p>
          )}
          {selectedStudent && (
            <div className="flex items-center gap-2 bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] border border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] rounded-lg px-3 py-2">
              <User className="w-3.5 h-3.5 text-[var(--org-primary)] shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-gray-900 truncate">{selectedStudent.displayName || selectedStudent.name}</p>
                <p className="text-xs text-gray-500 truncate">{selectedStudent.email}</p>
              </div>
              <button onClick={() => { setSelectedStudent(null); setSearchQuery(""); }} className="text-gray-400 hover:text-gray-700"><X className="w-3.5 h-3.5" /></button>
              <Button size="sm" className=" hover: h-7 text-xs" disabled={moveStudent.isPending}
                onClick={() => moveStudent.mutate({ groupId: group.id, userId: selectedStudent.userId })}>
                {moveStudent.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Move into Group"}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="flex gap-2">
          <Input placeholder="email@example.com" value={newEmail} onChange={e => setNewEmail(e.target.value)} className="h-8 text-sm flex-1" type="email" />
          <Button size="sm" className=" hover: h-8" disabled={assignSeat.isPending || !newEmail.trim()}
            onClick={() => assignSeat.mutate({ groupId: group.id, email: newEmail })}>
            {assignSeat.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Send Invite"}
          </Button>
        </div>
      )}
    </div>
  );
}

function GroupsTab() {
  const [, navigate] = useLocation();
  const { data: groups, isLoading, refetch } = trpc.lmsAdmin.listTeams.useQuery();
  const [createOpen, setCreateOpen] = useState(false);
  const [editTeam, setEditTeam] = useState<any>(null);
  const [expandedGroup, setExpandedGroup] = useState<number | null>(null);

  const revokeSeat = trpc.lmsAdmin.revokeSeat.useMutation({
    onSuccess: () => { toast.success("Seat revoked"); refetch(); },
    onError: e => toast.error(`Error: ${e.message}`),
  });

  const deleteTeam = trpc.lmsAdmin.deleteTeam.useMutation({
    onSuccess: () => { toast.success("Team deleted"); refetch(); },
    onError: e => toast.error(`Error: ${e.message}`),
  });

  const removeCourse = trpc.lmsAdmin.removeCourseFromTeam.useMutation({
    onSuccess: () => { toast.success("Course removed"); refetch(); },
    onError: e => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button size="sm" className=" hover: h-8" onClick={() => setCreateOpen(true)}>
          <Plus className="w-4 h-4 mr-1" /> New Team
        </Button>
      </div>

      {isLoading ? <Skeleton className="h-40 w-full" /> : (
        <div className="space-y-3">
          {(groups ?? []).length === 0 && (
            <div className="text-center py-10 text-gray-400 text-sm">No teams yet. Create your first team to manage group enrollments.</div>
          )}
          {(groups ?? []).map((g: any) => (
            <div key={g.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              {/* Team header */}
              <div className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-gray-50" onClick={() => setExpandedGroup(expandedGroup === g.id ? null : g.id)}>
                <div className="p-1.5 bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] rounded-lg">
                  <Users className="w-4 h-4 text-[var(--org-primary)]" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-sm text-gray-900">{g.name}</p>
                    {g.orgName && <span className="text-xs text-gray-400 truncate">· {g.orgName}</span>}
                  </div>
                  <div className="flex items-center gap-3 mt-0.5">
                    {g.courses.length > 0 ? (
                      <span className="text-xs text-gray-400">{g.courses.length} course{g.courses.length !== 1 ? "s" : ""}</span>
                    ) : g.legacyCourse ? (
                      <span className="text-xs text-gray-400">{g.legacyCourse.title}</span>
                    ) : (
                      <span className="text-xs text-amber-500">No courses assigned</span>
                    )}
                    <span className="text-xs text-gray-400">·</span>
                    <span className="text-xs text-gray-400">{g.activeSeats} active / {g.pendingSeats} pending seats</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-gray-400 hover:text-[var(--org-primary)]" onClick={e => { e.stopPropagation(); setEditTeam(g); }}>
                    <Edit2 className="w-3.5 h-3.5" />
                  </Button>
                  <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-gray-400 hover:text-red-500" onClick={e => { e.stopPropagation(); if (confirm(`Delete team "${g.name}"?`)) deleteTeam.mutate({ groupId: g.id }); }}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                  <ChevronRight className={`w-4 h-4 text-gray-400 transition-transform ${expandedGroup === g.id ? "rotate-90" : ""}`} />
                </div>
              </div>

              {expandedGroup === g.id && (
                <div className="border-t border-gray-100 p-4 space-y-5">
                  {/* Org info */}
                  {(g.orgName || g.adminEmail || g.adminPhone || g.website) && (
                    <div className="bg-gray-50 rounded-lg p-3 grid grid-cols-2 gap-2 text-xs">
                      {g.orgName && <div><span className="text-gray-400">Org:</span> <span className="text-gray-700 font-medium">{g.orgName}</span></div>}
                      {g.adminEmail && <div><span className="text-gray-400">Email:</span> <a href={`mailto:${g.adminEmail}`} className="text-[var(--org-primary)] hover:underline">{g.adminEmail}</a></div>}
                      {g.adminPhone && <div><span className="text-gray-400">Phone:</span> <span className="text-gray-700">{g.adminPhone}</span></div>}
                      {g.website && <div><span className="text-gray-400">Web:</span> <a href={g.website} target="_blank" rel="noopener noreferrer" className="text-[var(--org-primary)] hover:underline truncate">{g.website}</a></div>}
                      {g.teamAdmin && <div className="col-span-2"><span className="text-gray-400">Team Admin:</span> <span className="text-gray-700">{g.teamAdmin.name} ({g.teamAdmin.email})</span></div>}
                    </div>
                  )}

                  {/* Courses */}
                  <div>
                    <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">Courses</p>
                    {g.courses.length === 0 && !g.legacyCourse && (
                      <p className="text-xs text-gray-400 italic mb-2">No courses assigned yet</p>
                    )}
                    <div className="space-y-2">
                      {g.courses.map((gc: any) => (
                        <div key={gc.id} className="flex items-center gap-3 bg-white border border-gray-100 rounded-lg px-3 py-2">
                          <BookOpen className="w-3.5 h-3.5 text-[var(--org-primary)] shrink-0" />
                          <span className="flex-1 text-sm text-gray-800 truncate">{gc.courseTitle}</span>
                          <span className="text-xs text-gray-500 shrink-0">{gc.seats} seat{gc.seats !== 1 ? "s" : ""}</span>
                          <Button size="sm" variant="ghost" className="h-6 w-6 p-0 text-gray-300 hover:text-red-500 shrink-0" onClick={() => removeCourse.mutate({ groupCourseId: gc.id })}>
                            <X className="w-3 h-3" />
                          </Button>
                        </div>
                      ))}
                      {g.legacyCourse && g.courses.length === 0 && (
                        <div className="flex items-center gap-3 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
                          <BookOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                          <span className="flex-1 text-sm text-gray-800 truncate">{g.legacyCourse.title}</span>
                          <span className="text-xs text-amber-600 shrink-0">Legacy</span>
                        </div>
                      )}
                    </div>
                    <AddCourseToTeamInline groupId={g.id} onAdded={refetch} />
                  </div>

                  {/* Members / Seats */}
                  <div>
                    <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">Members</p>
                    {(g.seatList ?? []).length === 0 && <p className="text-xs text-gray-400 italic mb-2">No members assigned yet</p>}
                    <div className="space-y-1.5 mb-3">
                      {(g.seatList ?? []).map((seat: any) => (
                        <div key={seat.id} className="flex items-center gap-3 text-sm">
                          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${
                            seat.status === "revoked" ? "bg-red-300" : seat.acceptedAt ? "bg-green-400" : "bg-yellow-400"
                          }`} />
                          <span className="flex-1 text-gray-700 truncate">{seat.memberName || seat.email}</span>
                          <span className="text-xs text-gray-400 shrink-0">
                            {seat.status === "revoked" ? "Revoked" : seat.acceptedAt ? "Active" : "Pending invite"}
                          </span>
                          {seat.userId && (
                            <Button size="sm" variant="ghost" className="h-6 w-6 p-0 text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] shrink-0" title="View member profile" onClick={() => window.open(`/admin/users/${seat.userId}`, '_blank')}>
                              <ExternalLink className="w-3 h-3" />
                            </Button>
                          )}
                          {seat.status !== "revoked" && (
                            <Button size="sm" variant="ghost" className="h-6 text-red-400 hover:bg-red-50 shrink-0" onClick={() => revokeSeat.mutate({ seatId: seat.id })}>
                              <Trash2 className="w-3 h-3" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                    <GroupSeatAssignPanel group={g} onRefetch={refetch} />
                  </div>

                  {g.notes && (
                    <div className="bg-slate-50 rounded-lg p-3 text-xs text-gray-600">
                      <span className="font-medium text-gray-500">Notes:</span> {g.notes}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <CreateTeamDialog open={createOpen} onClose={() => setCreateOpen(false)} onCreated={() => { setCreateOpen(false); refetch(); }} />
      {editTeam && (
        <EditTeamDialog team={editTeam} onClose={() => setEditTeam(null)} onSaved={() => { setEditTeam(null); refetch(); }} />
      )}
    </div>
  );
}

function AddCourseToTeamInline({ groupId, onAdded }: { groupId: number; onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [courseId, setCourseId] = useState("");
  const [seats, setSeats] = useState("5");
  const { data: courses } = trpc.lmsAdmin.listCourses.useQuery({ status: "all", page: 1, pageSize: 100 });
  const addCourse = trpc.lmsAdmin.addCourseToTeam.useMutation({
    onSuccess: () => { toast.success("Course added"); setCourseId(""); setSeats("5"); setOpen(false); onAdded(); },
    onError: e => toast.error(e.message),
  });
  if (!open) return (
    <button className="mt-2 flex items-center gap-1 text-xs text-[var(--org-primary)] hover:opacity-80 font-medium" onClick={() => setOpen(true)}>
      <Plus className="w-3.5 h-3.5" /> Add Course
    </button>
  );
  return (
    <div className="mt-2 flex items-center gap-2 bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] border border-[color:color-mix(in_srgb,var(--org-primary)_30%,transparent)] rounded-lg p-2">
      <Select value={courseId} onValueChange={setCourseId}>
        <SelectTrigger className="h-8 text-xs flex-1 bg-white"><SelectValue placeholder="Select course" /></SelectTrigger>
        <SelectContent>
          {(courses?.courses ?? []).map((c: any) => <SelectItem key={c.id} value={String(c.id)}>{c.title}</SelectItem>)}
        </SelectContent>
      </Select>
      <Input value={seats} onChange={e => setSeats(e.target.value)} type="number" min="1" className="h-8 text-xs w-20 bg-white" placeholder="Seats" />
      <Button size="sm" className=" hover: h-8 text-xs" disabled={!courseId || addCourse.isPending}
        onClick={() => addCourse.mutate({ groupId, courseId: parseInt(courseId), seats: parseInt(seats) || 1 })}>
        {addCourse.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : "Add"}
      </Button>
      <Button size="sm" variant="ghost" className="h-8 w-8 p-0 text-gray-400" onClick={() => setOpen(false)}><X className="w-3.5 h-3.5" /></Button>
    </div>
  );
}

function CreateTeamDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPhone, setAdminPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [notes, setNotes] = useState("");

  const create = trpc.lmsAdmin.createTeam.useMutation({
    onSuccess: () => {
      toast.success("Team created");
      setName(""); setOrgName(""); setAdminEmail(""); setAdminPhone(""); setWebsite(""); setNotes("");
      onCreated();
    },
    onError: e => toast.error(`Error: ${e.message}`),
  });

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Create Team</DialogTitle></DialogHeader>
        <div className="space-y-3 py-2">
          <div>
            <Label className="text-sm">Team Name *</Label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Hospital ABC — Batch 1" className="mt-1" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-sm">Organisation</Label>
              <Input value={orgName} onChange={e => setOrgName(e.target.value)} placeholder="Hospital / School name" className="mt-1" />
            </div>
            <div>
              <Label className="text-sm">Contact Email</Label>
              <Input value={adminEmail} onChange={e => setAdminEmail(e.target.value)} placeholder="admin@org.com" type="email" className="mt-1" />
            </div>
            <div>
              <Label className="text-sm">Contact Phone</Label>
              <Input value={adminPhone} onChange={e => setAdminPhone(e.target.value)} placeholder="+1 555 000 0000" className="mt-1" />
            </div>
            <div>
              <Label className="text-sm">Website</Label>
              <Input value={website} onChange={e => setWebsite(e.target.value)} placeholder="https://..." className="mt-1" />
            </div>
          </div>
          <div>
            <Label className="text-sm">Notes (internal)</Label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]" placeholder="Internal notes about this team..." />
          </div>
          <p className="text-xs text-gray-400">You can add courses and members after creating the team.</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            className="bg-[var(--org-primary)] hover:opacity-90 text-white"
            disabled={!name.trim() || create.isPending}
            onClick={() => create.mutate({ name: name.trim(), orgName: orgName || undefined, adminEmail: adminEmail || undefined, adminPhone: adminPhone || undefined, website: website || undefined, notes: notes || undefined })}
          >
            {create.isPending ? "Creating..." : "Create Team"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditTeamDialog({ team, onClose, onSaved }: { team: any; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(team.name ?? "");
  const [orgName, setOrgName] = useState(team.orgName ?? "");
  const [adminEmail, setAdminEmail] = useState(team.adminEmail ?? "");
  const [adminPhone, setAdminPhone] = useState(team.adminPhone ?? "");
  const [website, setWebsite] = useState(team.website ?? "");
  const [notes, setNotes] = useState(team.notes ?? "");

  const update = trpc.lmsAdmin.updateTeam.useMutation({
    onSuccess: () => { toast.success("Team updated"); onSaved(); },
    onError: e => toast.error(`Error: ${e.message}`),
  });

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Edit Team</DialogTitle></DialogHeader>
        <div className="space-y-3 py-2">
          <div>
            <Label className="text-sm">Team Name *</Label>
            <Input value={name} onChange={e => setName(e.target.value)} className="mt-1" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-sm">Organisation</Label>
              <Input value={orgName} onChange={e => setOrgName(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label className="text-sm">Contact Email</Label>
              <Input value={adminEmail} onChange={e => setAdminEmail(e.target.value)} type="email" className="mt-1" />
            </div>
            <div>
              <Label className="text-sm">Contact Phone</Label>
              <Input value={adminPhone} onChange={e => setAdminPhone(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label className="text-sm">Website</Label>
              <Input value={website} onChange={e => setWebsite(e.target.value)} className="mt-1" />
            </div>
          </div>
          <div>
            <Label className="text-sm">Notes</Label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2} className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            className="bg-[var(--org-primary)] hover:opacity-90 text-white"
            disabled={!name.trim() || update.isPending}
            onClick={() => update.mutate({ id: team.id, name: name.trim(), orgName: orgName || null, adminEmail: adminEmail || null, adminPhone: adminPhone || null, website: website || null, notes: notes || null })}
          >
            {update.isPending ? "Saving..." : "Save Changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}


// ─── Instructors Tab ──────────────────────────────────────────────────────────

function InstructorsTab() {
  
  const { data: instructors, isLoading, refetch } = trpc.lmsAdmin.listInstructors.useQuery();
  const [editInstructor, setEditInstructor] = useState<any>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const updateInstructor = trpc.lmsAdmin.updateInstructor.useMutation({
    onSuccess: () => { toast.success("Instructor saved"); setEditInstructor(null); refetch(); },
    onError: e => toast.error(`Error: ${e.message}`),
  });

  const createInstructor = trpc.lmsAdmin.createInstructor.useMutation({
    onSuccess: () => { toast.success("Instructor created"); setCreateOpen(false); refetch(); },
    onError: e => toast.error(`Error: ${e.message}`),
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button size="sm" className=" hover: h-8" onClick={() => setCreateOpen(true)}>
          <Plus className="w-4 h-4 mr-1" /> New Instructor
        </Button>
      </div>

      {isLoading ? <Skeleton className="h-40 w-full" /> : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(instructors ?? []).map((ins: any) => (
            <div key={ins.id} className="bg-white rounded-xl border border-gray-200 p-4 flex gap-4">
              {ins.avatarUrl ? (
                <img src={ins.avatarUrl} alt={ins.name} className="w-14 h-14 rounded-full object-cover flex-shrink-0" />
              ) : (
                <div className="w-14 h-14 rounded-full bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] flex items-center justify-center text-xl font-bold text-[var(--org-primary)] flex-shrink-0">{ins.name[0]}</div>
              )}
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-gray-900 text-sm">{ins.name}</p>
                {ins.title && <p className="text-xs text-[var(--org-primary)]">{ins.title}</p>}
                {ins.website && <a href={ins.website} target="_blank" rel="noreferrer" className="text-xs text-gray-400 hover:underline truncate block">{ins.website}</a>}
                <div className="flex items-center gap-2 mt-2">
                  <Badge variant="outline" className={`text-xs ${ins.isActive ? "text-green-600 border-green-300" : "text-gray-400"}`}>{ins.isActive ? "Active" : "Inactive"}</Badge>
                  <Button size="sm" variant="ghost" className="h-6 text-xs text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]" onClick={() => setEditInstructor(ins)}>
                    <Edit2 className="w-3 h-3 mr-1" /> Edit
                  </Button>
                </div>
              </div>
            </div>
          ))}
          {(instructors ?? []).length === 0 && (
            <div className="col-span-2 text-center py-10 text-gray-400 text-sm">No instructors yet</div>
          )}
        </div>
      )}

      {/* Create/Edit dialogs */}
      {createOpen && <InstructorFormDialog title="New Instructor" onClose={() => setCreateOpen(false)} onSave={data => createInstructor.mutate(data)} saving={createInstructor.isPending} />}
      {editInstructor && <InstructorFormDialog title="Edit Instructor" instructor={editInstructor} onClose={() => setEditInstructor(null)} onSave={data => updateInstructor.mutate({ id: editInstructor.id, ...data })} saving={updateInstructor.isPending} />}
    </div>
  );
}

function InstructorFormDialog({ title, instructor, onClose, onSave, saving }: { title: string; instructor?: any; onClose: () => void; onSave: (data: any) => void; saving: boolean }) {
  const [name, setName] = useState(instructor?.name ?? "");
  const [instrTitle, setInstrTitle] = useState(instructor?.title ?? "");
  const [bio, setBio] = useState(instructor?.bio ?? "");
  const [avatarUrl, setAvatarUrl] = useState(instructor?.avatarUrl ?? "");
  const [website, setWebsite] = useState(instructor?.website ?? "");
  const [isActive, setIsActive] = useState(instructor?.isActive ?? true);

  return (
    <Dialog open={true} onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
        <div className="space-y-3 py-2">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-sm">Name *</Label>
              <Input value={name} onChange={e => setName(e.target.value)} className="mt-1" />
            </div>
            <div>
              <Label className="text-sm">Title / Credentials</Label>
              <Input value={instrTitle} onChange={e => setInstrTitle(e.target.value)} placeholder="RDCS, FASE" className="mt-1" />
            </div>
          </div>
          <div>
            <Label className="text-sm">Avatar URL</Label>
            <Input value={avatarUrl} onChange={e => setAvatarUrl(e.target.value)} placeholder="https://..." className="mt-1" />
          </div>
          <div>
            <Label className="text-sm">Website</Label>
            <Input value={website} onChange={e => setWebsite(e.target.value)} placeholder="https://..." className="mt-1" />
          </div>
          <div>
            <Label className="text-sm">Bio (rich text)</Label>
            <div className="mt-1"><RichTextEditor value={bio} onChange={setBio} /></div>
          </div>
          {instructor && (
            <div className="flex items-center gap-2">
              <Switch checked={isActive} onCheckedChange={setIsActive} id="active-switch" />
              <Label htmlFor="active-switch" className="text-sm">Active</Label>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className=" hover:" disabled={!name.trim() || saving}
            onClick={() => onSave({ name: name.trim(), title: instrTitle.trim() || undefined, bio: bio || undefined, avatarUrl: avatarUrl.trim() || undefined, website: website.trim() || undefined, isActive })}>
            {saving ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Affiliates Tab ─────────────────────────────────────────────────────

function AffiliateCourseAccessPanel({ affiliateId }: { affiliateId: number }) {
  const { data: accessList, isLoading, refetch } = trpc.lmsAdmin.listAffiliateCourseAccess.useQuery({ affiliateId });
  const { data: enabledCourses } = trpc.lmsAdmin.listAffiliateEnabledCourses.useQuery();
  const [selectedCourseId, setSelectedCourseId] = useState("");
  const grant = trpc.lmsAdmin.grantAffiliateCourseAccess.useMutation({
    onSuccess: () => { toast.success("Course access granted"); refetch(); setSelectedCourseId(""); },
    onError: (e: any) => toast.error(e.message),
  });
  const revoke = trpc.lmsAdmin.revokeAffiliateCourseAccess.useMutation({
    onSuccess: () => { toast.success("Access revoked"); refetch(); },
    onError: (e: any) => toast.error(e.message),
  });
  const grantedIds = new Set((accessList ?? []).map((a: any) => a.courseId));
  const availableCourses = (enabledCourses ?? []).filter((c: any) => !grantedIds.has(c.id));
  return (
    <div className="mt-3 border-t border-gray-100 pt-3 space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-gray-600">Course Access</p>
        <div className="flex items-center gap-1">
          <Select value={selectedCourseId} onValueChange={setSelectedCourseId}>
            <SelectTrigger className="h-6 text-xs w-48"><SelectValue placeholder="Grant course access..." /></SelectTrigger>
            <SelectContent>
              {(availableCourses ?? []).map((c: any) => <SelectItem key={c.id} value={String(c.id)}>{c.title}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button size="sm" variant="ghost" className="h-6 text-xs text-[var(--org-primary)]" disabled={!selectedCourseId || grant.isPending}
            onClick={() => grant.mutate({ affiliateId, courseId: parseInt(selectedCourseId) })}>
            Grant
          </Button>
        </div>
      </div>
      {isLoading ? <Skeleton className="h-8 w-full" /> : (accessList ?? []).length === 0 ? (
        <p className="text-xs text-gray-400">No course access granted — affiliate can only promote courses they have been explicitly granted access to</p>
      ) : (
        <div className="space-y-1">
          {(accessList ?? []).map((a: any) => (
            <div key={a.id} className="flex items-center gap-2 text-xs bg-gray-50 rounded px-2 py-1.5">
              <div className="flex-1 min-w-0">
                <p className="text-gray-700 truncate">{a.courseTitle ?? `Course #${a.courseId}`}</p>
                {a.commissionPctOverride != null && <p className="text-gray-400">{a.commissionPctOverride}% override commission</p>}
              </div>
              <button className="text-xs text-red-400 hover:text-red-600" onClick={() => revoke.mutate({ affiliateId, courseId: a.courseId })}>Revoke</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AffiliateLinksPanel({ affiliateId, affiliateName }: { affiliateId: number; affiliateName: string }) {
  const { data: links, isLoading, refetch } = trpc.lmsAdmin.listAffiliateLinks.useQuery({ affiliateId });
  const { data: courses } = trpc.lmsAdmin.listCourses.useQuery();
  const [open, setOpen] = useState(false);
  const [destUrl, setDestUrl] = useState("");
  const [slug, setSlug] = useState("");
  const [courseId, setCourseId] = useState<string>("");
  const toggle = trpc.lmsAdmin.toggleAffiliateLink.useMutation({ onSuccess: () => refetch() });
  const create = trpc.lmsAdmin.createAffiliateLink.useMutation({
    onSuccess: (d: any) => { toast.success(`Link created: ${d.trackingUrl}`); setOpen(false); setDestUrl(""); setSlug(""); setCourseId(""); refetch(); },
    onError: (e: any) => toast.error(e.message),
  });
  return (
    <div className="mt-3 border-t border-gray-100 pt-3 space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-gray-600">Tracking Links</p>
        <Button size="sm" variant="ghost" className="h-6 text-xs text-[var(--org-primary)]" onClick={() => setOpen(true)}><Plus className="w-3 h-3 mr-1" />Add Link</Button>
      </div>
      {isLoading ? <Skeleton className="h-8 w-full" /> : (links ?? []).length === 0 ? (
        <p className="text-xs text-gray-400">No links yet</p>
      ) : (
        <div className="space-y-1">
          {(links ?? []).map((l: any) => (
            <div key={l.id} className="flex items-center gap-2 text-xs bg-gray-50 rounded px-2 py-1.5">
              <div className="flex-1 min-w-0">
                <p className="font-mono text-gray-700 truncate">{l.trackingUrl}</p>
                {l.courseTitle && <p className="text-gray-400">{l.courseTitle}</p>}
              </div>
              <span className="text-gray-500 whitespace-nowrap">{l.clicks} clicks · {l.conversions} conv.</span>
              <button className="text-gray-400 hover:text-gray-600" onClick={() => navigator.clipboard.writeText(l.trackingUrl).then(() => toast.success("Copied!"))}>
                <Copy className="w-3 h-3" />
              </button>
              <button className={`text-xs ${l.isActive ? "text-red-400" : "text-green-600"}`} onClick={() => toggle.mutate({ linkId: l.id, isActive: !l.isActive })}>
                {l.isActive ? "Disable" : "Enable"}
              </button>
            </div>
          ))}
        </div>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>New Tracking Link — {affiliateName}</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label className="text-xs">Destination URL *</Label>
              <Input value={destUrl} onChange={e => setDestUrl(e.target.value)} placeholder="https://your-school.course360.app/courses/..." className="mt-1 text-sm" />
            </div>
            <div>
              <Label className="text-xs">Custom Slug (optional)</Label>
              <Input value={slug} onChange={e => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} placeholder="e.g. john-echo" className="mt-1 text-sm" />
              <p className="text-xs text-gray-400 mt-0.5">Auto-generated if blank</p>
            </div>
            <div>
              <Label className="text-xs">Course (optional)</Label>
              <Select value={courseId} onValueChange={setCourseId}>
                <SelectTrigger className="mt-1 text-sm"><SelectValue placeholder="Site-wide link" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">Site-wide</SelectItem>
                  {(courses ?? []).map((c: any) => <SelectItem key={c.id} value={String(c.id)}>{c.title}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button className=" hover:" disabled={!destUrl.trim() || create.isPending}
              onClick={() => create.mutate({ affiliateId, destinationUrl: destUrl.trim(), slug: slug.trim() || undefined, courseId: courseId ? parseInt(courseId) : undefined })}>
              {create.isPending ? "Creating..." : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PayoutRequestsPanel() {
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "paid" | "rejected">("pending");
  const { data: requests, isLoading, refetch } = trpc.lmsAdmin.listPayoutRequests.useQuery({ status: statusFilter });
  const review = trpc.lmsAdmin.reviewPayoutRequest.useMutation({
    onSuccess: () => { toast.success("Updated"); refetch(); },
    onError: (e: any) => toast.error(e.message),
  });
  const [reviewNote, setReviewNote] = useState("");
  const [reviewingId, setReviewingId] = useState<number | null>(null);
  const statusColors: Record<string, string> = {
    pending: "bg-yellow-50 text-yellow-700 border-yellow-200",
    approved: "bg-blue-50 text-blue-700 border-blue-200",
    paid: "bg-green-50 text-green-700 border-green-200",
    rejected: "bg-red-50 text-red-700 border-red-200",
  };
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <p className="text-sm font-semibold text-gray-800 flex-1">Payout Requests</p>
        {(["pending","approved","paid","rejected","all"] as const).map(s => (
          <button key={s} onClick={() => setStatusFilter(s)}
            className={`text-xs px-2 py-0.5 rounded-full border ${statusFilter === s ? "bg-[var(--org-primary)] text-white border-[var(--org-primary)]" : "text-gray-500 border-gray-200"}`}>
            {s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>
      {isLoading ? <Skeleton className="h-24 w-full" /> : (requests ?? []).length === 0 ? (
        <p className="text-sm text-gray-400 py-4 text-center">No {statusFilter === "all" ? "" : statusFilter} payout requests</p>
      ) : (
        <div className="space-y-2">
          {(requests ?? []).map((r: any) => {
            const details = (() => { try { return JSON.parse(r.paymentDetails ?? "{}"); } catch { return {}; } })();
            return (
              <div key={r.id} className="bg-white border border-gray-200 rounded-xl p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {r.requestorType === "affiliate" ? r.affiliateName : r.instructorName}
                      <span className="ml-2 text-xs text-gray-400">{r.requestorType}</span>
                    </p>
                    <p className="text-xs text-gray-500">{r.affiliateEmail ?? r.instructorEmail}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-gray-900">${Number(r.amount).toFixed(2)}</p>
                    <span className={`text-xs px-1.5 py-0.5 rounded border ${statusColors[r.status] ?? ""}`}>{r.status}</span>
                  </div>
                </div>
                <div className="text-xs text-gray-500 space-y-0.5">
                  <p>Method: <span className="font-medium text-gray-700 uppercase">{r.paymentMethod}</span></p>
                  {r.paymentMethod === "paypal" && details.paypal_email && <p>PayPal: {details.paypal_email}</p>}
                  {r.paymentMethod === "ach" && details.ach_routing && <p>ACH: routing {details.ach_routing} / acct {details.ach_account}</p>}
                  {r.paymentMethod === "stripe" && details.stripe_account_id && <p>Stripe: {details.stripe_account_id}</p>}
                  <p>Requested: {new Date(r.requestedAt).toLocaleDateString()}</p>
                  {r.adminNote && <p className="text-amber-700">Note: {r.adminNote}</p>}
                </div>
                {r.status === "pending" && (
                  <div className="flex items-center gap-2 pt-1 border-t border-gray-100">
                    {reviewingId === r.id ? (
                      <>
                        <Input value={reviewNote} onChange={e => setReviewNote(e.target.value)} placeholder="Admin note (optional)" className="h-7 text-xs flex-1" />
                        <Button size="sm" className="h-7 text-xs bg-green-600 hover:bg-green-700 text-white" onClick={() => { review.mutate({ id: r.id, decision: "approved", adminNote: reviewNote || undefined }); setReviewingId(null); setReviewNote(""); }}>Approve</Button>
                        <Button size="sm" className="h-7 text-xs bg-red-500 hover:bg-red-600 text-white" onClick={() => { review.mutate({ id: r.id, decision: "rejected", adminNote: reviewNote || undefined }); setReviewingId(null); setReviewNote(""); }}>Reject</Button>
                        <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setReviewingId(null)}>Cancel</Button>
                      </>
                    ) : (
                      <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setReviewingId(r.id)}>Review</Button>
                    )}
                  </div>
                )}
                {r.status === "approved" && (
                  <div className="pt-1 border-t border-gray-100">
                    <Button size="sm" className="h-7 text-xs hover:" onClick={() => review.mutate({ id: r.id, decision: "paid" })}>
                      Mark as Paid
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function InstructorRevenueSharePanel() {
  const { data: instructors, isLoading, refetch } = trpc.lmsAdmin.listInstructorRevenueShares.useQuery();
  const setShare = trpc.lmsAdmin.setInstructorRevenueShare.useMutation({
    onSuccess: () => { toast.success("Saved"); refetch(); },
    onError: (e: any) => toast.error(e.message),
  });
  const [editing, setEditing] = useState<{ instructorId: number; courseId: number; pct: string } | null>(null);
  if (isLoading) return <Skeleton className="h-24 w-full" />;
  if (!instructors || instructors.length === 0) return (
    <p className="text-sm text-gray-400 py-4 text-center">No instructors with assigned courses yet</p>
  );
  return (
    <div className="space-y-3">
      {instructors.map((instr: any) => (
        <div key={instr.userId} className="bg-white border border-gray-200 rounded-xl p-4">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-8 h-8 rounded-full bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] flex items-center justify-center text-[var(--org-primary)] font-semibold text-sm">{(instr.name ?? "?")[0]}</div>
            <div>
              <p className="text-sm font-medium text-gray-900">{instr.name}</p>
              <p className="text-xs text-gray-400">{instr.email}</p>
            </div>
            <div className="ml-auto text-xs text-gray-500">
              {instr.preferredMethod ? <span className="uppercase font-medium">{instr.preferredMethod}</span> : <span className="text-gray-300">No payout method set</span>}
            </div>
          </div>
          {instr.courseShares.length === 0 ? (
            <p className="text-xs text-gray-400">No courses assigned</p>
          ) : (
            <table className="w-full text-xs">
              <thead><tr className="text-gray-400"><th className="text-left pb-1">Course</th><th className="text-left pb-1">Revenue Share</th><th></th></tr></thead>
              <tbody className="divide-y divide-gray-50">
                {instr.courseShares.map((cs: any) => (
                  <tr key={cs.courseId}>
                    <td className="py-1 pr-2 text-gray-700">{cs.courseTitle ?? `Course #${cs.courseId}`}</td>
                    <td className="py-1">
                      {editing?.instructorId === instr.userId && editing?.courseId === cs.courseId ? (
                        <div className="flex items-center gap-1">
                          <Input type="number" min="0" max="100" value={editing.pct} onChange={e => setEditing(v => v ? { ...v, pct: e.target.value } : v)} className="w-16 h-6 text-xs" />
                          <span className="text-gray-500">%</span>
                          <Button size="sm" className="h-6 text-xs hover:" onClick={() => { setShare.mutate({ instructorId: instr.userId, courseId: cs.courseId, revenueSharePct: parseInt(editing.pct) || 0 }); setEditing(null); }}>Save</Button>
                          <Button size="sm" variant="ghost" className="h-6 text-xs" onClick={() => setEditing(null)}>Cancel</Button>
                        </div>
                      ) : (
                        <span className="font-medium text-gray-800">{cs.revenueSharePct}%</span>
                      )}
                    </td>
                    <td className="py-1 text-right">
                      {!(editing?.instructorId === instr.userId && editing?.courseId === cs.courseId) && (
                        <button className="text-[var(--org-primary)] hover:underline text-xs" onClick={() => setEditing({ instructorId: instr.userId, courseId: cs.courseId, pct: String(cs.revenueSharePct) })}>Edit</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ))}
    </div>
  );
}

function AffiliatesTab() {
  const [subTab, setSubTab] = useState<"affiliates" | "payouts" | "instructors">("affiliates");
  const { data: affiliates, isLoading, refetch } = trpc.lmsAdmin.listAffiliates.useQuery();
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [commission, setCommission] = useState("10");
  const [expandedId, setExpandedId] = useState<number | null>(null);

  const create = trpc.lmsAdmin.createAffiliate.useMutation({
    onSuccess: (data: any) => { toast.success(`Affiliate created — code: ${data.code}`); setCreateOpen(false); setName(""); setEmail(""); refetch(); },
    onError: (e: any) => toast.error(`Error: ${e.message}`),
  });

  const update = trpc.lmsAdmin.updateAffiliate.useMutation({
    onSuccess: () => { toast.success("Saved"); refetch(); },
    onError: (e: any) => toast.error(`Error: ${e.message}`),
  });

  return (
    <div className="space-y-4">
      <div className="flex gap-1 border-b border-gray-200">
        {(["affiliates", "payouts", "instructors"] as const).map(t => (
          <button key={t} onClick={() => setSubTab(t)}
            className={`px-3 py-1.5 text-xs font-medium rounded-t border-b-2 transition-colors ${
              subTab === t ? "border-[var(--org-primary)] text-[var(--org-primary)]" : "border-transparent text-gray-500 hover:text-gray-700"
            }`}>
            {t === "affiliates" ? "Affiliates" : t === "payouts" ? "Payout Requests" : "Instructor Revenue Share"}
          </button>
        ))}
      </div>

      {subTab === "affiliates" && (
        <>
          <div className="flex justify-end">
            <Button size="sm" className=" hover: h-8" onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4 mr-1" /> New Affiliate
            </Button>
          </div>

          {isLoading ? <Skeleton className="h-40 w-full" /> : (
            <div className="space-y-2">
              {(affiliates ?? []).map((a: any) => (
                <div key={a.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                  <div className="flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-gray-50" onClick={() => setExpandedId(expandedId === a.id ? null : a.id)}>
                    <div className="flex-1">
                      <p className="font-medium text-sm text-gray-900">{a.name}</p>
                      {a.email && <p className="text-xs text-gray-400">{a.email}</p>}
                    </div>
                    <code className="text-xs bg-gray-100 px-2 py-0.5 rounded font-mono">{a.code}</code>
                    <span className="text-xs text-gray-600">{a.commissionPct}% commission</span>
                    <span className="text-xs text-green-700 font-medium">${(a.totalEarned / 100).toFixed(2)} earned</span>
                    <span className="text-xs text-gray-400">${(a.totalPaid / 100).toFixed(2)} paid</span>
                    <Badge variant="outline" className={`text-xs ${a.isActive ? "text-green-600 border-green-300" : "text-gray-400"}`}>{a.isActive ? "Active" : "Inactive"}</Badge>
                    <div className="flex gap-1" onClick={e => e.stopPropagation()}>
                      {a.totalEarned > a.totalPaid && (
                        <Button size="sm" variant="ghost" className="h-6 text-xs text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]" onClick={() => update.mutate({ id: a.id, markPaid: true })}>Mark Paid</Button>
                      )}
                      <Button size="sm" variant="ghost" className="h-6 text-xs text-gray-500" onClick={() => update.mutate({ id: a.id, isActive: !a.isActive })}>{a.isActive ? "Deactivate" : "Activate"}</Button>
                    </div>
                  </div>
                  {expandedId === a.id && (
                    <div className="px-4 pb-4">
                      <AffiliateCourseAccessPanel affiliateId={a.id} />
                      <AffiliateLinksPanel affiliateId={a.id} affiliateName={a.name} />
                    </div>
                  )}
                </div>
              ))}
              {(affiliates ?? []).length === 0 && (
                <div className="text-center py-10 text-gray-400 text-sm bg-white rounded-xl border border-gray-200">No affiliates yet</div>
              )}
            </div>
          )}

          <Dialog open={createOpen} onOpenChange={() => setCreateOpen(false)}>
            <DialogContent className="max-w-sm">
              <DialogHeader><DialogTitle>New Affiliate</DialogTitle></DialogHeader>
              <div className="space-y-3 py-2">
                <div>
                  <Label className="text-sm">Name *</Label>
                  <Input value={name} onChange={e => setName(e.target.value)} className="mt-1" />
                </div>
                <div>
                  <Label className="text-sm">Email</Label>
                  <Input value={email} onChange={e => setEmail(e.target.value)} type="email" className="mt-1" />
                </div>
                <div>
                  <Label className="text-sm">Commission %</Label>
                  <Input value={commission} onChange={e => setCommission(e.target.value)} type="number" min="0" max="100" className="mt-1 w-24" />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
                <Button className=" hover:" disabled={!name.trim() || create.isPending}
                  onClick={() => create.mutate({ name: name.trim(), email: email.trim() || undefined, commissionPct: parseInt(commission) || 10 })}>
                  {create.isPending ? "Creating..." : "Create"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}

      {subTab === "payouts" && <PayoutRequestsPanel />}
      {subTab === "instructors" && <InstructorRevenueSharePanel />}
    </div>
  );
}

// ─── Orders Management Tab ──────────────────────────────────────────────────

function OrdersManagementTab() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "paid" | "cancelled">("pending");
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  const { data, isLoading, refetch } = trpc.lmsAdmin.listPendingOrders.useQuery({
    page, pageSize: 25, search: search || undefined, status: statusFilter,
  });

  const deleteOrder = trpc.lmsAdmin.deleteOrder.useMutation({
    onSuccess: () => { toast.success("Order deleted"); refetch(); setSelectedIds([]); },
    onError: e => toast.error(e.message),
  });
  const bulkDelete = trpc.lmsAdmin.bulkDeleteOrders.useMutation({
    onSuccess: (d) => { toast.success(`${d.deleted} orders deleted`); refetch(); setSelectedIds([]); },
    onError: e => toast.error(e.message),
  });

  const orders = data?.orders ?? [];
  const allSelected = orders.length > 0 && orders.every(o => selectedIds.includes(o.id));

  const toggleAll = () => {
    if (allSelected) setSelectedIds([]);
    else setSelectedIds(orders.map(o => o.id));
  };

  const STATUS_BADGE: Record<string, string> = {
    pending: "bg-yellow-100 text-yellow-700",
    paid: "bg-green-100 text-green-700",
    cancelled: "bg-red-100 text-red-700",
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Orders</h2>
          <p className="text-xs text-gray-400 mt-0.5">View, filter, and delete orders. Pending orders are checkout sessions that were not completed.</p>
        </div>
        {selectedIds.length > 0 && (
          <Button size="sm" variant="outline" className="h-8 text-red-500 border-red-200 hover:bg-red-50"
            onClick={() => { if (confirm(`Delete ${selectedIds.length} selected orders?`)) bulkDelete.mutate({ orderIds: selectedIds }); }}>
            <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Delete {selectedIds.length} Selected
          </Button>
        )}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <Input
          placeholder="Search email, name, course, session ID..."
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(1); }}
          className="h-8 text-sm max-w-xs"
        />
        <Select value={statusFilter} onValueChange={v => { setStatusFilter(v as any); setPage(1); }}>
          <SelectTrigger className="w-36 h-8 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="paid">Paid</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-xs text-gray-400">{data?.total ?? 0} orders</span>
      </div>

      {isLoading ? <Skeleton className="h-48 w-full" /> : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="px-4 py-2.5 w-8">
                  <input type="checkbox" checked={allSelected} onChange={toggleAll} className="rounded" />
                </th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500">User</th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500">Course</th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500">Amount</th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500">Status</th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500">Enrolled?</th>
                <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500">Date</th>
                <th className="px-4 py-2.5 w-10"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {orders.map((o: any) => (
                <tr key={o.id} className={cn("hover:bg-gray-50", selectedIds.includes(o.id) && "bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]")}>
                  <td className="px-4 py-2.5">
                    <input type="checkbox" checked={selectedIds.includes(o.id)}
                      onChange={() => setSelectedIds(ids => ids.includes(o.id) ? ids.filter(i => i !== o.id) : [...ids, o.id])}
                      className="rounded" />
                  </td>
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-gray-900 text-xs">{o.user?.displayName ?? o.user?.name ?? "Unknown"}</p>
                    <p className="text-xs text-gray-400">{o.user?.email}</p>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-gray-700 max-w-[160px] truncate">{o.course?.title ?? "—"}</td>
                  <td className="px-4 py-2.5 text-xs font-medium text-gray-900">${Number(o.amount).toFixed(2)}</td>
                  <td className="px-4 py-2.5">
                    <Badge className={`text-xs ${STATUS_BADGE[o.status] ?? "bg-gray-100 text-gray-600"}`}>{o.status}</Badge>
                  </td>
                  <td className="px-4 py-2.5">
                    {o.hasEnrollment
                      ? <Badge className="text-xs bg-green-100 text-green-700">Yes</Badge>
                      : <Badge className="text-xs bg-gray-100 text-gray-500">No</Badge>}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-gray-400">{new Date(o.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-2.5">
                    <Button size="sm" variant="ghost" className="h-6 w-6 p-0 text-red-400 hover:bg-red-50"
                      onClick={() => { if (confirm("Delete this order?")) deleteOrder.mutate({ orderId: o.id }); }}>
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {orders.length === 0 && (
            <div className="text-center py-10 text-gray-400 text-sm">
              <ShoppingBag className="w-8 h-8 mx-auto mb-2 opacity-30" />
              No orders found
            </div>
          )}
        </div>
      )}

      {(data?.total ?? 0) > 25 && (
        <div className="flex justify-center gap-2">
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
          <span className="text-xs text-gray-400 self-center">Page {page}</span>
          <Button size="sm" variant="outline" disabled={page * 25 >= (data?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Next</Button>
        </div>
      )}
    </div>
  );
}

// ─── Enrollment Export Tab ────────────────────────────────────────────────────

function EnrollmentExportTab() {
  const [courseId, setCourseId] = useState<number | undefined>(undefined);
  const [includePending, setIncludePending] = useState(false);
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [enabled, setEnabled] = useState(false);

  const { data: courses } = trpc.lmsAdmin.listCourses.useQuery({ status: "all", type: "all", page: 1, pageSize: 500 });

  const { data: exportData, isLoading: exportLoading } = trpc.lmsAdmin.exportEnrollmentsCSV.useQuery(
    { courseId, includePending, dateFrom: dateFrom || undefined, dateTo: dateTo || undefined },
    { enabled }
  );

  const handleDownloadCSV = () => {
    if (!exportData?.csv) return;
    const blob = new Blob([exportData.csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `enrollments-export-${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportToEmailCampaign = () => {
    if (!courseId) {
      toast.error("Choose a course to email active participants.");
      return;
    }
    window.location.assign(getCourseParticipantCampaignPath(courseId));
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-semibold text-gray-900">Export Enrollments</h2>
        <p className="text-xs text-gray-400 mt-0.5">Export enrollment data as CSV or send directly to an email campaign.</p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
        <h3 className="text-sm font-semibold text-gray-700">Export Filters</h3>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label className="text-xs text-gray-500 mb-1.5 block">Course (optional)</Label>
            <Select value={courseId?.toString() ?? "all"} onValueChange={v => setCourseId(v === "all" ? undefined : Number(v))}>
              <SelectTrigger className="h-8 text-sm"><SelectValue placeholder="All courses" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Courses</SelectItem>
                {(courses?.courses ?? []).map((c: any) => (
                  <SelectItem key={c.id} value={c.id.toString()}>{c.title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-3 pt-5">
            <Switch checked={includePending} onCheckedChange={setIncludePending} id="include-pending" />
            <Label htmlFor="include-pending" className="text-sm text-gray-700 cursor-pointer">Include pending orders</Label>
          </div>
          <div>
            <Label className="text-xs text-gray-500 mb-1.5 block">Date From</Label>
            <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="h-8 text-sm" />
          </div>
          <div>
            <Label className="text-xs text-gray-500 mb-1.5 block">Date To</Label>
            <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="h-8 text-sm" />
          </div>
        </div>
        <Button size="sm" className=" hover: h-8"
          onClick={() => { setEnabled(true); }}
          disabled={exportLoading}>
          {exportLoading ? <><Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />Loading...</> : <><RefreshCw className="w-3.5 h-3.5 mr-1.5" />Generate Export</>}
        </Button>
      </div>

      {/* Results */}
      {exportData && (
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-gray-900">{exportData.count} records ready</p>
              <p className="text-xs text-gray-400">{exportData.emails.length} unique email addresses</p>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" className="h-8" onClick={handleDownloadCSV}>
                <Download className="w-3.5 h-3.5 mr-1.5" /> Download CSV
              </Button>
              <Button size="sm" className=" hover: h-8" onClick={handleExportToEmailCampaign}
                disabled={!courseId}>
                <Megaphone className="w-3.5 h-3.5 mr-1.5" /> Email Active Participants
              </Button>
            </div>
          </div>

          {/* Preview table */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  {["Type", "Email", "Name", "Credentials", "Specialty", "Location", "Course", "Date", "Progress"].map(h => (
                    <th key={h} className="text-left px-3 py-2 text-xs font-semibold text-gray-500">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(exportData.preview ?? []).map((row, i) => (
                  <tr key={i} className="hover:bg-gray-50">
                    {[row.type, row.email, row.name, row.credentials, row.specialty, row.location, row.course, row.enrolledAt, row.progressPct].map((value, j) => (
                      <td key={j} className="px-3 py-2 text-gray-700 max-w-[120px] truncate">{value ?? "—"}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {exportData.count > 10 && (
              <p className="text-xs text-gray-400 text-center py-2">Showing first 10 of {exportData.count} rows. Download CSV for full data.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Analytics Tab ────────────────────────────────────────────────────────────

function AnalyticsTab() {
  const { data, isLoading } = trpc.lmsAdmin.getAnalytics.useQuery();
  const { data: orders, isLoading: ordersLoading } = trpc.lmsAdmin.getOrders.useQuery({ page: 1, pageSize: 10 });

  return (
    <div className="space-y-6">
      {isLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}</div>
      ) : data && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: "Total Courses", value: data.totalCourses, icon: <BookOpen className="w-5 h-5 text-[var(--org-primary)]" /> },
            { label: "Enrollments", value: data.totalEnrollments, icon: <Users className="w-5 h-5 text-blue-500" /> },
            { label: "Completions", value: data.completions, icon: <CheckCircle className="w-5 h-5 text-green-500" /> },
            { label: "Revenue", value: `$${Number(data.totalRevenue ?? 0).toFixed(0)}`, icon: <DollarSign className="w-5 h-5 text-yellow-500" /> },
          ].map(stat => (
            <div key={stat.label} className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-3">
              {stat.icon}
              <div>
                <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
                <p className="text-xs text-gray-500">{stat.label}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Top courses */}
      {data?.topCourses && data.topCourses.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-900 mb-4 text-sm">Top Courses by Enrollment</h3>
          <div className="space-y-3">
            {data.topCourses.map((c: any) => (
              <div key={c.courseId} className="flex items-center gap-3">
                <span className="text-sm text-gray-700 flex-1 truncate">{c.course?.title ?? "Unknown"}</span>
                <span className="text-sm font-medium text-[var(--org-primary)]">{c.enrollments} enrolled</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent orders */}
      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="px-5 py-3 border-b border-gray-100">
          <h3 className="font-semibold text-gray-900 text-sm">Recent Orders</h3>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left px-4 py-2 text-xs font-semibold text-gray-500">User</th>
              <th className="text-left px-4 py-2 text-xs font-semibold text-gray-500">Course</th>
              <th className="text-left px-4 py-2 text-xs font-semibold text-gray-500">Amount</th>
              <th className="text-left px-4 py-2 text-xs font-semibold text-gray-500">Status</th>
              <th className="text-left px-4 py-2 text-xs font-semibold text-gray-500">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {ordersLoading ? (
              <tr><td colSpan={5} className="px-4 py-4 text-center text-gray-400 text-xs">Loading...</td></tr>
            ) : (orders?.orders ?? []).map((o: any) => (
              <tr key={o.id} className="hover:bg-gray-50">
                <td className="px-4 py-2.5 text-gray-700">{o.user?.displayName ?? o.user?.email ?? "—"}</td>
                <td className="px-4 py-2.5 text-gray-700 truncate max-w-[160px]">{o.course?.title ?? "—"}</td>
                <td className="px-4 py-2.5 font-medium text-gray-900">${Number(o.amount).toFixed(2)}</td>
                <td className="px-4 py-2.5">
                  <Badge className={`text-xs ${o.status === "paid" ? "bg-green-100 text-green-700" : o.status === "pending" ? "bg-yellow-100 text-yellow-700" : "bg-red-100 text-red-700"}`}>{o.status}</Badge>
                </td>
                <td className="px-4 py-2.5 text-xs text-gray-400">{new Date(o.createdAt).toLocaleDateString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {(orders?.orders ?? []).length === 0 && !ordersLoading && (
          <div className="text-center py-8 text-gray-400 text-sm">No orders yet</div>
        )}
      </div>
    </div>
  );
}

// ─── LMS Nav Config ───────────────────────────────────────────────────────────

const LMS_NAV_GROUPS = [
  {
    label: "Content",
    color: "teal",
    items: [
      { value: "courses",     label: "Courses",     icon: BookOpen },
      { value: "quizzes",     label: "Quizzes",     icon: HelpCircle },
      { value: "cohorts",     label: "Cohorts",     icon: Users },
      { value: "downloads",   label: "Downloads",   icon: Download },
      { value: "products",    label: "Products",    icon: ShoppingBag },
      { value: "webinars",    label: "Webinars",    icon: Radio },
      { value: "bundles",     label: "Bundles",     icon: Layers },
      { value: "memberships", label: "Memberships", icon: Award },
      { value: "communities", label: "Communities", icon: Globe },
    ],
  },
  {
    label: "Sales",
    color: "teal",
    items: [
      { value: "orderbumps",  label: "Order Bumps", icon: Tag },
      { value: "collections", label: "Collections", icon: LayoutGrid },
    ],
  },
  {
    label: "People",
    color: "teal",
    items: [
      { value: "groups",      label: "Teams",      icon: Users },
      { value: "instructors", label: "Instructors", icon: GraduationCap },
      { value: "certificates",label: "Certificates",icon: CheckCircle },
      { value: "enrollments", label: "Enrollments", icon: UserCheck },
      { value: "orders",       label: "Orders",       icon: ShoppingBag },
      { value: "export",       label: "Export",       icon: Download },
    ],
  },
  {
    label: "Insights",
    color: "teal",
    items: [
      { value: "analytics",   label: "Analytics",   icon: TrendingUp },
      { value: "affiliates",  label: "Affiliates",  icon: DollarSign },
      { value: "activity_log", label: "Activity Log ↗", icon: Activity, href: getAdminUrl("/lms/activity") },
    ],
  },
  {
    label: "Tools",
    color: "gray",
    items: [
      { value: "question_bank",     label: "Question Bank",     icon: Database },
      { value: "publish_requests",  label: "Publish Requests",  icon: CheckCircle },
      { value: "trash",             label: "Trash",             icon: Trash2, danger: true },
    ],
  },
  {
    label: "Settings",
    color: "gray",
    items: [
      { value: "lms_settings", label: "Publish Domains", icon: Globe },
    ],
  },
] as const;

const GROUP_COLORS: Record<string, { bg: string; text: string; activeBg: string; activeText: string; dot: string }> = {
  teal:   { bg: "bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]",   text: "text-[var(--org-primary)]",   activeBg: "bg-[var(--org-primary)]",   activeText: "text-white", dot: "bg-[var(--org-primary)]" },
  teal2: { bg: "bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]",   text: "text-[var(--org-primary)]",   activeBg: "bg-[var(--org-primary)]",   activeText: "text-white", dot: "bg-[var(--org-primary)]" },
  blue:   { bg: "bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]",   text: "text-[var(--org-primary)]",   activeBg: "bg-[var(--org-primary)]",   activeText: "text-white", dot: "bg-[var(--org-primary)]" },
  orange: { bg: "bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]",   text: "text-[var(--org-primary)]",   activeBg: "bg-[var(--org-primary)]",   activeText: "text-white", dot: "bg-[var(--org-primary)]" },
  gray:   { bg: "bg-gray-50",   text: "text-gray-600",   activeBg: "bg-gray-700",   activeText: "text-white", dot: "bg-gray-400" },
};

// ─── Main LMSAdmin Component ──────────────────────────────────────────────────
export default function LMSAdmin({ tab: tabProp }: { tab?: string } = {}) {
  const [location] = useLocation();
  // Derive active tab from route path (/lms/manage/:tab) or legacy ?tab= query param
  const getTabFromLocation = () => {
    // Route-based: /lms/manage/courses → "courses"
    const pathMatch = location.match(/^\/lms\/manage\/([^/?]+)/);
    if (pathMatch) return pathMatch[1];
    // Prop-based (when rendered with explicit tab)
    if (tabProp) return tabProp;
    // Legacy query param fallback
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const qTab = params.get("tab");
      if (qTab) return qTab;
      const editDownload = params.get("editDownload");
      const editProduct = params.get("editProduct");
      if (editDownload) return "downloads";
      if (editProduct) return "products";
    }
    return "courses";
  };
  const urlEditCourse = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("editCourse") : null;
  const urlEditDownload = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("editDownload") : null;
  const urlEditProduct = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("editProduct") : null;
  const [activeTab, setActiveTab] = useState(() => getTabFromLocation());
  const [editingCourseId, setEditingCourseId] = useState<number | null>(urlEditCourse ? Number(urlEditCourse) : null);
  // Sync activeTab whenever the route location changes
  useEffect(() => {
    const newTab = getTabFromLocation();
    if (newTab !== activeTab) {
      setActiveTab(newTab);
      setEditingCourseId(null);
    }
  }, [location]);
  // Flatten all tabs to find active group color
  const allItems = LMS_NAV_GROUPS.flatMap(g => g.items.map(i => ({ ...i, groupColor: g.color })));
  const activeItem = allItems.find(i => i.value === activeTab);
  const activeGroupColor = activeItem?.groupColor ?? "teal";

  return (
    <div className="lms-org-theme w-full">
      <div className="py-2">
        {editingCourseId ? (
          <CourseEditor courseId={editingCourseId} onBack={() => setEditingCourseId(null)} />
        ) : (
          <div className="w-full">
              {activeTab === "courses"     && <CoursesTab onEdit={setEditingCourseId} typeFilter="course" />}
              {activeTab === "quizzes"     && <CoursesTab onEdit={setEditingCourseId} typeFilter="quiz" />}
              {activeTab === "cohorts"     && <CoursesTab onEdit={setEditingCourseId} typeFilter="cohort" />}
              {activeTab === "downloads"   && <DigitalDownloadsAdmin initialEditId={urlEditDownload ? Number(urlEditDownload) : undefined} />}
              {activeTab === "products"    && <PhysicalProductsAdmin initialEditId={urlEditProduct ? Number(urlEditProduct) : undefined} />}
              {activeTab === "webinars"    && <WebinarsPage />}
              {activeTab === "bundles"     && <BundlesPage />}
              {activeTab === "memberships" && <MembershipsPage />}
              {activeTab === "communities" && <CommunitiesTab />}
              {activeTab === "orderbumps"  && <OrderBumpsAdmin />}
              {activeTab === "collections" && <CollectionsTab />}
              {activeTab === "groups"      && <GroupsTab />}
              {activeTab === "instructors" && <InstructorsTab />}
              {activeTab === "certificates"&& <CertificateTemplatesAdmin />}
              {activeTab === "enrollments" && <EnrollmentsWithPreviewsTab />}
              {activeTab === "orders"      && <OrdersManagementTab />}
              {activeTab === "export"      && <EnrollmentExportTab />}
              {activeTab === "analytics"   && <AnalyticsTab />}
              {activeTab === "affiliates"  && <AffiliatesTab />}
              {activeTab === "question_bank"    && <QuestionBankAdmin />}
              {activeTab === "publish_requests" && <PublishRequestsTab />}
              {activeTab === "trash"             && <TrashTab />}
              {activeTab === "lms_settings"      && <LMSPublishDomainSettings />}
            </div>
        )}
          </div>
    </div>
  );
}
// ─── Communities Tab helpers (top-level to satisfy React rules of hooks) ─────

function CommunityFormInline({
  community, onClose, onCreate, onUpdate, isCreating, isUpdating,
}: {
  community?: any; onClose: () => void;
  onCreate: (data: any) => void; onUpdate: (data: any) => void;
  isCreating: boolean; isUpdating: boolean;
}) {
  const [form, setForm] = useState({
    title: community?.title ?? "",
    slug: community?.slug ?? "",
    description: community?.description ?? "",
    privacy: community?.privacy ?? "public",
    accessType: community?.accessType ?? "free",
    accentColor: community?.accentColor ?? "#189aa1",
    status: community?.status ?? "published",
  });
  function handleSubmit() {
    if (!form.title.trim() || !form.slug.trim()) { toast("Title and slug are required"); return; }
    if (community) onUpdate({ id: community.id, ...form });
    else onCreate(form);
  }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label className="text-xs font-medium text-gray-600 mb-1 block">Title *</Label>
          <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Community title" />
        </div>
        <div>
          <Label className="text-xs font-medium text-gray-600 mb-1 block">Slug *</Label>
          <Input value={form.slug} onChange={e => setForm(f => ({ ...f, slug: e.target.value.toLowerCase().replace(/\s+/g, "-") }))} placeholder="url-slug" />
        </div>
      </div>
      <div>
        <Label className="text-xs font-medium text-gray-600 mb-1 block">Description</Label>
        <Input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="What is this community about?" />
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div>
          <Label className="text-xs font-medium text-gray-600 mb-1 block">Privacy</Label>
          <Select value={form.privacy} onValueChange={v => setForm(f => ({ ...f, privacy: v }))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="public">Public</SelectItem>
              <SelectItem value="private">Private</SelectItem>
              <SelectItem value="paid">Paid</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs font-medium text-gray-600 mb-1 block">Access</Label>
          <Select value={form.accessType} onValueChange={v => setForm(f => ({ ...f, accessType: v }))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="free">Free</SelectItem>
              <SelectItem value="paid">Paid</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label className="text-xs font-medium text-gray-600 mb-1 block">Status</Label>
          <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="published">Published</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label className="text-xs font-medium text-gray-600 mb-1 block">Accent Color</Label>
          <div className="flex items-center gap-2">
            <input type="color" value={form.accentColor} onChange={e => setForm(f => ({ ...f, accentColor: e.target.value }))} className="w-9 h-9 rounded cursor-pointer border" />
            <Input value={form.accentColor} onChange={e => setForm(f => ({ ...f, accentColor: e.target.value }))} className="w-28" />
          </div>
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button className=" hover:" onClick={handleSubmit} disabled={isCreating || isUpdating}>
          {community ? "Save Changes" : "Create Community"}
        </Button>
      </div>
    </div>
  );
}

function ChannelFormInline({
  communityId, onClose, onAdd, isAdding,
}: {
  communityId: number; onClose: () => void;
  onAdd: (data: any) => void; isAdding: boolean;
}) {
  const [form, setForm] = useState({ name: "", description: "", type: "discussion" as string });
  function handleSubmit() {
    if (!form.name.trim()) { toast("Channel name is required"); return; }
    onAdd({ communityId, name: form.name, description: form.description || undefined, type: form.type });
  }
  return (
    <div className="space-y-4">
      <div>
        <Label className="text-xs font-medium text-gray-600 mb-1 block">Channel Name *</Label>
        <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="general" />
      </div>
      <div>
        <Label className="text-xs font-medium text-gray-600 mb-1 block">Description</Label>
        <Input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} placeholder="What is this channel for?" />
      </div>
      <div>
        <Label className="text-xs font-medium text-gray-600 mb-1 block">Type</Label>
        <Select value={form.type} onValueChange={v => setForm(f => ({ ...f, type: v }))}>
          <SelectTrigger><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="discussion">Discussion</SelectItem>
            <SelectItem value="announcements">Announcements</SelectItem>
            <SelectItem value="resources">Resources</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button className=" hover:" onClick={handleSubmit} disabled={isAdding}>
          Add Channel
        </Button>
      </div>
    </div>
  );
}

// ─── Communities Tab ────────────────────────────────────────────────────────

function CommunitiesTab() {
  const { user } = useAuth();
  const isAdmin = ["admin", "site_owner", "site_admin", "org_super_admin", "org_admin"].includes((user as any)?.role);
  const utils = trpc.useUtils();

  // Community list
  const { data: communities, isLoading: commLoading } = trpc.community.admin.listAllCommunities.useQuery(undefined, { enabled: isAdmin });
  const [activeCommunityId, setActiveCommunityId] = useState<number | null>(null);

  // Tabs within the communities panel
  const [activeSubTab, setActiveSubTab] = useState<"communities" | "channels" | "moderation" | "announcements" | "badges">("communities");

  // Community form state
  const [showCommunityForm, setShowCommunityForm] = useState(false);
  const [editCommunity, setEditCommunity] = useState<any>(null);

  // Channel form state
  const [showChannelForm, setShowChannelForm] = useState(false);

  // Announcement form state
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementBody, setAnnouncementBody] = useState("");

  // Badge award state
  const [awardUserId, setAwardUserId] = useState("");

  // Reports
  const { data: reports } = trpc.community.admin.listReports.useQuery(
    { status: "pending" },
    { enabled: isAdmin }
  );

    // Channels for the active community
  const { data: channelList, isLoading: channelsLoading } = trpc.community.admin.listChannels.useQuery(
    { communityId: activeCommunityId! },
    { enabled: isAdmin && activeCommunityId !== null }
  );
  // Mutations
  const createCommunity = trpc.community.admin.createCommunity.useMutation({
    onSuccess: () => { toast.success("Community created!"); utils.community.admin.listAllCommunities.invalidate(); setShowCommunityForm(false); },
    onError: e => toast.error(e.message),
  });
  const updateCommunity = trpc.community.admin.updateCommunity.useMutation({
    onSuccess: () => { toast.success("Community updated!"); utils.community.admin.listAllCommunities.invalidate(); setShowCommunityForm(false); setEditCommunity(null); },
    onError: e => toast.error(e.message),
  });
  const addChannel = trpc.community.admin.addChannel.useMutation({
    onSuccess: () => { toast.success("Channel added!"); utils.community.admin.listChannels.invalidate(); setShowChannelForm(false); },
    onError: e => toast.error(e.message),
  });
  const deleteChannel = trpc.community.admin.deleteChannel.useMutation({
    onSuccess: () => { toast.success("Channel deleted"); utils.community.admin.listChannels.invalidate(); },
    onError: e => toast.error(e.message),
  });
  const resolveReport = trpc.community.admin.resolveReport.useMutation({
    onSuccess: () => { toast.success("Report resolved"); utils.community.admin.listReports.invalidate(); },
    onError: e => toast.error(e.message),
  });
    const postAnnouncement = trpc.community.admin.postAnnouncement.useMutation({
    onSuccess: () => { toast.success("Announcement posted!"); setAnnouncementTitle(""); setAnnouncementBody(""); },
    onError: e => toast.error(e.message),
  });
  // Badges
  const { data: badges } = trpc.community.admin.listBadges.useQuery(undefined, { enabled: isAdmin });
  const [showBadgeForm, setShowBadgeForm] = useState(false);
  const [badgeName, setBadgeName] = useState("");
  const [badgeSlug, setBadgeSlug] = useState("");
  const [badgeEmoji, setBadgeEmoji] = useState("🏅");
  const [badgeXP, setBadgeXP] = useState(0);
  const [badgeDesc, setBadgeDesc] = useState("");
  const createBadge = trpc.community.admin.createBadge.useMutation({
    onSuccess: () => { toast.success("Badge created!"); utils.community.admin.listBadges.invalidate(); setShowBadgeForm(false); setBadgeName(""); setBadgeSlug(""); setBadgeEmoji("🏅"); setBadgeXP(0); setBadgeDesc(""); },
    onError: e => toast.error(e.message),
  });
  // Auto-select first community
  useEffect(() => {
    if (communities?.length && !activeCommunityId) setActiveCommunityId(communities[0].id);
  }, [communities]);

    if (!isAdmin) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-500">
        <Shield className="w-8 h-8 mr-2" /> Admin access required
      </div>
    );
  }

  const pendingReports = reports?.filter((r: any) => r.status === "pending") ?? [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Community Management</h2>
          <p className="text-sm text-gray-500 mt-0.5">Manage communities, channels, moderation, and announcements</p>
        </div>
        <Button className=" hover:" onClick={() => { setEditCommunity(null); setShowCommunityForm(true); }}>
          <Plus className="w-4 h-4 mr-2" /> New Community
        </Button>
      </div>

      {/* Sub-tabs */}
      <div className="flex gap-1 border-b border-gray-200">
        {([
          { key: "communities", label: "Communities", icon: Users },
          { key: "channels", label: "Channels", icon: Hash },
          { key: "moderation", label: "Moderation", icon: Flag, badge: pendingReports.length },
          { key: "announcements", label: "Announcements", icon: Megaphone },
          { key: "badges", label: "Badges", icon: Award },
        ] as const).map(({ key, label, icon: Icon, badge }) => (
          <button
            key={key}
            onClick={() => setActiveSubTab(key)}
            className={cn(
              "flex items-center gap-1.5 px-4 py-2 text-sm font-medium border-b-2 transition-colors",
              activeSubTab === key
                ? "border-[var(--org-primary)] text-[var(--org-primary)]"
                : "border-transparent text-gray-500 hover:text-gray-700"
            )}
          >
            <Icon className="w-4 h-4" />
            {label}
            {badge != null && badge > 0 && (
              <span className="ml-1 bg-red-500 text-white text-xs rounded-full px-1.5 py-0.5 leading-none">{badge}</span>
            )}
          </button>
        ))}
      </div>

      {/* Communities sub-tab */}
      {activeSubTab === "communities" && (
        <div className="space-y-3">
          {showCommunityForm && (
            <div className="border border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] rounded-xl bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)] p-5">
              <h3 className="font-semibold text-gray-900 mb-4">{editCommunity ? "Edit Community" : "Create Community"}</h3>
              <CommunityFormInline
                community={editCommunity}
                onClose={() => { setShowCommunityForm(false); setEditCommunity(null); }}
                onCreate={data => createCommunity.mutate(data as any)}
                onUpdate={data => updateCommunity.mutate(data as any)}
                isCreating={createCommunity.isPending}
                isUpdating={updateCommunity.isPending}
              />
            </div>
          )}
          {commLoading ? (
            <div className="space-y-3">{[1,2,3].map(i => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
          ) : !communities?.length ? (
            <div className="text-center py-16 text-gray-400">
              <Globe className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="font-medium">No communities yet</p>
              <p className="text-sm mt-1">Create your first community to get started.</p>
            </div>
          ) : (
            communities.map((c: any) => (
              <div key={c.id} className={cn(
                "flex items-center gap-4 bg-white rounded-xl border px-4 py-3 transition-all",
                activeCommunityId === c.id ? "ring-2 ring-[var(--org-primary)] border-[var(--org-primary)]" : "border-gray-200 hover:border-[var(--org-primary)]"
              )}>
                <div className="w-11 h-11 rounded-xl flex-shrink-0 flex items-center justify-center text-white font-bold text-lg"
                  style={{ backgroundColor: c.accentColor || "#189aa1" }}>
                  {c.title.charAt(0)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-gray-900">{c.title}</span>
                    <Badge variant="outline" className="text-xs capitalize">{c.status}</Badge>
                    <Badge variant="secondary" className="text-xs capitalize">{c.privacy}</Badge>
                    <Badge variant="secondary" className="text-xs capitalize">{c.accessType}</Badge>
                  </div>
                  <p className="text-sm text-gray-500 truncate mt-0.5">{c.description || "No description"}</p>
                  <p className="text-xs text-gray-400 mt-0.5">/{c.slug} · {(c.memberCount ?? 0).toLocaleString()} members</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" onClick={() => { setActiveCommunityId(c.id); setActiveSubTab("channels"); }}>
                    <Hash className="w-3.5 h-3.5 mr-1" /> Channels
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => { setEditCommunity(c); setShowCommunityForm(true); }}>
                    <Edit2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Channels sub-tab */}
      {activeSubTab === "channels" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Select value={activeCommunityId?.toString() ?? ""} onValueChange={v => setActiveCommunityId(parseInt(v))}>
              <SelectTrigger className="w-56"><SelectValue placeholder="Select community" /></SelectTrigger>
              <SelectContent>
                {communities?.map((c: any) => (
                  <SelectItem key={c.id} value={c.id.toString()}>{c.title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button className=" hover:" disabled={!activeCommunityId}
              onClick={() => setShowChannelForm(true)}>
              <Plus className="w-4 h-4 mr-2" /> Add Channel
            </Button>
          </div>
          {showChannelForm && activeCommunityId && (
            <div className="border border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] rounded-xl bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)] p-5">
              <h3 className="font-semibold text-gray-900 mb-4">Add Channel</h3>
              <ChannelFormInline
                communityId={activeCommunityId}
                onClose={() => setShowChannelForm(false)}
                onAdd={data => addChannel.mutate(data as any)}
                isAdding={addChannel.isPending}
              />
            </div>
          )}
          {!activeCommunityId ? (
            <div className="text-center py-12 text-gray-400">Select a community to manage its channels.</div>
          ) : channelsLoading ? (
            <div className="space-y-2">{[1,2,3].map(i => <Skeleton key={i} className="h-14 rounded-lg" />)}</div>
          ) : !channelList?.length ? (
            <div className="text-center py-12 text-gray-400">
              <Hash className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p>No channels yet. Add one to get started.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {channelList.map((ch: any) => (
                <div key={ch.id} className="flex items-center gap-3 bg-white rounded-lg border border-gray-200 px-4 py-3">
                  <Hash className="w-5 h-5 text-gray-400 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-900">{ch.name}</span>
                      {ch.isDefault && <Badge className="text-xs bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] text-[var(--org-primary)] border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)]">Default</Badge>}
                      <Badge variant="secondary" className="text-xs capitalize">{ch.type?.replace("_", " ")}</Badge>
                    </div>
                    {ch.description && <p className="text-sm text-gray-500">{ch.description}</p>}
                  </div>
                  <Button variant="outline" size="sm" className="text-red-600 hover:text-red-700"
                    onClick={() => { if (confirm(`Delete #${ch.name}?`)) deleteChannel.mutate({ channelId: ch.id }); }}>
                    <Trash2 className="w-3.5 h-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Moderation sub-tab */}
      {activeSubTab === "moderation" && (
        <div className="space-y-3">
          {pendingReports.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              <CheckCircle className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="font-medium">No pending reports</p>
              <p className="text-sm mt-1">Community is clean!</p>
            </div>
          ) : (
            pendingReports.map((r: any) => (
              <div key={r.id} className="bg-white rounded-xl border border-gray-200 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Badge variant="destructive" className="text-xs">Pending</Badge>
                      <span className="text-xs text-gray-500 capitalize">{r.targetType} report</span>
                    </div>
                    <p className="text-sm text-gray-700"><strong>Reason:</strong> {r.reason}</p>
                    {r.details && <p className="text-sm text-gray-500 mt-1">{r.details}</p>}
                    <p className="text-xs text-gray-400 mt-1">Reported by user #{r.reporterId} · Target ID: {r.targetId}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" className="text-green-600 border-green-200 hover:bg-green-50"
                      onClick={() => resolveReport.mutate({ reportId: r.id, status: "dismissed" })}>
                      <CheckCircle className="w-3.5 h-3.5 mr-1" /> Dismiss
                    </Button>
                    <Button size="sm" variant="outline" className="text-red-600 border-red-200 hover:bg-red-50"
                      onClick={() => resolveReport.mutate({ reportId: r.id, status: "reviewed" })}>
                      <XCircle className="w-3.5 h-3.5 mr-1" /> Mark Reviewed
                    </Button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Announcements sub-tab */}
      {activeSubTab === "announcements" && (
        <div className="space-y-4">
          <div className="border border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] rounded-xl bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)] p-5">
            <h3 className="font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[var(--org-primary)]" /> Post Announcement
            </h3>
            <div className="space-y-3">
              <div>
                <Label className="text-xs font-medium text-gray-600 mb-1 block">Community</Label>
                <Select value={activeCommunityId?.toString() ?? ""} onValueChange={v => setActiveCommunityId(parseInt(v))}>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Select community" /></SelectTrigger>
                  <SelectContent>
                    {communities?.map((c: any) => (
                      <SelectItem key={c.id} value={c.id.toString()}>{c.title}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs font-medium text-gray-600 mb-1 block">Title *</Label>
                <Input value={announcementTitle} onChange={e => setAnnouncementTitle(e.target.value)} placeholder="Announcement title" />
              </div>
              <div>
                <Label className="text-xs font-medium text-gray-600 mb-1 block">Body *</Label>
                <RichTextEditor
                  value={announcementBody}
                  onChange={setAnnouncementBody}
                  placeholder="Write your announcement here..."
                  minHeight={120}
                />
              </div>
              <div className="flex justify-end">
                <Button className=" hover:"
                  disabled={!activeCommunityId || !announcementTitle.trim() || !announcementBody.trim() || postAnnouncement.isPending}
                  onClick={() => postAnnouncement.mutate({ communityId: activeCommunityId!, title: announcementTitle, body: announcementBody })}>
                  <Megaphone className="w-4 h-4 mr-2" /> Post Announcement
                </Button>
              </div>
            </div>
          </div>
                    <p className="text-xs text-gray-400">Announcements are pinned posts in the Announcements channel and notify all community members.</p>
        </div>
      )}
      {/* Badges sub-tab */}
      {activeSubTab === "badges" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2"><Award className="w-4 h-4 text-[var(--org-primary)]" /> Badge Management</h3>
            <Button className=" hover:" size="sm" onClick={() => setShowBadgeForm(v => !v)}>
              <Plus className="w-4 h-4 mr-1" /> New Badge
            </Button>
          </div>
          {showBadgeForm && (
            <div className="border border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] rounded-xl bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)] p-5 space-y-3">
              <h4 className="font-medium text-gray-900">Create Badge</h4>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-medium text-gray-600 mb-1 block">Name *</Label>
                  <Input value={badgeName} onChange={e => setBadgeName(e.target.value)} placeholder="e.g. First Post" />
                </div>
                <div>
                  <Label className="text-xs font-medium text-gray-600 mb-1 block">Slug *</Label>
                  <Input value={badgeSlug} onChange={e => setBadgeSlug(e.target.value)} placeholder="e.g. first_post" />
                </div>
                <div>
                  <Label className="text-xs font-medium text-gray-600 mb-1 block">Emoji</Label>
                  <Input value={badgeEmoji} onChange={e => setBadgeEmoji(e.target.value)} placeholder="🏅" className="w-20" />
                </div>
                <div>
                  <Label className="text-xs font-medium text-gray-600 mb-1 block">XP Required</Label>
                  <Input type="number" value={badgeXP} onChange={e => setBadgeXP(parseInt(e.target.value) || 0)} placeholder="0" />
                </div>
              </div>
              <div>
                <Label className="text-xs font-medium text-gray-600 mb-1 block">Description</Label>
                <Input value={badgeDesc} onChange={e => setBadgeDesc(e.target.value)} placeholder="Badge description" />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setShowBadgeForm(false)}>Cancel</Button>
                <Button size="sm" className=" hover:"
                  disabled={!badgeName.trim() || !badgeSlug.trim() || createBadge.isPending}
                  onClick={() => createBadge.mutate({ name: badgeName, slug: badgeSlug, iconEmoji: badgeEmoji, xpRequired: badgeXP, description: badgeDesc || undefined })}>
                  Create Badge
                </Button>
              </div>
            </div>
          )}
          {!badges?.length ? (
            <div className="text-center py-12 text-gray-400">
              <Award className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p>No badges yet. Create one to reward community members.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {badges.map((b: any) => (
                <div key={b.id} className="flex items-center gap-3 bg-white rounded-xl border border-gray-200 px-4 py-3">
                  <div className="text-2xl flex-shrink-0">{b.iconEmoji || "🏅"}</div>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-gray-900 text-sm truncate">{b.name}</div>
                    {b.description && <div className="text-xs text-gray-500 truncate">{b.description}</div>}
                    {b.xpRequired > 0 && <div className="text-xs text-[var(--org-primary)]">{b.xpRequired} XP required</div>}
                  </div>
                </div>
              ))}
            </div>
          )}
          <p className="text-xs text-gray-400">Badges are automatically awarded when members reach the required XP threshold or specific milestones.</p>
        </div>
      )}
    </div>
  );
}
// ─── Coming Soon Placeholder Tab ─────────────────────────────────────────────

function LMSComingSoonTab({ icon: Icon, title, description, color }: { icon: any; title: string; description: string; color: string }) {
  const colorMap: Record<string, { bg: string; iconBg: string; iconText: string; badge: string }> = {
    teal:   { bg: "bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]",   iconBg: "bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)]",   iconText: "text-[var(--org-primary)]",   badge: "bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] text-[var(--org-primary)]" },
    teal2: { bg: "bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]", iconBg: "bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)]", iconText: "text-[var(--org-primary)]", badge: "bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] text-[var(--org-primary)]" },
    blue:   { bg: "bg-blue-50",   iconBg: "bg-blue-100",   iconText: "text-blue-600",   badge: "bg-blue-100 text-blue-700" },
    orange: { bg: "bg-orange-50", iconBg: "bg-orange-100", iconText: "text-orange-600", badge: "bg-orange-100 text-orange-700" },
  };
  const c = colorMap[color] ?? colorMap.teal;
  return (
    <div className={cn("rounded-2xl border border-gray-200 p-12 text-center", c.bg)}>
      <div className={cn("w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center", c.iconBg)}>
        <Icon className={cn("w-8 h-8", c.iconText)} />
      </div>
      <span className={cn("inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold mb-3", c.badge)}>
        <Sparkles className="w-3 h-3" /> Coming Soon
      </span>
      <h2 className="text-xl font-bold text-gray-900 mb-2">{title}</h2>
      <p className="text-sm text-gray-500 max-w-md mx-auto">{description}</p>
    </div>
  );
}

// ─── Enrollments + Free Previews Combined Tab ─────────────────────────────────

function EnrollmentsWithPreviewsTab() {
  const [subTab, setSubTab] = useState<"enrollments" | "free-previews">("enrollments");
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1 w-fit">
        <button
          onClick={() => setSubTab("enrollments")}
          className={cn(
            "px-4 py-1.5 rounded-md text-sm font-medium transition-all",
            subTab === "enrollments" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
          )}
        >
          <UserCheck className="w-3.5 h-3.5 inline mr-1.5" />Enrollments
        </button>
        <button
          onClick={() => setSubTab("free-previews")}
          className={cn(
            "px-4 py-1.5 rounded-md text-sm font-medium transition-all",
            subTab === "free-previews" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
          )}
        >
          <Eye className="w-3.5 h-3.5 inline mr-1.5" />Free Previews
        </button>
      </div>
      {subTab === "enrollments"   && <EnrollmentsTab />}
      {subTab === "free-previews" && <FreePreviewEnrollmentsTab />}
    </div>
  );
}

// ─── Trash Tab ───────────────────────────────────────────────────────────────
// ─── Free Preview Enrollments Tab ────────────────────────────────────────────────────────────────────────────────────
function FreePreviewEnrollmentsTab() {
  const [courseFilter, setCourseFilter] = useState<number | undefined>(undefined);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [exportLoading, setExportLoading] = useState(false);

  const { data: coursesData } = trpc.lmsAdmin.listCourses.useQuery({ status: "all", type: "all", page: 1, pageSize: 500 });
  const courses = coursesData?.courses;
  const { data, isLoading } = trpc.lmsAdmin.listFreePreviewEnrollments.useQuery(
    { courseId: courseFilter, search: search || undefined, page, pageSize: 50 },
    { refetchOnWindowFocus: false }
  );
  const exportQuery = trpc.lmsAdmin.exportFreePreviewEnrollmentsCsv.useQuery(
    { courseId: courseFilter, search: search || undefined },
    { enabled: false }
  );

  function handleExport() {
    setExportLoading(true);
    exportQuery.refetch().then((res) => {
      setExportLoading(false);
      if (!res.data?.csv) return;
      const blob = new Blob([res.data.csv], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `free-preview-enrollments-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    }).catch(() => setExportLoading(false));
  }

  const totalPages = data ? Math.ceil(data.total / 50) : 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <h2 className="text-base font-bold text-gray-800">Free Preview Enrollments</h2>
        <button
          onClick={handleExport}
          disabled={exportLoading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-[var(--org-primary)] hover:opacity-90 disabled:opacity-50 transition-colors"
        >
          {exportLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
          Export CSV
        </button>
      </div>

      <div className="flex flex-wrap gap-3">
        <input
          type="text"
          placeholder="Search name or email…"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm w-56 focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]"
        />
        <select
          value={courseFilter ?? ""}
          onChange={(e) => { setCourseFilter(e.target.value ? Number(e.target.value) : undefined); setPage(1); }}
          className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]"
        >
          <option value="">All Courses</option>
          {(courses ?? []).map((c: any) => (
            <option key={c.id} value={c.id}>{c.title}</option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-[var(--org-primary)]" /></div>
      ) : (
        <>
          <div className="text-xs text-gray-500 mb-2">{data?.total ?? 0} enrollment{data?.total !== 1 ? "s" : ""} found</div>
          <div className="overflow-x-auto rounded-xl border border-gray-100">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
                <tr>
                  <th className="px-4 py-3 text-left">Name</th>
                  <th className="px-4 py-3 text-left">Email</th>
                  <th className="px-4 py-3 text-left">Course</th>
                  <th className="px-4 py-3 text-left">Source</th>
                  <th className="px-4 py-3 text-left">Enrolled</th>
                  <th className="px-4 py-3 text-left">Expires</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {(data?.items ?? []).map((row: any) => (
                  <tr key={row.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3 font-medium text-gray-800">{row.firstName} {row.lastName ?? ""}</td>
                    <td className="px-4 py-3 text-gray-600">{row.email}</td>
                    <td className="px-4 py-3 text-gray-600">{row.courseTitle ?? `Course #${row.courseId}`}</td>
                    <td className="px-4 py-3">
                      <span className="text-xs px-2 py-0.5 rounded-full bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] text-[var(--org-primary)]">{row.source ?? "course_landing"}</span>
                    </td>
                    <td className="px-4 py-3 text-gray-500 text-xs">{row.createdAt ? new Date(row.createdAt).toLocaleDateString() : "-"}</td>
                    <td className="px-4 py-3 text-gray-500 text-xs">{row.accessExpiresAt ? new Date(row.accessExpiresAt).toLocaleDateString() : "-"}</td>
                  </tr>
                ))}
                {(data?.items ?? []).length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">No enrollments found</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between mt-3">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} className="px-3 py-1.5 text-xs rounded-lg border border-gray-200 disabled:opacity-40">Previous</button>
              <span className="text-xs text-gray-500">Page {page} of {totalPages}</span>
              <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page >= totalPages} className="px-3 py-1.5 text-xs rounded-lg border border-gray-200 disabled:opacity-40">Next</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

const ITEM_TYPE_LABELS: Record<string, string> = {
  course: "Course",
  quiz: "Quiz",
  download: "Download",
  product: "Product",
  bundle: "Bundle",
};
const ITEM_TYPE_COLORS: Record<string, string> = {
  course: "bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] text-[var(--org-primary)]",
  quiz: "bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] text-[var(--org-primary)]",
  download: "bg-blue-100 text-blue-700",
  product: "bg-orange-100 text-orange-700",
  bundle: "bg-pink-100 text-pink-700",
};

// ─── Publish Requests Tab ────────────────────────────────────────────────────
function PublishRequestsTab() {
  const [statusFilter, setStatusFilter] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState<any>(null);
  const [reviewNote, setReviewNote] = useState("");
  const [decision, setDecision] = useState<"approved" | "rejected">("approved");

  const { data: requests = [], isLoading, refetch } = trpc.lms.listPublishRequests.useQuery(
    statusFilter === "all" ? {} : { status: statusFilter },
  );

  const reviewMutation = trpc.lms.reviewPublishRequest.useMutation({
    onSuccess: () => { toast.success(`Request ${decision}.`); refetch(); setReviewOpen(false); setSelectedRequest(null); setReviewNote(""); },
    onError: (e) => toast.error(e.message),
  });

  function openReview(req: any, dec: "approved" | "rejected") {
    setSelectedRequest(req);
    setDecision(dec);
    setReviewNote("");
    setReviewOpen(true);
  }

  const statusColors: Record<string, string> = {
    pending:  "bg-amber-100 text-amber-700 border-amber-200",
    approved: "bg-emerald-100 text-emerald-700 border-emerald-200",
    rejected: "bg-red-100 text-red-700 border-red-200",
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-gray-900">Instructor Publish Requests</h2>
        <div className="flex gap-1">
          {(["pending", "approved", "rejected", "all"] as const).map(s => (
            <button key={s} onClick={() => setStatusFilter(s)}
              className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                statusFilter === s ? "bg-[var(--org-primary)] text-white border-[var(--org-primary)]" : "bg-white text-gray-600 border-gray-200 hover:border-[var(--org-primary)]"
              }`}>
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 animate-spin text-[var(--org-primary)]" /></div>
      ) : requests.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 p-12 text-center">
          <CheckCircle className="w-10 h-10 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 font-medium">No {statusFilter !== "all" ? statusFilter : ""} publish requests</p>
          <p className="text-xs text-gray-400 mt-1">When instructors submit courses for review, they will appear here.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((req: any) => (
            <div key={req.id} className="bg-white rounded-xl border border-gray-100 shadow-sm p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold text-gray-900 truncate">{req.courseTitle ?? `Course #${req.courseId}`}</h3>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusColors[req.status] ?? "bg-gray-100 text-gray-600 border-gray-200"}`}>
                      {req.status}
                    </span>
                  </div>
                  <p className="text-sm text-gray-500 mt-0.5">
                    Submitted by <strong>{req.instructorName ?? "Unknown"}</strong> ({req.instructorEmail ?? "—"})
                    {" · "}{new Date(req.requestedAt).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}
                  </p>
                  {req.note && (
                    <p className="mt-2 text-sm text-gray-600 bg-gray-50 rounded-lg p-3 border border-gray-100">
                      <span className="text-xs font-bold text-gray-400 uppercase tracking-wide block mb-1">Instructor Note</span>
                      {req.note}
                    </p>
                  )}
                  {req.reviewNote && (
                    <p className="mt-2 text-sm text-gray-600 bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] rounded-lg p-3 border border-[color:color-mix(in_srgb,var(--org-primary)_25%,transparent)]">
                      <span className="text-xs font-bold text-[var(--org-primary)] uppercase tracking-wide block mb-1">Review Note</span>
                      {req.reviewNote}
                    </p>
                  )}
                </div>
                {req.status === "pending" && (
                  <div className="flex gap-2 flex-shrink-0">
                    <Button size="sm" onClick={() => openReview(req, "approved")}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs h-8">
                      <CheckCircle className="w-3.5 h-3.5 mr-1" /> Approve
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => openReview(req, "rejected")}
                      className="text-red-600 border-red-200 hover:bg-red-50 text-xs h-8">
                      <XCircle className="w-3.5 h-3.5 mr-1" /> Reject
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Review dialog */}
      <Dialog open={reviewOpen} onOpenChange={setReviewOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{decision === "approved" ? "Approve" : "Reject"} Publish Request</DialogTitle>
            <DialogDescription>
              {decision === "approved"
                ? "This will publish the course immediately and notify the instructor."
                : "The course will remain unpublished. The instructor will be notified."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div>
              <Label className="text-xs text-gray-500">Review Note (optional)</Label>
              <textarea
                value={reviewNote}
                onChange={e => setReviewNote(e.target.value)}
                placeholder={decision === "approved" ? "Great work! Published." : "Please revise the introduction section before publishing."}
                className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]"
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReviewOpen(false)}>Cancel</Button>
            <Button
              disabled={reviewMutation.isPending}
              onClick={() => selectedRequest && reviewMutation.mutate({ requestId: selectedRequest.id, decision, reviewNote: reviewNote || undefined })}
              className={decision === "approved" ? "bg-emerald-600 hover:bg-emerald-700 text-white" : "bg-red-600 hover:bg-red-700 text-white"}>
              {reviewMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : (decision === "approved" ? "Approve & Publish" : "Reject")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TrashTab() {
  const [typeFilter, setTypeFilter] = useState<"all" | "course" | "quiz" | "download" | "product" | "bundle">("all");
  const [confirmPurgeAll, setConfirmPurgeAll] = useState(false);

  const { data, isLoading, refetch } = trpc.lmsAdmin.listArchive.useQuery(
    typeFilter === "all" ? {} : { itemType: typeFilter },
    { refetchOnWindowFocus: false }
  );

  const purgeItem = trpc.lmsAdmin.purgeArchiveItem.useMutation({
    onSuccess: () => { toast.success("Item permanently deleted"); refetch(); },
    onError: (e) => toast.error(e.message),
  });

  const purgeExpired = trpc.lmsAdmin.purgeExpiredArchive.useMutation({
    onSuccess: (r) => { toast.success(`Purged ${r.purged} expired item(s)`); refetch(); setConfirmPurgeAll(false); },
    onError: (e) => toast.error(e.message),
  });

  const items = data?.items ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-1.5">
          <Trash2 className="w-4 h-4 text-red-500" />
          <h2 className="text-sm font-semibold text-gray-800">Trash</h2>
          <span className="text-xs text-gray-400">(items are permanently purged 30 days after deletion)</span>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Select value={typeFilter} onValueChange={(v) => setTypeFilter(v as typeof typeFilter)}>
            <SelectTrigger className="h-8 text-xs w-36">
              <SelectValue placeholder="All Types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="course">Courses</SelectItem>
              <SelectItem value="quiz">Quizzes</SelectItem>
              <SelectItem value="download">Downloads</SelectItem>
              <SelectItem value="product">Products</SelectItem>
              <SelectItem value="bundle">Bundles</SelectItem>
            </SelectContent>
          </Select>
          {confirmPurgeAll ? (
            <div className="flex items-center gap-1">
              <span className="text-xs text-red-600">Purge all expired now?</span>
              <Button size="sm" variant="destructive" className="h-7 text-xs" onClick={() => purgeExpired.mutate()} disabled={purgeExpired.isPending}>Yes, purge</Button>
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setConfirmPurgeAll(false)}>Cancel</Button>
            </div>
          ) : (
            <Button size="sm" variant="outline" className="h-7 text-xs text-red-500 border-red-200" onClick={() => setConfirmPurgeAll(true)}>
              <Trash2 className="w-3 h-3 mr-1" /> Purge Expired
            </Button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">{[...Array(3)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
      ) : items.length === 0 ? (
        <div className="text-center py-16 text-gray-400 text-sm">Trash is empty</div>
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="text-left px-3 py-2 font-medium text-gray-600">Title</th>
                <th className="text-left px-3 py-2 font-medium text-gray-600">Type</th>
                <th className="text-left px-3 py-2 font-medium text-gray-600">Deleted</th>
                <th className="text-left px-3 py-2 font-medium text-gray-600">Purge After</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {items.map((item) => (
                <tr key={item.id} className="hover:bg-gray-50">
                  <td className="px-3 py-2 font-medium text-gray-800 max-w-xs truncate">{item.title}</td>
                  <td className="px-3 py-2">
                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${ITEM_TYPE_COLORS[item.itemType] ?? "bg-gray-100 text-gray-600"}`}>
                      {ITEM_TYPE_LABELS[item.itemType] ?? item.itemType}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-gray-500">{new Date(item.deletedAt).toLocaleDateString()}</td>
                  <td className="px-3 py-2 text-gray-500">
                    {new Date(item.purgeAt) < new Date() ? (
                      <span className="text-red-500 font-medium">Overdue</span>
                    ) : (
                      new Date(item.purgeAt).toLocaleDateString()
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 text-xs text-red-500 hover:text-red-700 hover:bg-red-50"
                      onClick={() => purgeItem.mutate({ id: item.id })}
                      disabled={purgeItem.isPending}
                    >
                      <Trash2 className="w-3 h-3 mr-1" /> Delete Now
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

import { Course360CollectionVisibilityControl, Course360CollectionVisibilityBadge, Course360CollectionDirectLinks, collectionDirectoryVisibility, type CollectionDirectoryVisibility } from "@/components/Course360CollectionVisibilityControl";
import { useCourse360CollectionScope, useCollectionDraftFence, type Course360CollectionScope } from "@/hooks/useCourse360CollectionScope";
import { DEFAULT_PLAYER_COLOR, VideoPlayerPreview } from "@/components/CustomVideoPlayer";

const VIDEO_PLAYER_COLOR_PRESETS = [
  { label: "Teal", value: "#00b4b4" },
  { label: "Ocean", value: "#0284c7" },
  { label: "Indigo", value: "#4f46e5" },
  { label: "Purple", value: "#9333ea" },
  { label: "Rose", value: "#e11d48" },
  { label: "Orange", value: "#ea580c" },
  { label: "Green", value: "#16a34a" },
  { label: "Slate", value: "#334155" },
];

// ─── Collections Tab ──────────────────────────────────────────────────────────
// ─── Sortable Collection Row ──────────────────────────────────────────────────
function SortableCollectionRow({ col, scope, onEdit, onDelete }: { col: any; scope: Course360CollectionScope; onEdit: (c: any) => void; onDelete: (c: any) => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: col.id });
  const style: React.CSSProperties = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 };
  return (
    <div ref={setNodeRef} style={style} className="bg-white border border-gray-200 rounded-xl p-4 flex items-start gap-4">
      <button {...attributes} {...listeners} className="mt-0.5 text-gray-300 hover:text-gray-500 cursor-grab active:cursor-grabbing flex-shrink-0 p-0.5">
        <GripVertical className="w-4 h-4" />
      </button>
      <div className="w-10 h-10 rounded-lg flex-shrink-0 flex items-center justify-center text-white text-xs font-bold shadow-sm"
        style={{ backgroundColor: col.color ?? "#189aa1" }}>
        {col.title.slice(0, 2).toUpperCase()}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-medium text-gray-800 text-sm">{col.title}</span>
          <Course360CollectionVisibilityBadge value={col.directoryVisibility} />
          {col.label && <Badge variant="outline" className="text-xs">{col.label}</Badge>}
          {!col.isPublished && <Badge variant="outline" className="text-xs text-orange-600 border-orange-300">Draft</Badge>}
        </div>
        {col.description && <p className="text-xs text-gray-500 mt-0.5 line-clamp-1">{col.description}</p>}
        <p className="text-xs text-gray-400 mt-1">{col.courseCount} course{col.courseCount !== 1 ? "s" : ""}</p>
      </div>
      <div className="flex gap-1 flex-shrink-0 flex-wrap">
        <Course360CollectionDirectLinks collection={col} scope={scope} />
        <Button size="sm" variant="ghost" className="h-7 text-xs text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]" onClick={() => onEdit(col)}>
          <Edit2 className="w-3 h-3 mr-1" /> Edit
        </Button>
        <Button size="sm" variant="ghost" className="h-7 text-red-400 hover:bg-red-50" onClick={() => onDelete(col)}>
          <Trash2 className="w-3 h-3" />
        </Button>
      </div>
    </div>
  );
}

function CollectionsTab() {
  const scope = useCourse360CollectionScope();
  if (!scope.ready) return <div role={scope.error ? "alert" : "status"} className="rounded-lg border border-border p-4 text-sm">{scope.error ? "Collections unavailable. Confirm your sign-in and active school, then reload." : "Confirming collection access for your active school…"}</div>;
  return <ScopedCollectionsTab key={scope.key} scope={scope} />;
}

function ScopedCollectionsTab({ scope: confirmedScope }: { scope: Course360CollectionScope }) {
  const isTabCurrent = useCollectionDraftFence(confirmedScope);
  const scope = { ...confirmedScope, isCurrent: isTabCurrent };
  const utils = trpc.useUtils();
  const { data: collections, isLoading, isError } = trpc.lmsAdmin.listCollections.useQuery(scope.input, { enabled: scope.ready, staleTime: 0 });
  const { data: allCourses } = trpc.lmsAdmin.listCourses.useQuery({ status: "all", page: 1, pageSize: 200 }, { staleTime: 0, refetchOnMount: "always", select: data => ({ ...data, courses: data.courses.filter((course: any) => course.orgId === scope.input.orgId) }) });

  const [createOpen, setCreateOpen] = useState(false);
  const [editCollection, setEditCollection] = useState<any>(null);
  const [localOrder, setLocalOrder] = useState<any[]>([]);

  // Never stage another actor/school's cached rows.
  useEffect(() => {
    if (collections && scope.isCurrent()) setLocalOrder((collections as any[]).filter(c => c.orgId === scope.input.orgId && c.actorId === scope.input.actorId));
  }, [collections, scope.key]);

  const collectionSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const [pendingCourseIds, setPendingCourseIds] = useState<number[]>([]);
  const createCollection = trpc.lmsAdmin.createCollection.useMutation({
    onSuccess: (newCol) => {
      if (!scope.isCurrent()) return;
      if (pendingCourseIds.length > 0) {
        setCourses.mutate({ ...scope.input, collectionId: newCol.id, courseIds: pendingCourseIds }, {
          onSettled: () => { if (!scope.isCurrent()) return; toast.success("Collection created"); utils.lmsAdmin.listCollections.invalidate(scope.input); setCreateOpen(false); setPendingCourseIds([]); },
        });
      } else {
        toast.success("Collection created"); utils.lmsAdmin.listCollections.invalidate(scope.input); setCreateOpen(false);
      }
    },
    onError: e => { if (scope.isCurrent()) toast.error(e.message); },
  });
  const updateCollection = trpc.lmsAdmin.updateCollection.useMutation({
    onSuccess: () => { if (!scope.isCurrent()) return; toast.success("Collection updated"); utils.lmsAdmin.listCollections.invalidate(scope.input); setEditCollection(null); },
    onError: e => { if (scope.isCurrent()) toast.error(e.message); },
  });
  const deleteCollection = trpc.lmsAdmin.deleteCollection.useMutation({
    onSuccess: () => { if (!scope.isCurrent()) return; toast.success("Collection deleted"); utils.lmsAdmin.listCollections.invalidate(scope.input); },
    onError: e => { if (scope.isCurrent()) toast.error(e.message); },
  });
  const setCourses = trpc.lmsAdmin.setCollectionCourses.useMutation({
    onSuccess: () => { if (!scope.isCurrent()) return; utils.lmsAdmin.listCollections.invalidate(scope.input); },
    onError: e => { if (scope.isCurrent()) toast.error(e.message); },
  });
  const reorderCollections = trpc.lmsAdmin.reorderCollections.useMutation({
    onError: e => { if (scope.isCurrent()) toast.error(e.message); },
  });

  const handleCollectionDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!scope.isCurrent() || !over || active.id === over.id) return;
    setLocalOrder(prev => {
      const oldIndex = prev.findIndex((c: any) => c.id === active.id);
      const newIndex = prev.findIndex((c: any) => c.id === over.id);
      const next = arrayMove(prev, oldIndex, newIndex);
      reorderCollections.mutate({ ...scope.input, orderedIds: next.map((c: any) => c.id) });
      return next;
    });
  };

  if (isError) return <div role="alert" className="rounded-lg border border-border p-4 text-sm">Collections could not be loaded. No cached collections are shown. Please reload.</div>;
  if (isLoading) return <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-gray-800">Collections</h3>
          <p className="text-xs text-gray-500 mt-0.5">Group courses by custom labels — Listed published collections appear in the Education Library directory; hidden published collections use direct links only. Drag to reorder.</p>
        </div>
        <Button size="sm" className=" hover:" onClick={() => { if (scope.isCurrent()) setCreateOpen(true); }}>
          <Plus className="w-3.5 h-3.5 mr-1" /> New Collection
        </Button>
      </div>

      {localOrder.length === 0 && (
        <div className="text-center py-12 text-gray-400 border-2 border-dashed border-gray-200 rounded-xl">
          <BookOpen className="w-8 h-8 mx-auto mb-2 opacity-40" />
          <p className="text-sm">No collections yet. Create one to group courses by topic or label.</p>
        </div>
      )}

      <DndContext sensors={collectionSensors} collisionDetection={closestCenter} onDragEnd={handleCollectionDragEnd}>
        <SortableContext items={localOrder.map((c: any) => c.id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-3">
            {localOrder.map((col: any) => (
              <SortableCollectionRow
                key={col.id}
                col={col}
                scope={scope}
                onEdit={c => { if (scope.isCurrent()) setEditCollection(c); }}
                onDelete={(c) => { if (scope.isCurrent() && confirm(`Delete collection "${c.title}"?`)) deleteCollection.mutate({ ...scope.input, id: c.id }); }}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      {/* Create Dialog */}
      {createOpen && <CollectionFormDialog
        key={`${scope.key}:new`}
        scope={scope}
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        allCourses={allCourses?.courses ?? []}
        onSave={(data, courseIds) => { if (!scope.isCurrent()) return; setPendingCourseIds(courseIds); createCollection.mutate({ ...data, ...scope.input, isPublished: data.isPublished ?? true } as any); }}
        saving={createCollection.isPending}
        title="New Collection"
      />}

      {/* Edit Dialog */}
      {editCollection && (
        <CollectionFormDialog
          key={`${scope.key}:${editCollection.id}`}
          scope={scope}
          open={!!editCollection}
          onClose={() => setEditCollection(null)}
          allCourses={allCourses?.courses ?? []}
          initial={editCollection}
          onSave={(data, courseIds) => {
            if (!scope.isCurrent()) return;
            updateCollection.mutate({ ...data, ...scope.input, id: editCollection.id } as any);
            setCourses.mutate({ ...scope.input, collectionId: editCollection.id, courseIds });
          }}
          saving={updateCollection.isPending || setCourses.isPending}
          title="Edit Collection"
        />
      )}
    </div>
  );
}

// ─── Collection Form Dialog ────────────────────────────────────────────────────
function CollectionFormDialog({
  open, onClose, allCourses, initial, onSave, saving, title, scope,
}: {
  scope: Course360CollectionScope;
  open: boolean;
  onClose: () => void;
  allCourses: any[];
  initial?: any;
  onSave: (data: any, courseIds: number[]) => void;
  saving: boolean;
  title: string;
}) {
  const isDraftCurrent = useCollectionDraftFence(scope);
  const [directoryVisibility, setDirectoryVisibility] = useState<CollectionDirectoryVisibility>(collectionDirectoryVisibility(initial?.directoryVisibility));
  const [colTitle, setColTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [label, setLabel] = useState(initial?.label ?? "");
  const [color, setColor] = useState(initial?.color ?? "#189aa1");
  const [isPublished, setIsPublished] = useState(initial?.isPublished ?? true);
  const [selectedCourseIds, setSelectedCourseIds] = useState<number[]>(initial?.courseIds ?? []);
  const [search, setSearch] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState<string>(initial?.coverImageUrl ?? "");
  const [imageUploading, setImageUploading] = useState(false);
  const uploadCollectionImage = trpc.lmsAdmin.uploadCollectionImage.useMutation({
    onSuccess: (data) => { if (!isDraftCurrent()) return; setCoverImageUrl(data.url); setImageUploading(false); },
    onError: (e) => { if (!isDraftCurrent()) return; toast.error(e.message); setImageUploading(false); },
  });
  const handleImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!isDraftCurrent()) return;
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 8_000_000) { toast.error("Image must be under 8 MB"); return; }
    if (!initial?.id) { toast.error("Save the collection first, then upload a hero image."); return; }
    setImageUploading(true);
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (!isDraftCurrent()) return;
      const dataUri = ev.target?.result as string;
      uploadCollectionImage.mutate({ ...scope.input, collectionId: initial.id, dataUri, mimeType: file.type as any });
    };
    reader.readAsDataURL(file);
  };

  const filteredCourses = allCourses.filter(c =>
    c.title.toLowerCase().includes(search.toLowerCase())
  );

  const toggleCourse = (id: number) => {
    setSelectedCourseIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handleSave = () => {
    if (!isDraftCurrent() || !colTitle.trim()) return;
    onSave({ title: colTitle.trim(), description: description || undefined, label: label || undefined, color, isPublished, directoryVisibility, coverImageUrl: coverImageUrl || undefined }, selectedCourseIds);
  };

  return (
    <Dialog open={open} onOpenChange={v => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <Label className="text-xs font-medium">Collection Title *</Label>
              <Input value={colTitle} onChange={e => setColTitle(e.target.value)} placeholder="e.g. E-Learning & CME" className="mt-1" />
            </div>
            <div>
              <Label className="text-xs font-medium">Label / Tag</Label>
              <Input value={label} onChange={e => setLabel(e.target.value)} placeholder="e.g. Featured, New, CME" className="mt-1" />
            </div>
            <div>
              <Label className="text-xs font-medium">Accent Color</Label>
              <div className="flex items-center gap-2 mt-1">
                <input type="color" value={color} onChange={e => setColor(e.target.value)}
                  className="w-10 h-9 rounded border border-gray-200 cursor-pointer p-0.5" />
                <Input value={color} onChange={e => setColor(e.target.value)} className="flex-1 font-mono text-xs" />
              </div>
            </div>
            <div className="col-span-2">
              <Label className="text-xs font-medium">Description</Label>
              <Input value={description} onChange={e => setDescription(e.target.value)} placeholder="Short description (optional)" className="mt-1" />
            </div>
            <div className="col-span-2 flex items-center gap-2">
              <Switch aria-label="Published (available by direct link)" checked={isPublished} onCheckedChange={setIsPublished} />
              <Label className="text-xs">Published (available by direct link)</Label>
            </div>
            <div className="col-span-2">
              <Course360CollectionVisibilityControl value={directoryVisibility} onChange={setDirectoryVisibility} disabled={saving} />
            </div>
            <div className="col-span-2">
              <Label className="text-xs font-medium">Hero Banner Image</Label>
              <p className="text-xs text-gray-400 mb-2">Displayed as the collection hero background. Recommended: 1400×400px. {!initial?.id && <span className="text-amber-600">Save the collection first to enable image upload.</span>}</p>
              <div className="flex items-start gap-3">
                {coverImageUrl && (
                  <img src={coverImageUrl} alt="Hero preview" className="w-32 h-20 object-cover rounded-lg border border-gray-200 flex-shrink-0" />
                )}
                <div className="flex-1">
                  <label className={`flex items-center gap-2 cursor-pointer px-3 py-2 rounded-lg border border-dashed border-gray-300 hover:border-[var(--org-primary)] text-sm text-gray-500 hover:text-[var(--org-primary)] transition-colors ${!initial?.id ? 'opacity-50 pointer-events-none' : ''}`}>
                    {imageUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
                    {imageUploading ? "Uploading..." : coverImageUrl ? "Replace image" : "Upload hero image"}
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleImageFile} disabled={imageUploading || !initial?.id} />
                  </label>
                  {coverImageUrl && (
                    <button onClick={() => setCoverImageUrl("")} className="text-xs text-red-500 hover:text-red-700 mt-1">Remove image</button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Course picker */}
          <div>
            <Label className="text-xs font-medium">Courses in this Collection</Label>
            <p className="text-xs text-gray-400 mb-2">Select which courses appear in this collection. Order matches selection order.</p>
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search courses..." className="mb-2 text-sm" />
            <div className="border border-gray-200 rounded-lg max-h-52 overflow-y-auto divide-y divide-gray-100">
              {filteredCourses.length === 0 && (
                <div className="py-6 text-center text-xs text-gray-400">No courses found</div>
              )}
              {filteredCourses.map((c: any) => (
                <label key={c.id} className="flex items-center gap-3 px-3 py-2 hover:bg-gray-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCourseIds.includes(c.id)}
                    onChange={() => toggleCourse(c.id)}
                    className="accent-[var(--org-primary)]"
                  />
                  <span className="text-sm text-gray-700 flex-1 truncate">{c.title}</span>
                  {selectedCourseIds.includes(c.id) && (
                    <span className="text-xs text-[var(--org-primary)] font-medium">#{selectedCourseIds.indexOf(c.id) + 1}</span>
                  )}
                </label>
              ))}
            </div>
            <p className="text-xs text-gray-400 mt-1">{selectedCourseIds.length} course{selectedCourseIds.length !== 1 ? "s" : ""} selected</p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button className=" hover:" onClick={handleSave} disabled={saving || !colTitle.trim()}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
            Save Collection
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Course Users Tab ─────────────────────────────────────────────────────────

function CourseUsersTab({ courseId, courseType }: { courseId: number; courseType?: string }) {
  const [, navigate] = useLocation();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [enrollDialogOpen, setEnrollDialogOpen] = useState(false);
  const [unenrollTarget, setUnenrollTarget] = useState<{ id: number; name: string } | null>(null);
  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);
  const { data, isLoading, refetch } = trpc.lmsAdmin.getCourseUsers.useQuery({
    courseId, page, pageSize: 25, search: debouncedSearch || undefined,
  });
  const removeEnrollment = trpc.lmsAdmin.removeEnrollment.useMutation({
    onSuccess: () => { toast.success("Student unenrolled successfully"); setUnenrollTarget(null); refetch(); },
    onError: e => toast.error(e.message),
  });
  // Cohort groups (for group picker in enroll dialog)
  const { data: cohortGroupsForEnroll = [] } = trpc.lmsAdmin.listCohortGroups.useQuery(
    { courseId },
    { enabled: courseType === "cohort" }
  );
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Input
          value={search}
          onChange={e => { setSearch(e.target.value); setPage(1); }}
          placeholder="Search by name or email..."
          className="max-w-xs h-8 text-sm"
        />
        <div className="flex items-center gap-2">
          {data && <span className="text-sm text-gray-500">{data.total} student{data.total !== 1 ? "s" : ""}</span>}
          <Button size="sm" className=" hover: h-8" onClick={() => setEnrollDialogOpen(true)}>
            <Plus className="w-4 h-4 mr-1" /> Enroll Student
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-14 w-full rounded-lg" />)}</div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600">Student</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600">Enrolled</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600">Progress</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600">Last Active</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-600">Access</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {(data?.enrollments ?? []).map((e: any) => (
                <tr key={e.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-gray-900 text-sm">{e.user?.displayName || e.user?.name || "Unknown"}</p>
                        {e.enrollmentType === "free_preview" && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-semibold bg-green-100 text-green-700 border border-green-200">
                            <Eye className="w-2.5 h-2.5" /> Preview
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-400">{e.user?.email ?? "—"}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600">
                    {e.enrolledAt ? new Date(e.enrolledAt).toLocaleDateString() : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="w-20 bg-gray-200 rounded-full h-1.5">
                        <div className="h-1.5 bg-[var(--org-primary)] rounded-full" style={{ width: `${e.progressPct ?? 0}%` }} />
                      </div>
                      <span className="text-xs text-gray-600">{e.progressPct ?? 0}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600">
                    {e.lastActivityAt ? new Date(e.lastActivityAt).toLocaleDateString() : "—"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-1">
                      <Badge className={`text-xs ${e.accessType === "group" ? "bg-blue-100 text-blue-700" : e.accessType === "free" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"}`}>
                        {e.accessType ?? "direct"}
                      </Badge>
                      {e.enrollmentType === "free_preview" && (
                        <Badge className="text-xs bg-amber-100 text-amber-700 border border-amber-200">free preview</Badge>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      {e.user?.id && (
                        <Button
                          size="sm" variant="ghost"
                          className="h-7 w-7 p-0 text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] hover:text-[var(--org-primary)]"
                          title="View member profile"
                          onClick={() => window.open(`/admin/users/${e.user.id}`, '_blank')}
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Button>
                      )}
                      <Button
                        size="sm" variant="ghost"
                        className="h-7 w-7 p-0 text-red-400 hover:bg-red-50 hover:text-red-600"
                        title="Unenroll student"
                        onClick={() => setUnenrollTarget({ id: e.id, name: e.user?.displayName || e.user?.name || e.user?.email || "this student" })}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
              {(data?.enrollments ?? []).length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-gray-400 text-sm">
                    <Users className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    No students enrolled yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {(data?.total ?? 0) > 25 && (
        <div className="flex justify-center gap-2">
          <Button size="sm" variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
          <Button size="sm" variant="outline" disabled={page * 25 >= (data?.total ?? 0)} onClick={() => setPage(p => p + 1)}>Next</Button>
        </div>
      )}

      <EnrollStudentDialog
        open={enrollDialogOpen}
        courseId={courseId}
        cohortGroups={courseType === "cohort" ? (cohortGroupsForEnroll as any[]) : []}
        onClose={() => setEnrollDialogOpen(false)}
        onEnrolled={() => { setEnrollDialogOpen(false); refetch(); }}
      />

      {/* Unenroll Confirmation Dialog */}
      <Dialog open={!!unenrollTarget} onOpenChange={(v) => { if (!v) setUnenrollTarget(null); }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="w-5 h-5" /> Unenroll Student?
            </DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <p className="text-sm text-gray-600">
              Remove <strong>{unenrollTarget?.name}</strong> from this course?
            </p>
            <p className="text-xs text-gray-400 mt-2">
              Their progress data will be preserved but they will lose access to the course.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUnenrollTarget(null)}>Cancel</Button>
            <Button
              variant="destructive"
              onClick={() => unenrollTarget && removeEnrollment.mutate({ id: unenrollTarget.id })}
              disabled={removeEnrollment.isPending}
            >
              {removeEnrollment.isPending ? "Removing..." : "Yes, Unenroll"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EnrollStudentDialog({ open, courseId, cohortGroups = [], onClose, onEnrolled }: { open: boolean; courseId: number; cohortGroups?: any[]; onClose: () => void; onEnrolled: () => void }) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedUser, setSelectedUser] = useState<any>(null);
  // Create & Enroll mode
  const [createMode, setCreateMode] = useState(false);
  const [newUserName, setNewUserName] = useState("");
  const [newUserEmail, setNewUserEmail] = useState("");
  // Cohort group selection
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 400);
    return () => clearTimeout(t);
  }, [query]);

  const { data: searchResults } = trpc.lmsAdmin.searchUsers.useQuery(
    { query: debouncedQuery },
    { enabled: debouncedQuery.length >= 2 }
  );

  const assignToCohortGroup = trpc.lmsAdmin.assignStudentToCohortGroup.useMutation();

  const addEnrollment = trpc.lmsAdmin.addEnrollment.useMutation({
    onSuccess: async (result) => {
      if (result.alreadyEnrolled) {
        toast.info("Student is already enrolled in this course");
      } else {
        toast.success("Student enrolled successfully!");
      }
      // Assign to cohort group if selected
      if (selectedGroupId && selectedUser) {
        try {
          await assignToCohortGroup.mutateAsync({ cohortGroupId: parseInt(selectedGroupId), userId: selectedUser.id, courseId });
          toast.success("Assigned to cohort group");
        } catch (e: any) { toast.error(`Group assignment failed: ${e.message}`); }
      }
      onEnrolled();
    },
    onError: e => toast.error(e.message),
  });

  const createAndEnroll = trpc.lmsAdmin.createAndEnrollUser.useMutation({
    onSuccess: async (result) => {
      if (result.alreadyEnrolled) {
        toast.info("This user is already enrolled in this course");
      } else if (result.isNewUser) {
        toast.success("New user created and enrolled successfully!");
      } else {
        toast.success("Existing user enrolled successfully!");
      }
      // Assign to cohort group if selected
      if (selectedGroupId && result.userId) {
        try {
          await assignToCohortGroup.mutateAsync({ cohortGroupId: parseInt(selectedGroupId), userId: result.userId, courseId });
          toast.success("Assigned to cohort group");
        } catch (e: any) { toast.error(`Group assignment failed: ${e.message}`); }
      }
      onEnrolled();
    },
    onError: e => toast.error(e.message),
  });

  const handleEnroll = () => {
    if (!selectedUser) return;
    addEnrollment.mutate({ userId: selectedUser.id, courseId });
  };

  const handleCreateAndEnroll = () => {
    if (!newUserName.trim() || !newUserEmail.trim()) return;
    createAndEnroll.mutate({ courseId, name: newUserName.trim(), email: newUserEmail.trim() });
  };

  const handleClose = () => {
    setQuery("");
    setDebouncedQuery("");
    setSelectedUser(null);
    setCreateMode(false);
    setNewUserName("");
    setNewUserEmail("");
    setSelectedGroupId("");
    onClose();
  };

  const showNoResults = debouncedQuery.length >= 2 && searchResults?.length === 0 && !selectedUser;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Enroll a Student</DialogTitle>
          <DialogDescription className="sr-only">Search for an existing user or create a new account and enroll them.</DialogDescription>
        </DialogHeader>

        {/* Mode tabs */}
        <div className="flex rounded-lg border border-gray-200 overflow-hidden mb-1">
          <button
            className={`flex-1 py-2 text-sm font-medium transition-colors flex items-center justify-center gap-1.5 ${
              !createMode ? "bg-[var(--org-primary)] text-white" : "bg-white text-gray-600 hover:bg-gray-50"
            }`}
            onClick={() => setCreateMode(false)}
          >
            <User className="w-3.5 h-3.5" /> Search Existing
          </button>
          <button
            className={`flex-1 py-2 text-sm font-medium transition-colors flex items-center justify-center gap-1.5 ${
              createMode ? "bg-[var(--org-primary)] text-white" : "bg-white text-gray-600 hover:bg-gray-50"
            }`}
            onClick={() => { setCreateMode(true); if (debouncedQuery.includes("@")) setNewUserEmail(debouncedQuery); }}
          >
            <UserPlus className="w-3.5 h-3.5" /> Create New User
          </button>
        </div>

        {!createMode ? (
          <div className="space-y-4 py-2">
            <div>
              <Label className="text-sm">Search by name or email</Label>
              <Input
                value={query}
                onChange={e => { setQuery(e.target.value); setSelectedUser(null); }}
                placeholder="Type at least 2 characters..."
                className="mt-1"
              />
            </div>
            {searchResults && searchResults.length > 0 && !selectedUser && (
              <div className="border border-gray-200 rounded-lg divide-y divide-gray-100 max-h-48 overflow-y-auto">
                {searchResults.map((u: any) => (
                  <button
                    key={u.id}
                    onClick={() => { setSelectedUser(u); setQuery(u.displayName || u.name || u.email); }}
                    className="w-full text-left px-3 py-2.5 hover:bg-gray-50 transition-colors"
                  >
                    <p className="text-sm font-medium text-gray-900">{u.displayName || u.name}</p>
                    <p className="text-xs text-gray-400">{u.email}</p>
                  </button>
                ))}
              </div>
            )}
            {selectedUser && (
            <div className="bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)] border border-[var(--org-primary)] rounded-lg p-3 flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] flex items-center justify-center shrink-0">
                  <User className="w-4 h-4 text-[var(--org-primary)]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900">{selectedUser.displayName || selectedUser.name}</p>
                  <p className="text-xs text-gray-500">{selectedUser.email}</p>
                </div>
                <button onClick={() => { setSelectedUser(null); setQuery(""); }} className="text-gray-400 hover:text-gray-700">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
            {showNoResults && (
              <div className="border border-amber-200 bg-amber-50 rounded-lg p-3 text-center">
                <p className="text-sm text-amber-700 font-medium">No users found for "{debouncedQuery}"</p>
                <p className="text-xs text-amber-600 mt-1">Switch to the <strong>Create New User</strong> tab to add them.</p>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div>
              <Label className="text-sm">Full Name <span className="text-red-500">*</span></Label>
              <Input
                value={newUserName}
                onChange={e => setNewUserName(e.target.value)}
                placeholder="e.g. Jane Smith"
                className="mt-1"
              />
            </div>
            <div>
              <Label className="text-sm">Email Address <span className="text-red-500">*</span></Label>
              <Input
                type="email"
                value={newUserEmail}
                onChange={e => setNewUserEmail(e.target.value)}
                placeholder="e.g. jane@example.com"
                className="mt-1"
              />
            </div>
            <p className="text-xs text-gray-400">
              If an account already exists with this email, the existing user will be enrolled instead of creating a duplicate. The user can sign in via OAuth using the same email.
            </p>
          </div>
        )}

        {/* Cohort group picker — shown when cohortGroups are available */}
        {cohortGroups.length > 0 && (
          <div className="border-t border-gray-100 pt-3">
            <Label className="text-sm">Assign to Cohort Group <span className="text-gray-400 font-normal">(optional)</span></Label>
            <select
              value={selectedGroupId}
              onChange={e => setSelectedGroupId(e.target.value)}
              className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]"
            >
              <option value="">— No group assignment —</option>
              {cohortGroups.map((g: any) => (
                <option key={g.id} value={String(g.id)}>{g.name}</option>
              ))}
            </select>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={handleClose}>Cancel</Button>
          {!createMode ? (
            <Button
              className="bg-[var(--org-primary)] hover:opacity-90 text-white"
              disabled={!selectedUser || addEnrollment.isPending}
              onClick={handleEnroll}
            >
              {addEnrollment.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : null}
              Enroll Student
            </Button>
          ) : (
            <Button
              className="bg-[var(--org-primary)] hover:opacity-90 text-white"
              disabled={!newUserName.trim() || !newUserEmail.trim() || createAndEnroll.isPending}
              onClick={handleCreateAndEnroll}
            >
              {createAndEnroll.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-1" /> : <UserPlus className="w-4 h-4 mr-1" />}
              Create & Enroll
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ─── Course Analytics Tab ─────────────────────────────────────────────────────

function CourseAnalyticsTab({ courseId }: { courseId: number }) {
  const { data, isLoading } = trpc.lmsAdmin.getCourseAnalytics.useQuery({ courseId });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
        </div>
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  if (!data) return <div className="text-center py-12 text-gray-400">No analytics data available.</div>;

  const completionRate = data.totalEnrollments > 0
    ? Math.round((data.completedEnrollments / data.totalEnrollments) * 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs text-gray-500 mb-1">Total Enrollments</p>
          <p className="text-2xl font-bold text-gray-900">{data.totalEnrollments}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs text-gray-500 mb-1">Completions</p>
          <p className="text-2xl font-bold text-green-600">{data.completedEnrollments}</p>
          <p className="text-xs text-gray-400 mt-0.5">{completionRate}% completion rate</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs text-gray-500 mb-1">Active Students</p>
          <p className="text-2xl font-bold text-blue-600">{data.activeEnrollments}</p>
        </div>
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-xs text-gray-500 mb-1">Revenue</p>
          <p className="text-2xl font-bold text-[var(--org-primary)]">${Number(data.totalRevenue ?? 0).toFixed(0)}</p>
          <p className="text-xs text-gray-400 mt-0.5">{data.orders.length} orders</p>
        </div>
      </div>

      {/* Avg Progress */}
      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <p className="text-sm font-semibold text-gray-700 mb-3">Average Student Progress</p>
        <div className="flex items-center gap-3">
          <div className="flex-1 bg-gray-200 rounded-full h-3">
            <div className="h-3 bg-[var(--org-primary)] rounded-full transition-all" style={{ width: `${data.avgProgress}%` }} />
          </div>
          <span className="text-sm font-bold text-[var(--org-primary)] w-10 text-right">{data.avgProgress}%</span>
        </div>
      </div>

      {/* Monthly Enrollments */}
      {data.monthlyEnrollments.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 p-4">
          <p className="text-sm font-semibold text-gray-700 mb-3">Monthly Enrollments (Last 12 Months)</p>
          <div className="flex items-end gap-1.5 h-24">
            {data.monthlyEnrollments.map((m: any) => {
              const maxCount = Math.max(...data.monthlyEnrollments.map((x: any) => Number(x.count)));
              const pct = maxCount > 0 ? (Number(m.count) / maxCount) * 100 : 0;
              return (
                <div key={m.month} className="flex-1 flex flex-col items-center gap-1 min-w-0">
                  <span className="text-[9px] text-gray-500">{m.count}</span>
                  <div className="w-full bg-[var(--org-primary)] rounded-t" style={{ height: `${Math.max(pct, 4)}%`, minHeight: "4px" }} />
                  <span className="text-[9px] text-gray-400 truncate w-full text-center">{m.month.slice(5)}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Lesson Completion Rates */}
      {data.lessonStats.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200">
            <p className="text-sm font-semibold text-gray-700">Lesson Completion Rates</p>
            <p className="text-xs text-gray-400 mt-0.5">Number of students who completed each lesson</p>
          </div>
          <div className="divide-y divide-gray-100">
            {data.lessonStats.map((section: any) => (
              <div key={section.id}>
                <div className="px-4 py-2 bg-gray-50">
                  <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide">{section.title}</p>
                </div>
                {section.lessons.map((lesson: any) => (
                  <div key={lesson.id} className="px-4 py-2.5 flex items-center gap-3">
                    <span className="text-xs text-gray-600 flex-1 truncate">{lesson.title}</span>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="w-24 bg-gray-200 rounded-full h-1.5">
                        <div
                          className="h-1.5 bg-[var(--org-primary)] rounded-full"
                          style={{ width: `${lesson.views > 0 ? Math.round((lesson.completions / lesson.views) * 100) : 0}%` }}
                        />
                      </div>
                      <span className="text-xs text-gray-500 w-16 text-right">
                        {lesson.completions}/{lesson.views} views
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Recent Orders */}
      {data.orders.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-200">
            <p className="text-sm font-semibold text-gray-700">Recent Orders</p>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="text-left px-4 py-2 text-xs font-semibold text-gray-600">Date</th>
                <th className="text-left px-4 py-2 text-xs font-semibold text-gray-600">Amount</th>
                <th className="text-left px-4 py-2 text-xs font-semibold text-gray-600">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.orders.slice(0, 20).map((o: any, i: number) => (
                <tr key={i} className="hover:bg-gray-50">
                  <td className="px-4 py-2 text-xs text-gray-600">{new Date(o.createdAt).toLocaleDateString()}</td>
                  <td className="px-4 py-2 text-xs font-medium text-gray-900">${Number(o.amount).toFixed(2)}</td>
                  <td className="px-4 py-2">
                    <Badge className="text-xs bg-green-100 text-green-700">{o.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ─── Pricing Options Editor ────────────────────────────────────────────────────
// Shown inside CourseSettingsForm — allows admin to add/edit/delete secondary
// pricing options (payment plans, group rates, etc.)

type PricingOption = {
  id: number;
  label: string;
  sublabel: string | null;
  pricingType: "one_time" | "subscription" | "payment_plan" | "free";
  price: number;
  stripePriceId: string | null;
  subscriptionInterval: "monthly" | "quarterly" | "annual" | null;
  downPayment: number | null;
  installmentCount: number | null;
  installmentAmount: number | null;
  installmentIntervalDays: number | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  sortOrder: number;
  isActive: boolean;
  stripePaymentLinkUrl?: string | null;
  stripePaymentLinkId?: string | null;
};

function PricingOptionForm({
  initial,
  onSave,
  onCancel,
  saving,
}: {
  initial?: Partial<PricingOption>;
  onSave: (data: Omit<PricingOption, "id" | "sortOrder">) => void;
  onCancel: () => void;
  saving: boolean;
}) {
  const [label, setLabel] = useState(initial?.label ?? "");
  const [sublabel, setSublabel] = useState(initial?.sublabel ?? "");
  const [pricingType, setPricingType] = useState<PricingOption["pricingType"]>(initial?.pricingType ?? "one_time");
  const [price, setPrice] = useState(String(Number(initial?.price ?? 0).toFixed(2)));
  const [stripePriceId, setStripePriceId] = useState(initial?.stripePriceId ?? "");
  const [subscriptionInterval, setSubscriptionInterval] = useState<"monthly" | "quarterly" | "annual">(initial?.subscriptionInterval ?? "monthly");
  const [downPayment, setDownPayment] = useState(String(Number(initial?.downPayment ?? 0).toFixed(2)));
  const [installmentCount, setInstallmentCount] = useState(String(initial?.installmentCount ?? ""));
  const [installmentAmount, setInstallmentAmount] = useState(String(Number(initial?.installmentAmount ?? 0).toFixed(2)));
  const [installmentIntervalDays, setInstallmentIntervalDays] = useState(String(initial?.installmentIntervalDays ?? 30));
  const [ctaLabel, setCtaLabel] = useState(initial?.ctaLabel ?? "");
  const [ctaUrl, setCtaUrl] = useState(initial?.ctaUrl ?? "");
  const [isActive, setIsActive] = useState(initial?.isActive ?? true);

  return (
    <div className="border border-[color:color-mix(in_srgb,var(--org-primary)_35%,transparent)] rounded-lg p-4 bg-[color:color-mix(in_srgb,var(--org-primary)_6%,transparent)] space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <Label className="text-xs font-medium">Label *</Label>
          <Input value={label} onChange={e => setLabel(e.target.value)} placeholder="e.g. 3-Month Payment Plan" className="mt-1 h-8 text-sm" />
        </div>
        <div>
          <Label className="text-xs font-medium">Sub-label</Label>
          <Input value={sublabel} onChange={e => setSublabel(e.target.value)} placeholder="e.g. 3 × $99/month" className="mt-1 h-8 text-sm" />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <Label className="text-xs font-medium">Pricing Type</Label>
          <Select value={pricingType} onValueChange={v => setPricingType(v as any)}>
            <SelectTrigger className="mt-1 h-8 text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="free">Free</SelectItem>
              <SelectItem value="one_time">One-Time Purchase</SelectItem>
              <SelectItem value="subscription">Subscription</SelectItem>
              <SelectItem value="payment_plan">Payment Plan</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {pricingType !== "free" && pricingType !== "payment_plan" && (
          <div>
            <Label className="text-xs font-medium">Price (USD)</Label>
            <Input type="number" step="0.01" min="0" value={price} onChange={e => setPrice(e.target.value)} className="mt-1 h-8 text-sm" />
          </div>
        )}
        {pricingType === "subscription" && (
          <div>
            <Label className="text-xs font-medium">Billing Interval</Label>
            <Select value={subscriptionInterval} onValueChange={v => setSubscriptionInterval(v as any)}>
              <SelectTrigger className="mt-1 h-8 text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="monthly">Monthly</SelectItem>
                <SelectItem value="quarterly">Quarterly (every 3 months)</SelectItem>
                <SelectItem value="annual">Annual</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
      {pricingType === "payment_plan" && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <Label className="text-xs font-medium">Down Payment ($)</Label>
            <Input type="number" step="0.01" min="0" value={downPayment} onChange={e => setDownPayment(e.target.value)} className="mt-1 h-8 text-sm" />
          </div>
          <div>
            <Label className="text-xs font-medium">Installments</Label>
            <Input type="number" min="0" value={installmentCount} onChange={e => setInstallmentCount(e.target.value)} className="mt-1 h-8 text-sm" />
          </div>
          <div>
            <Label className="text-xs font-medium">Amount Each ($)</Label>
            <Input type="number" step="0.01" min="0" value={installmentAmount} onChange={e => setInstallmentAmount(e.target.value)} className="mt-1 h-8 text-sm" />
          </div>
          <div>
            <Label className="text-xs font-medium">Interval (days)</Label>
            <Input type="number" min="1" value={installmentIntervalDays} onChange={e => setInstallmentIntervalDays(e.target.value)} className="mt-1 h-8 text-sm" />
          </div>
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <Label className="text-xs font-medium">CTA Button Label (optional)</Label>
          <Input value={ctaLabel} onChange={e => setCtaLabel(e.target.value)} placeholder="e.g. Start Payment Plan" className="mt-1 h-8 text-sm" />
        </div>
        <div>
          <Label className="text-xs font-medium">CTA Link URL (optional)</Label>
          <Input value={ctaUrl} onChange={e => setCtaUrl(e.target.value)} placeholder="https://..." className="mt-1 h-8 text-sm" />
          <p className="text-xs text-gray-400 mt-0.5">If set, the CTA button links here instead of triggering Stripe checkout.</p>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <Label className="text-xs font-medium">Stripe Price ID (optional)</Label>
          <Input value={stripePriceId} onChange={e => setStripePriceId(e.target.value)} placeholder="price_..." className="mt-1 h-8 text-sm font-mono" />
          <p className="text-xs text-gray-400 mt-0.5">If set, this Stripe Price is used directly at checkout.</p>
        </div>
      </div>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Switch checked={isActive} onCheckedChange={setIsActive} />
          <Label className="text-xs">Active (visible on landing page)</Label>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={onCancel} className="h-7 text-xs">Cancel</Button>
          <Button
            size="sm"
            className="h-7 text-xs bg-[var(--org-primary)] hover:opacity-90 text-white"
            disabled={saving || !label.trim()}
            onClick={() => onSave({
              label: label.trim(),
              sublabel: sublabel.trim() || null,
              pricingType,
              price: pricingType === "free" ? 0 : parseFloat(price || "0"),
              stripePriceId: stripePriceId.trim() || null,
              subscriptionInterval: pricingType === "subscription" ? subscriptionInterval : null,
              downPayment: pricingType === "payment_plan" ? parseFloat(downPayment || "0") : null,
              installmentCount: pricingType === "payment_plan" ? parseInt(installmentCount || "0") : null,
              installmentAmount: pricingType === "payment_plan" ? parseFloat(installmentAmount || "0") : null,
              installmentIntervalDays: pricingType === "payment_plan" ? parseInt(installmentIntervalDays || "30") : null,
              ctaLabel: ctaLabel.trim() || null,
              ctaUrl: ctaUrl.trim() || null,
              isActive,
            })}
          >
            {saving ? "Saving..." : "Save Option"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function PricingOptionRow({ opt, editingId, setEditingId, setShowAdd, updateOption, deleteOption, formatPrice, courseSlug, courseBaseUrl }: {
  opt: PricingOption;
  editingId: number | null;
  setEditingId: (id: number | null) => void;
  setShowAdd: (v: boolean) => void;
  updateOption: any;
  deleteOption: any;
  formatPrice: (opt: PricingOption) => string;
  courseSlug?: string | null;
  courseBaseUrl: string;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: opt.id });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
    zIndex: isDragging ? 10 : undefined,
  };
  if (editingId === opt.id) {
    return (
      <div ref={setNodeRef} style={style}>
        <PricingOptionForm
          initial={opt}
          onSave={(data) => updateOption.mutate({ id: opt.id, label: data.label, sublabel: data.sublabel, pricingType: data.pricingType, price: data.price, stripePriceId: data.stripePriceId, subscriptionInterval: data.subscriptionInterval, downPayment: data.downPayment ?? undefined, installmentCount: data.installmentCount ?? undefined, installmentAmount: data.installmentAmount ?? undefined, installmentIntervalDays: data.installmentIntervalDays ?? undefined, ctaLabel: data.ctaLabel, ctaUrl: data.ctaUrl, isActive: data.isActive })}
          onCancel={() => setEditingId(null)}
          saving={updateOption.isPending}
        />
      </div>
    );
  }
  return (
    <div ref={setNodeRef} style={style} className={`flex items-center gap-2 bg-white rounded-lg border px-3 py-2 ${opt.isActive ? "border-gray-200" : "border-gray-100 opacity-60"}`}>
      <button {...attributes} {...listeners} className="cursor-grab active:cursor-grabbing text-gray-300 hover:text-gray-500 p-0.5 flex-shrink-0" title="Drag to reorder">
        <GripVertical className="w-3.5 h-3.5" />
      </button>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-800 truncate">{opt.label}</p>
        <p className="text-xs text-gray-400">{formatPrice(opt)}{opt.sublabel ? ` · ${opt.sublabel}` : ""}{opt.ctaLabel ? ` · CTA: "${opt.ctaLabel}"` : ""}{opt.ctaUrl ? ` · 🔗 ${opt.ctaUrl.length > 40 ? opt.ctaUrl.slice(0, 40) + "…" : opt.ctaUrl}` : ""}</p>
      </div>
      <Badge className={`text-xs flex-shrink-0 ${opt.isActive ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>
        {opt.isActive ? "Active" : "Hidden"}
      </Badge>
      <button onClick={() => updateOption.mutate({ id: opt.id, isActive: !opt.isActive })} className="text-xs text-gray-400 hover:text-gray-600 p-1 flex-shrink-0" title={opt.isActive ? "Hide" : "Show"}>
        {opt.isActive ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
      </button>
            <button onClick={() => { setEditingId(opt.id); setShowAdd(false); }} className="text-xs text-[var(--org-primary)] hover:opacity-80 p-1 flex-shrink-0">
        <Edit2 className="w-3.5 h-3.5" />
      </button>
      {courseSlug && (
        <button
          onClick={() => {
            const url = `${courseBaseUrl}/courses/${courseSlug}?pricingOptionId=${opt.id}&checkout=1`;
            navigator.clipboard.writeText(url).then(() => toast.success("Checkout link copied!"));
          }}
          className="text-xs text-blue-400 hover:text-blue-600 p-1 flex-shrink-0"
          title={`Copy direct checkout link\n${courseBaseUrl}/courses/${courseSlug}?pricingOptionId=${opt.id}&checkout=1`}
        >
          <Link2 className="w-3.5 h-3.5" />
        </button>
      )}
      {opt.stripePaymentLinkUrl && (
        <button
          onClick={() => {
            navigator.clipboard.writeText(opt.stripePaymentLinkUrl as string).then(() => toast.success("Stripe Payment Link copied!"));
          }}
          className="text-xs text-[var(--org-primary)] hover:opacity-75 p-1 flex-shrink-0"
          title={`Copy Stripe Payment Link\n${opt.stripePaymentLinkUrl}`}
        >
          <ExternalLink className="w-3.5 h-3.5" />
        </button>
      )}
      <button onClick={() => { if (confirm("Delete this pricing option?")) deleteOption.mutate({ id: opt.id }); }} className="text-xs text-red-400 hover:text-red-600 p-1 flex-shrink-0">
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
// Stable fallback — avoids creating a new array reference on every render
const EMPTY_PRICING_OPTIONS: PricingOption[] = [];

function CoursePricingOptionsEditor({ courseId, courseSlug, courseBaseUrl }: { courseId: number; courseSlug?: string | null; courseBaseUrl: string }) {
  const utils = trpc.useUtils();
  const [showAdd, setShowAdd] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [localOrder, setLocalOrder] = useState<number[]>([]);

  const { data: options = EMPTY_PRICING_OPTIONS, isLoading } = trpc.lmsGroup.listPricingOptions.useQuery({ courseId });

  // Keep local order in sync with server data.
  // Use a serialised string of IDs as the dependency so the effect only fires
  // when the actual list of IDs changes, not on every render (which would
  // happen if we depended on the `options` array reference directly and
  // caused React error #185 — Maximum update depth exceeded).
  const optionIdKey = (options as PricingOption[]).map(o => o.id).join(",");
  useEffect(() => {
    setLocalOrder((options as PricingOption[]).map(o => o.id));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [optionIdKey]);

  const createOption = trpc.lmsGroup.createPricingOption.useMutation({
    onSuccess: () => { toast.success("Pricing option added"); setShowAdd(false); utils.lmsGroup.listPricingOptions.invalidate({ courseId }); },
    onError: e => toast.error(e.message),
  });

  const updateOption = trpc.lmsGroup.updatePricingOption.useMutation({
    onSuccess: () => { toast.success("Pricing option updated"); setEditingId(null); utils.lmsGroup.listPricingOptions.invalidate({ courseId }); },
    onError: e => toast.error(e.message),
  });

  const deleteOption = trpc.lmsGroup.deletePricingOption.useMutation({
    onSuccess: () => { toast.success("Pricing option removed"); utils.lmsGroup.listPricingOptions.invalidate({ courseId }); },
    onError: e => toast.error(e.message),
  });

  const reorderOptions = trpc.lmsGroup.reorderPricingOptions.useMutation({
    onSuccess: () => utils.lmsGroup.listPricingOptions.invalidate({ courseId }),
    onError: e => toast.error(e.message),
  });

  const poSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handlePoDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIdx = localOrder.indexOf(active.id as number);
    const newIdx = localOrder.indexOf(over.id as number);
    const newOrder = arrayMove(localOrder, oldIdx, newIdx);
    setLocalOrder(newOrder);
    reorderOptions.mutate({ orderedIds: newOrder });
  };

  const formatPrice = (opt: PricingOption) => {
    if (opt.pricingType === "free") return "Free";
    if (opt.pricingType === "payment_plan") {
      const dp = Number(opt.downPayment ?? 0).toFixed(2);
      const inst = Number(opt.installmentAmount ?? 0).toFixed(2);
      const n = opt.installmentCount ?? 0;
      return `$${dp} down + ${n}×$${inst}`;
    }
    if (opt.pricingType === "subscription") {
      return `$${Number(opt.price).toFixed(2)}/${opt.subscriptionInterval ?? "month"}`;
    }
    return `$${Number(opt.price).toFixed(2)}`;
  };

  // Build sorted list using localOrder
  const sortedOptions = localOrder
    .map(id => (options as PricingOption[]).find(o => o.id === id))
    .filter(Boolean) as PricingOption[];

  return (
    <div className="border border-gray-200 rounded-lg p-4 space-y-3 bg-gray-50">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
          <DollarSign className="w-4 h-4 text-[var(--org-primary)]" /> Secondary Pricing Options
        </h3>
        <Button size="sm" variant="outline" className="h-7 text-xs border-[var(--org-primary)] text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]" onClick={() => { setShowAdd(true); setEditingId(null); }}>
          <Plus className="w-3 h-3 mr-1" /> Add Option
        </Button>
      </div>
      <p className="text-xs text-gray-400">Add payment plans, group rates, or alternate pricing. Drag <GripVertical className="inline w-3 h-3" /> to reorder. The primary course price is always the default CTA.</p>

      {isLoading ? (
        <div className="space-y-2">{[0,1].map(i => <Skeleton key={i} className="h-10 w-full rounded" />)}</div>
      ) : sortedOptions.length === 0 && !showAdd ? (
        <p className="text-xs text-gray-400 italic py-2">No secondary pricing options yet.</p>
      ) : (
        <DndContext sensors={poSensors} collisionDetection={closestCenter} onDragEnd={handlePoDragEnd}>
          <SortableContext items={localOrder} strategy={verticalListSortingStrategy}>
            <div className="space-y-2">
              {sortedOptions.map((opt) => (
                <PricingOptionRow
                  key={opt.id}
                  opt={opt}
                  editingId={editingId}
                  setEditingId={setEditingId}
                  setShowAdd={setShowAdd}
                  updateOption={updateOption}
                  deleteOption={deleteOption}
                  formatPrice={formatPrice}
                  courseSlug={courseSlug}
                  courseBaseUrl={courseBaseUrl}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {showAdd && (
        <PricingOptionForm
          onSave={(data) => createOption.mutate({ courseId, label: data.label, sublabel: data.sublabel ?? undefined, pricingType: data.pricingType, price: data.price, stripePriceId: data.stripePriceId ?? undefined, subscriptionInterval: data.subscriptionInterval ?? undefined, downPayment: data.downPayment ?? undefined, installmentCount: data.installmentCount ?? undefined, installmentAmount: data.installmentAmount ?? undefined, installmentIntervalDays: data.installmentIntervalDays ?? undefined, ctaLabel: data.ctaLabel ?? undefined, ctaUrl: data.ctaUrl ?? undefined, isActive: data.isActive, sortOrder: (options as PricingOption[]).length })}
          onCancel={() => setShowAdd(false)}
          saving={createOption.isPending}
        />
      )}
    </div>
  );
}

// ─── Question Bank Admin ──────────────────────────────────────────────────────

function QuestionBankAdmin() {
  const { orgId } = useOrgScope();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedTagIds, setSelectedTagIds] = useState<number[]>([]);
  const [typeFilter, setTypeFilter] = useState<"" | "mcq" | "truefalse">("");
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [editingQuestion, setEditingQuestion] = useState<any | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [showAIPanel, setShowAIPanel] = useState(false);
  const [showTagManager, setShowTagManager] = useState(false);
  const [aiTopic, setAITopic] = useState("");
  const [aiCount, setAICount] = useState(10);
  const [aiDifficulty, setAIDifficulty] = useState<"beginner" | "intermediate" | "advanced">("intermediate");
  const [aiType, setAIType] = useState<"mcq" | "truefalse" | "mixed">("mcq");
  const [aiTagIds, setAITagIds] = useState<number[]>([]);
  const [aiSourceFiles, setAiSourceFiles] = useState<AiSourceReviewFile[]>([]);
  const [isUploadingAiSources, setIsUploadingAiSources] = useState(false);

  // Debounce search
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  const { data: tagsData } = trpc.questionBank.listTags.useQuery();
  const tags = tagsData ?? [];

  const { data, isLoading, refetch } = trpc.questionBank.listQuestions.useQuery({
    search: debouncedSearch || undefined,
    tagIds: selectedTagIds.length > 0 ? selectedTagIds : undefined,
    type: typeFilter || undefined,
    page,
    pageSize: 25,
  });

  const deleteQ = trpc.questionBank.deleteQuestion.useMutation({ onSuccess: () => { refetch(); setSelectedIds(new Set()); } });
  const bulkDelete = trpc.questionBank.bulkDeleteQuestions.useMutation({ onSuccess: () => { refetch(); setSelectedIds(new Set()); } });
  const aiGenerate = trpc.questionBank.aiGenerateToBank.useMutation({ onSuccess: () => { refetch(); setShowAIPanel(false); setAITopic(""); setAiSourceFiles([]); } });
  const createTag = trpc.questionBank.createTag.useMutation({ onSuccess: () => refetch() });
  const deleteTag = trpc.questionBank.deleteTag.useMutation({ onSuccess: () => refetch() });

  const questions = data?.questions ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.ceil(total / 25);

  const toggleSelect = (id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const uploadAiSourceFiles = async (files: File[]) => {
    if (!orgId) { toast.error("Choose an organization before adding source files."); return; }
    if (aiSourceFiles.length + files.length > 3) { toast.error("You can add up to three source files."); return; }
    setIsUploadingAiSources(true);
    try {
      const uploaded = await Promise.all(files.map(async (file) => {
        const formData = new FormData();
        formData.append("file", file);
        formData.append("orgId", String(orgId));
        const response = await fetch("/api/upload-ai-generation-source", { method: "POST", body: formData });
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error || "Source upload failed.");
        return payload.sourceFile as AiSourceReviewFile;
      }));
      setAiSourceFiles(current => [...current, ...uploaded]);
    } catch (error: any) {
      toast.error(error?.message || "Source upload failed.");
    } finally {
      setIsUploadingAiSources(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2"><Database className="w-5 h-5 text-[var(--org-primary)]" /> Question Bank</h2>
          <p className="text-sm text-gray-500 mt-0.5">{total} question{total !== 1 ? "s" : ""} total</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setShowTagManager(p => !p)} className="gap-1.5"><Tag className="w-3.5 h-3.5" /> Tags</Button>
          <Button size="sm" variant="outline" className="border-[var(--org-primary)] text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] gap-1.5" onClick={() => setShowAIPanel(p => !p)}><Sparkles className="w-3.5 h-3.5" /> AI Generate</Button>
          <Button size="sm" className=" hover: gap-1.5" onClick={() => setShowCreate(true)}><Plus className="w-3.5 h-3.5" /> Add Question</Button>
        </div>
      </div>

      {/* Tag Manager */}
      {showTagManager && (
        <div className="border border-gray-200 rounded-xl p-4 bg-gray-50 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-gray-800 text-sm">Manage Tags</h3>
            <Button size="sm" variant="ghost" onClick={() => setShowTagManager(false)}><X className="w-3.5 h-3.5" /></Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {tags.map(tag => (
              <span key={tag.id} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium text-white" style={{ backgroundColor: tag.color }}>
                {tag.name}
                <button onClick={() => { if (confirm(`Delete tag "${tag.name}"?`)) deleteTag.mutate({ id: tag.id }); }} className="ml-1 hover:opacity-70"><X className="w-3 h-3" /></button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <Input id="new-tag-name" placeholder="New tag name..." className="h-8 text-sm flex-1" />
            <Button size="sm" className=" hover:" onClick={() => {
              const val = (document.getElementById("new-tag-name") as HTMLInputElement)?.value?.trim();
              if (val) createTag.mutate({ name: val });
            }}>Add</Button>
          </div>
        </div>
      )}

      {/* AI Generate Panel */}
      {showAIPanel && (
        <div className="border border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] rounded-xl p-5 bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-[var(--org-primary)] flex items-center gap-2"><Sparkles className="w-4 h-4" /> AI Question Generator</h3>
            <Button size="sm" variant="ghost" onClick={() => setShowAIPanel(false)}><X className="w-3.5 h-3.5" /></Button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="md:col-span-2">
              <Label className="text-xs font-medium text-[var(--org-primary)] mb-1 block">Topic *</Label>
              <Input value={aiTopic} onChange={e => setAITopic(e.target.value)} placeholder="e.g. Doppler physics, DVT diagnosis, Normal fetal echo anatomy" className="bg-white border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)]" />
            </div>
            <div className="md:col-span-2">
              <AiSourceFileReview
                sourceFiles={aiSourceFiles}
                isUploading={isUploadingAiSources}
                onFiles={uploadAiSourceFiles}
                onRemove={(index) => setAiSourceFiles(current => current.filter((_, currentIndex) => currentIndex !== index))}
                description="Add organization-authorized PDFs or images to ground the generated questions."
              />
            </div>
            <div>
              <Label className="text-xs font-medium text-[var(--org-primary)] mb-1 block">Number of Questions</Label>
              <select value={aiCount} onChange={e => setAICount(Number(e.target.value))} className="w-full h-9 rounded-md border border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] bg-white px-3 text-sm">
                {[5, 10, 15, 20, 25, 30, 50].map(n => <option key={n} value={n}>{n} questions</option>)}
              </select>
            </div>
            <div>
              <Label className="text-xs font-medium text-[var(--org-primary)] mb-1 block">Difficulty</Label>
              <select value={aiDifficulty} onChange={e => setAIDifficulty(e.target.value as any)} className="w-full h-9 rounded-md border border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] bg-white px-3 text-sm">
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>
            <div>
              <Label className="text-xs font-medium text-[var(--org-primary)] mb-1 block">Question Type</Label>
              <select value={aiType} onChange={e => setAIType(e.target.value as any)} className="w-full h-9 rounded-md border border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] bg-white px-3 text-sm">
                <option value="mcq">Multiple Choice</option>
                <option value="truefalse">True / False</option>
                <option value="mixed">Mixed</option>
              </select>
            </div>
            <div>
              <Label className="text-xs font-medium text-[var(--org-primary)] mb-1 block">Tags (optional)</Label>
              <div className="flex flex-wrap gap-1.5">
                {tags.map(tag => (
                  <button key={tag.id} onClick={() => setAITagIds(prev => prev.includes(tag.id) ? prev.filter(id => id !== tag.id) : [...prev, tag.id])}
                    className={cn("px-2 py-0.5 rounded-full text-xs font-medium border transition-all", aiTagIds.includes(tag.id) ? "text-white border-transparent" : "bg-white text-gray-600 border-gray-200")}
                    style={aiTagIds.includes(tag.id) ? { backgroundColor: tag.color, borderColor: tag.color } : {}}>
                    {tag.name}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="flex justify-end">
            <Button className=" hover: gap-1.5" disabled={!aiTopic.trim() || aiGenerate.isPending}
              onClick={() => aiGenerate.mutate({ topic: aiTopic, count: aiCount, difficulty: aiDifficulty, questionType: aiType, tagIds: aiTagIds.length > 0 ? aiTagIds : undefined, sourceFiles: aiSourceFiles.map(({ url, mimeType }) => ({ url, mimeType })) })}>
              {aiGenerate.isPending ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Generating...</> : <><Sparkles className="w-3.5 h-3.5" /> Generate & Add to Bank</>}
            </Button>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px]">
          <Input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} placeholder="Search questions..." className="h-9 pl-8 text-sm" />
          <Eye className="absolute left-2.5 top-2 w-4 h-4 text-gray-400" />
        </div>
        <select value={typeFilter} onChange={e => { setTypeFilter(e.target.value as any); setPage(1); }} className="h-9 rounded-md border border-gray-200 bg-white px-3 text-sm">
          <option value="">All Types</option>
          <option value="mcq">Multiple Choice</option>
          <option value="truefalse">True / False</option>
        </select>
        <div className="flex flex-wrap gap-1.5">
          {tags.map(tag => (
            <button key={tag.id} onClick={() => { setSelectedTagIds(prev => prev.includes(tag.id) ? prev.filter(id => id !== tag.id) : [...prev, tag.id]); setPage(1); }}
              className={cn("px-2.5 py-1 rounded-full text-xs font-medium border transition-all", selectedTagIds.includes(tag.id) ? "text-white border-transparent" : "bg-white text-gray-600 border-gray-200")}
              style={selectedTagIds.includes(tag.id) ? { backgroundColor: tag.color, borderColor: tag.color } : {}}>
              {tag.name}
            </button>
          ))}
        </div>
        {selectedIds.size > 0 && (
          <Button size="sm" variant="outline" className="border-red-300 text-red-600 hover:bg-red-50 gap-1.5 ml-auto"
            onClick={() => { if (confirm(`Delete ${selectedIds.size} question(s)?`)) bulkDelete.mutate({ ids: [...selectedIds] }); }}>
            <Trash2 className="w-3.5 h-3.5" /> Delete {selectedIds.size} selected
          </Button>
        )}
      </div>

      {/* Table */}
      <div className="border border-gray-200 rounded-xl overflow-hidden bg-white">
        {isLoading ? (
          <div className="p-12 text-center text-gray-400"><Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" /> Loading questions...</div>
        ) : questions.length === 0 ? (
          <div className="p-12 text-center text-gray-400">
            <Database className="w-10 h-10 mx-auto mb-3 text-gray-300" />
            <p className="font-medium text-gray-500">No questions yet</p>
            <p className="text-sm mt-1">Add questions manually or use AI Generate to populate the bank.</p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="w-8 px-3 py-2.5"><input type="checkbox" checked={selectedIds.size === questions.length && questions.length > 0} onChange={e => setSelectedIds(e.target.checked ? new Set(questions.map(q => q.id)) : new Set())} className="rounded" /></th>
                <th className="px-3 py-2.5 text-left font-medium text-gray-600">Question</th>
                <th className="px-3 py-2.5 text-left font-medium text-gray-600 w-24">Type</th>
                <th className="px-3 py-2.5 text-left font-medium text-gray-600 w-40">Tags</th>
                <th className="px-3 py-2.5 text-right font-medium text-gray-600 w-20">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {questions.map(q => (
                <tr key={q.id} className={cn("hover:bg-gray-50 transition-colors", selectedIds.has(q.id) && "bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]")}>
                  <td className="px-3 py-2.5"><input type="checkbox" checked={selectedIds.has(q.id)} onChange={() => toggleSelect(q.id)} className="rounded" /></td>
                  <td className="px-3 py-2.5">
                    <p className="font-medium text-gray-800 line-clamp-2">{q.question}</p>
                    {q.explanation && <p className="text-xs text-gray-400 mt-0.5 line-clamp-1">Explanation: {q.explanation}</p>}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={cn("px-2 py-0.5 rounded-full text-xs font-medium", q.type === "mcq" ? "bg-blue-100 text-blue-700" : "bg-green-100 text-green-700")}>
                      {q.type === "mcq" ? "MCQ" : "T/F"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {(q.tags ?? []).map((tag: any) => (
                        <span key={tag.id} className="px-1.5 py-0.5 rounded-full text-xs font-medium text-white" style={{ backgroundColor: tag.color }}>{tag.name}</span>
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="flex gap-1 justify-end">
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setEditingQuestion(q)}><Edit2 className="w-3.5 h-3.5" /></Button>
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-500 hover:text-red-700 hover:bg-red-50" onClick={() => { if (confirm("Delete this question?")) deleteQ.mutate({ id: q.id }); }}><Trash2 className="w-3.5 h-3.5" /></Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-sm text-gray-500">
          <span>Showing {(page - 1) * 25 + 1}–{Math.min(page * 25, total)} of {total}</span>
          <div className="flex gap-1">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft className="w-3.5 h-3.5" /></Button>
            <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}><ChevronRight className="w-3.5 h-3.5" /></Button>
          </div>
        </div>
      )}

      {/* Create/Edit Dialog */}
      {(showCreate || editingQuestion) && (
        <QuestionBankEditDialog
          question={editingQuestion}
          tags={tags}
          onClose={() => { setShowCreate(false); setEditingQuestion(null); }}
          onSaved={() => { refetch(); setShowCreate(false); setEditingQuestion(null); }}
        />
      )}
    </div>
  );
}

// ─── Question Bank Edit Dialog ────────────────────────────────────────────────

function QuestionBankEditDialog({ question, tags, onClose, onSaved }: {
  question: any | null;
  tags: any[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = !!question;
  const [qText, setQText] = useState(question?.question ?? "");
  const [qType, setQType] = useState<"mcq" | "truefalse">(question?.type ?? "mcq");
  const [options, setOptions] = useState<{ text: string; imageUrl?: string; videoUrl?: string }[]>(
    question?.options?.length > 0 ? question.options : [{ text: "" }, { text: "" }, { text: "" }, { text: "" }]
  );
  const [correctAnswer, setCorrectAnswer] = useState(question?.correctAnswer ?? "");
  const [explanation, setExplanation] = useState(question?.explanation ?? "");
  const [qImageUrl, setQImageUrl] = useState(question?.questionImageUrl ?? "");
  const [qVideoUrl, setQVideoUrl] = useState(question?.questionVideoUrl ?? "");
  const [selectedTagIds, setSelectedTagIds] = useState<number[]>(question?.tags?.map((t: any) => t.id) ?? []);

  const create = trpc.questionBank.createQuestion.useMutation({ onSuccess: onSaved });
  const update = trpc.questionBank.updateQuestion.useMutation({ onSuccess: onSaved });

  const handleSave = () => {
    if (!qText.trim()) return;
    const payload = {
      question: qText.trim(),
      type: qType,
      options: qType === "mcq" ? options.filter(o => o.text.trim()) : [{ text: "True" }, { text: "False" }],
      correctAnswer: correctAnswer.trim(),
      explanation: explanation.trim() || undefined,
      questionImageUrl: qImageUrl.trim() || undefined,
      questionVideoUrl: qVideoUrl.trim() || undefined,
      tagIds: selectedTagIds,
    };
    if (isEdit) update.mutate({ id: question.id, ...payload });
    else create.mutate(payload);
  };

  const isPending = create.isPending || update.isPending;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-5 border-b border-gray-100">
          <h3 className="font-bold text-gray-900">{isEdit ? "Edit Question" : "Add Question"}</h3>
          <Button size="sm" variant="ghost" onClick={onClose}><X className="w-4 h-4" /></Button>
        </div>
        <div className="p-5 space-y-4">
          {/* Type */}
          <div className="flex gap-2">
            {(["mcq", "truefalse"] as const).map(t => (
              <button key={t} onClick={() => setQType(t)} className={cn("px-3 py-1.5 rounded-lg text-sm font-medium border transition-all", qType === t ? "bg-[var(--org-primary)] text-white border-[var(--org-primary)]" : "bg-white text-gray-600 border-gray-200 hover:border-[var(--org-primary)]")}>
                {t === "mcq" ? "Multiple Choice" : "True / False"}
              </button>
            ))}
          </div>

          {/* Question text */}
          <div>
            <Label className="text-sm font-medium text-gray-700 mb-1 block">Question *</Label>
            <textarea value={qText} onChange={e => setQText(e.target.value)} rows={3} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]" placeholder="Enter the question..." />
          </div>

          {/* Question media */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-gray-500 mb-1 block">Question Image URL (optional)</Label>
              <Input value={qImageUrl} onChange={e => setQImageUrl(e.target.value)} placeholder="https://..." className="h-8 text-sm" />
            </div>
            <div>
              <Label className="text-xs text-gray-500 mb-1 block">Question Video URL (optional)</Label>
              <Input value={qVideoUrl} onChange={e => setQVideoUrl(e.target.value)} placeholder="https://..." className="h-8 text-sm" />
            </div>
          </div>

          {/* Options (MCQ) */}
          {qType === "mcq" && (
            <div>
              <Label className="text-sm font-medium text-gray-700 mb-2 block">Answer Options</Label>
              <div className="space-y-2">
                {options.map((opt, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input type="radio" name="correct" checked={correctAnswer === opt.text} onChange={() => setCorrectAnswer(opt.text)} className="accent-[var(--org-primary)]" />
                    <Input value={opt.text} onChange={e => setOptions(prev => prev.map((o, j) => j === i ? { ...o, text: e.target.value } : o))} placeholder={`Option ${i + 1}`} className="h-8 text-sm flex-1" />
                    <Input value={opt.imageUrl ?? ""} onChange={e => setOptions(prev => prev.map((o, j) => j === i ? { ...o, imageUrl: e.target.value } : o))} placeholder="Image URL (opt.)" className="h-8 text-sm w-36" />
                    {options.length > 2 && (
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-gray-400 hover:text-red-500" onClick={() => setOptions(prev => prev.filter((_, j) => j !== i))}><X className="w-3.5 h-3.5" /></Button>
                    )}
                  </div>
                ))}
                <Button size="sm" variant="outline" className="gap-1 text-xs" onClick={() => setOptions(prev => [...prev, { text: "" }])}><Plus className="w-3 h-3" /> Add Option</Button>
              </div>
            </div>
          )}

          {/* True/False correct answer */}
          {qType === "truefalse" && (
            <div>
              <Label className="text-sm font-medium text-gray-700 mb-2 block">Correct Answer</Label>
              <div className="flex gap-3">
                {["True", "False"].map(v => (
                  <button key={v} onClick={() => setCorrectAnswer(v)} className={cn("px-4 py-2 rounded-lg text-sm font-medium border transition-all", correctAnswer === v ? "bg-[var(--org-primary)] text-white border-[var(--org-primary)]" : "bg-white text-gray-600 border-gray-200 hover:border-[var(--org-primary)]")}>
                    {v}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Explanation */}
          <div>
            <Label className="text-sm font-medium text-gray-700 mb-1 block">Explanation (optional)</Label>
            <textarea value={explanation} onChange={e => setExplanation(e.target.value)} rows={2} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]" placeholder="Explain the correct answer..." />
          </div>

          {/* Tags */}
          <div>
            <Label className="text-sm font-medium text-gray-700 mb-2 block">Tags</Label>
            <div className="flex flex-wrap gap-1.5">
              {tags.map(tag => (
                <button key={tag.id} onClick={() => setSelectedTagIds(prev => prev.includes(tag.id) ? prev.filter(id => id !== tag.id) : [...prev, tag.id])}
                  className={cn("px-2.5 py-1 rounded-full text-xs font-medium border transition-all", selectedTagIds.includes(tag.id) ? "text-white border-transparent" : "bg-white text-gray-600 border-gray-200")}
                  style={selectedTagIds.includes(tag.id) ? { backgroundColor: tag.color, borderColor: tag.color } : {}}>
                  {tag.name}
                </button>
              ))}
              {tags.length === 0 && <span className="text-xs text-gray-400">No tags yet — create some in the Tags panel.</span>}
            </div>
          </div>
        </div>
        <div className="flex justify-end gap-2 p-5 border-t border-gray-100">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button className=" hover:" disabled={!qText.trim() || !correctAnswer.trim() || isPending} onClick={handleSave}>
            {isPending ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> Saving...</> : isEdit ? "Save Changes" : "Add to Bank"}
          </Button>
        </div>
      </div>
    </div>
  );
}


// ─────────────────────────────────────────────────────────────────────────────
// CohortTab — Sessions & Assignments manager for cohort-type courses
// ─────────────────────────────────────────────────────────────────────────────

type CohortSession = {
  id: number;
  courseId: number;
  title: string;
  description: string | null;
  sessionDate: Date | string;
  durationMinutes: number;
  meetingUrl: string | null;
  recordingUrl: string | null;
  status: "draft" | "published" | "cancelled";
  timezone: string | null;
  recurrenceRule: "weekly" | "biweekly" | "monthly" | null;
  recurrenceDaysOfWeek: string | null;
  recurrenceInterval: number | null;
  recurrenceEndDate: Date | string | null;
  recurrenceOccurrenceCount: number | null;
  parentSessionId: number | null;
};

type CohortRecording = {
  id: number;
  courseId: number;
  sessionId: number | null;
  title: string;
  description: string | null;
  videoUrl: string | null;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  status: "draft" | "published";
  position: number;
};

type CohortAssignment = {
  id: number;
  courseId: number;
  title: string;
  description: string | null;
  contentBlocks: any[] | null;
  dueDate: Date | string | null;
  maxPoints: number;
  submissionType: "text" | "file" | "url" | "none";
  status: "draft" | "published";
  position: number;
};

// Common IANA timezones for the picker
const COMMON_TIMEZONES = [
  "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles",
  "America/Phoenix", "America/Anchorage", "Pacific/Honolulu",
  "America/Toronto", "America/Vancouver", "America/Sao_Paulo",
  "Europe/London", "Europe/Paris", "Europe/Berlin", "Europe/Amsterdam",
  "Europe/Rome", "Europe/Madrid", "Europe/Zurich", "Europe/Stockholm",
  "Asia/Dubai", "Asia/Kolkata", "Asia/Singapore", "Asia/Tokyo",
  "Asia/Seoul", "Asia/Shanghai", "Asia/Hong_Kong",
  "Australia/Sydney", "Australia/Melbourne", "Pacific/Auckland",
  "UTC",
];

// ─── Global Unassigned Students Panel ────────────────────────────────────────
function GlobalUnassignedPanel({ unassignedStudents, cohortGroups, courseId, onAssigned }: {
  unassignedStudents: any[];
  cohortGroups: any[];
  courseId: number;
  onAssigned: () => void;
}) {
  const [open, setOpen] = useState(true);
  const [groupSelections, setGroupSelections] = useState<Record<number, string>>({});
  const [bulkGroupId, setBulkGroupId] = useState<string>("");
  const [bulkSelected, setBulkSelected] = useState<number[]>([]);
  const assignStudent = trpc.lmsAdmin.assignStudentToCohortGroup.useMutation({
    onSuccess: () => { toast.success("Student assigned"); onAssigned(); },
    onError: e => toast.error(e.message),
  });
  const bulkAssign = trpc.lmsAdmin.bulkAssignStudentsToCohortGroup.useMutation({
    onSuccess: r => { toast.success(`${r.assigned} students assigned`); setBulkSelected([]); setBulkGroupId(""); onAssigned(); },
    onError: e => toast.error(e.message),
  });
  return (
    <div className="bg-amber-50 border border-amber-200 rounded-xl overflow-hidden">
      <button
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-amber-100 transition-colors"
        onClick={() => setOpen(o => !o)}
      >
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-500" />
          <span className="text-sm font-semibold text-amber-800">{unassignedStudents.length} Unassigned Student{unassignedStudents.length !== 1 ? "s" : ""}</span>
          <span className="text-xs text-amber-600">— enrolled in course but not assigned to any cohort group</span>
        </div>
        <ChevronDown className={`w-4 h-4 text-amber-500 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-3">
          {/* Bulk assign row */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-amber-700 font-medium">Bulk assign selected:</span>
            <Select value={bulkGroupId} onValueChange={setBulkGroupId}>
              <SelectTrigger className="h-7 text-xs w-44"><SelectValue placeholder="Choose group…" /></SelectTrigger>
              <SelectContent>
                {cohortGroups.map((g: any) => <SelectItem key={g.id} value={String(g.id)}>{g.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Button size="sm" className="h-7 text-xs hover:" disabled={bulkSelected.length === 0 || !bulkGroupId || bulkAssign.isPending}
              onClick={() => bulkAssign.mutate({ cohortGroupId: parseInt(bulkGroupId), courseId, userIds: bulkSelected })}>
              {bulkAssign.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : `Assign ${bulkSelected.length} selected`}
            </Button>
          </div>
          {/* Per-student rows */}
          <div className="divide-y divide-amber-100 rounded-lg border border-amber-200 overflow-hidden max-h-64 overflow-y-auto">
            {unassignedStudents.map((s: any) => (
              <div key={s.userId} className="flex items-center gap-2 px-3 py-2 bg-white hover:bg-amber-50">
                <input type="checkbox" checked={bulkSelected.includes(s.userId)}
                  onChange={e => setBulkSelected(prev => e.target.checked ? [...prev, s.userId] : prev.filter(id => id !== s.userId))}
                  className="w-3.5 h-3.5 accent-[var(--org-primary)]" />
                <div className="flex-1 min-w-0">
                  <span className="text-sm font-medium text-gray-800">{s.userName}</span>
                  <span className="text-xs text-gray-400 ml-2">{s.userEmail}</span>
                </div>
                <Select value={groupSelections[s.userId] ?? ""} onValueChange={v => setGroupSelections(prev => ({ ...prev, [s.userId]: v }))}>
                  <SelectTrigger className="h-7 text-xs w-36"><SelectValue placeholder="Select group…" /></SelectTrigger>
                  <SelectContent>
                    {cohortGroups.map((g: any) => <SelectItem key={g.id} value={String(g.id)}>{g.name}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button size="sm" variant="ghost" className="text-xs text-[var(--org-primary)] hover:opacity-80 h-7 px-2"
                  disabled={!groupSelections[s.userId] || assignStudent.isPending}
                  onClick={() => assignStudent.mutate({ cohortGroupId: parseInt(groupSelections[s.userId]), userId: s.userId, courseId })}>
                  Assign
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function CohortTab({ courseId }: { courseId: number }) {
  const [activeTab, setActiveTab] = useState<"settings" | "groups" | "sessions" | "assignments" | "recordings" | "discussions">("settings");
  // Multi-cohort mode toggle
  const { data: courseData, refetch: refetchCourse } = trpc.lmsAdmin.getCourse.useQuery({ id: courseId });
  const updateCourse = trpc.lmsAdmin.updateCourse.useMutation({ onSuccess: () => { refetchCourse(); toast.success("Cohort settings saved"); }, onError: (e) => toast.error(e.message) });

  // Cohort Groups
  const { data: cohortGroups = [], isLoading: groupsLoading, refetch: refetchGroups } = trpc.lmsAdmin.listCohortGroups.useQuery({ courseId });
  const createCohortGroup = trpc.lmsAdmin.createCohortGroup.useMutation({
    onSuccess: () => { refetchGroups(); toast.success("Group created"); setGroupDialog({ open: false }); },
    onError: (e) => toast.error(e.message),
  });
  const updateCohortGroup = trpc.lmsAdmin.updateCohortGroup.useMutation({
    onSuccess: () => { refetchGroups(); toast.success("Group updated"); setGroupDialog({ open: false }); },
    onError: (e) => toast.error(e.message),
  });
  const deleteCohortGroup = trpc.lmsAdmin.deleteCohortGroup.useMutation({
    onSuccess: () => { refetchGroups(); toast.success("Group deleted"); },
    onError: (e) => toast.error(e.message),
  });
  const [groupDialog, setGroupDialog] = useState<{ open: boolean; group?: any }>({ open: false });
  const [groupForm, setGroupForm] = useState({ name: "", slug: "", description: "", startDate: "", endDate: "", enrollmentCloseDate: "", maxStudents: "", status: "draft" as "draft" | "open" | "active" | "completed" | "archived", sortOrder: 0, isFeaturedOnLanding: false, accessDurationDays: "" });
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const { data: groupStudents = [], isLoading: groupStudentsLoading, refetch: refetchGroupStudents } = trpc.lmsAdmin.listCohortGroupStudents.useQuery({ cohortGroupId: selectedGroupId ?? 0 }, { enabled: !!selectedGroupId });
  const { data: unassignedStudents = [], refetch: refetchUnassigned } = trpc.lmsAdmin.listUnassignedCohortStudents.useQuery({ courseId }, { enabled: activeTab === "groups" });
  const assignStudent = trpc.lmsAdmin.assignStudentToCohortGroup.useMutation({
    onSuccess: () => { refetchGroupStudents(); refetchGroups(); refetchUnassigned(); toast.success("Student assigned"); },
    onError: (e) => toast.error(e.message),
  });
  const removeStudent = trpc.lmsAdmin.removeStudentFromCohortGroup.useMutation({
    onSuccess: () => { refetchGroupStudents(); refetchGroups(); toast.success("Student removed"); },
    onError: (e) => toast.error(e.message),
  });
  const [bulkSelected, setBulkSelected] = useState<number[]>([]);
  const [movingStudentId, setMovingStudentId] = useState<number | null>(null);
  const moveStudent = trpc.lmsAdmin.assignStudentToCohortGroup.useMutation({
    onSuccess: () => { refetchGroupStudents(); refetchGroups(); refetchUnassigned(); toast.success("Student moved to new group"); setMovingStudentId(null); },
    onError: (e) => { toast.error(e.message); setMovingStudentId(null); },
  });
  const transferStudent = trpc.lmsAdmin.transferStudentToCohortGroup.useMutation({
    onSuccess: () => { refetchGroupStudents(); refetchGroups(); refetchUnassigned(); toast.success("Student transferred"); setTransferDialog(null); },
    onError: (e) => toast.error(e.message),
  });
  const [transferDialog, setTransferDialog] = useState<{ userId: number; userName: string; fromGroupId: number } | null>(null);
  const [activityDialog, setActivityDialog] = useState<{ userId: number; userName: string } | null>(null);
  const { data: activityData } = trpc.lmsAdmin.getCohortStudentActivity.useQuery(
    { cohortGroupId: selectedGroupId ?? 0, userId: activityDialog?.userId ?? 0, courseId },
    { enabled: !!activityDialog && !!selectedGroupId }
  );
  // Cohort message thread
  const [discussionGroupId, setDiscussionGroupId] = useState<number | null>(null);
  const { data: cohortMessages = [], refetch: refetchMessages } = trpc.lmsAdmin.listCohortMessages.useQuery(
    { cohortGroupId: discussionGroupId ?? 0, courseId },
    { enabled: !!discussionGroupId }
  );
  const postMessage = trpc.lmsAdmin.postCohortMessage.useMutation({
    onSuccess: () => { refetchMessages(); setMessageBody(""); setMessageMedia([]); },
    onError: (e) => toast.error(e.message),
  });
  const deleteMessage = trpc.lmsAdmin.deleteCohortMessage.useMutation({
    onSuccess: () => refetchMessages(),
    onError: (e) => toast.error(e.message),
  });
  const [messageBody, setMessageBody] = useState("");
  const [messageMedia, setMessageMedia] = useState<{ url: string; mimeType: string; fileName: string }[]>([]);
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Admin Discussions tab state
  const [discFilterGroupId, setDiscFilterGroupId] = useState<number | null>(null);
  const { data: allDiscussions = [], refetch: refetchAllDiscussions } = trpc.lmsAdmin.getCourseDiscussions.useQuery(
    { courseId, cohortGroupId: discFilterGroupId ?? undefined },
    { enabled: activeTab === "discussions" }
  );
  const [discBody, setDiscBody] = useState("");
  const [discMedia, setDiscMedia] = useState<{ url: string; mimeType: string; fileName: string }[]>([]);
  const [discTargetGroupId, setDiscTargetGroupId] = useState<number | null>(null);
  const [discUploadingMedia, setDiscUploadingMedia] = useState(false);
  const pinMessage = trpc.lmsAdmin.pinCohortMessage.useMutation({ onSuccess: () => refetchAllDiscussions(), onError: (e) => toast.error(e.message) });
  const moderateDelete = trpc.lmsAdmin.moderateDeleteCohortMessage.useMutation({ onSuccess: () => refetchAllDiscussions(), onError: (e) => toast.error(e.message) });
  const postAdminMessage = trpc.lmsAdmin.postAdminCohortMessage.useMutation({
    onSuccess: () => { refetchAllDiscussions(); setDiscBody(""); setDiscMedia([]); toast.success("Message posted"); },
    onError: (e) => toast.error(e.message),
  });
  const { data: adminNotifPref, refetch: refetchAdminNotifPref } = trpc.lmsLearner.getCohortNotifPref.useQuery(
    undefined,
    { enabled: activeTab === "discussions" }
  );
  const setAdminNotifPref = trpc.lmsLearner.setCohortNotifPref.useMutation({
    onSuccess: (d) => { refetchAdminNotifPref(); toast.success(d.cohortDiscussions ? "Cohort notifications enabled" : "Cohort notifications disabled"); },
    onError: (e) => toast.error(e.message),
  });
  const handleDiscMediaUpload = async (file: File) => {
    setDiscUploadingMedia(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/upload/cohort-media", { method: "POST", body: formData });
      if (!res.ok) throw new Error("Upload failed");
      const { url } = await res.json();
      setDiscMedia(prev => [...prev, { url, mimeType: file.type, fileName: file.name }]);
    } catch (e: any) {
      toast.error(e.message ?? "Upload failed");
    } finally {
      setDiscUploadingMedia(false);
    }
  };

  // Cohort Staff state (for Settings tab)
  const [staffGroupId, setStaffGroupId] = useState<number | null>(null);
  const { data: cohortStaff = [], refetch: refetchStaff } = trpc.lmsAdmin.getCohortStaff.useQuery(
    { cohortGroupId: staffGroupId ?? 0, courseId },
    { enabled: !!staffGroupId && activeTab === "settings" }
  );
  const staffUtils = trpc.useUtils();
  const upsertStaff = trpc.lmsAdmin.upsertCohortStaff.useMutation({ onSuccess: () => { refetchStaff(); toast.success("Staff updated"); setStaffDialog(null); }, onError: (e) => toast.error(e.message) });
  const removeStaff = trpc.lmsAdmin.removeCohortStaff.useMutation({ onSuccess: () => { refetchStaff(); toast.success("Staff removed"); }, onError: (e) => toast.error(e.message) });
  const [staffDialog, setStaffDialog] = useState<{ open: boolean; staff?: any } | null>(null);
  const [staffForm, setStaffForm] = useState({ userEmail: "", role: "moderator" as "admin" | "moderator", canManageDiscussions: true, canAddSessions: false, canAddAssignments: false, canAddRecordings: false });
  const [staffEmailSearch, setStaffEmailSearch] = useState("");
  const { data: staffSearchResults = [] } = trpc.lmsEnrollmentAdmin.searchUsers.useQuery(
    { query: staffEmailSearch },
    { enabled: staffEmailSearch.length >= 3 && !!staffDialog?.open }
  );
  const handleMediaUpload = async (file: File) => {
    setUploadingMedia(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/upload/cohort-media", { method: "POST", body: formData });
      if (!res.ok) throw new Error("Upload failed");
      const { url } = await res.json();
      setMessageMedia(prev => [...prev, { url, mimeType: file.type, fileName: file.name }]);
    } catch (e: any) {
      toast.error(e.message ?? "Upload failed");
    } finally {
      setUploadingMedia(false);
    }
  };
  const bulkAssign = trpc.lmsAdmin.bulkAssignStudentsToCohortGroup.useMutation({
    onSuccess: (r) => { refetchGroupStudents(); refetchGroups(); refetchUnassigned(); toast.success(`${r.assigned} students assigned`); setBulkSelected([]); },
    onError: (e) => toast.error(e.message),
  });
  const openGroupDialog = (group?: any) => {
    if (group) {
      setGroupForm({ name: group.name, slug: group.slug, description: group.description ?? "", startDate: group.startDate ? new Date(group.startDate).toISOString().slice(0, 10) : "", endDate: group.endDate ? new Date(group.endDate).toISOString().slice(0, 10) : "", enrollmentCloseDate: group.enrollmentCloseDate ? new Date(group.enrollmentCloseDate).toISOString().slice(0, 10) : "", maxStudents: group.maxStudents?.toString() ?? "", status: group.status, sortOrder: group.sortOrder, isFeaturedOnLanding: group.isFeaturedOnLanding, accessDurationDays: group.accessDurationDays?.toString() ?? "" });
    } else {
      setGroupForm({ name: "", slug: "", description: "", startDate: "", endDate: "", enrollmentCloseDate: "", maxStudents: "", status: "draft", sortOrder: cohortGroups.length, isFeaturedOnLanding: false, accessDurationDays: "" });
    }
    setGroupDialog({ open: true, group });
  };
  const handleSaveGroup = () => {
    if (!groupForm.name.trim() || !groupForm.slug.trim()) { toast.error("Name and slug are required"); return; }
    const payload = { courseId, name: groupForm.name.trim(), slug: groupForm.slug.trim(), description: groupForm.description || undefined, startDate: groupForm.startDate || undefined, endDate: groupForm.endDate || undefined, enrollmentCloseDate: groupForm.enrollmentCloseDate || undefined, maxStudents: groupForm.maxStudents ? parseInt(groupForm.maxStudents) : undefined, status: groupForm.status, sortOrder: groupForm.sortOrder, accessDurationDays: groupForm.accessDurationDays ? parseInt(groupForm.accessDurationDays) : undefined };
    if (groupDialog.group) {
      updateCohortGroup.mutate({ id: groupDialog.group.id, ...payload, isFeaturedOnLanding: groupForm.isFeaturedOnLanding });
    } else {
      createCohortGroup.mutate(payload);
    }
  };
  const utils = trpc.useUtils();

  // Multi-cohort group selector for sessions/assignments/recordings
  const multiCohortMode = !!(courseData as any)?.multiCohortMode;
  const [contentGroupId, setContentGroupId] = useState<number | null>(null);
  // When multi-cohort mode is on and groups load, default to first group
  const effectiveGroupId = multiCohortMode ? (contentGroupId ?? cohortGroups[0]?.id ?? undefined) : undefined;

  // Sessions
  const { data: sessions = [], isLoading: sessionsLoading } = trpc.lmsAdmin.listCohortSessions.useQuery({ courseId, cohortGroupId: effectiveGroupId });
  const createSession = trpc.lmsAdmin.createCohortSession.useMutation({
    onSuccess: () => { utils.lmsAdmin.listCohortSessions.invalidate({ courseId }); toast.success("Session created"); },
    onError: (e) => toast.error(e.message),
  });
  const updateSession = trpc.lmsAdmin.updateCohortSession.useMutation({
    onSuccess: () => { utils.lmsAdmin.listCohortSessions.invalidate({ courseId }); toast.success("Session updated"); },
    onError: (e) => toast.error(e.message),
  });
  const deleteSession = trpc.lmsAdmin.deleteCohortSession.useMutation({
    onSuccess: () => { utils.lmsAdmin.listCohortSessions.invalidate({ courseId }); toast.success("Session deleted"); },
    onError: (e) => toast.error(e.message),
  });
  const duplicateSession = trpc.lmsAdmin.duplicateCohortSession.useMutation({
    onSuccess: () => { utils.lmsAdmin.listCohortSessions.invalidate({ courseId }); toast.success("Session duplicated"); },
    onError: (e) => toast.error(e.message),
  });
  const expandRecurring = trpc.lmsAdmin.expandRecurringSessions.useMutation({
    onSuccess: (r) => { utils.lmsAdmin.listCohortSessions.invalidate({ courseId }); toast.success(`Expanded into ${r.created} sessions`); },
    onError: (e) => toast.error(e.message),
  });
  const getIcs = trpc.lmsAdmin.getCohortSessionsIcs.useQuery({ courseId }, { enabled: false });

  // Assignments
  const { data: assignments = [], isLoading: assignmentsLoading } = trpc.lmsAdmin.listCohortAssignments.useQuery({ courseId, cohortGroupId: effectiveGroupId });
  const createAssignment = trpc.lmsAdmin.createCohortAssignment.useMutation({
    onSuccess: () => { utils.lmsAdmin.listCohortAssignments.invalidate({ courseId }); toast.success("Assignment created"); },
    onError: (e) => toast.error(e.message),
  });
  const updateAssignment = trpc.lmsAdmin.updateCohortAssignment.useMutation({
    onSuccess: () => { utils.lmsAdmin.listCohortAssignments.invalidate({ courseId }); toast.success("Assignment updated"); },
    onError: (e) => toast.error(e.message),
  });
  const deleteAssignment = trpc.lmsAdmin.deleteCohortAssignment.useMutation({
    onSuccess: () => { utils.lmsAdmin.listCohortAssignments.invalidate({ courseId }); toast.success("Assignment deleted"); },
    onError: (e) => toast.error(e.message),
  });

  // Recordings
  const { data: recordings = [], isLoading: recordingsLoading } = trpc.lmsAdmin.listCohortRecordings.useQuery({ courseId, cohortGroupId: effectiveGroupId });
  const createRecording = trpc.lmsAdmin.createCohortRecording.useMutation({
    onSuccess: () => { utils.lmsAdmin.listCohortRecordings.invalidate({ courseId }); toast.success("Recording added"); },
    onError: (e) => toast.error(e.message),
  });
  const updateRecording = trpc.lmsAdmin.updateCohortRecording.useMutation({
    onSuccess: () => { utils.lmsAdmin.listCohortRecordings.invalidate({ courseId }); toast.success("Recording updated"); },
    onError: (e) => toast.error(e.message),
  });
  const deleteRecording = trpc.lmsAdmin.deleteCohortRecording.useMutation({
    onSuccess: () => { utils.lmsAdmin.listCohortRecordings.invalidate({ courseId }); toast.success("Recording deleted"); },
    onError: (e) => toast.error(e.message),
  });

  // Recording dialog state
  const [recordingDialog, setRecordingDialog] = useState<{ open: boolean; recording?: CohortRecording }>({ open: false });
  const [recordingForm, setRecordingForm] = useState({
    title: "", description: "", videoUrl: "", thumbnailUrl: "",
    durationSeconds: 0, status: "draft" as "draft" | "published",
    sessionId: null as number | null,
  });
  const openRecordingDialog = (r?: CohortRecording) => {
    if (r) {
      setRecordingForm({ title: r.title, description: r.description ?? "", videoUrl: r.videoUrl ?? "",
        thumbnailUrl: r.thumbnailUrl ?? "", durationSeconds: r.durationSeconds ?? 0,
        status: r.status, sessionId: r.sessionId });
    } else {
      setRecordingForm({ title: "", description: "", videoUrl: "", thumbnailUrl: "", durationSeconds: 0, status: "draft", sessionId: null });
    }
    setRecordingDialog({ open: true, recording: r });
  };
  const handleSaveRecording = () => {
    if (!recordingForm.title.trim()) { toast.error("Title is required"); return; }
    const payload = {
      title: recordingForm.title.trim(),
      description: recordingForm.description || undefined,
      videoUrl: recordingForm.videoUrl || undefined,
      thumbnailUrl: recordingForm.thumbnailUrl || undefined,
      durationSeconds: recordingForm.durationSeconds || undefined,
      status: recordingForm.status,
      sessionId: recordingForm.sessionId,
    };
    if (recordingDialog.recording) {
      updateRecording.mutate({ id: recordingDialog.recording.id, ...payload }, { onSuccess: () => setRecordingDialog({ open: false }) });
    } else {
      createRecording.mutate({ courseId, cohortGroupId: effectiveGroupId, ...payload }, { onSuccess: () => setRecordingDialog({ open: false }) });
    }
  };

  // Session dialog state
  const [sessionDialog, setSessionDialog] = useState<{ open: boolean; session?: CohortSession }>({ open: false });
  const [sessionCalView, setSessionCalView] = useState<"list" | "calendar">("list");
  const [calMonth, setCalMonth] = useState(() => { const d = new Date(); return { year: d.getFullYear(), month: d.getMonth() }; });
  const [sessionForm, setSessionForm] = useState({
    title: "", description: "", sessionDate: "", durationMinutes: 60,
    meetingUrl: "", recordingUrl: "", status: "draft" as "draft" | "published" | "cancelled",
    notifyStudents: false,
    timezone: "America/New_York",
    recurrenceRule: "" as "" | "weekly" | "biweekly" | "monthly",
    recurrenceDaysOfWeek: [] as number[], // 0=Sun…6=Sat
    recurrenceEndType: "date" as "date" | "count",
    recurrenceEndDate: "",
    recurrenceOccurrenceCount: 10,
  });

  const openSessionDialog = (session?: CohortSession) => {
    if (session) {
      const d = new Date(session.sessionDate);
      const localISO = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      const endD = session.recurrenceEndDate ? new Date(session.recurrenceEndDate) : null;
      const endISO = endD ? new Date(endD.getTime() - endD.getTimezoneOffset() * 60000).toISOString().slice(0, 10) : "";
      const parsedDays = session.recurrenceDaysOfWeek ? session.recurrenceDaysOfWeek.split(",").map(Number) : [];
      setSessionForm({
        title: session.title,
        description: session.description ?? "",
        sessionDate: localISO,
        durationMinutes: session.durationMinutes,
        meetingUrl: session.meetingUrl ?? "",
        recordingUrl: session.recordingUrl ?? "",
        status: session.status,
        notifyStudents: false,
        timezone: session.timezone ?? "America/New_York",
        recurrenceRule: session.recurrenceRule ?? "",
        recurrenceDaysOfWeek: parsedDays,
        recurrenceEndType: session.recurrenceOccurrenceCount ? "count" : "date",
        recurrenceEndDate: endISO,
        recurrenceOccurrenceCount: session.recurrenceOccurrenceCount ?? 10,
      });
    } else {
      setSessionForm({ title: "", description: "", sessionDate: "", durationMinutes: 60, meetingUrl: "", recordingUrl: "", status: "draft", notifyStudents: false, timezone: "America/New_York", recurrenceRule: "", recurrenceDaysOfWeek: [], recurrenceEndType: "date", recurrenceEndDate: "", recurrenceOccurrenceCount: 10 });
    }
    setSessionDialog({ open: true, session });
  };

  const handleSaveSession = () => {
    if (!sessionForm.title.trim() || !sessionForm.sessionDate) {
      toast.error("Title and date are required"); return;
    }
    const payload = {
      title: sessionForm.title.trim(),
      description: sessionForm.description || undefined,
      sessionDate: new Date(sessionForm.sessionDate).toISOString(),
      durationMinutes: sessionForm.durationMinutes,
      meetingUrl: sessionForm.meetingUrl || undefined,
      recordingUrl: sessionForm.recordingUrl || undefined,
      status: sessionForm.status,
      timezone: sessionForm.timezone,
      recurrenceRule: (sessionForm.recurrenceRule || undefined) as "weekly" | "biweekly" | "monthly" | undefined,
      recurrenceDaysOfWeek: sessionForm.recurrenceDaysOfWeek.length > 0 ? sessionForm.recurrenceDaysOfWeek.join(",") : undefined,
      recurrenceEndDate: (sessionForm.recurrenceRule && sessionForm.recurrenceEndType === "date" && sessionForm.recurrenceEndDate)
        ? new Date(sessionForm.recurrenceEndDate).toISOString() : undefined,
      recurrenceOccurrenceCount: (sessionForm.recurrenceRule && sessionForm.recurrenceEndType === "count")
        ? sessionForm.recurrenceOccurrenceCount : undefined,
    };
    if (sessionDialog.session) {
      const parentId = sessionDialog.session.id;
      const isParent = !sessionDialog.session.parentSessionId;
      updateSession.mutate({ id: parentId, ...payload }, {
        onSuccess: () => {
          setSessionDialog({ open: false });
          // Auto-expand if this is a parent recurring session
          if (isParent && payload.recurrenceRule) {
            expandRecurring.mutate({ parentSessionId: parentId });
          }
        }
      });
    } else {
      createSession.mutate({ courseId, cohortGroupId: effectiveGroupId, ...payload, notifyStudents: sessionForm.notifyStudents }, {
        onSuccess: (result) => {
          setSessionDialog({ open: false });
          // Auto-expand if this is a recurring session
          if (payload.recurrenceRule && result?.id) {
            expandRecurring.mutate({ parentSessionId: result.id });
          }
        }
      });
    }
  };

  // ── Calendar helpers ──
  const buildGoogleCalUrl = (s: CohortSession) => {
    const start = new Date(s.sessionDate);
    const end = new Date(start.getTime() + (s.durationMinutes ?? 60) * 60 * 1000);
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(".000Z", "Z");
    const params = new URLSearchParams({
      action: "TEMPLATE",
      text: s.title,
      dates: `${fmt(start)}/${fmt(end)}`,
      details: [s.description ?? "", s.meetingUrl ? `Join: ${s.meetingUrl}` : ""].filter(Boolean).join("\n"),
    });
    return `https://calendar.google.com/calendar/render?${params}`;
  };

  const downloadIcs = async () => {
    try {
      const result = await getIcs.refetch();
      if (!result.data) return;
      const blob = new Blob([result.data.ics], { type: "text/calendar" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${result.data.courseTitle.replace(/[^a-z0-9]/gi, "-")}-sessions.ics`;
      a.click();
      URL.revokeObjectURL(url);
    } catch { toast.error("Failed to generate ICS"); }
  };

  // Assignment dialog state
  const assignBlockEditorRef = React.useRef<import('@/components/LessonBlockEditor').LessonBlockEditorHandle>(null);
  const [assignDialog, setAssignDialog] = useState<{ open: boolean; assignment?: CohortAssignment }>({ open: false });
  const [assignForm, setAssignForm] = useState({
    title: "", description: "", dueDate: "", maxPoints: 100,
    submissionType: "none" as "text" | "file" | "url" | "none",
    status: "draft" as "draft" | "published",
    notifyStudents: false,
    contentBlocks: [] as any[],
  });

  const openAssignDialog = (assignment?: CohortAssignment) => {
    if (assignment) {
      const d = assignment.dueDate ? new Date(assignment.dueDate) : null;
      const localISO = d ? new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "";
      setAssignForm({
        title: assignment.title,
        description: assignment.description ?? "",
        dueDate: localISO,
        maxPoints: assignment.maxPoints,
        submissionType: assignment.submissionType,
        status: assignment.status,
        notifyStudents: false,
        contentBlocks: assignment.contentBlocks ?? [],
      });
    } else {
      setAssignForm({ title: "", description: "", dueDate: "", maxPoints: 100, submissionType: "none", status: "draft", notifyStudents: false, contentBlocks: [] });
    }
    setAssignDialog({ open: true, assignment });
  };

  const handleSaveAssignment = () => {
    if (!assignForm.title.trim()) { toast.error("Title is required"); return; }
    const payload = {
      title: assignForm.title.trim(),
      description: assignForm.description || undefined,
      contentBlocks: assignForm.contentBlocks.length > 0 ? assignForm.contentBlocks : undefined,
      dueDate: assignForm.dueDate ? new Date(assignForm.dueDate).toISOString() : null,
      maxPoints: assignForm.maxPoints,
      submissionType: assignForm.submissionType,
      status: assignForm.status,
    };
    if (assignDialog.assignment) {
      updateAssignment.mutate({ id: assignDialog.assignment.id, ...payload }, { onSuccess: () => setAssignDialog({ open: false }) });
    } else {
      createAssignment.mutate({ courseId, cohortGroupId: effectiveGroupId, ...payload, notifyStudents: assignForm.notifyStudents }, { onSuccess: () => setAssignDialog({ open: false }) });
    }
  };

  const fmtDate = (d: Date | string | null) => {
    if (!d) return "—";
    return new Date(d).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  };

  const statusBadge = (status: string) => {
    const map: Record<string, string> = {
      published: "bg-green-100 text-green-700",
      draft: "bg-gray-100 text-gray-600",
      cancelled: "bg-red-100 text-red-600",
    };
    return <span className={cn("px-2 py-0.5 rounded-full text-xs font-medium", map[status] ?? "bg-gray-100 text-gray-600")}>{status}</span>;
  };

  return (
    <div className="space-y-4">
      {/* Sub-tabs */}
      <div className="flex gap-1 border-b border-gray-200 pb-0">
        {(["settings", "groups", "sessions", "assignments", "recordings", "discussions"] as const).map(t => (
          <button key={t} onClick={() => setActiveTab(t)}
            className={cn("px-4 py-2 text-sm font-medium border-b-2 transition-colors capitalize",
              activeTab === t ? "border-[var(--org-primary)] text-[var(--org-primary)]" : "border-transparent text-gray-500 hover:text-gray-700")}>
            {t === "sessions" ? "Live Sessions" : t === "assignments" ? "Assignments" : t === "recordings" ? "Recordings" : t === "groups" ? "Cohort Groups" : t === "discussions" ? "Discussions" : "Settings"}
          </button>
        ))}
      </div>

      {/* Sessions */}
      {activeTab === "sessions" && (
        <div className="space-y-3">
          {/* Group selector banner when multi-cohort mode is on */}
          {multiCohortMode && cohortGroups.length > 0 && (
            <div className="flex items-center gap-2 bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] border border-[color:color-mix(in_srgb,var(--org-primary)_35%,transparent)] rounded-lg px-3 py-2">
              <Users className="w-4 h-4 text-[var(--org-primary)] flex-shrink-0" />
              <span className="text-xs font-medium text-[var(--org-primary)]">Viewing group:</span>
              <select
                value={contentGroupId ?? cohortGroups[0]?.id ?? ""}
                onChange={e => setContentGroupId(Number(e.target.value))}
                className="text-xs border border-[var(--org-primary)] rounded px-2 py-0.5 bg-white text-[var(--org-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--org-primary)]"
              >
                {cohortGroups.map(g => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
              <span className="text-xs text-[var(--org-primary)] ml-auto">Sessions created here will be assigned to this group</span>
            </div>
          )}
          {/* Toolbar */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-0.5">
              <button
                onClick={() => setSessionCalView("list")}
                className={cn("px-3 py-1 rounded-md text-xs font-medium transition-colors", sessionCalView === "list" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700")}
              >
                List
              </button>
              <button
                onClick={() => setSessionCalView("calendar")}
                className={cn("px-3 py-1 rounded-md text-xs font-medium transition-colors", sessionCalView === "calendar" ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700")}
              >
                Calendar
              </button>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" onClick={downloadIcs} disabled={getIcs.isFetching} className="text-xs">
                <Download className="w-3.5 h-3.5 mr-1" /> ICS
              </Button>
              {(sessions as CohortSession[]).some(s => s.recurrenceRule && !s.parentSessionId) && (
                <Button size="sm" variant="outline" className="text-xs text-[var(--org-primary)] border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]"
                  disabled={expandRecurring.isPending}
                  onClick={async () => {
                    const parents = (sessions as CohortSession[]).filter(s => s.recurrenceRule && !s.parentSessionId);
                    for (const p of parents) {
                      await expandRecurring.mutateAsync({ parentSessionId: p.id });
                    }
                    toast.success(`Expanded ${parents.length} recurring session(s)`);
                  }}
                >
                  <Repeat className="w-3.5 h-3.5 mr-1" /> Expand All Recurring
                </Button>
              )}
              <Button size="sm" className=" hover:" onClick={() => openSessionDialog()}>
                <Plus className="w-3.5 h-3.5 mr-1" /> Add Session
              </Button>
            </div>
          </div>

          {sessionsLoading ? (
            <div className="space-y-2">{[1,2,3].map(i => <Skeleton key={i} className="h-16 rounded-lg" />)}</div>
          ) : sessions.length === 0 ? (
            <div className="text-center py-12 text-gray-400">
              <Radio className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-sm">No sessions yet — add your first live session above.</p>
            </div>
          ) : sessionCalView === "list" ? (
            <div className="space-y-2">
              {(sessions as CohortSession[]).map(s => (
                <div key={s.id} className="bg-white border border-gray-200 rounded-lg p-4 flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] flex items-center justify-center flex-shrink-0">
                    <Radio className="w-5 h-5 text-[var(--org-primary)]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-gray-900 text-sm">{s.title}</span>
                      {statusBadge(s.status)}
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-gray-500 flex-wrap">
                      <span className="flex items-center gap-1"><Clock className="w-3 h-3" />{fmtDate(s.sessionDate)}</span>
                      <span>{s.durationMinutes} min</span>
                      {s.timezone && <span className="flex items-center gap-1"><Globe className="w-3 h-3" />{s.timezone}</span>}
                      {s.recurrenceRule && <span className="flex items-center gap-1 text-[var(--org-primary)]"><Repeat className="w-3 h-3" />{s.recurrenceRule}{s.recurrenceDaysOfWeek ? ` (${s.recurrenceDaysOfWeek.split(",").map(d => ["Su","Mo","Tu","We","Th","Fr","Sa"][+d]).join(",")})` : ""}</span>}
                      {s.parentSessionId && <span className="text-[var(--org-primary)] text-xs">Recurring instance</span>}
                      {s.meetingUrl && <a href={s.meetingUrl} target="_blank" rel="noopener noreferrer" className="text-[var(--org-primary)] hover:underline flex items-center gap-1"><LinkIcon className="w-3 h-3" />Meeting Link</a>}
                      {s.recordingUrl && <a href={s.recordingUrl} target="_blank" rel="noopener noreferrer" className="text-[var(--org-primary)] hover:underline flex items-center gap-1"><PlayCircle className="w-3 h-3" />Recording</a>}
                    </div>
                    {s.description && <p className="text-xs text-gray-400 mt-1 line-clamp-1">{s.description}</p>}
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    {/* Google Calendar */}
                    <a href={buildGoogleCalUrl(s)} target="_blank" rel="noopener noreferrer" title="Add to Google Calendar">
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] hover:opacity-85">
                        <CalendarRange className="w-3.5 h-3.5" />
                      </Button>
                    </a>
                    {/* Duplicate */}
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-gray-400 hover:text-gray-600" title="Duplicate session"
                      onClick={() => duplicateSession.mutate({ id: s.id })} disabled={duplicateSession.isPending}>
                      <Copy className="w-3.5 h-3.5" />
                    </Button>
                    {/* Expand recurring */}
                    {s.recurrenceRule && !s.parentSessionId && (
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-[var(--org-primary)] hover:opacity-80" title="Expand recurring sessions"
                        onClick={() => expandRecurring.mutate({ parentSessionId: s.id })} disabled={expandRecurring.isPending}>
                        <Repeat className="w-3.5 h-3.5" />
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => openSessionDialog(s)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-400 hover:text-red-600" onClick={() => {
                      if (confirm("Delete this session?")) deleteSession.mutate({ id: s.id });
                    }}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            /* ─── Calendar View ─── */
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
              {/* Month navigation */}
              <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                <button onClick={() => setCalMonth(m => {
                  const d = new Date(m.year, m.month - 1, 1);
                  return { year: d.getFullYear(), month: d.getMonth() };
                })} className="p-1 rounded hover:bg-gray-100">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="font-semibold text-gray-800 text-sm">
                  {new Date(calMonth.year, calMonth.month, 1).toLocaleString("en-US", { month: "long", year: "numeric" })}
                </span>
                <button onClick={() => setCalMonth(m => {
                  const d = new Date(m.year, m.month + 1, 1);
                  return { year: d.getFullYear(), month: d.getMonth() };
                })} className="p-1 rounded hover:bg-gray-100">
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
              {/* Day headers */}
              <div className="grid grid-cols-7 border-b border-gray-100">
                {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d => (
                  <div key={d} className="text-center text-xs font-medium text-gray-400 py-2">{d}</div>
                ))}
              </div>
              {/* Calendar grid */}
              {(() => {
                const firstDay = new Date(calMonth.year, calMonth.month, 1).getDay();
                const daysInMonth = new Date(calMonth.year, calMonth.month + 1, 0).getDate();
                const cells: React.ReactNode[] = [];
                // Leading empty cells
                for (let i = 0; i < firstDay; i++) cells.push(<div key={`e${i}`} className="min-h-[64px] border-r border-b border-gray-50" />);
                // Day cells
                for (let day = 1; day <= daysInMonth; day++) {
                  const cellDate = new Date(calMonth.year, calMonth.month, day);
                  const daySessions = (sessions as CohortSession[]).filter(s => {
                    const sd = new Date(s.sessionDate);
                    return sd.getFullYear() === calMonth.year && sd.getMonth() === calMonth.month && sd.getDate() === day;
                  });
                  const isToday = new Date().toDateString() === cellDate.toDateString();
                  cells.push(
                    <div key={day} className={cn("min-h-[64px] border-r border-b border-gray-50 p-1", isToday && "bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)]")}>
                      <span className={cn("text-xs font-medium block mb-1 w-6 h-6 flex items-center justify-center rounded-full",
                        isToday ? "bg-[var(--org-primary)] text-white" : "text-gray-500")}>{day}</span>
                      {daySessions.map(s => (
                        <div key={s.id}
                          className={cn("text-[10px] leading-tight rounded px-1 py-0.5 mb-0.5 cursor-pointer truncate",
                            s.status === "published" ? "bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] text-[var(--org-primary)]" :
                            s.status === "cancelled" ? "bg-red-100 text-red-700" : "bg-gray-100 text-gray-600")}
                          title={s.title}
                          onClick={() => openSessionDialog(s)}
                        >
                          {new Date(s.sessionDate).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })} {s.title}
                        </div>
                      ))}
                    </div>
                  );
                }
                return <div className="grid grid-cols-7">{cells}</div>;
              })()}
            </div>
          )}
        </div>
      )}

      {/* Assignments */}
      {activeTab === "assignments" && (
        <div className="space-y-3">
          {/* Group selector banner when multi-cohort mode is on */}
          {multiCohortMode && cohortGroups.length > 0 && (
            <div className="flex items-center gap-2 bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] border border-[color:color-mix(in_srgb,var(--org-primary)_35%,transparent)] rounded-lg px-3 py-2">
              <Users className="w-4 h-4 text-[var(--org-primary)] flex-shrink-0" />
              <span className="text-xs font-medium text-[var(--org-primary)]">Viewing group:</span>
              <select
                value={contentGroupId ?? cohortGroups[0]?.id ?? ""}
                onChange={e => setContentGroupId(Number(e.target.value))}
                className="text-xs border border-[var(--org-primary)] rounded px-2 py-0.5 bg-white text-[var(--org-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--org-primary)]"
              >
                {cohortGroups.map(g => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
              <span className="text-xs text-[var(--org-primary)] ml-auto">Assignments created here will be assigned to this group</span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Manage assignments, homework, and projects for cohort participants.</p>
            <Button size="sm" className=" hover:" onClick={() => openAssignDialog()}>
              <Plus className="w-3.5 h-3.5 mr-1" /> Add Assignment
            </Button>
          </div>

          {assignmentsLoading ? (
            <div className="space-y-2">{[1,2,3].map(i => <Skeleton key={i} className="h-16 rounded-lg" />)}</div>
          ) : assignments.length === 0 ? (
            <div className="text-center py-12 text-gray-400">
              <ListChecks className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-sm">No assignments yet — add your first assignment above.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {(assignments as CohortAssignment[]).map(a => (
                <div key={a.id} className="bg-white border border-gray-200 rounded-lg p-4 flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-amber-50 flex items-center justify-center flex-shrink-0">
                    <ListChecks className="w-5 h-5 text-amber-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-gray-900 text-sm">{a.title}</span>
                      {statusBadge(a.status)}
                      <span className="text-xs text-gray-400 bg-gray-50 px-2 py-0.5 rounded-full">{a.submissionType !== "none" ? `${a.submissionType} submission` : "No submission"}</span>
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-gray-500 flex-wrap">
                      {a.dueDate && <span className="flex items-center gap-1"><Clock className="w-3 h-3" />Due: {fmtDate(a.dueDate)}</span>}
                      <span>{a.maxPoints} pts</span>
                    </div>
                    {a.description && <p className="text-xs text-gray-400 mt-1 line-clamp-1">{a.description}</p>}
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => openAssignDialog(a)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-400 hover:text-red-600" onClick={() => {
                      if (confirm("Delete this assignment?")) deleteAssignment.mutate({ id: a.id });
                    }}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Recordings Tab */}
      {activeTab === "recordings" && (
        <div className="space-y-3">
          {/* Group selector banner when multi-cohort mode is on */}
          {multiCohortMode && cohortGroups.length > 0 && (
            <div className="flex items-center gap-2 bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] border border-[color:color-mix(in_srgb,var(--org-primary)_35%,transparent)] rounded-lg px-3 py-2">
              <Users className="w-4 h-4 text-[var(--org-primary)] flex-shrink-0" />
              <span className="text-xs font-medium text-[var(--org-primary)]">Viewing group:</span>
              <select
                value={contentGroupId ?? cohortGroups[0]?.id ?? ""}
                onChange={e => setContentGroupId(Number(e.target.value))}
                className="text-xs border border-[var(--org-primary)] rounded px-2 py-0.5 bg-white text-[var(--org-primary)] focus:outline-none focus:ring-1 focus:ring-[var(--org-primary)]"
              >
                {cohortGroups.map(g => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
              <span className="text-xs text-[var(--org-primary)] ml-auto">Recordings added here will be assigned to this group</span>
            </div>
          )}
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Upload and manage recorded session replays for enrolled students.</p>
            <Button size="sm" className=" hover:" onClick={() => openRecordingDialog()}>
              <Plus className="w-3.5 h-3.5 mr-1" /> Add Recording
            </Button>
          </div>
          {recordingsLoading ? (
            <div className="space-y-2">{[1,2,3].map(i => <Skeleton key={i} className="h-16 rounded-lg" />)}</div>
          ) : recordings.length === 0 ? (
            <div className="text-center py-12 text-gray-400">
              <Film className="w-8 h-8 mx-auto mb-2 opacity-40" />
              <p className="text-sm">No recordings yet — add your first replay above.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {(recordings as CohortRecording[]).map(r => (
                <div key={r.id} className="bg-white border border-gray-200 rounded-lg p-4 flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] flex items-center justify-center flex-shrink-0">
                    <Film className="w-5 h-5 text-[var(--org-primary)]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-medium text-gray-900 text-sm">{r.title}</span>
                      {statusBadge(r.status)}
                      {r.durationSeconds && <span className="text-xs text-gray-400">{Math.floor(r.durationSeconds / 60)}m {r.durationSeconds % 60}s</span>}
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-gray-500 flex-wrap">
                      {r.videoUrl && <a href={r.videoUrl} target="_blank" rel="noopener noreferrer" className="text-[var(--org-primary)] hover:underline flex items-center gap-1"><ExternalLink className="w-3 h-3" />Watch Video</a>}
                      {r.sessionId && <span className="text-gray-400">Linked to session #{r.sessionId}</span>}
                    </div>
                    {r.description && <p className="text-xs text-gray-400 mt-1 line-clamp-1">{r.description}</p>}
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => openRecordingDialog(r)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-red-400 hover:text-red-600" onClick={() => {
                      if (confirm("Delete this recording?")) deleteRecording.mutate({ id: r.id });
                    }}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Recording Dialog */}
      {recordingDialog.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-gray-100">
              <h3 className="font-bold text-gray-900">{recordingDialog.recording ? "Edit Recording" : "Add Recording"}</h3>
              <Button size="sm" variant="ghost" onClick={() => setRecordingDialog({ open: false })}><X className="w-4 h-4" /></Button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-1 block">Title *</Label>
                <Input value={recordingForm.title} onChange={e => setRecordingForm(p => ({ ...p, title: e.target.value }))} placeholder="e.g. Week 1 Replay — Cardiac Assessment" />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-1 block">Video URL</Label>
                <Input value={recordingForm.videoUrl} onChange={e => setRecordingForm(p => ({ ...p, videoUrl: e.target.value }))} placeholder="https://vimeo.com/... or https://youtube.com/..." />
                <p className="text-xs text-gray-400 mt-1">Paste a Vimeo, YouTube, Wistia, or direct MP4 URL. Students will watch it in an embedded player.</p>
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-1 block">Thumbnail URL (optional)</Label>
                <Input value={recordingForm.thumbnailUrl} onChange={e => setRecordingForm(p => ({ ...p, thumbnailUrl: e.target.value }))} placeholder="https://..." />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-sm font-medium text-gray-700 mb-1 block">Duration (seconds)</Label>
                  <Input type="number" min={0} value={recordingForm.durationSeconds} onChange={e => setRecordingForm(p => ({ ...p, durationSeconds: parseInt(e.target.value) || 0 }))} />
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-700 mb-1 block">Link to Session (optional)</Label>
                  <Select value={recordingForm.sessionId?.toString() ?? "__none__"} onValueChange={v => setRecordingForm(p => ({ ...p, sessionId: v === "__none__" ? null : parseInt(v) }))}>
                    <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">None</SelectItem>
                      {(sessions as CohortSession[]).map(s => (
                        <SelectItem key={s.id} value={s.id.toString()}>{s.title}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-1 block">Description</Label>
                <textarea value={recordingForm.description} onChange={e => setRecordingForm(p => ({ ...p, description: e.target.value }))} rows={3} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]" placeholder="What was covered in this session..." />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-1 block">Status</Label>
                <Select value={recordingForm.status} onValueChange={v => setRecordingForm(p => ({ ...p, status: v as "draft" | "published" }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft (hidden from students)</SelectItem>
                    <SelectItem value="published">Published (visible to enrolled students)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex justify-end gap-2 p-5 border-t border-gray-100">
              <Button variant="outline" onClick={() => setRecordingDialog({ open: false })}>Cancel</Button>
              <Button className=" hover:"
                disabled={createRecording.isPending || updateRecording.isPending}
                onClick={handleSaveRecording}>
                {(createRecording.isPending || updateRecording.isPending) ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />Saving...</> : recordingDialog.recording ? "Save Changes" : "Add Recording"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Session Dialog */}
      {sessionDialog.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between p-5 border-b border-gray-100">
              <h3 className="font-bold text-gray-900">{sessionDialog.session ? "Edit Session" : "Add Live Session"}</h3>
              <Button size="sm" variant="ghost" onClick={() => setSessionDialog({ open: false })}><X className="w-4 h-4" /></Button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-1 block">Session Title *</Label>
                <Input value={sessionForm.title} onChange={e => setSessionForm(p => ({ ...p, title: e.target.value }))} placeholder="e.g. Week 1: Introduction to Cardiac Assessment" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-sm font-medium text-gray-700 mb-1 block">Date & Time *</Label>
                  <Input type="datetime-local" value={sessionForm.sessionDate} onChange={e => setSessionForm(p => ({ ...p, sessionDate: e.target.value }))} />
                </div>
                <div>
                  <Label className="text-sm font-medium text-gray-700 mb-1 block">Duration (minutes)</Label>
                  <Input type="number" min={1} value={sessionForm.durationMinutes} onChange={e => setSessionForm(p => ({ ...p, durationMinutes: parseInt(e.target.value) || 60 }))} />
                </div>
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-1 block">Timezone</Label>
                <Select value={sessionForm.timezone} onValueChange={v => setSessionForm(p => ({ ...p, timezone: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent className="max-h-60">
                    {COMMON_TIMEZONES.map(tz => (
                      <SelectItem key={tz} value={tz}>{tz}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {/* ── Recurrence ── */}
              <div className="space-y-3 border border-gray-100 rounded-lg p-3 bg-gray-50">
                <div>
                  <Label className="text-sm font-medium text-gray-700 mb-1 block">Recurrence</Label>
                  <Select value={sessionForm.recurrenceRule || "__none__"} onValueChange={v => setSessionForm(p => ({ ...p, recurrenceRule: (v === "__none__" ? "" : v) as "" | "weekly" | "biweekly" | "monthly" }))}>
                    <SelectTrigger><SelectValue placeholder="No recurrence" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">No recurrence (one-time)</SelectItem>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="biweekly">Bi-weekly (every 2 weeks)</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {sessionForm.recurrenceRule && (
                  <>
                    {/* Days of week */}
                    <div>
                      <Label className="text-xs font-medium text-gray-600 mb-1.5 block">Repeat on days (optional — leave blank for same day each cycle)</Label>
                      <div className="flex gap-1.5 flex-wrap">
                        {(["Su","Mo","Tu","We","Th","Fr","Sa"] as const).map((label, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setSessionForm(p => ({
                              ...p,
                              recurrenceDaysOfWeek: p.recurrenceDaysOfWeek.includes(idx)
                                ? p.recurrenceDaysOfWeek.filter(d => d !== idx)
                                : [...p.recurrenceDaysOfWeek, idx].sort(),
                            }))}
                            className={cn(
                              "w-9 h-9 rounded-full text-xs font-medium border transition-colors",
                              sessionForm.recurrenceDaysOfWeek.includes(idx)
                                ? "bg-[var(--org-primary)] text-white border-[var(--org-primary)]"
                                : "bg-white text-gray-600 border-gray-200 hover:border-[var(--org-primary)]"
                            )}
                          >{label}</button>
                        ))}
                      </div>
                    </div>
                    {/* End condition */}
                    <div>
                      <Label className="text-xs font-medium text-gray-600 mb-1.5 block">End condition</Label>
                      <div className="flex gap-3 mb-2">
                        <label className="flex items-center gap-1.5 text-sm cursor-pointer">
                          <input type="radio" checked={sessionForm.recurrenceEndType === "date"} onChange={() => setSessionForm(p => ({ ...p, recurrenceEndType: "date" }))} className="accent-[var(--org-primary)]" />
                          End date
                        </label>
                        <label className="flex items-center gap-1.5 text-sm cursor-pointer">
                          <input type="radio" checked={sessionForm.recurrenceEndType === "count"} onChange={() => setSessionForm(p => ({ ...p, recurrenceEndType: "count" }))} className="accent-[var(--org-primary)]" />
                          # of occurrences
                        </label>
                      </div>
                      {sessionForm.recurrenceEndType === "date" ? (
                        <Input type="date" value={sessionForm.recurrenceEndDate} onChange={e => setSessionForm(p => ({ ...p, recurrenceEndDate: e.target.value }))} />
                      ) : (
                        <div className="flex items-center gap-2">
                          <Input type="number" min={1} max={200} value={sessionForm.recurrenceOccurrenceCount}
                            onChange={e => setSessionForm(p => ({ ...p, recurrenceOccurrenceCount: parseInt(e.target.value) || 10 }))}
                            className="w-24" />
                          <span className="text-sm text-gray-500">occurrences total</span>
                        </div>
                      )}
                      <p className="text-xs text-gray-400 mt-1">After saving, click the <Repeat className="inline w-3 h-3" /> button on the session to expand all instances.</p>
                    </div>
                  </>
                )}
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-1 block">Meeting URL</Label>
                <Input value={sessionForm.meetingUrl} onChange={e => setSessionForm(p => ({ ...p, meetingUrl: e.target.value }))} placeholder="https://zoom.us/j/..." />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-1 block">Recording URL (after session)</Label>
                <Input value={sessionForm.recordingUrl} onChange={e => setSessionForm(p => ({ ...p, recordingUrl: e.target.value }))} placeholder="https://..." />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-1 block">Description</Label>
                <RichTextEditor
                  value={sessionForm.description}
                  onChange={v => setSessionForm(p => ({ ...p, description: v }))}
                  placeholder="What will be covered in this session..."
                  minHeight="100px"
                />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-1 block">Status</Label>
                <Select value={sessionForm.status} onValueChange={v => setSessionForm(p => ({ ...p, status: v as "draft" | "published" | "cancelled" }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft (hidden from students)</SelectItem>
                    <SelectItem value="published">Published (visible to enrolled students)</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {!sessionDialog.session && (
                <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                  <input type="checkbox" id="session-notify" checked={sessionForm.notifyStudents} onChange={e => setSessionForm(p => ({ ...p, notifyStudents: e.target.checked }))} className="w-4 h-4 accent-[var(--org-primary)]" />
                  <label htmlFor="session-notify" className="text-sm text-amber-800 cursor-pointer">
                    <span className="font-medium">Notify enrolled students</span> — send email with session details when status is Published
                  </label>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 p-5 border-t border-gray-100">
              <Button variant="outline" onClick={() => setSessionDialog({ open: false })}>Cancel</Button>
              <Button className=" hover:"
                disabled={createSession.isPending || updateSession.isPending}
                onClick={handleSaveSession}>
                {(createSession.isPending || updateSession.isPending) ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />Saving...</> : sessionDialog.session ? "Save Changes" : "Create Session"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Assignment Dialog */}
      {assignDialog.open && (
        <div className="fixed inset-0 z-50 flex flex-col bg-white overflow-hidden">
          {/* Top bar */}
          <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200 bg-white shrink-0">
            <div className="flex items-center gap-3">
              <Button size="sm" variant="ghost" onClick={() => setAssignDialog({ open: false })}><X className="w-4 h-4" /></Button>
              <h3 className="font-bold text-gray-900 text-base">{assignDialog.assignment ? "Edit Assignment" : "New Assignment"}</h3>
            </div>
            <Button className=" hover:"
              disabled={createAssignment.isPending || updateAssignment.isPending}
              onClick={handleSaveAssignment}>
              {(createAssignment.isPending || updateAssignment.isPending) ? <><Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />Saving...</> : assignDialog.assignment ? "Save Changes" : "Create Assignment"}
            </Button>
          </div>
          {/* Two-column layout: settings left, block editor right */}
          <div className="flex flex-1 overflow-hidden">
            {/* Settings panel */}
            <div className="w-80 shrink-0 border-r border-gray-200 overflow-y-auto p-5 space-y-4 bg-gray-50">
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-1 block">Assignment Title *</Label>
                <Input value={assignForm.title} onChange={e => setAssignForm(p => ({ ...p, title: e.target.value }))} placeholder="e.g. Case Study: Aortic Stenosis Assessment" />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-1 block">Due Date</Label>
                <Input type="datetime-local" value={assignForm.dueDate} onChange={e => setAssignForm(p => ({ ...p, dueDate: e.target.value }))} />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-1 block">Max Points</Label>
                <Input type="number" min={0} value={assignForm.maxPoints} onChange={e => setAssignForm(p => ({ ...p, maxPoints: parseInt(e.target.value) || 0 }))} />
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-1 block">Submission Type</Label>
                <Select value={assignForm.submissionType} onValueChange={v => setAssignForm(p => ({ ...p, submissionType: v as "text" | "file" | "url" | "none" }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No submission required</SelectItem>
                    <SelectItem value="text">Text response</SelectItem>
                    <SelectItem value="file">File upload</SelectItem>
                    <SelectItem value="url">URL / link</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-1 block">Status</Label>
                <Select value={assignForm.status} onValueChange={v => setAssignForm(p => ({ ...p, status: v as "draft" | "published" }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft (hidden from students)</SelectItem>
                    <SelectItem value="published">Published (visible to enrolled students)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-sm font-medium text-gray-700 mb-1 block">Brief Description (optional)</Label>
                <textarea value={assignForm.description} onChange={e => setAssignForm(p => ({ ...p, description: e.target.value }))} rows={3} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]" placeholder="Short summary shown in the assignment list..." />
              </div>
              {!assignDialog.assignment && (
                <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                  <input type="checkbox" id="assign-notify" checked={assignForm.notifyStudents} onChange={e => setAssignForm(p => ({ ...p, notifyStudents: e.target.checked }))} className="w-4 h-4 accent-[var(--org-primary)]" />
                  <label htmlFor="assign-notify" className="text-sm text-amber-800 cursor-pointer">
                    <span className="font-medium">Notify enrolled students</span> — send email when status is Published
                  </label>
                </div>
              )}
            </div>
            {/* Block editor — full LessonBlockEditor in controlled mode */}
            <div className="flex-1 overflow-hidden flex flex-col">
              <LessonBlockEditor
                key={assignDialog.assignment?.id ?? "new"}
                ref={assignBlockEditorRef}
                editorLabel="Assignment Content"
                initialBlocks={assignForm.contentBlocks}
                onBlocksChange={blocks => setAssignForm(p => ({ ...p, contentBlocks: blocks }))}
              />
            </div>
          </div>
        </div>
      )}

      {/* Cohort Groups */}
      {activeTab === "groups" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-gray-900">Cohort Groups</h3>
              <p className="text-sm text-gray-500 mt-0.5">Create separate cohort groups (e.g. June 2026, January 2027). Each group has its own page and student list. Students only see their assigned group.</p>
            </div>
            <Button size="sm" onClick={() => openGroupDialog()} className=" hover:">
              <Plus className="w-3.5 h-3.5 mr-1" /> New Group
            </Button>
          </div>

          {groupsLoading ? (
            <div className="text-center py-8 text-gray-400">Loading groups...</div>
          ) : cohortGroups.length === 0 ? (
            <div className="text-center py-12 border-2 border-dashed border-gray-200 rounded-xl">
              <div className="text-4xl mb-3">👥</div>
              <p className="text-gray-500 font-medium">No cohort groups yet</p>
              <p className="text-sm text-gray-400 mt-1">Create groups like "June 2026 Cohort" or "January 2027 Cohort"</p>
              <Button size="sm" onClick={() => openGroupDialog()} className="mt-4 hover:">
                <Plus className="w-3.5 h-3.5 mr-1" /> Create First Group
              </Button>
            </div>
          ) : (
            <div className="space-y-4">
            {/* ── Global Unassigned Students Panel ── */}
            {unassignedStudents.length > 0 && cohortGroups.length > 0 && (
              <GlobalUnassignedPanel
                unassignedStudents={unassignedStudents as any[]}
                cohortGroups={cohortGroups as any[]}
                courseId={courseId}
                onAssigned={() => { refetchGroups(); refetchUnassigned(); }}
              />
            )}
            <div className="grid gap-3">
              {cohortGroups.map((group: any) => (
                <div key={group.id} className={cn("border rounded-xl p-4 bg-white shadow-sm", selectedGroupId === group.id && "ring-2 ring-[var(--org-primary)]")}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-gray-900">{group.name}</span>
                        {group.isFeaturedOnLanding && <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-medium">Featured on Landing</span>}
                        <span className={cn("text-xs px-2 py-0.5 rounded-full font-medium", group.status === "active" ? "bg-[color:color-mix(in_srgb,var(--org-primary)_14%,transparent)] text-[var(--org-primary)]" : group.status === "open" ? "bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] text-[var(--org-primary)]" : group.status === "completed" ? "bg-gray-100 text-gray-600" : "bg-yellow-100 text-yellow-700")}>{group.status}</span>
                        <span className="text-xs text-gray-400">{group.studentCount} student{group.studentCount !== 1 ? "s" : ""}</span>
                      </div>
                      <div className="flex items-center gap-4 mt-1 text-xs text-gray-500 flex-wrap">
                        <span>/{group.slug}</span>
                        {group.startDate && <span>Starts: {new Date(group.startDate).toLocaleDateString()}</span>}
                        {group.endDate && <span>Ends: {new Date(group.endDate).toLocaleDateString()}</span>}
                        {group.maxStudents && <span>Max: {group.maxStudents}</span>}
                        {group.accessDurationDays ? <span>Access: {group.accessDurationDays}d from start</span> : null}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button size="sm" variant="outline" onClick={() => window.location.assign(getCohortGroupParticipantCampaignPath(group.id))} className="text-xs text-[var(--org-primary)] border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_8%,transparent)]">
                        <Megaphone className="w-3.5 h-3.5 mr-1" /> Email Active Participants
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => { setSelectedGroupId(selectedGroupId === group.id ? null : group.id); }} className="text-xs">
                        {selectedGroupId === group.id ? "Hide Students" : "Manage Students"}
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => openGroupDialog(group)} className="text-xs">Edit</Button>
                      <Button size="sm" variant="outline" onClick={() => { if (confirm(`Delete group "${group.name}"? This will unassign all students.`)) deleteCohortGroup.mutate({ id: group.id }); }} className="text-xs text-red-600 border-red-200 hover:bg-red-50">Delete</Button>
                    </div>
                  </div>

                  {/* Student management panel */}
                  {selectedGroupId === group.id && (
                    <div className="mt-4 border-t pt-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-gray-700">Students in this group</span>
                        <span className="text-xs text-gray-400">{groupStudents.length} assigned</span>
                      </div>
                      {groupStudentsLoading ? (
                        <div className="text-sm text-gray-400">Loading...</div>
                      ) : groupStudents.length === 0 ? (
                        <div className="text-sm text-gray-400 italic">No students assigned yet</div>
                      ) : (
                        <div className="divide-y divide-gray-100 rounded-lg border border-gray-100 overflow-hidden">
                          {groupStudents.map((s: any) => (
                            <div key={s.id} className="flex items-center justify-between px-3 py-2 bg-white hover:bg-gray-50">
                              <div>
                                <span className="text-sm font-medium text-gray-800">{s.userName}</span>
                                <span className="text-xs text-gray-400 ml-2">{s.userEmail}</span>
                              </div>
                              <div className="flex items-center gap-1">
                                <Button size="sm" variant="ghost" onClick={() => setActivityDialog({ userId: s.userId, userName: s.userName ?? s.userEmail ?? "Student" })} className="text-xs text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] h-6 px-2">Activity</Button>
                                {cohortGroups.filter((g: any) => g.id !== group.id).length > 0 && (
                                  <Button size="sm" variant="ghost" onClick={() => setTransferDialog({ userId: s.userId, userName: s.userName ?? s.userEmail ?? "Student", fromGroupId: group.id })} className="text-xs text-[var(--org-primary)] hover:opacity-80 h-6 px-2">Transfer</Button>
                                )}
                                <Button size="sm" variant="ghost" title="View student profile" onClick={() => window.open(`/admin/users/${s.userId}`, '_blank')} className="h-6 w-6 p-0 text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]">
                                  <ExternalLink className="w-3 h-3" />
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => removeStudent.mutate({ cohortGroupId: group.id, userId: s.userId })} className="text-xs text-red-500 hover:text-red-700 h-6 px-2">Remove</Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Discussion thread button */}
                      <div className="mt-3 flex justify-end">
                        <Button size="sm" variant="outline" onClick={() => setDiscussionGroupId(discussionGroupId === group.id ? null : group.id)} className="text-xs text-[var(--org-primary)] border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]">
                          💬 {discussionGroupId === group.id ? "Hide Discussion" : "Group Discussion"}
                        </Button>
                      </div>

                      {/* Discussion thread panel */}
                      {discussionGroupId === group.id && (
                        <div className="mt-3 border border-[var(--org-primary)] rounded-xl bg-[color:color-mix(in_srgb,var(--org-primary)_5%,transparent)] p-4 space-y-3">
                          <div className="text-sm font-semibold text-[var(--org-primary)]">Group Discussion Thread</div>
                          {/* Messages */}
                          <div className="space-y-2 max-h-80 overflow-y-auto">
                            {cohortMessages.length === 0 ? (
                              <div className="text-sm text-gray-400 italic text-center py-4">No messages yet. Start the conversation!</div>
                            ) : cohortMessages.map((msg: any) => (
                              <div key={msg.id} className="flex gap-2">
                                {msg.userAvatar ? (
                                  <img src={msg.userAvatar} alt={msg.userDisplayName || msg.userName || '?'} className="w-7 h-7 rounded-full object-cover shrink-0" />
                                ) : (
                                  <div className="w-7 h-7 rounded-full bg-[var(--org-primary)] flex items-center justify-center text-white text-xs font-bold shrink-0">
                                    {(msg.userDisplayName ?? msg.userName ?? msg.userEmail ?? "?")[0].toUpperCase()}
                                  </div>
                                )}
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-xs font-semibold text-gray-800">{msg.userDisplayName ?? msg.userName ?? msg.userEmail}</span>
                                    {msg.isAdminPost && <span className="text-xs bg-[color:color-mix(in_srgb,var(--org-primary)_15%,transparent)] text-[var(--org-primary)] px-1.5 py-0.5 rounded font-medium">Admin</span>}
                                    <span className="text-xs text-gray-400">{new Date(msg.createdAt).toLocaleString()}</span>
                                    <button onClick={() => { if (confirm("Delete this message?")) deleteMessage.mutate({ id: msg.id }); }} className="ml-auto text-xs text-red-400 hover:text-red-600">Delete</button>
                                  </div>
                                  {msg.body && <p className="text-sm text-gray-700 mt-0.5 whitespace-pre-wrap">{msg.body}</p>}
                                  {msg.mediaUrls && msg.mediaUrls.length > 0 && (
                                    <div className="flex flex-wrap gap-2 mt-1">
                                      {msg.mediaUrls.map((m: any, i: number) => (
                                        m.mimeType?.startsWith("image/") ? (
                                          <img key={i} src={m.url} alt={m.fileName} className="max-h-40 rounded-lg border border-gray-200 object-cover" />
                                        ) : m.mimeType?.startsWith("video/") ? (
                                          <video key={i} src={m.url} controls className="max-h-40 rounded-lg border border-gray-200" />
                                        ) : (
                                          <a key={i} href={m.url} target="_blank" rel="noopener noreferrer" className="text-xs text-[var(--org-primary)] underline">{m.fileName}</a>
                                        )
                                      ))}
                                    </div>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                          {/* Compose */}
                          <div className="border-t border-[var(--org-primary)] pt-3 space-y-2">
                            <textarea
                              value={messageBody}
                              onChange={e => setMessageBody(e.target.value)}
                              rows={2}
                              placeholder="Write a message to this cohort group..."
                              className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]"
                            />
                            {messageMedia.length > 0 && (
                              <div className="flex flex-wrap gap-2">
                                {messageMedia.map((m, i) => (
                                  <div key={i} className="relative group">
                                    {m.mimeType.startsWith("image/") ? (
                                      <img src={m.url} alt={m.fileName} className="h-16 w-16 object-cover rounded border border-gray-200" />
                                    ) : (
                                      <div className="h-16 w-16 flex items-center justify-center bg-gray-100 rounded border border-gray-200 text-xs text-gray-500 text-center p-1">{m.fileName}</div>
                                    )}
                                    <button onClick={() => setMessageMedia(prev => prev.filter((_, j) => j !== i))} className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full w-4 h-4 text-xs flex items-center justify-center">×</button>
                                  </div>
                                ))}
                              </div>
                            )}
                            <div className="flex items-center gap-2">
                              <label className="cursor-pointer text-xs text-[var(--org-primary)] hover:opacity-90 border border-[var(--org-primary)] rounded px-2 py-1">
                                {uploadingMedia ? "Uploading..." : "📎 Attach"}
                                <input type="file" accept="image/*,video/*" className="hidden" disabled={uploadingMedia} onChange={e => { const f = e.target.files?.[0]; if (f) handleMediaUpload(f); e.target.value = ""; }} />
                              </label>
                              <Button size="sm" onClick={() => postMessage.mutate({ cohortGroupId: group.id, courseId, body: messageBody || undefined, mediaUrls: messageMedia.length > 0 ? messageMedia : undefined })} disabled={postMessage.isPending || (!messageBody.trim() && messageMedia.length === 0)} className=" hover: text-xs h-7 px-3 ml-auto">
                                {postMessage.isPending ? "Posting..." : "Post"}
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Unassigned students */}
                      {unassignedStudents.length > 0 && (
                        <div className="mt-3">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-sm font-medium text-gray-700">Unassigned students ({unassignedStudents.length})</span>
                            {bulkSelected.length > 0 && (
                              <Button size="sm" onClick={() => bulkAssign.mutate({ cohortGroupId: group.id, courseId, userIds: bulkSelected })} className="text-xs hover: h-7">
                                Assign {bulkSelected.length} selected
                              </Button>
                            )}
                          </div>
                          <div className="divide-y divide-gray-100 rounded-lg border border-gray-100 overflow-hidden max-h-48 overflow-y-auto">
                            {unassignedStudents.map((s: any) => (
                              <div key={s.userId} className="flex items-center gap-2 px-3 py-2 bg-white hover:bg-gray-50">
                                <input type="checkbox" checked={bulkSelected.includes(s.userId)} onChange={e => setBulkSelected(prev => e.target.checked ? [...prev, s.userId] : prev.filter(id => id !== s.userId))} className="w-3.5 h-3.5 accent-[var(--org-primary)]" />
                                <div className="flex-1 min-w-0">
                                  <span className="text-sm font-medium text-gray-800">{s.userName}</span>
                                  <span className="text-xs text-gray-400 ml-2">{s.userEmail}</span>
                                </div>
                                <Button size="sm" variant="ghost" onClick={() => assignStudent.mutate({ cohortGroupId: group.id, userId: s.userId, courseId })} className="text-xs text-[var(--org-primary)] hover:opacity-90 h-6 px-2">Assign</Button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
            </div>
          )}

          {/* Transfer student dialog */}
          {transferDialog && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm">
                <div className="flex items-center justify-between p-5 border-b">
                  <h2 className="text-lg font-semibold">Transfer Student</h2>
                  <button onClick={() => setTransferDialog(null)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
                </div>
                <div className="p-5 space-y-4">
                  <p className="text-sm text-gray-600">Transfer <strong>{transferDialog.userName}</strong> to a different cohort group:</p>
                  <div className="space-y-2">
                    {cohortGroups.filter((g: any) => g.id !== transferDialog.fromGroupId).map((g: any) => (
                      <button key={g.id} onClick={() => transferStudent.mutate({ fromGroupId: transferDialog.fromGroupId, toGroupId: g.id, userId: transferDialog.userId, courseId })} disabled={transferStudent.isPending} className="w-full text-left px-4 py-3 rounded-lg border border-gray-200 hover:border-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] transition-colors">
                        <div className="font-medium text-sm text-gray-800">{g.name}</div>
                        <div className="text-xs text-gray-400">{g.studentCount} student{g.studentCount !== 1 ? "s" : ""} · {g.status}</div>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex justify-end px-5 py-4 border-t">
                  <Button variant="outline" onClick={() => setTransferDialog(null)}>Cancel</Button>
                </div>
              </div>
            </div>
          )}

          {/* Student activity dialog */}
          {activityDialog && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col">
                <div className="flex items-center justify-between p-5 border-b">
                  <h2 className="text-lg font-semibold">Activity: {activityDialog.userName}</h2>
                  <button onClick={() => setActivityDialog(null)} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
                </div>
                <div className="p-5 overflow-y-auto space-y-5">
                  {/* Assignments */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-700 mb-2">Assignments</h3>
                    {!activityData ? (
                      <div className="text-sm text-gray-400">Loading...</div>
                    ) : activityData.assignments.length === 0 ? (
                      <div className="text-sm text-gray-400 italic">No assignments in this cohort group.</div>
                    ) : (
                      <div className="divide-y divide-gray-100 rounded-lg border border-gray-100 overflow-hidden">
                        {activityData.assignments.map((a: any) => (
                          <div key={a.id} className="flex items-center justify-between px-3 py-2">
                            <div>
                              <div className="text-sm font-medium text-gray-800">{a.title}</div>
                              {a.dueDate && <div className="text-xs text-gray-400">Due: {new Date(a.dueDate).toLocaleDateString()}</div>}
                            </div>
                            <div className="text-right">
                              {a.submission ? (
                                <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">Submitted {new Date(a.submission.submittedAt).toLocaleDateString()}</span>
                              ) : (
                                <span className="text-xs bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full font-medium">Not submitted</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  {/* Lesson progress */}
                  <div>
                    <h3 className="text-sm font-semibold text-gray-700 mb-2">Lesson Progress</h3>
                    {!activityData ? (
                      <div className="text-sm text-gray-400">Loading...</div>
                    ) : activityData.lessonProgress.length === 0 ? (
                      <div className="text-sm text-gray-400 italic">No lesson activity yet.</div>
                    ) : (
                      <div className="divide-y divide-gray-100 rounded-lg border border-gray-100 overflow-hidden">
                        {activityData.lessonProgress.map((p: any) => (
                          <div key={p.lessonId} className="flex items-center justify-between px-3 py-2">
                            <div>
                              <div className="text-sm font-medium text-gray-800">{p.lessonTitle}</div>
                              <div className="text-xs text-gray-400">{p.sectionTitle}</div>
                            </div>
                            <div className="text-right">
                              {p.completed ? (
                                <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">✓ Completed</span>
                              ) : (
                                <span className="text-xs text-gray-400">{p.watchedSeconds ? `${Math.round(p.watchedSeconds / 60)}m watched` : "Started"}</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex justify-end px-5 py-4 border-t">
                  <Button variant="outline" onClick={() => setActivityDialog(null)}>Close</Button>
                </div>
              </div>
            </div>
          )}

          {/* Group create/edit dialog */}
          {groupDialog.open && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-y-auto max-h-[90vh]">
                <div className="flex items-center justify-between p-5 border-b">
                  <h2 className="text-lg font-semibold">{groupDialog.group ? "Edit Cohort Group" : "Create Cohort Group"}</h2>
                  <button onClick={() => setGroupDialog({ open: false })} className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
                </div>
                <div className="p-5 space-y-4">
                  <div>
                    <Label className="text-sm font-medium text-gray-700 mb-1 block">Group Name *</Label>
                    <input value={groupForm.name} onChange={e => { setGroupForm(p => ({ ...p, name: e.target.value, slug: p.slug || e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") })); }} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]" placeholder="e.g. June 2026 Cohort" />
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-gray-700 mb-1 block">Slug (URL identifier) *</Label>
                    <input value={groupForm.slug} onChange={e => setGroupForm(p => ({ ...p, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") }))} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]" placeholder="june-2026" />
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-gray-700 mb-1 block">Description</Label>
                    <textarea value={groupForm.description} onChange={e => setGroupForm(p => ({ ...p, description: e.target.value }))} rows={2} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]" placeholder="Brief description of this cohort group..." />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-sm font-medium text-gray-700 mb-1 block">Start Date</Label>
                      <input type="date" value={groupForm.startDate} onChange={e => setGroupForm(p => ({ ...p, startDate: e.target.value }))} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]" />
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-700 mb-1 block">End Date</Label>
                      <input type="date" value={groupForm.endDate} onChange={e => setGroupForm(p => ({ ...p, endDate: e.target.value }))} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-sm font-medium text-gray-700 mb-1 block">Enrollment Closes</Label>
                      <input type="date" value={groupForm.enrollmentCloseDate} onChange={e => setGroupForm(p => ({ ...p, enrollmentCloseDate: e.target.value }))} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]" />
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-700 mb-1 block">Max Students</Label>
                      <input type="number" value={groupForm.maxStudents} onChange={e => setGroupForm(p => ({ ...p, maxStudents: e.target.value }))} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]" placeholder="Unlimited" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="text-sm font-medium text-gray-700 mb-1 block">Status</Label>
                      <select value={groupForm.status} onChange={e => setGroupForm(p => ({ ...p, status: e.target.value as any }))} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]">
                        <option value="draft">Draft</option>
                        <option value="open">Open (accepting enrollments)</option>
                        <option value="active">Active (in progress)</option>
                        <option value="completed">Completed</option>
                        <option value="archived">Archived</option>
                      </select>
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-gray-700 mb-1 block">Sort Order</Label>
                      <input type="number" value={groupForm.sortOrder} onChange={e => setGroupForm(p => ({ ...p, sortOrder: parseInt(e.target.value) || 0 }))} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]" />
                    </div>
                  </div>
                  <div>
                    <Label className="text-sm font-medium text-gray-700 mb-1 block">Access Duration (days from group start)</Label>
                    <input type="number" min="1" value={groupForm.accessDurationDays} onChange={e => setGroupForm(p => ({ ...p, accessDurationDays: e.target.value }))} className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--org-primary)]" placeholder="Leave blank for indefinite access" />
                    <p className="text-xs text-gray-400 mt-1">Students lose access this many days after the group start date. Leave blank for indefinite access.</p>
                  </div>
                  <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                    <input type="checkbox" id="group-featured" checked={groupForm.isFeaturedOnLanding} onChange={e => setGroupForm(p => ({ ...p, isFeaturedOnLanding: e.target.checked }))} className="w-4 h-4 accent-[var(--org-primary)]" />
                    <label htmlFor="group-featured" className="text-sm text-amber-800 cursor-pointer">
                      <span className="font-medium">Feature on course landing page</span> — links the landing page CTA to this group's details
                    </label>
                  </div>
                </div>
                <div className="flex justify-end gap-2 px-5 py-4 border-t bg-gray-50 rounded-b-2xl">
                  <Button variant="outline" onClick={() => setGroupDialog({ open: false })}>Cancel</Button>
                  <Button onClick={handleSaveGroup} disabled={createCohortGroup.isPending || updateCohortGroup.isPending} className=" hover:">
                    {createCohortGroup.isPending || updateCohortGroup.isPending ? "Saving..." : groupDialog.group ? "Save Changes" : "Create Group"}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Settings */}
      {activeTab === "settings" && (
        <div className="space-y-6 max-w-xl">
          <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
            <h3 className="text-base font-semibold text-gray-900">Cohort Group Mode</h3>
            <p className="text-sm text-gray-500">Choose how live sessions, assignments, and recordings are organised for this cohort course.</p>
            <div className="space-y-3">
              {/* Single cohort option */}
              <label className={cn("flex items-start gap-3 p-4 rounded-lg border-2 cursor-pointer transition-colors",
                !courseData?.multiCohortMode ? "border-[var(--org-primary)] bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]" : "border-gray-200 hover:border-gray-300")}>
                <input type="radio" name="cohortMode" checked={!courseData?.multiCohortMode}
                  onChange={() => updateCourse.mutate({ id: courseId, multiCohortMode: false })}
                  className="mt-0.5 accent-[var(--org-primary)]" />
                <div>
                  <div className="text-sm font-semibold text-gray-800">Single Cohort</div>
                  <div className="text-xs text-gray-500 mt-0.5">All enrolled students share the same live sessions, assignments, and recordings. No group separation.</div>
                </div>
              </label>
              {/* Multi-cohort option */}
              <label className={cn("flex items-start gap-3 p-4 rounded-lg border-2 cursor-pointer transition-colors",
                courseData?.multiCohortMode ? "border-[var(--org-primary)] bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]" : "border-gray-200 hover:border-gray-300")}>
                <input type="radio" name="cohortMode" checked={!!courseData?.multiCohortMode}
                  onChange={() => updateCourse.mutate({ id: courseId, multiCohortMode: true })}
                  className="mt-0.5 accent-[var(--org-primary)]" />
                <div>
                  <div className="text-sm font-semibold text-gray-800">Multiple Cohort Groups</div>
                  <div className="text-xs text-gray-500 mt-0.5">Organise students into named groups (e.g. June 2026, January 2027). Each group has its own sessions, assignments, and recordings. Students only see their group's content.</div>
                </div>
              </label>
            </div>
            {courseData?.multiCohortMode && (
              <div className="bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] border border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] rounded-lg p-3 text-xs text-[var(--org-primary)]">
                <strong>Multi-cohort mode is active.</strong> Go to the <button className="underline font-medium" onClick={() => setActiveTab("groups")}>Cohort Groups</button> tab to manage your groups and assign students.
              </div>
            )}
          </div>

          {/* Cohort Staff Management */}
          {courseData?.multiCohortMode && (
            <div className="bg-white border border-gray-200 rounded-xl p-5 space-y-4">
              <h3 className="text-base font-semibold text-gray-900">Cohort Staff &amp; Moderators</h3>
              <p className="text-sm text-gray-500">Add admins or moderators to a specific cohort group. Staff can manage discussions and optionally add sessions, assignments, and recordings.</p>
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-gray-700">Select Group:</label>
                <select className="border border-gray-200 rounded-lg px-3 py-1.5 text-sm" value={staffGroupId ?? ""} onChange={e => setStaffGroupId(e.target.value ? Number(e.target.value) : null)}>
                  <option value="">-- choose group --</option>
                  {cohortGroups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </div>
              {staffGroupId && (
                <div className="space-y-2">
                  {cohortStaff.length === 0 && <p className="text-sm text-gray-400">No staff assigned to this group yet.</p>}
                  {cohortStaff.map(s => (
                    <div key={s.id} className="flex items-center justify-between bg-gray-50 rounded-lg px-3 py-2">
                      <div>
                        <span className="text-sm font-medium text-gray-800">{s.userName}</span>
                        <span className="text-xs text-gray-500 ml-2">{s.userEmail}</span>
                        <span className={`ml-2 text-xs px-2 py-0.5 rounded-full font-medium ${s.role === 'admin' ? 'bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] text-[var(--org-primary)]' : 'bg-blue-100 text-blue-700'}`}>{s.role}</span>
                        <span className="text-xs text-gray-400 ml-2">
                          {[s.canManageDiscussions && 'discussions', s.canAddSessions && 'sessions', s.canAddAssignments && 'assignments', s.canAddRecordings && 'recordings'].filter(Boolean).join(', ')}
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <button className="text-xs text-[var(--org-primary)] hover:underline" onClick={() => { setStaffForm({ userEmail: s.userEmail ?? '', role: s.role, canManageDiscussions: !!s.canManageDiscussions, canAddSessions: !!s.canAddSessions, canAddAssignments: !!s.canAddAssignments, canAddRecordings: !!s.canAddRecordings }); setStaffDialog({ open: true, staff: s }); }}>Edit</button>
                        <button className="text-xs text-red-500 hover:underline" onClick={() => removeStaff.mutate({ id: s.id })}>Remove</button>
                      </div>
                    </div>
                  ))}
                  <button className="mt-2 flex items-center gap-1 text-sm text-[var(--org-primary)] hover:underline" onClick={() => { setStaffForm({ userEmail: '', role: 'moderator', canManageDiscussions: true, canAddSessions: false, canAddAssignments: false, canAddRecordings: false }); setStaffDialog({ open: true }); }}>
                    <span className="text-lg leading-none">+</span> Add Staff Member
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Discussions Tab */}
      {activeTab === "discussions" && (
        <div className="space-y-4">
          {/* Notification toggle + Filter by group */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-sm font-medium text-gray-700">Filter by group:</span>
              <button onClick={() => setDiscFilterGroupId(null)} className={`text-xs px-3 py-1 rounded-full border transition-colors ${!discFilterGroupId ? 'bg-[var(--org-primary)] text-white border-[var(--org-primary)]' : 'border-gray-200 text-gray-600 hover:border-[var(--org-primary)]'}`}>All Groups</button>
              {cohortGroups.map(g => (
                <button key={g.id} onClick={() => setDiscFilterGroupId(g.id)} className={`text-xs px-3 py-1 rounded-full border transition-colors ${discFilterGroupId === g.id ? 'bg-[var(--org-primary)] text-white border-[var(--org-primary)]' : 'border-gray-200 text-gray-600 hover:border-[var(--org-primary)]'}`}>{g.name}</button>
              ))}
            </div>
            <button
              onClick={() => setAdminNotifPref.mutate({ cohortDiscussions: !(adminNotifPref?.cohortDiscussions ?? true) })}
              disabled={setAdminNotifPref.isPending}
              className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border transition-colors ${
                adminNotifPref?.cohortDiscussions !== false
                  ? "bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] border-[var(--org-primary)] text-[var(--org-primary)] hover:opacity-90"
                  : "bg-gray-100 border-gray-300 text-gray-500 hover:bg-gray-200"
              }`}
            >
              <svg className="w-3.5 h-3.5" fill={adminNotifPref?.cohortDiscussions !== false ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>
              {adminNotifPref?.cohortDiscussions !== false ? "Notifications On" : "Notifications Off"}
            </button>
          </div>

          {/* Post new message */}
          <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
            <h4 className="text-sm font-semibold text-gray-800">Post as Admin</h4>
            <div className="flex items-center gap-2">
              <label className="text-xs text-gray-600">Target group:</label>
              <select className="border border-gray-200 rounded-lg px-2 py-1 text-xs" value={discTargetGroupId ?? ""} onChange={e => setDiscTargetGroupId(e.target.value ? Number(e.target.value) : null)}>
                <option value="">-- select group --</option>
                {cohortGroups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </div>
            <textarea value={discBody} onChange={e => setDiscBody(e.target.value)} placeholder="Write a message to the cohort..." className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm resize-none" rows={3} />
            {discMedia.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {discMedia.map((m, i) => (
                  <div key={i} className="relative">
                    {m.mimeType.startsWith('image/') ? <img src={m.url} alt={m.fileName} className="w-20 h-20 object-cover rounded-lg" /> : <div className="w-20 h-20 bg-gray-100 rounded-lg flex items-center justify-center text-xs text-gray-500 text-center p-1">{m.fileName}</div>}
                    <button onClick={() => setDiscMedia(prev => prev.filter((_, j) => j !== i))} className="absolute -top-1 -right-1 bg-red-500 text-white rounded-full w-4 h-4 text-xs flex items-center justify-center">×</button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <label className="cursor-pointer text-xs text-[var(--org-primary)] hover:underline">
                {discUploadingMedia ? 'Uploading...' : '+ Add Image/Video'}
                <input type="file" accept="image/*,video/*" className="hidden" disabled={discUploadingMedia} onChange={e => { if (e.target.files?.[0]) handleDiscMediaUpload(e.target.files[0]); e.target.value = ''; }} />
              </label>
              <button disabled={(!discBody.trim() && discMedia.length === 0) || !discTargetGroupId || postAdminMessage.isPending} onClick={() => { if (!discTargetGroupId) return; postAdminMessage.mutate({ cohortGroupId: discTargetGroupId, courseId, body: discBody.trim() || undefined, mediaUrls: discMedia.length > 0 ? discMedia : undefined }); }} className="ml-auto px-4 py-1.5 bg-[var(--org-primary)] text-white rounded-lg text-sm font-medium disabled:opacity-50">
                {postAdminMessage.isPending ? 'Posting...' : 'Post'}
              </button>
            </div>
          </div>

          {/* Messages list */}
          <div className="space-y-3">
            {allDiscussions.length === 0 && <p className="text-sm text-gray-400 text-center py-8">No discussions yet.</p>}
            {allDiscussions.map(msg => (
              <div key={msg.id} className={`bg-white border rounded-xl p-4 space-y-2 ${msg.isPinned ? 'border-[var(--org-primary)] bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)]' : 'border-gray-200'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    {(msg as any).userAvatar ? (
                      <img src={(msg as any).userAvatar} alt={(msg as any).userDisplayName || msg.userName || '?'} className="w-7 h-7 rounded-full object-cover flex-shrink-0" />
                    ) : (
                      <div className="w-7 h-7 rounded-full bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] flex items-center justify-center flex-shrink-0">
                        <span className="text-xs font-bold text-[var(--org-primary)]">{((msg as any).userDisplayName || msg.userName || '?')[0].toUpperCase()}</span>
                      </div>
                    )}
                    <span className="text-sm font-semibold text-gray-800">{(msg as any).userDisplayName || msg.userName}</span>
                    {msg.isAdminPost && <span className="text-xs bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] text-[var(--org-primary)] px-2 py-0.5 rounded-full font-medium">Admin</span>}
                    {msg.isPinned && <span className="text-xs bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full font-medium">📌 Pinned</span>}
                    <span className="text-xs text-gray-400">{new Date(msg.createdAt).toLocaleString()}</span>
                    {cohortGroups.find(g => g.id === msg.cohortGroupId) && <span className="text-xs text-gray-400">· {cohortGroups.find(g => g.id === msg.cohortGroupId)?.name}</span>}
                  </div>
                  <div className="flex gap-2 flex-shrink-0">
                    <button onClick={() => pinMessage.mutate({ id: msg.id, isPinned: !msg.isPinned })} className="text-xs text-gray-500 hover:text-[var(--org-primary)]">{msg.isPinned ? 'Unpin' : 'Pin'}</button>
                    <button onClick={() => { if (confirm('Delete this message?')) moderateDelete.mutate({ id: msg.id }); }} className="text-xs text-red-500 hover:underline">Delete</button>
                  </div>
                </div>
                {msg.body && <p className="text-sm text-gray-700 whitespace-pre-wrap">{msg.body}</p>}
                {(msg.mediaUrls as any[])?.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {(msg.mediaUrls as any[]).map((m: any, i: number) => (
                      m.mimeType?.startsWith('image/') ? <img key={i} src={m.url} alt={m.fileName} className="w-24 h-24 object-cover rounded-lg" /> : <a key={i} href={m.url} target="_blank" rel="noopener noreferrer" className="text-xs text-[var(--org-primary)] hover:underline">{m.fileName}</a>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cohort Staff Dialog */}
      {staffDialog?.open && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={e => { if (e.target === e.currentTarget) setStaffDialog(null); }}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4">
            <h3 className="text-lg font-bold text-gray-900">{staffDialog.staff ? 'Edit Staff Member' : 'Add Staff Member'}</h3>
            {!staffDialog.staff && (
              <div className="space-y-1">
                <label className="text-sm font-medium text-gray-700">Search User by Name or Email</label>
                <input type="text" value={staffEmailSearch} onChange={e => { setStaffEmailSearch(e.target.value); setStaffForm(p => ({ ...p, userEmail: e.target.value })); }} placeholder="Type at least 3 characters..." className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                {staffSearchResults.length > 0 && (
                  <div className="border border-gray-200 rounded-lg overflow-hidden mt-1">
                    {staffSearchResults.map((u: any) => (
                      <button key={u.id} type="button" onClick={() => { setStaffForm(p => ({ ...p, userEmail: u.email ?? '' })); setStaffEmailSearch(u.name ?? u.email ?? ''); }} className="w-full text-left px-3 py-2 text-sm hover:bg-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] border-b border-gray-100 last:border-0">
                        <span className="font-medium">{u.name}</span> <span className="text-gray-400 text-xs">{u.email}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="space-y-1">
              <label className="text-sm font-medium text-gray-700">Role</label>
              <select className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" value={staffForm.role} onChange={e => setStaffForm(p => ({ ...p, role: e.target.value as 'admin' | 'moderator' }))}>
                <option value="moderator">Moderator</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium text-gray-700">Permissions</label>
              {([['canManageDiscussions', 'Manage Discussions'], ['canAddSessions', 'Add Live Sessions'], ['canAddAssignments', 'Add Assignments'], ['canAddRecordings', 'Add Recordings']] as [keyof typeof staffForm, string][]).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={!!staffForm[key]} onChange={e => setStaffForm(p => ({ ...p, [key]: e.target.checked }))} className="accent-[var(--org-primary)]" />
                  <span className="text-sm text-gray-700">{label}</span>
                </label>
              ))}
            </div>
            <div className="flex gap-3 pt-2">
              <button onClick={() => setStaffDialog(null)} className="flex-1 px-4 py-2 border border-gray-200 rounded-lg text-sm">Cancel</button>
              <button disabled={upsertStaff.isPending} onClick={async () => {
                if (staffDialog.staff) {
                  upsertStaff.mutate({ cohortGroupId: staffGroupId!, courseId, userId: staffDialog.staff.userId, ...staffForm });
                } else {
                  const email = (staffForm.userEmail ?? '').trim().toLowerCase();
                  const matches = email ? await staffUtils.lmsAdmin.searchUsers.fetch({ query: email }).catch(() => []) : [];
                  const user = (matches as any[]).find((u: any) => (u.email ?? '').toLowerCase() === email);
                  if (!user) { toast.error('User not found with that email'); return; }
                  upsertStaff.mutate({ cohortGroupId: staffGroupId!, courseId, userId: user.id, ...staffForm });
                }
              }} className="flex-1 px-4 py-2 bg-[var(--org-primary)] text-white rounded-lg text-sm font-medium disabled:opacity-50">
                {upsertStaff.isPending ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── LMS Publish Domain Settings ─────────────────────────────────────────────
function LMSPublishDomainSettings() {
  const { data: settings, isLoading, refetch } = trpc.lmsGroup.getPlatformSettings.useQuery();
  const { data: domainsData } = trpc.lmsAdmin.getCustomDomains.useQuery();

  const domains: string[] = domainsData?.domains ?? [];

  const [courseDomain,   setCourseDomain]   = useState<string>("");
  const [funnelDomain,   setFunnelDomain]   = useState<string>("");
  const [downloadDomain, setDownloadDomain] = useState<string>("");
  const [productDomain,  setProductDomain]  = useState<string>("");
  const [formDomain,     setFormDomain]     = useState<string>("");
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (settings) {
      setCourseDomain(  (settings as any).coursePublishDomain   ?? "");
      setFunnelDomain(  settings.funnelPublishDomain            ?? "");
      setDownloadDomain(settings.downloadPublishDomain          ?? "");
      setProductDomain( settings.productPublishDomain           ?? "");
      setFormDomain(    (settings as any).formPublishDomain     ?? "");
      setDirty(false);
    }
  }, [settings]);

  const updateSettings = trpc.lmsGroup.updatePlatformSettings.useMutation({
    onSuccess: () => { toast.success("Publish domain defaults saved."); setDirty(false); refetch(); },
    onError:   (e: { message: string }) => toast.error(e.message),
  });

  const handleSave = () => {
    updateSettings.mutate({
      coursePublishDomain:   courseDomain   || null,
      funnelPublishDomain:   funnelDomain   || null,
      downloadPublishDomain: downloadDomain || null,
      productPublishDomain:  productDomain  || null,
      formPublishDomain:     formDomain     || null,
    });
  };

  const DomainSelect = ({
    value, onChange, label, description,
  }: { value: string; onChange: (v: string) => void; label: string; description: string }) => (
    <div className="space-y-1.5">
      <Label className="text-sm font-medium text-gray-700">{label}</Label>
      <Select
        value={value || "__app__"}
        onValueChange={(v) => { onChange(v === "__app__" ? "" : v); setDirty(true); }}
      >
        <SelectTrigger className="text-sm">
          <SelectValue placeholder="Use app subdomain (default)" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__app__">Use app subdomain (default)</SelectItem>
          {domains.map(d => <SelectItem key={d} value={d}>{d}</SelectItem>)}
        </SelectContent>
      </Select>
      <p className="text-xs text-gray-400">{description}</p>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
          <Globe className="w-5 h-5 text-[var(--org-primary)]" />
          Publish Domain Defaults
        </h2>
        <p className="text-sm text-gray-500 mt-1">
          Set the default custom domain for each content type. Individual courses, downloads, products,
          funnels, and forms can override this default in their own settings.
          Domains are managed in Platform Admin → Domain Management.
        </p>
      </div>

      <Card className="border-0 shadow-sm">
        <CardContent className="pt-5 space-y-5">
          {isLoading ? (
            <div className="h-32 bg-gray-50 rounded-lg animate-pulse" />
          ) : (
            <>
              <DomainSelect
                value={courseDomain}
                onChange={setCourseDomain}
                label="Courses Default Domain"
                description="Course landing pages use your org domain by default (e.g. yourslug.course360.app/courses/course-slug) or a verified custom domain."
              />
              <DomainSelect
                value={funnelDomain}
                onChange={setFunnelDomain}
                label="Funnels Default Domain"
                description="Funnels use your org domain by default (e.g. yourslug.course360.app/funnel-slug/page-slug) or a verified funnel domain."
              />
              <DomainSelect
                value={downloadDomain}
                onChange={setDownloadDomain}
                label="Downloads Default Domain"
                description="Download landing pages use your org domain by default (e.g. yourslug.course360.app/downloads/download-slug) or a verified download domain."
              />
              <DomainSelect
                value={productDomain}
                onChange={setProductDomain}
                label="Products Default Domain"
                description="Product pages use your org domain by default (e.g. yourslug.course360.app/products/product-slug) or a verified product domain."
              />
              <DomainSelect
                value={formDomain}
                onChange={setFormDomain}
                label="Forms Default Domain"
                description="Public forms use your org domain by default (e.g. yourslug.course360.app/forms/form-slug) or a verified form domain."
              />
              <div className="flex justify-end pt-2 border-t border-gray-100">
                <Button
                  onClick={handleSave}
                  disabled={!dirty || updateSettings.isPending}
                  className="bg-[var(--org-primary)] text-white hover:opacity-90"
                  size="sm"
                >
                  {updateSettings.isPending ? "Saving…" : "Save Defaults"}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Note about per-item overrides */}
      <Card className="border-0 shadow-sm bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]">
        <CardContent className="pt-4 pb-4">
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-lg bg-[color:color-mix(in_srgb,var(--org-primary)_18%,transparent)] flex items-center justify-center flex-shrink-0">
              <Globe className="w-4 h-4 text-[var(--org-primary)]" />
            </div>
            <div>
              <p className="text-sm font-medium text-[var(--org-primary)]">Per-item domain overrides</p>
              <p className="text-xs text-[var(--org-primary)] mt-0.5">
                Each individual course, download, product, funnel, and form has a <strong>Publish Domain</strong> field
                in its settings that overrides the default above. Leave it blank to use the default.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// Named export so CourseEditorPage can import and render it directly
export { CourseEditor };
