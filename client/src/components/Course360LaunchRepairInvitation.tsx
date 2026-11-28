import { useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";

/** Navigation/token is not consent. Review exact recipient and explicitly accept. */
export function Course360LaunchRepairInvitation() {
  const token = typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("schoolInvitation") ?? "";
  return token ? <Course360LaunchRepairInvitationReview token={token} /> : null;
}
function Course360LaunchRepairInvitationReview({ token }: { token: string }) {
  const { user } = useAuth();
  const [accepted, setAccepted] = useState(false);
  const valid = /^[a-f0-9]{64}$/.test(token);
  const review = trpc.orgs.members.reviewInvitation.useQuery({ token }, { enabled: valid && !!user && !accepted, retry: false });
  const utils = trpc.useUtils();
  const accept = trpc.orgs.members.acceptInvitation.useMutation({
    onSuccess: async () => {
      setAccepted(true);
      await Promise.all([utils.orgs.myOrgs.invalidate(), utils.orgs.myAdminOrgs.invalidate(), utils.orgs.myContext.invalidate()]);
    },
  });
  return <section role="region" aria-label="School invitation" className="m-4 rounded-lg border bg-card p-4 text-card-foreground">
    <h2 className="text-lg font-semibold">Review your school invitation</h2>
    <p className="text-sm">Joining another school does not change your existing password, other schools, or paid access. Accept only a school you recognize.</p>
    {!valid ? <p role="alert">This invitation is invalid. Ask the school owner for a new link.</p>
      : !user ? <Button asChild className="mt-3"><a href={`/login?redirect=${encodeURIComponent(`/dashboard?schoolInvitation=${token}`)}`}>Sign in to review</a></Button>
      : accepted ? <p role="status">Invitation accepted. Select the school explicitly from your dashboard; your existing selection has not changed.</p>
      : review.error ? <p role="alert">{review.error.message} Ask the school owner for a new invitation if needed.</p>
      : review.isLoading ? <p role="status">Reviewing your invitation…</p>
      : review.data ? <div className="mt-3 space-y-2">
        <p><strong>{review.data.schoolName}</strong> invites you as {review.data.role}.</p>
        <p className="text-sm">Verify your own email before accepting. This invitation expires {new Date(review.data.expiresAt).toLocaleString()}.</p>
        <Button disabled={accept.isPending} onClick={() => accept.mutate({ token })}>Accept this school invitation</Button>
        {accept.error && <p role="alert">{accept.error.message} Verify your email or ask the school owner for help, then retry.</p>}
      </div> : null}
  </section>;
}
