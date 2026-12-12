import { useEffect, useState } from "react";
import { useParams } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Bot, ShieldCheck } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";

/** Consent screen for the Claude connector: a school admin picks which school Claude may use. */
export default function ConnectClaudePage() {
  const { requestId = "" } = useParams<{ requestId: string }>();
  const { user, loading } = useAuth();
  const request = trpc.schoolIntegrations.claude.authRequest.useQuery({ requestId }, { enabled: !!user && !!requestId, retry: false });
  const [orgId, setOrgId] = useState<number | null>(null);
  const finish = (r: { redirectUrl: string }) => { window.location.assign(r.redirectUrl); };
  const approve = trpc.schoolIntegrations.claude.approve.useMutation({ onSuccess: finish });
  const deny = trpc.schoolIntegrations.claude.deny.useMutation({ onSuccess: finish });

  useEffect(() => {
    if (!loading && !user) window.location.replace(`/login?returnTo=${encodeURIComponent(`/connect/claude/${requestId}`)}`);
  }, [loading, user, requestId]);
  useEffect(() => {
    if (request.data?.schools.length && orgId === null) setOrgId(request.data.schools[0].orgId);
  }, [request.data, orgId]);

  const busy = approve.isPending || deny.isPending;
  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/40 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="h-11 w-11 rounded-lg bg-primary/10 flex items-center justify-center mb-2"><Bot className="h-6 w-6 text-primary" /></div>
          <CardTitle>Connect Claude to Course360™</CardTitle>
          <CardDescription>
            {request.data ? <><strong>{request.data.clientName}</strong> ({request.data.redirectHost}) wants to use one of your schools.</> : "Checking the request…"}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {request.error && <p className="text-sm text-destructive">{request.error.message}</p>}
          {request.data && request.data.schools.length === 0 && <p className="text-sm">You're not an administrator of any active school, so there's nothing to connect. Ask a school admin to connect Claude.</p>}
          {request.data && request.data.schools.length > 0 && (
            <>
              <div className="space-y-2">
                <p className="text-sm font-medium">School</p>
                {request.data.schools.map(s => (
                  <label key={s.orgId} className={`flex items-center gap-2 border rounded-md p-2.5 cursor-pointer ${orgId === s.orgId ? "border-primary bg-primary/5" : ""}`}>
                    <input type="radio" name="school" checked={orgId === s.orgId} onChange={() => setOrgId(s.orgId)} />
                    <span className="text-sm">{s.name}</span>
                  </label>
                ))}
              </div>
              <div className="text-xs text-muted-foreground flex gap-2"><ShieldCheck className="h-4 w-4 shrink-0" />
                <span>Claude will be able to read this school's courses, students and enrollments, create draft courses and lessons, and enroll students. You can disconnect it any time in Integrations → Claude.</span>
              </div>
              {(approve.error || deny.error) && <p className="text-sm text-destructive">{(approve.error || deny.error)!.message}</p>}
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1" disabled={busy} onClick={() => deny.mutate({ requestId })}>Cancel</Button>
                <Button className="flex-1" disabled={busy || !orgId} onClick={() => orgId && approve.mutate({ requestId, orgId })}>{approve.isPending ? "Connecting…" : "Allow"}</Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
