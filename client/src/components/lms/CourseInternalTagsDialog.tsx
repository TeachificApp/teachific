import { useEffect, useMemo, useState } from "react";
import { Lock, Tag, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type Props = {
  course: { id: number; title: string } | null;
  currentTags: string[];
  allTags: { tag: string; count: number }[];
  onOpenChange: (open: boolean) => void;
};

function addTag(list: string[], raw: string) {
  const tag = raw.replace(/\s+/g, " ").trim().slice(0, 50).trim();
  if (!tag || list.some(t => t.toLowerCase() === tag.toLowerCase())) return list;
  return [...list, tag];
}

/** Edit a course's internal tags. Internal tags are only ever shown to school admins. */
export function CourseInternalTagsDialog({ course, currentTags, allTags, onOpenChange }: Props) {
  const utils = trpc.useUtils();
  const [tags, setTags] = useState<string[]>([]);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    if (course) {
      setTags(currentTags);
      setDraft("");
    }
    // Reset only when a different course is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [course?.id]);

  const save = trpc.lmsAdmin.setCourseInternalTags.useMutation({
    onSuccess: () => {
      utils.lmsAdmin.listCourseInternalTags.invalidate();
      toast.success("Tags saved");
      onOpenChange(false);
    },
    onError: (e) => toast.error(e.message),
  });

  const suggestions = useMemo(() => {
    const q = draft.trim().toLowerCase();
    return allTags
      .filter(t => !tags.some(x => x.toLowerCase() === t.tag.toLowerCase()))
      .filter(t => !q || t.tag.toLowerCase().includes(q))
      .slice(0, 12);
  }, [allTags, tags, draft]);

  const commitDraft = () => {
    const parts = draft.split(",");
    let next = tags;
    for (const p of parts) next = addTag(next, p);
    setTags(next);
    setDraft("");
    return next;
  };

  return (
    <Dialog open={!!course} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Tag className="h-4 w-4" />
            Internal tags
          </DialogTitle>
          <DialogDescription className="flex items-start gap-1.5">
            <Lock className="h-3.5 w-3.5 mt-0.5 shrink-0" />
            <span>Only admins see these. Use them to group and filter courses on this page. Students never see them.</span>
          </DialogDescription>
        </DialogHeader>

        {course && <p className="text-sm font-medium truncate">{course.title}</p>}

        <div className="flex flex-wrap gap-1.5 min-h-[28px]">
          {tags.length === 0 && <span className="text-xs text-muted-foreground">No tags yet</span>}
          {tags.map(tag => (
            <Badge key={tag} variant="secondary" className="gap-1 pr-1">
              {tag}
              <button
                type="button"
                aria-label={`Remove ${tag}`}
                className="rounded hover:bg-muted-foreground/20 p-0.5"
                onClick={() => setTags(tags.filter(t => t !== tag))}
              >
                <X className="h-3 w-3" />
              </button>
            </Badge>
          ))}
        </div>

        <Input
          autoFocus
          placeholder="Type a tag and press Enter"
          value={draft}
          maxLength={200}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              commitDraft();
            } else if (e.key === "Backspace" && !draft && tags.length) {
              setTags(tags.slice(0, -1));
            }
          }}
        />

        {suggestions.length > 0 && (
          <div>
            <p className="text-xs text-muted-foreground mb-1.5">Existing tags</p>
            <div className="flex flex-wrap gap-1.5">
              {suggestions.map(s => (
                <button
                  key={s.tag}
                  type="button"
                  className="text-xs rounded-full border px-2 py-0.5 hover:bg-muted"
                  onClick={() => { setTags(addTag(tags, s.tag)); setDraft(""); }}
                >
                  + {s.tag}
                </button>
              ))}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={save.isPending || !course}
            onClick={() => {
              if (!course) return;
              const finalTags = draft.trim() ? commitDraft() : tags;
              save.mutate({ courseId: course.id, tags: finalTags });
            }}
          >
            {save.isPending ? "Saving…" : "Save tags"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
