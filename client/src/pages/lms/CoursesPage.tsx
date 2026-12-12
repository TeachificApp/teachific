import { useState, useCallback } from "react";
import { useSchoolCme } from "@/hooks/useSchoolCme";
import { useLocation, useSearch } from "wouter";
import { trpc } from "@/lib/trpc";
import { useOrgScope } from "@/hooks/useOrgScope";
import { usePlanLimits } from "@/hooks/usePlanLimits";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  rectSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import UpgradePromptDialog from "@/components/UpgradePromptDialog";
import { CreateCourseDialog } from "@/pages/lms/CourseBuilderPage";
import { CourseInternalTagsDialog } from "@/components/lms/CourseInternalTagsDialog";
import { useOrgPlan } from "@/hooks/useOrgPlan";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BarChart2, ChevronRight, Plus as PlusIcon, Trash2 as TrashIcon, Edit2 } from "lucide-react";
import {
  BookOpen,
  Plus,
  Search,
  MoreVertical,
  Edit,
  Trash2,
  Eye,
  Users,
  TrendingUp,
  GraduationCap,
  Sparkles,
  Loader2,
  Copy,
  Archive,
  Settings,
  GripVertical,
  CheckCircle2,
  Tag,
  Circle,
} from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────
interface AiLesson {
  title: string;
  type: string;
  description: string;
}
interface AiModule {
  title: string;
  lessons: AiLesson[];
}
interface AiOutline {
  title: string;
  description: string;
  modules: AiModule[];
}
interface LandingPageData {
  heroHeadline: string;
  heroSubtitle: string;
  shortDescription: string;
  whatYouLearn: string[];
  requirements: string[];
  targetAudience: string;
  suggestedPriceFree: boolean;
  suggestedPrice: number;
}

// ─── Sortable course card wrapper ─────────────────────────────────────────────
function SortableCourseCard({ course, children }: { course: { id: number }; children: (dragHandleProps: React.HTMLAttributes<HTMLElement>) => React.ReactNode }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: course.id });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 10 : undefined,
  };
  return (
    <div ref={setNodeRef} style={style}>
      {children({ ...attributes, ...listeners })}
    </div>
  );
}

