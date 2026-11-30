import { useRef, useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useOrgScope } from "@/hooks/useOrgScope";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Draft = { id: number; slug: string; title: string; isPublished: false };

/** Read only the fields needed to request a copy; never retain foreign bindings. */
export function readCourse360DuplicateSource(value: unknown): { id: number; title: string } | null {
  if (typeof value !== "object" || value === null || !("id" in value) || !("title" in value)) return null;
  const { id, title } = value;
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0 || typeof title !== "string") return null;
  return { id, title };
}

/** One confirmation and pending lock per list, shared by desktop/mobile actions.
 * Org hint is navigation-only: it is NEVER included in the duplicate RPC. */
export function useCourse360WebinarDuplication(onDuplicated?: (draft: Draft, orgId?: number) => void) {
  const { orgId, ready } = useOrgScope();
  const utils = trpc.useUtils();
  const currentOrg = useRef(orgId);
  currentOrg.current = orgId;
  const [source, setSource] = useState<{ id: number; title: string; orgId?: number } | null>(null);
  const [title, setTitle] = useState("");
  const pending = useRef(false);
  const submittedSchool = useRef<{ orgId?: number } | null>(null);
  const mutation = trpc.webinarAdmin.duplicate.useMutation({
    onSuccess: (draft) => {
      const submitted = submittedSchool.current;
      const hint = submitted?.orgId;
      setSource(null);
      void utils.lms.webinars.list.invalidate();
      void utils.webinarAdmin.list.invalidate();
      toast.success("Webinar duplicated as a draft");
      if (submitted && hint === (currentOrg.current ?? undefined)) onDuplicated?.(draft, hint);
    },
    onError: (error) => toast.error(error.message),
    onSettled: () => { pending.current = false; submittedSchool.current = null; },
  });
  const requestDuplicate = (value: unknown) => {
    if (pending.current || mutation.isPending) return;
    const webinar = readCourse360DuplicateSource(value);
    if (!webinar) {
      setSource(null);
      toast.error("Cannot duplicate this webinar: a valid webinar ID and title are required.");
      return;
    }
    setTitle(`${webinar.title.trim().slice(0, 248)} (copy)`);
    setSource({ id: webinar.id, title: webinar.title, orgId: orgId ?? undefined });
  };
  const schoolChanged = source?.orgId !== (orgId ?? undefined);
  const dialog = (
    <Dialog open={!!source} onOpenChange={(open) => { if (!open && !pending.current) setSource(null); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Duplicate Webinar</DialogTitle>
          <DialogDescription>
            Create an unpublished draft with the same content, pricing settings, registration form and funnel pages. No attendees, registrations, payments, sessions or CME approvals are copied. Live meeting details and Stripe links are cleared; review pricing, schedule and paused reminder steps before publishing.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="course360-duplicate-webinar-title">New webinar title</Label>
          <Input id="course360-duplicate-webinar-title" value={title} maxLength={255} disabled={mutation.isPending}
            onChange={(event) => setTitle(event.target.value)} />
          {schoolChanged && <p role="alert" className="text-sm text-destructive">The selected school changed. Close this dialog and select the webinar again.</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" disabled={mutation.isPending} onClick={() => { if (!pending.current) setSource(null); }}>Cancel</Button>
          <Button disabled={!ready || schoolChanged || !title.trim() || title.trim().length > 255 || mutation.isPending}
            onClick={() => {
              if (!source || pending.current || !ready || schoolChanged || !title.trim() || title.trim().length > 255) return;
              pending.current = true;
              submittedSchool.current = { orgId: source.orgId };
              mutation.mutate({ webinarId: source.id, title: title.trim() });
            }}>
            <Copy className="w-4 h-4 mr-2" />{mutation.isPending ? "Duplicating…" : "Duplicate as Draft"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
  return { requestDuplicate, isPending: mutation.isPending, dialog };
}
