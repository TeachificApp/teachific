import { useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Mail } from "lucide-react";
import { EMAIL_SENDING_SETUP_NEW_TAB_PATH, isEmailSendingAccessError } from "@/lib/course360EmailSendingSetup";

export type EmailSendingSetupGateProps = {
  actorId?: number;
  orgId?: number;
  scope: string;
  allowed: boolean;
  loading: boolean;
};

/** No access lookup, layout, draft state or audience handoff is owned here. */
export function Course360EmailSendingSetupGate(props: EmailSendingSetupGateProps) {
  const identity = `${props.scope}:${props.actorId ?? "anonymous"}:${props.orgId ?? "none"}`;
  const current = useRef(identity);
  current.current = identity;
  const active = useRef(false);
  active.current = props.allowed && !props.loading;
  if (!props.actorId || !props.orgId || !active.current) return null;
  // Older embedded/shallow dashboard harnesses may not expose this additive
  // namespace. The real tRPC client always supplies it; real RPC errors below
  // remain visible and are never treated as missing setup.
  if (!trpc.emailCampaign.sending?.get) return null;
  return <VerifiedSendingSetupGate key={identity} actorId={props.actorId} orgId={props.orgId}
    isCurrent={() => current.current === identity && active.current} />;
}

function VerifiedSendingSetupGate({ actorId, orgId, isCurrent }: {
  actorId: number; orgId: number; isCurrent: () => boolean;
}) {
  const [dismissed, setDismissed] = useState(false);
  const [setupRequested, setSetupRequested] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const current = () => mounted.current && isCurrent();
  const status = trpc.emailCampaign.sending.get.useQuery({ orgId }, {
    staleTime: 0, refetchOnMount: "always", retry: false,
    placeholderData: undefined,
  });
  // Never interpret an old actor's cache, a mount cache, an in-flight refresh,
  // or failed/denied request as a missing provider.
  if (!current() || status.isLoading || status.isFetching || !status.isFetchedAfterMount) return null;
  if (status.isError) return <div role="alert" className="rounded-lg border p-3 text-sm">
    {isEmailSendingAccessError(status.error)
      ? "School administrator permission is required to check this school's email setup. Select your school again or ask an administrator."
      : "Unable to check this school's email sending setup. Your draft is unchanged."}{" "}
    <Button variant="outline" size="sm" onClick={() => { if (current()) void status.refetch(); }}>Retry email setup check</Button>
  </div>;
  if (status.data?.actorId !== actorId || status.data.orgId !== orgId) return null;
  if (status.data.isConfigured !== false || dismissed) return null;
  return <Dialog open onOpenChange={open => { if (!open && current()) setDismissed(true); }}>
    <DialogContent className="sm:max-w-lg" style={{ borderColor: "#24abbc" }}>
      <DialogHeader>
        <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg" style={{ background: "#4ad9e033", color: "#0b1d35" }}><Mail aria-hidden="true" className="h-5 w-5" /></div>
        <DialogTitle style={{ color: "#0b1d35" }}>Set up email sending for your school</DialogTitle>
        <DialogDescription>
          Connect SendGrid, SMTP.com, or both in Settings → Email, then choose your default campaign provider.
          Campaign sending requires this setup. Configure email opens a separate tab; your original campaign and audience stay here.
          Return to this tab after saving setup, or dismiss this message and keep drafting.
        </DialogDescription>
      </DialogHeader>
      {setupRequested && <p role="status" className="text-sm text-muted-foreground">
        If the setup tab did not open, allow new tabs for this site, then choose Configure email again.
        Your draft is unchanged; you can also keep drafting here.
      </p>}
      <DialogFooter className="gap-2">
        <Button variant="outline" className="min-h-11" onClick={() => { if (current()) setDismissed(true); }}>Keep drafting</Button>
        <Button asChild className="min-h-11" style={{ background: "#24abbc", color: "#0b1d35" }}>
          <a href={EMAIL_SENDING_SETUP_NEW_TAB_PATH} target="_blank" rel="noopener noreferrer"
            aria-label="Configure email — choose SendGrid or SMTP.com"
            onClick={event => {
              if (!current()) { event.preventDefault(); return; }
              // Native new-tab navigation leaves the editor (including pending
              // autosave) mounted. Keep the prompt retryable if the tab is blocked.
              setSetupRequested(true);
            }}>Configure email</a>
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