// ─── Step indicator ───────────────────────────────────────────────────────────
function StepIndicator({ step, total }: { step: number; total: number }) {
  return (
    <div className="flex items-center gap-1 mb-4">
      {Array.from({ length: total }).map((_, i) => (
        <div key={i} className="flex items-center gap-1">
          <div className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-semibold transition-colors ${i + 1 <= step ? "bg-[var(--org-primary)] text-white" : "bg-muted text-muted-foreground"}`}>
            {i + 1 < step ? <CheckCircle2 className="h-3.5 w-3.5" /> : i + 1}
          </div>
          {i < total - 1 && <div className={`h-0.5 w-6 transition-colors ${i + 1 < step ? "bg-[var(--org-primary)]" : "bg-muted"}`} />}
        </div>
      ))}
      <span className="ml-2 text-xs text-muted-foreground">Step {step} of {total}</span>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function CoursesPage({ typeFilter: typeFilterProp }: { typeFilter?: "course" | "cohort" } = {}) {
  const [, setLocation] = useLocation();
  const { orgId, ready } = useOrgScope();
  const schoolCmeEnabled = useSchoolCme();
  const utils = trpc.useUtils();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "draft" | "public" | "archived">("all");
  // Internal tag filter: "all", "__untagged__", or a lower-cased tag
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [tagCourse, setTagCourse] = useState<{ id: number; title: string } | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const urlSearch = useSearch();
  // Determine type filter from prop or URL param
  const typeFilter: "course" | "cohort" | undefined = typeFilterProp ?? (urlSearch.includes('type=cohort') ? 'cohort' : undefined);
  // Auto-open create dialog when ?create=1 is in the URL
  const [autoOpened, setAutoOpened] = useState(false);
  if (!autoOpened && urlSearch.includes('create=1') && !createOpen) {
    setAutoOpened(true);
    setCreateOpen(true);
  }
  const [newTitle, setNewTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const [localOrder, setLocalOrder] = useState<number[] | null>(null);
  const { can } = useOrgPlan(orgId ?? undefined);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }));

  // ── AI Wizard state ──────────────────────────────────────────────────────
  const [aiOpen, setAiOpen] = useState(false);
  const [aiStep, setAiStep] = useState(1); // 1=topic, 2=outline, 3=landing, 4=confirm
  const [aiTopic, setAiTopic] = useState("");
  const [aiAudience, setAiAudience] = useState("");
  const [aiDifficulty, setAiDifficulty] = useState("Beginner");
  const [aiModules, setAiModules] = useState(3);
  const [aiLessons, setAiLessons] = useState(4);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiOutline, setAiOutline] = useState<AiOutline | null>(null);
  const [aiLandingData, setAiLandingData] = useState<LandingPageData | null>(null);
  const [editingModule, setEditingModule] = useState<number | null>(null);
  const [editingLesson, setEditingLesson] = useState<{ moduleIdx: number; lessonIdx: number } | null>(null);

  const resetAiWizard = () => {
    setAiStep(1);
    setAiTopic("");
    setAiAudience("");
    setAiDifficulty("Beginner");
    setAiModules(3);
    setAiLessons(4);
    setAiOutline(null);
    setAiLandingData(null);
    setAiGenerating(false);
    setEditingModule(null);
    setEditingLesson(null);
  };

  // ── Mutations ────────────────────────────────────────────────────────────
  const reorderMutation = trpc.lmsAdmin.reorderCourses.useMutation({
    onSuccess: () => utils.lmsAdmin.listCourses.invalidate(),
    onError: () => {
      setLocalOrder(null);
      utils.lmsAdmin.listCourses.invalidate();
    },
  });
  const { data: coursesData, isLoading } = trpc.lmsAdmin.listCourses.useQuery(
    { type: "all", status: "all", pageSize: 500 },
    { enabled: ready }
  );
  const courses = coursesData?.courses ?? [];
  const { data: internalTagsData } = trpc.lmsAdmin.listCourseInternalTags.useQuery(undefined, { enabled: ready });
  const tagsByCourse: Record<number, string[]> = internalTagsData?.byCourse ?? {};
  const allInternalTags = internalTagsData?.allTags ?? [];
  const { canCreateCourse, plan, limits } = usePlanLimits();
  const atCourseLimit = !canCreateCourse(courses?.length ?? 0);

  const createMutation = trpc.lmsAdmin.createCourse.useMutation({
    onSuccess: (course) => {
      utils.lmsAdmin.listCourses.invalidate();
      setCreateOpen(false);
      setNewTitle("");
      toast.success(typeFilter === 'cohort' ? "Cohort created" : "Course created");
      if (course?.id) setLocation(`/lms/courses/${course.id}/curriculum`);
    },
    onError: (e) => toast.error(e.message),
  });




  const copyMutation = trpc.lms.copy.course.useMutation({
    onSuccess: (course) => {
      utils.lmsAdmin.listCourses.invalidate();
      toast.success("Course copied");
      if (course?.id) setLocation(`/lms/courses/${course.id}/curriculum`);
    },
    onError: (e) => toast.error(e.message),
  });

  const updateMutation = trpc.lmsAdmin.updateCourse.useMutation({
    onSuccess: () => {
      utils.lmsAdmin.listCourses.invalidate();
      toast.success("Course updated");
    },
    onError: (e) => toast.error(e.message),
  });
  const deleteMutation = trpc.lmsAdmin.deleteCourse.useMutation({
    onSuccess: () => {
      utils.lmsAdmin.listCourses.invalidate();
      toast.success("Course deleted");
    },
    onError: (e) => toast.error(e.message),
  });;

  const handleCreate = async () => {
    if (!newTitle.trim()) return;
    setCreating(true);
    try {
      await createMutation.mutateAsync({
        title: newTitle.trim(),
        type: typeFilter === 'cohort' ? 'cohort' : 'course',
      });
    } finally {
      setCreating(false);
    }
  };

  // Derive ordered list: use localOrder for optimistic reordering
  const orderedCourses = localOrder && courses.length
    ? localOrder.map(id => courses.find(c => c.id === id)).filter(Boolean) as typeof courses
    : courses;

  const filtered = orderedCourses.filter((c) => {
    const matchesSearch = c.title.toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "all" || c.status === statusFilter;
    // Filter by course type: cohort view shows only cohorts, default course view hides cohorts
    const cType = (c as any).type ?? 'course';
    const matchesType = typeFilter === 'cohort' ? cType === 'cohort' : (cType === 'course' || cType === 'quiz' || cType === 'download');
    const courseTags = tagsByCourse[c.id] ?? [];
    const matchesTag = tagFilter === "all"
      || (tagFilter === "__untagged__" ? courseTags.length === 0 : courseTags.some(t => t.toLowerCase() === tagFilter));
    return matchesSearch && matchesStatus && matchesType && matchesTag;
  });

  const handleDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id || !orgId) return;
    const currentOrder = localOrder ?? orderedCourses.map(c => c.id);
    const oldIndex = currentOrder.indexOf(active.id as number);
    const newIndex = currentOrder.indexOf(over.id as number);
    if (oldIndex === -1 || newIndex === -1) return;
    const newOrder = arrayMove(currentOrder, oldIndex, newIndex);
    setLocalOrder(newOrder);
    reorderMutation.mutate({ courses: newOrder.map((id, idx) => ({ id, libraryOrder: idx })) });
  }, [localOrder, orderedCourses, orgId, reorderMutation]);

  const statusColor: Record<string, string> = {
    draft: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-400",
    published: "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
    archived: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
  };
  const CME_STATUS_COLORS: Record<string, string> = {
    draft: "bg-gray-100 text-gray-500 border border-gray-200",
    pending_approval: "bg-amber-100 text-amber-700 border border-amber-200",
    approved: "bg-green-100 text-green-700 border border-green-200",
    expiring_soon: "bg-yellow-100 text-yellow-700 border border-yellow-200",
    expired: "bg-red-100 text-red-600 border border-red-200",
  };
  const CME_STATUS_LABELS: Record<string, string> = {
    draft: "CME: Draft",
    pending_approval: "CME: Pending",
    approved: "CME: Approved",
    expiring_soon: "CME: Expiring",
    expired: "CME: Expired",
  };

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{typeFilter === 'cohort' ? 'Cohorts' : 'Courses'}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {typeFilter === 'cohort' ? 'Create and manage live cohort programs' : 'Create and manage your online courses'}
          </p>
        </div>
        <div className="flex items-center gap-2">

          <Button variant="outline" className="gap-2" onClick={() => setLocation(`/analytics/engagement?orgId=${orgId}`)}>
            <BarChart2 className="h-4 w-4" />
            <span className="hidden sm:inline">Reports</span>
          </Button>
          <Button
            variant="outline"
            className="gap-2"
            onClick={() => {
              if (!can("aiGeneration")) { setUpgradeOpen(true); return; }
              resetAiWizard();
              setAiOpen(true);
            }}
          >
            <Sparkles className="h-4 w-4 text-[var(--org-primary)]" />
            AI Generate
          </Button>
          <Button
            onClick={() => {
              if (atCourseLimit) {
                toast.error(`You've reached the ${limits?.maxCourses}-course limit on the ${plan} plan. Upgrade to add more courses.`);
                return;
              }
              setCreateOpen(true);
            }}
            className="gap-2"
            variant={atCourseLimit ? "outline" : "default"}
          >
            <Plus className="h-4 w-4" />
            New Course
            {atCourseLimit && <span className="ml-1 text-xs opacity-70">(Limit reached)</span>}
          </Button>
        </div>
      </div>

      {/* Stats row */}
      {courses.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card>
            <CardContent className="flex items-center gap-3 p-4">
              <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <BookOpen className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold">{filtered.length}</p>
                <p className="text-xs text-muted-foreground">{typeFilter === 'cohort' ? 'Total Cohorts' : 'Total Courses'}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-3 p-4">
              <div className="h-10 w-10 rounded-lg bg-green-500/10 flex items-center justify-center">
                <TrendingUp className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">
                  {filtered.filter((c) => c.status === "public").length}
                </p>
                <p className="text-xs text-muted-foreground">Published</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex items-center gap-3 p-4">
              <div className="h-10 w-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
                <GraduationCap className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">0</p>
                <p className="text-xs text-muted-foreground">Total Enrollments</p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search courses..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
          <SelectTrigger className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="draft">Draft</SelectItem>
            <SelectItem value="public">Published</SelectItem>
            <SelectItem value="archived">Archived</SelectItem>
          </SelectContent>
        </Select>
        {(allInternalTags.length > 0 || tagFilter !== "all") && (
          <Select value={tagFilter} onValueChange={setTagFilter}>
            <SelectTrigger className="w-44" aria-label="Filter by internal tag">
              <Tag className="h-3.5 w-3.5 mr-1 text-muted-foreground" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All tags</SelectItem>
              <SelectItem value="__untagged__">Untagged</SelectItem>
              {allInternalTags.map((t) => (
                <SelectItem key={t.tag} value={t.tag.toLowerCase()}>
                  {t.tag} ({t.count})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {/* Course grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-48 rounded-xl" />
          ))}
        </div>
      ) : filtered.length === 0 && tagFilter !== "all" ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <Tag className="h-8 w-8 text-muted-foreground mb-3" />
          <h3 className="text-base font-semibold mb-1">No courses with this tag</h3>
          <Button variant="outline" size="sm" className="mt-3" onClick={() => setTagFilter("all")}>
            Show all tags
          </Button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <div className="h-16 w-16 rounded-full bg-muted flex items-center justify-center mb-4">
            <BookOpen className="h-8 w-8 text-muted-foreground" />
          </div>
          <h3 className="text-lg font-semibold mb-1">No courses yet</h3>
          <p className="text-muted-foreground text-sm mb-6 max-w-sm">
            Create your first course manually or use AI to generate a full curriculum in seconds.
          </p>
          <div className="flex gap-3">
            <Button
              variant="outline"
              className="gap-2"
              onClick={() => {
                if (!can("aiGeneration")) { setUpgradeOpen(true); return; }
                resetAiWizard();
                setAiOpen(true);
              }}
            >
              <Sparkles className="h-4 w-4 text-[var(--org-primary)]" />
              Generate with AI
            </Button>
            <Button onClick={() => setCreateOpen(true)} className="gap-2">
              <Plus className="h-4 w-4" />
              New Course
            </Button>
          </div>
        </div>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={filtered.map(c => c.id)} strategy={rectSortingStrategy}>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filtered.map((course) => (
                <SortableCourseCard key={course.id} course={course}>
                  {(dragHandleProps) => (
                    <Card className="group hover:shadow-md transition-shadow cursor-pointer" onClick={() => setLocation(`/lms/courses/${course.id}/curriculum`)}>
                      {course.thumbnailUrl && (
                        <div className="aspect-video overflow-hidden rounded-t-xl">
                          <img src={course.thumbnailUrl} alt={course.title} className="w-full h-full object-cover" />
                        </div>
                      )}
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 flex-1 min-w-0">
                            <div
                              {...dragHandleProps}
                              className="opacity-0 group-hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <GripVertical className="h-4 w-4 text-muted-foreground" />
                            </div>
                            <h3 className="font-semibold text-sm truncate">{course.title}</h3>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <Badge className={`text-[10px] px-1.5 py-0 ${statusColor[course.status ?? "draft"] ?? statusColor.draft}`}>
                              {course.status ?? "draft"}
                            </Badge>
                            {schoolCmeEnabled && (course as any).cmeStatus && (course as any).cmeStatus !== "draft" && (
                              <Badge className={`text-[10px] px-1.5 py-0 ${CME_STATUS_COLORS[(course as any).cmeStatus] ?? CME_STATUS_COLORS.draft}`}>
                                {CME_STATUS_LABELS[(course as any).cmeStatus] ?? "CME"}
                              </Badge>
                            )}
                            {(course as any).enrollmentClosed && (
                              <Badge className="text-[10px] px-1.5 py-0 bg-orange-100 text-orange-700 border border-orange-200">
                                Enrollment Closed
                              </Badge>
                            )}
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                                <Button variant="ghost" size="icon" className="h-7 w-7">
                                  <MoreVertical className="h-3.5 w-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                                <DropdownMenuItem onClick={() => setLocation(`/lms/courses/${course.id}/curriculum`)}>
                                  <Edit className="h-4 w-4 mr-2" />Edit
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setLocation(`/lms/courses/${course.id}/settings`)}>
                                  <Settings className="h-4 w-4 mr-2" />Settings
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setTagCourse({ id: course.id, title: course.title })}>
                                  <Tag className="h-4 w-4 mr-2" />Internal tags
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setLocation(`/lms/courses/${course.id}/analytics`)}>
                                  <BarChart2 className="h-4 w-4 mr-2" />Analytics
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => window.open(`/learn/${course.id}`, "_blank")}>
                                  <Eye className="h-4 w-4 mr-2" />Preview
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => copyMutation.mutate({ courseId: course.id })}>
                                  <Copy className="h-4 w-4 mr-2" />Duplicate
                                </DropdownMenuItem>
                                {course.status !== "archived" && (
                                  <DropdownMenuItem onClick={() => updateMutation.mutate({ id: course.id, status: "archived" })}>
                                    <Archive className="h-4 w-4 mr-2" />Archive
                                  </DropdownMenuItem>
                                )}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-destructive"
                                  onClick={() => {
                                    if (confirm(`Delete "${course.title}"?`)) {
                                      deleteMutation.mutate({ id: course.id });
                                    }
                                  }}
                                >
                                  <Trash2 className="h-4 w-4 mr-2" />
                                  Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </div>
                        </div>

                          {(tagsByCourse[course.id]?.length ?? 0) > 0 && (
                            <div className="flex flex-wrap gap-1 mt-2" title="Internal tags (admins only)">
                              {tagsByCourse[course.id].map((tag) => (
                                <button
                                  key={tag}
                                  type="button"
                                  className="inline-flex items-center gap-1 rounded-full border border-dashed px-2 py-0.5 text-[10px] text-muted-foreground hover:bg-muted"
                                  onClick={(e) => { e.stopPropagation(); setTagFilter(tag.toLowerCase()); }}
                                >
                                  <Tag className="h-2.5 w-2.5" />
                                  {tag}
                                </button>
                              ))}
                            </div>
                          )}
                          <div className="flex items-center gap-3 mt-3 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Users className="h-3 w-3" />
                              {course.totalEnrollments ?? 0} enrolled
                            </span>
                          </div>
                      </CardContent>
                    </Card>
                  )}
                </SortableCourseCard>
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {/* ── AI course generator (same flow as the course builder) ── */}
      <CreateCourseDialog
        open={aiOpen}
        initialMode="ai"
        defaultType={typeFilter === "cohort" ? "cohort" : "course"}
        onClose={() => setAiOpen(false)}
        onCreated={(id) => { setAiOpen(false); utils.lmsAdmin.listCourses.invalidate(); setLocation(`/lms/courses/${id}/curriculum`); }}
      />

      {/* Upgrade Prompt */}
      <UpgradePromptDialog
        open={upgradeOpen}
        onClose={() => setUpgradeOpen(false)}
        requiredPlan="starter"
        featureName="AI Course Generation"
        featureDescription="Automatically generate a full course outline with modules and lessons from a single topic using AI."
      />

      {/* Create Dialog */}
      <CourseInternalTagsDialog
        course={tagCourse}
        currentTags={tagCourse ? tagsByCourse[tagCourse.id] ?? [] : []}
        allTags={allInternalTags}
        onOpenChange={(open) => { if (!open) setTagCourse(null); }}
      />

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create New Course</DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <Label htmlFor="course-title">Course Title</Label>
            <Input
              id="course-title"
              placeholder="e.g. Leadership Skills for New Managers"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleCreate()}
              className="mt-1.5"
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreate} disabled={!newTitle.trim() || creating}>
              {creating ? "Creating..." : "Create Course"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
