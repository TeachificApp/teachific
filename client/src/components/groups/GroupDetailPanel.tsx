import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Download, Mail, RotateCw, ShieldCheck, Trash2, UserPlus, Users } from "lucide-react";

/** Turns pasted text ("Name <a@b.com>", "a@b.com, Name", one per line) into people. */
export function parsePeople(text: string): Array<{ email: string; name?: string }> {
  const people: Array<{ email: string; name?: string }> = [];
  for (const raw of text.split(/[\n;]+/)) {
    const line = raw.trim();
    if (!line) continue;
    const match = line.match(/[^\s<>,"']+@[^\s<>,"']+\.[^\s<>,"']+/);
    if (!match) continue;
    const email = match[0].toLowerCase();
    const name = line.replace(match[0], "").replace(/[<>,"']/g, " ").replace(/\s+/g, " ").trim();
    people.push({ email, ...(name ? { name } : {}) });
  }
  return people;
}

export function seatStatusBadge(status: string) {
  if (status === "active") return <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Active</Badge>;
  if (status === "pending") return <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">Invited</Badge>;
  return <Badge variant="secondary">Taken back</Badge>;
}

export function groupStatusBadge(status: string) {
  switch (status) {
    case "active": return <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Active</Badge>;
    case "pending": return <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">Waiting for approval</Badge>;
    case "payment_hold": return <Badge className="bg-red-100 text-red-700 hover:bg-red-100">Paused: payment</Badge>;
    case "suspended": return <Badge variant="secondary">Paused</Badge>;
    case "declined": return <Badge variant="secondary">Declined</Badge>;
    default: return <Badge variant="outline">{status}</Badge>;
  }
}

function formatDate(value: unknown) {
  if (!value) return "—";
  const date = new Date(value as any);
  return Number.isFinite(date.getTime()) ? date.toLocaleDateString() : "—";
}

/**
 * Seats, group admins, progress and export for one group. Used by school
 * administrators (Members → Groups) and by group admins (My Team).
 */
export function GroupDetailPanel({ groupId, onChanged }: { groupId: number; onChanged?: () => void }) {
  const utils = trpc.useUtils();
  const { data: group, isLoading } = trpc.groupSeats.team.detail.useQuery({ groupId });
  const refresh = () => {
    utils.groupSeats.team.detail.invalidate({ groupId });
    utils.groupSeats.team.myGroups.invalidate();
    onChanged?.();
  };
  const [inviteText, setInviteText] = useState("");
  const [managerEmail, setManagerEmail] = useState("");
  const [managerName, setManagerName] = useState("");

  const invite = trpc.groupSeats.team.inviteSeats.useMutation({
    onSuccess: (res) => {
      toast.success(`${res.invited} invite${res.invited === 1 ? "" : "s"} sent${res.skipped ? ` (${res.skipped} already had a seat)` : ""}`);
      setInviteText("");
      refresh();
    },
    onError: (e) => toast.error(e.message),
  });
  const resend = trpc.groupSeats.team.resendSeatInvite.useMutation({ onSuccess: () => toast.success("Invite sent again"), onError: (e) => toast.error(e.message) });
  const revoke = trpc.groupSeats.team.revokeSeat.useMutation({ onSuccess: () => { toast.success("Seat taken back"); refresh(); }, onError: (e) => toast.error(e.message) });
  const addManager = trpc.groupSeats.team.addManager.useMutation({
    onSuccess: (res) => { toast.success(res.status === "active" ? "Group admin added" : "Group admin invited"); setManagerEmail(""); setManagerName(""); refresh(); },
    onError: (e) => toast.error(e.message),
  });
  const removeManager = trpc.groupSeats.team.removeManager.useMutation({ onSuccess: () => { toast.success("Group admin removed"); refresh(); }, onError: (e) => toast.error(e.message) });
  const resendManager = trpc.groupSeats.team.resendManagerInvite.useMutation({ onSuccess: () => toast.success("Invite sent again"), onError: (e) => toast.error(e.message) });
  const exportCsv = trpc.groupSeats.team.exportCsv.useMutation({
    onSuccess: (res) => {
      const blob = new Blob([res.csv], { type: "text/csv;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.filename;
      a.click();
      URL.revokeObjectURL(url);
    },
    onError: (e) => toast.error(e.message),
  });

  if (isLoading || !group) return <Skeleton className="h-48 w-full" />;
  const people = parsePeople(inviteText);
  const canInvite = group.status === "active";
  const used = group.seatCounts.total - group.seatCounts.available;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Stat label="Seats used" value={`${used} / ${group.seatCounts.total}`} />
        <Stat label="Accepted" value={group.seatCounts.active} />
        <Stat label="Waiting to accept" value={group.seatCounts.pending} />
        <Stat label="Average progress" value={`${group.stats.averageProgress}%`} />
      </div>
      <Progress value={group.seatCounts.total ? (used / group.seatCounts.total) * 100 : 0} className="h-2" />
      <div className="text-sm text-muted-foreground">
        {group.courses.length
          ? <>Each seat includes: <span className="text-foreground font-medium">{group.courses.map((c: any) => c.title).join(", ")}</span></>
          : "No courses are attached to this group yet."}
        {group.paidThrough && <> · Paid through {formatDate(group.paidThrough)}</>}
      </div>

      <Tabs defaultValue="seats">
        <TabsList>
          <TabsTrigger value="seats">Seats</TabsTrigger>
          <TabsTrigger value="progress">Progress</TabsTrigger>
          <TabsTrigger value="admins">Group admins</TabsTrigger>
        </TabsList>

        <TabsContent value="seats" className="space-y-4 pt-2">
          <div className="rounded-lg border p-3 space-y-2">
            <Label className="flex items-center gap-1.5"><UserPlus className="h-4 w-4" /> Hand out seats</Label>
            <Textarea
              rows={3}
              value={inviteText}
              onChange={(e) => setInviteText(e.target.value)}
              placeholder={"One person per line, e.g.\nJane Smith, jane@clinic.org\nsam@clinic.org"}
              disabled={!canInvite}
            />
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                {canInvite
                  ? `${group.seatCounts.available} seat${group.seatCounts.available === 1 ? "" : "s"} left. Each person gets an email with a link to accept.`
                  : "Seats can be handed out once the group is active."}
              </p>
              <Button size="sm" disabled={!canInvite || !people.length || invite.isPending} onClick={() => invite.mutate({ groupId, people })}>
                <Mail className="h-4 w-4 mr-1" /> Send {people.length || ""} invite{people.length === 1 ? "" : "s"}
              </Button>
            </div>
          </div>

          <div className="rounded-lg border divide-y">
            {group.seatList.filter((s: any) => s.status !== "revoked").length === 0 && (
              <div className="p-6 text-center text-sm text-muted-foreground"><Users className="h-6 w-6 mx-auto mb-2 opacity-40" />No seats handed out yet.</div>
            )}
            {group.seatList.filter((s: any) => s.status !== "revoked").map((seat: any) => (
              <div key={seat.id} className="flex items-center gap-3 px-3 py-2">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{seat.name || seat.email}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {seat.name ? `${seat.email} · ` : ""}
                    {seat.status === "active" ? `Accepted ${formatDate(seat.acceptedAt)}` : `Invited ${formatDate(seat.lastInviteSentAt ?? seat.assignedAt)}`}
                    {seat.isPurchaser ? " · Bought the team plan" : ""}
                  </p>
                </div>
                {seatStatusBadge(seat.status)}
                {seat.status === "pending" && (
                  <Button variant="ghost" size="icon" title="Send the invite again" onClick={() => resend.mutate({ seatId: seat.id })}><RotateCw className="h-4 w-4" /></Button>
                )}
                {!seat.isPurchaser && (
                  <Button
                    variant="ghost" size="icon" title="Take this seat back"
                    onClick={() => { if (window.confirm(`Take back ${seat.email}'s seat? They'll lose the access this group gave them.`)) revoke.mutate({ seatId: seat.id }); }}
                  ><Trash2 className="h-4 w-4 text-red-500" /></Button>
                )}
              </div>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="progress" className="space-y-3 pt-2">
          <div className="flex justify-end">
            <Button variant="outline" size="sm" disabled={exportCsv.isPending} onClick={() => exportCsv.mutate({ groupId })}>
              <Download className="h-4 w-4 mr-1" /> Export CSV
            </Button>
          </div>
          <div className="rounded-lg border overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-3 py-2 font-medium">Member</th>
                  {group.courses.map((c: any) => <th key={c.id} className="px-3 py-2 font-medium">{c.title}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y">
                {group.progress.length === 0 && (
                  <tr><td className="px-3 py-6 text-center text-muted-foreground" colSpan={group.courses.length + 1}>No one has accepted a seat yet.</td></tr>
                )}
                {group.progress.map((member: any) => (
                  <tr key={member.seatId}>
                    <td className="px-3 py-2"><p className="font-medium">{member.name || member.email}</p>{member.name && <p className="text-xs text-muted-foreground">{member.email}</p>}</td>
                    {group.courses.map((c: any) => {
                      const e = member.courses.find((row: any) => row.courseId === c.id);
                      return (
                        <td key={c.id} className="px-3 py-2 min-w-[140px]">
                          {e ? (
                            <div className="space-y-1">
                              <Progress value={e.progress} className="h-1.5" />
                              <p className="text-xs text-muted-foreground">{e.completedAt || e.status === "completed" ? `Completed ${formatDate(e.completedAt)}` : `${Math.round(e.progress)}%`}</p>
                            </div>
                          ) : <span className="text-xs text-muted-foreground">Not started</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-muted-foreground">{group.stats.completedAll} member{group.stats.completedAll === 1 ? " has" : "s have"} finished every course.</p>
        </TabsContent>

        <TabsContent value="admins" className="space-y-3 pt-2">
          <p className="text-sm text-muted-foreground">Group admins hand out seats and follow progress. A group can have up to 5. They don't use a seat unless you also give them one.</p>
          <div className="rounded-lg border divide-y">
            {group.managers.map((m: any) => (
              <div key={m.id} className="flex items-center gap-3 px-3 py-2">
                <ShieldCheck className="h-4 w-4 text-primary shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{m.name || m.email}</p>
                  {m.name && <p className="text-xs text-muted-foreground truncate">{m.email}</p>}
                </div>
                {m.status === "active" ? <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">Active</Badge> : <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">Invited</Badge>}
                {m.status === "pending" && <Button variant="ghost" size="icon" title="Send the invite again" onClick={() => resendManager.mutate({ managerId: m.id })}><RotateCw className="h-4 w-4" /></Button>}
                <Button variant="ghost" size="icon" title="Remove group admin" onClick={() => { if (window.confirm(`Remove ${m.email} as a group admin?`)) removeManager.mutate({ managerId: m.id }); }}>
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              </div>
            ))}
            {group.managers.length === 0 && <p className="p-4 text-sm text-muted-foreground text-center">No group admins yet.</p>}
          </div>
          {group.managers.length < 5 && (
            <div className="flex flex-col sm:flex-row gap-2">
              <Input placeholder="Name (optional)" value={managerName} onChange={(e) => setManagerName(e.target.value)} />
              <Input placeholder="Email" type="email" value={managerEmail} onChange={(e) => setManagerEmail(e.target.value)} />
              <Button disabled={!managerEmail.includes("@") || addManager.isPending} onClick={() => addManager.mutate({ groupId, email: managerEmail, name: managerName || undefined })}>
                Add group admin
              </Button>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-xl font-semibold">{value}</p>
    </div>
  );
}
