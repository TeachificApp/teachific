import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/useAuth";
import { getLoginUrl } from "@/const";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ChevronDown, ChevronRight, Loader2, UserCheck, Users } from "lucide-react";
import { GroupDetailPanel, groupStatusBadge } from "@/components/groups/GroupDetailPanel";

/** Group admins ("team managers") hand out seats and follow their group here. */
export default function MyTeamPage({ embedded = false }: { embedded?: boolean }) {
  const { user, loading: authLoading } = useAuth();
  const { data: groups, isLoading } = trpc.groupSeats.team.myGroups.useQuery(undefined, { enabled: !!user });
  const [open, setOpen] = useState<number | null>(null);

  if (authLoading) return <div className="min-h-[50vh] flex items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  if (!user) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 p-6 text-center">
        <UserCheck className="h-10 w-10 text-primary" />
        <h1 className="text-xl font-semibold">Sign in to manage your team</h1>
        <Button onClick={() => { window.location.href = getLoginUrl("/my-team"); }}>Sign in</Button>
      </div>
    );
  }

  const list = groups ?? [];
  const expanded = open ?? (list.length === 1 ? list[0].id : null);

  return (
    <div className={embedded ? "space-y-4" : "min-h-screen bg-muted/30"}>
      <div className={embedded ? "space-y-4" : "max-w-5xl mx-auto p-4 sm:p-6 space-y-4"}>
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><UserCheck className="h-6 w-6 text-primary" /> My Team</h1>
          <p className="text-muted-foreground mt-0.5">Hand out seats, send reminders and see how your group is doing.</p>
        </div>

        {isLoading ? <Skeleton className="h-48 w-full" /> : list.length === 0 ? (
          <Card><CardContent className="py-12 text-center space-y-2">
            <Users className="h-10 w-10 mx-auto text-muted-foreground/40" />
            <p className="font-medium">You aren't a group admin yet</p>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">When a school makes you a group admin, or you buy team seats or sign up a group, your groups show up here.</p>
            <Button variant="outline" onClick={() => { window.location.href = "/group-signup"; }}>Sign up a group</Button>
          </CardContent></Card>
        ) : list.map((g: any) => (
          <Card key={g.id}>
            <div className="flex items-center gap-3 px-4 py-3 cursor-pointer" onClick={() => setOpen(expanded === g.id ? -1 : g.id)}>
              {expanded === g.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
              <div className="flex-1 min-w-0">
                <p className="font-semibold truncate">{g.name}</p>
                <p className="text-xs text-muted-foreground truncate">{g.schoolName} · {g.seatCounts.total - g.seatCounts.available}/{g.seatCounts.total} seats used</p>
              </div>
              {groupStatusBadge(g.status)}
            </div>
            {expanded === g.id && (
              <div className="border-t px-4 py-4">
                {g.status === "pending" && <p className="mb-3 rounded-md bg-amber-50 p-3 text-sm text-amber-800">The school is reviewing this group. You'll get an email when it's approved, and then you can hand out seats.</p>}
                {g.status === "payment_hold" && <p className="mb-3 rounded-md bg-red-50 p-3 text-sm text-red-800">This group is paused because the team payment isn't current. Seats come back on as soon as the payment goes through.</p>}
                {g.status === "suspended" && <p className="mb-3 rounded-md bg-muted p-3 text-sm">The school has paused this group. Contact them to turn it back on.</p>}
                <GroupDetailPanel groupId={g.id} />
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}
