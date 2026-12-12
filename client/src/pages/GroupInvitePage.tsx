import { useEffect, useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/useAuth";
import { getLoginUrl } from "@/const";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertCircle, CheckCircle, Loader2, Users } from "lucide-react";

/** Accept a group seat or a group-admin invite from the emailed link. */
export default function GroupInvitePage() {
  const token = useMemo(() => new URLSearchParams(window.location.search).get("token") ?? "", []);
  const { user, loading: authLoading } = useAuth();
  const { data: preview, isLoading } = trpc.groupSeats.invite.preview.useQuery({ token }, { enabled: token.length >= 16 });
  const [result, setResult] = useState<null | { kind: "seat" | "manager"; groupName: string; firstCourseSlug: string | null }>(null);
  const [error, setError] = useState("");
  const accept = trpc.groupSeats.invite.accept.useMutation({ onSuccess: setResult, onError: (e) => setError(e.message) });

  useEffect(() => {
    if (user && preview?.found && !result && !error && !accept.isPending && !accept.isSuccess) accept.mutate({ token });
  }, [user, preview?.found]);

  const shell = (children: React.ReactNode) => <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4"><Card className="max-w-md w-full text-center">{children}</Card></div>;

  if (authLoading || isLoading || (token && !preview)) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;

  if (!token || !preview?.found || error) {
    return shell(<CardHeader>
      <AlertCircle className="h-10 w-10 text-red-500 mx-auto" />
      <CardTitle>We couldn't use this invite</CardTitle>
      <CardDescription>{error || "This invite link isn't valid any more. Ask your group admin to send a new one."}</CardDescription>
    </CardHeader>);
  }

  if (result) {
    return shell(<>
      <CardHeader>
        <CheckCircle className="h-10 w-10 text-emerald-600 mx-auto" />
        <CardTitle>{result.kind === "seat" ? `You've joined ${result.groupName}` : `You're a group admin for ${result.groupName}`}</CardTitle>
        <CardDescription>{result.kind === "seat" ? "Your courses are ready." : "Hand out seats and follow progress from My Team."}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {result.kind === "seat" ? (
          <>
            {result.firstCourseSlug && <Button className="w-full" onClick={() => { window.location.href = `/courses/${encodeURIComponent(result.firstCourseSlug!)}/player`; }}>Start learning</Button>}
            <Button variant={result.firstCourseSlug ? "outline" : "default"} className="w-full" onClick={() => { window.location.href = "/my-courses"; }}>My courses</Button>
          </>
        ) : <Button className="w-full" onClick={() => { window.location.href = "/my-team"; }}>Go to My Team</Button>}
      </CardContent>
    </>);
  }

  if (!user) {
    return shell(<>
      <CardHeader>
        <Users className="h-10 w-10 text-primary mx-auto" />
        <CardTitle>{preview.kind === "seat" ? `You have a seat in ${preview.groupName}` : `You're invited to be a group admin for ${preview.groupName}`}</CardTitle>
        <CardDescription>
          {preview.schoolName} sent this to {preview.maskedEmail}. Sign in or create an account with that email to accept.
          {preview.courses.length > 0 && <><br />Includes: {preview.courses.join(", ")}</>}
        </CardDescription>
      </CardHeader>
      <CardContent><Button className="w-full" onClick={() => { window.location.href = getLoginUrl(`/group-invite?token=${encodeURIComponent(token)}`); }}>Sign in to accept</Button></CardContent>
    </>);
  }

  return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
}
