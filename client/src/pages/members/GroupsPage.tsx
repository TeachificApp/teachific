import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { ChevronDown, ChevronRight, Copy, ExternalLink, Lock, Plus, Settings2, Users } from "lucide-react";
import { GroupDetailPanel, groupStatusBadge } from "@/components/groups/GroupDetailPanel";

type CourseOption = { id: number; title: string; status: string };

function CoursePicker({ courses, value, onChange }: { courses: CourseOption[]; value: number[]; onChange: (ids: number[]) => void }) {
  if (!courses.length) return <p className="text-sm text-muted-foreground">This school has no courses yet.</p>;
  return (
    <div className="max-h-48 overflow-y-auto rounded-md border divide-y">
      {courses.map((course) => (
        <label key={course.id} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-muted/40">
          <Checkbox
            checked={value.includes(course.id)}
            onCheckedChange={(checked) => onChange(checked ? [...value, course.id] : value.filter((id) => id !== course.id))}
          />
          <span className="flex-1">{course.title}</span>
          {course.status !== "public" && <span className="text-xs text-muted-foreground capitalize">{course.status}</span>}
        </label>
      ))}
    </div>
  );
}

function CreateGroupDialog({ open, onOpenChange, courses, onCreated }: { open: boolean; onOpenChange: (open: boolean) => void; courses: CourseOption[]; onCreated: (id: number) => void }) {
  const [form, setForm] = useState({ name: "", organizationName: "", contactEmail: "", contactPhone: "", seats: 10, managerName: "", managerEmail: "", notes: "" });
  const [courseIds, setCourseIds] = useState<number[]>([]);
  useEffect(() => { if (open) { setForm({ name: "", organizationName: "", contactEmail: "", contactPhone: "", seats: 10, managerName: "", managerEmail: "", notes: "" }); setCourseIds([]); } }, [open]);
  const create = trpc.groupSeats.admin.createGroup.useMutation({
    onSuccess: (res) => { toast.success("Group created"); onOpenChange(false); onCreated(res.id); },
    onError: (e) => toast.error(e.message),
  });
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: key === "seats" ? Number(e.target.value) : e.target.value });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New group</DialogTitle>
          <DialogDescription>Give a team, class or organization a block of seats. Everyone who accepts a seat gets the courses you pick.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label>Group name</Label><Input value={form.name} onChange={set("name")} placeholder="e.g. Riverside Clinic sonographers" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>Organization</Label><Input value={form.organizationName} onChange={set("organizationName")} /></div>
            <div className="space-y-1.5"><Label>Seats</Label><Input type="number" min={1} value={form.seats} onChange={set("seats")} /></div>
          </div>
          <div className="space-y-1.5"><Label>Courses each seat gets</Label><CoursePicker courses={courses} value={courseIds} onChange={setCourseIds} /></div>
          <div className="rounded-md border p-3 space-y-2">
            <Label>Group admin (optional)</Label>
            <p className="text-xs text-muted-foreground">They'll get an email and can hand out seats from My Team.</p>
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Name" value={form.managerName} onChange={set("managerName")} />
              <Input placeholder="Email" type="email" value={form.managerEmail} onChange={set("managerEmail")} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>Contact email</Label><Input type="email" value={form.contactEmail} onChange={set("contactEmail")} /></div>
            <div className="space-y-1.5"><Label>Contact phone</Label><Input value={form.contactPhone} onChange={set("contactPhone")} /></div>
          </div>
          <div className="space-y-1.5"><Label>Internal notes</Label><Textarea rows={2} value={form.notes} onChange={set("notes")} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={!form.name.trim() || form.seats < 1 || create.isPending}
            onClick={() => create.mutate({
              name: form.name, organizationName: form.organizationName || null, contactEmail: form.contactEmail || null,
              contactPhone: form.contactPhone || null, notes: form.notes || null, seats: form.seats, courseIds,
              manager: form.managerEmail.includes("@") ? { email: form.managerEmail, name: form.managerName || undefined } : undefined,
            })}
          >Create group</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function GroupSettingsDialog({ group, courses, onOpenChange, onSaved }: { group: any | null; courses: CourseOption[]; onOpenChange: (open: boolean) => void; onSaved: () => void }) {
  const [form, setForm] = useState({ name: "", organizationName: "", contactEmail: "", contactPhone: "", website: "", notes: "", seats: 1 });
  const [courseIds, setCourseIds] = useState<number[]>([]);
  useEffect(() => {
    if (!group) return;
    setForm({ name: group.name ?? "", organizationName: group.organizationName ?? "", contactEmail: group.contactEmail ?? "", contactPhone: group.contactPhone ?? "", website: group.website ?? "", notes: group.notes ?? "", seats: group.seats });
    setCourseIds(group.courses.map((c: any) => c.id));
  }, [group]);
  const update = trpc.groupSeats.admin.updateGroup.useMutation({ onError: (e) => toast.error(e.message) });
  const setCourses = trpc.groupSeats.admin.setCourses.useMutation({ onError: (e) => toast.error(e.message) });
  const remove = trpc.groupSeats.admin.deleteGroup.useMutation({
    onSuccess: () => { toast.success("Group deleted"); onOpenChange(false); onSaved(); },
    onError: (e) => toast.error(e.message),
  });
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: key === "seats" ? Number(e.target.value) : e.target.value });
  const save = async () => {
    if (!group) return;
    try {
      await update.mutateAsync({ groupId: group.id, ...form, contactEmail: form.contactEmail || null });
      const before = group.courses.map((c: any) => c.id).sort().join(",");
      if (before !== [...courseIds].sort().join(",")) await setCourses.mutateAsync({ groupId: group.id, courseIds });
      toast.success("Group saved");
      onOpenChange(false);
      onSaved();
    } catch { /* toast shown */ }
  };
  const canPause = group && ["active", "suspended"].includes(group.status);
  return (
    <Dialog open={!!group} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Group settings</DialogTitle></DialogHeader>
        {group && (
          <div className="space-y-3">
            <div className="space-y-1.5"><Label>Group name</Label><Input value={form.name} onChange={set("name")} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Organization</Label><Input value={form.organizationName} onChange={set("organizationName")} /></div>
              <div className="space-y-1.5"><Label>Seats</Label><Input type="number" min={1} value={form.seats} onChange={set("seats")} /></div>
            </div>
            <div className="space-y-1.5"><Label>Courses each seat gets</Label><CoursePicker courses={courses} value={courseIds} onChange={setCourseIds} />
              <p className="text-xs text-muted-foreground">Adding a course enrolls everyone with a seat. Removing one takes away only the access this group gave.</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Contact email</Label><Input type="email" value={form.contactEmail} onChange={set("contactEmail")} /></div>
              <div className="space-y-1.5"><Label>Contact phone</Label><Input value={form.contactPhone} onChange={set("contactPhone")} /></div>
            </div>
            <div className="space-y-1.5"><Label>Website</Label><Input value={form.website} onChange={set("website")} /></div>
            <div className="space-y-1.5"><Label>Internal notes</Label><Textarea rows={2} value={form.notes} onChange={set("notes")} /></div>
            {canPause && (
              <div className="flex items-center justify-between rounded-md border p-3">
                <div><p className="text-sm font-medium">Group is {group.status === "active" ? "active" : "paused"}</p><p className="text-xs text-muted-foreground">Pausing removes the group's course access until you turn it back on.</p></div>
                <Switch
                  checked={group.status === "active"}
                  onCheckedChange={(checked) => update.mutate({ groupId: group.id, status: checked ? "active" : "suspended" }, { onSuccess: () => { toast.success(checked ? "Group turned on" : "Group paused"); onOpenChange(false); onSaved(); } })}
                />
              </div>
            )}
          </div>
        )}
        <DialogFooter className="sm:justify-between gap-2">
          {group?.source !== "team_purchase" ? (
            <Button variant="ghost" className="text-red-600" onClick={() => { if (group && window.confirm(`Delete ${group.name}? Everyone loses the access this group gave them.`)) remove.mutate({ groupId: group.id }); }}>Delete group</Button>
          ) : <span />}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button disabled={update.isPending || setCourses.isPending || !form.name.trim()} onClick={save}>Save</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SignupSettingsCard({ courses, locked }: { courses: CourseOption[]; locked: boolean }) {
  const utils = trpc.useUtils();
  const { data, isLoading } = trpc.groupSeats.admin.getSignupSettings.useQuery();
  const [form, setForm] = useState({ enabled: false, autoApprove: false, maxSeats: 25, headline: "", description: "" });
  const [courseIds, setCourseIds] = useState<number[]>([]);
  useEffect(() => {
    if (!data) return;
    setForm({ enabled: data.enabled, autoApprove: data.autoApprove, maxSeats: data.maxSeats, headline: data.headline, description: data.description });
    setCourseIds(data.courseIds);
  }, [data]);
  const save = trpc.groupSeats.admin.saveSignupSettings.useMutation({
    onSuccess: () => { toast.success("Sign-up page saved"); utils.groupSeats.admin.getSignupSettings.invalidate(); },
    onError: (e) => toast.error(e.message),
  });
  if (isLoading || !data) return <Skeleton className="h-64 w-full" />;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Group admin sign-up page</CardTitle>
        <CardDescription>
          Let employers, clinics and instructors request seats for their group on your school's site. Whoever signs up becomes that group's admin.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-2 rounded-md bg-muted/50 px-3 py-2 text-sm">
          <span className="truncate flex-1">{data.signupUrl}</span>
          <Button variant="ghost" size="icon" title="Copy link" onClick={() => { navigator.clipboard.writeText(data.signupUrl); toast.success("Link copied"); }}><Copy className="h-4 w-4" /></Button>
          <Button variant="ghost" size="icon" title="Open page" onClick={() => window.open(data.signupUrl, "_blank")}><ExternalLink className="h-4 w-4" /></Button>
        </div>
        <div className="flex items-center justify-between rounded-md border p-3">
          <div><p className="text-sm font-medium">Open the sign-up page</p><p className="text-xs text-muted-foreground">When off, the page says group sign-up isn't open.</p></div>
          <Switch checked={form.enabled} disabled={locked} onCheckedChange={(enabled) => setForm({ ...form, enabled })} />
        </div>
        <div className="flex items-center justify-between rounded-md border p-3">
          <div><p className="text-sm font-medium">Approve new groups automatically</p><p className="text-xs text-muted-foreground">Leave off to review each request first. Approved groups get free seats in the courses below, so only turn this on for courses you're happy to give away.</p></div>
          <Switch checked={form.autoApprove} onCheckedChange={(autoApprove) => setForm({ ...form, autoApprove })} />
        </div>
        <div className="space-y-1.5"><Label>Courses groups can ask for</Label><CoursePicker courses={courses} value={courseIds} onChange={setCourseIds} /></div>
        <div className="space-y-1.5 max-w-[200px]"><Label>Most seats per request</Label><Input type="number" min={1} value={form.maxSeats} onChange={(e) => setForm({ ...form, maxSeats: Number(e.target.value) })} /></div>
        <div className="space-y-1.5"><Label>Headline</Label><Input value={form.headline} placeholder="Sign up your group" onChange={(e) => setForm({ ...form, headline: e.target.value })} /></div>
        <div className="space-y-1.5"><Label>Description</Label><Textarea rows={3} value={form.description} placeholder="Tell group admins what they get." onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
        <p className="text-xs text-muted-foreground">Courses with team pricing also show on this page with a "Buy seats" button. Buyers become the group admin with the seats they paid for.</p>
        <div className="flex justify-end">
          <Button disabled={save.isPending || form.maxSeats < 1 || (form.enabled && !courseIds.length)} onClick={() => save.mutate({ ...form, courseIds })}>Save sign-up page</Button>
        </div>
      </CardContent>
    </Card>
  );
}

/** School admin: Members → Groups (also shown in LMS Admin → Teams). */
export default function GroupsPage({ embedded = false }: { embedded?: boolean }) {
  const [, setLocation] = useLocation();
  const { data, isLoading, refetch } = trpc.groupSeats.admin.overview.useQuery();
  const { data: courses = [] } = trpc.groupSeats.admin.courseOptions.useQuery();
  const [createOpen, setCreateOpen] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [editing, setEditing] = useState<any | null>(null);
  const [approveSeats, setApproveSeats] = useState<Record<number, number>>({});
  const review = trpc.groupSeats.admin.reviewSignup.useMutation({
    onSuccess: (_res, vars) => { toast.success(vars.decision === "approve" ? "Group approved" : "Request declined"); refetch(); },
    onError: (e) => toast.error(e.message),
  });

  const groups = data?.groups ?? [];
  const pending = groups.filter((g: any) => g.status === "pending");
  const others = groups.filter((g: any) => g.status !== "pending" && g.status !== "declined");
  const declined = groups.filter((g: any) => g.status === "declined");
  const totals = useMemo(() => others.reduce((acc: any, g: any) => ({ seats: acc.seats + g.seatCounts.total, used: acc.used + (g.seatCounts.total - g.seatCounts.available) }), { seats: 0, used: 0 }), [others]);
  const locked = !!data && !data.canManage;

  return (
    <div className={embedded ? "space-y-6" : "flex flex-col gap-6 p-4 sm:p-6 max-w-6xl mx-auto"}>
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2"><Users className="h-6 w-6 text-primary" />Groups</h1>
            <p className="text-muted-foreground mt-0.5">Sell or give seats to teams, clinics and classes. Group admins hand the seats out.</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setLocation("/members/group-manager")}>My Team view</Button>
            <Button size="sm" disabled={locked} onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4 mr-1" /> New group</Button>
          </div>
        </div>
      )}
      {embedded && (
        <div className="flex justify-end"><Button size="sm" disabled={locked} onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4 mr-1" /> New group</Button></div>
      )}

      {locked && (
        <Card className="border-amber-200 bg-amber-50">
          <CardContent className="pt-5 flex flex-wrap items-center gap-3">
            <Lock className="h-5 w-5 text-amber-600" />
            <div className="flex-1 min-w-[220px]">
              <p className="font-medium">Groups are on the Pro plan and above</p>
              <p className="text-sm text-muted-foreground">Upgrade to sell group seats, add group admins and open a group sign-up page. Groups you already have keep their access.</p>
            </div>
            <Button size="sm" onClick={() => setLocation("/billing")}>See plans</Button>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="groups">
        <TabsList>
          <TabsTrigger value="groups">Groups{pending.length ? ` (${pending.length} waiting)` : ""}</TabsTrigger>
          <TabsTrigger value="signup"><Settings2 className="h-4 w-4 mr-1" />Sign-up page</TabsTrigger>
        </TabsList>

        <TabsContent value="groups" className="space-y-4 pt-2">
          {isLoading ? <Skeleton className="h-40 w-full" /> : (
            <>
              <div className="grid grid-cols-3 gap-3">
                <Card><CardContent className="pt-4"><p className="text-sm text-muted-foreground">Groups</p><p className="text-2xl font-bold">{others.length}</p></CardContent></Card>
                <Card><CardContent className="pt-4"><p className="text-sm text-muted-foreground">Seats</p><p className="text-2xl font-bold">{totals.seats}</p></CardContent></Card>
                <Card><CardContent className="pt-4"><p className="text-sm text-muted-foreground">Seats handed out</p><p className="text-2xl font-bold">{totals.used}</p></CardContent></Card>
              </div>

              {pending.length > 0 && (
                <Card className="border-amber-200">
                  <CardHeader className="pb-2"><CardTitle className="text-base">Waiting for your approval</CardTitle></CardHeader>
                  <CardContent className="space-y-3">
                    {pending.map((g: any) => (
                      <div key={g.id} className="rounded-md border p-3 flex flex-wrap items-center gap-3">
                        <div className="flex-1 min-w-[220px]">
                          <p className="font-medium">{g.name}{g.organizationName ? <span className="text-muted-foreground font-normal"> · {g.organizationName}</span> : null}</p>
                          <p className="text-xs text-muted-foreground">
                            {g.managers[0] ? `${g.managers[0].name ?? ""} ${g.managers[0].email}`.trim() : g.contactEmail} · asked for {g.seats} seats · {g.courses.map((c: any) => c.title).join(", ") || "no courses"}
                          </p>
                          {g.notes && <p className="text-xs mt-1">“{g.notes}”</p>}
                        </div>
                        <div className="flex items-center gap-2">
                          <Label className="text-xs">Seats</Label>
                          <Input className="w-20 h-8" type="number" min={1} value={approveSeats[g.id] ?? g.seats} onChange={(e) => setApproveSeats({ ...approveSeats, [g.id]: Number(e.target.value) })} />
                          <Button size="sm" variant="outline" onClick={() => review.mutate({ groupId: g.id, decision: "decline" })}>Decline</Button>
                          <Button size="sm" disabled={locked} onClick={() => review.mutate({ groupId: g.id, decision: "approve", seats: approveSeats[g.id] ?? g.seats })}>Approve</Button>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              {others.length === 0 && pending.length === 0 && (
                <Card><CardContent className="py-10 text-center text-muted-foreground">
                  <Users className="h-8 w-8 mx-auto mb-2 opacity-40" />
                  No groups yet. Create one, open the sign-up page, or add team pricing to a course.
                </CardContent></Card>
              )}

              <div className="space-y-3">
                {others.map((g: any) => (
                  <Card key={g.id}>
                    <div className="flex items-center gap-3 px-4 py-3 cursor-pointer" onClick={() => setExpanded(expanded === g.id ? null : g.id)}>
                      {expanded === g.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold truncate">{g.name}{g.organizationName ? <span className="text-muted-foreground font-normal"> · {g.organizationName}</span> : null}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {g.seatCounts.total - g.seatCounts.available}/{g.seatCounts.total} seats · {g.courses.length} course{g.courses.length === 1 ? "" : "s"}
                          {g.managers.length ? ` · admin: ${g.managers.map((m: any) => m.name || m.email).join(", ")}` : " · no group admin"}
                          {g.source === "team_purchase" ? " · bought with team pricing" : g.source === "self_signup" ? " · signed up" : ""}
                        </p>
                      </div>
                      {groupStatusBadge(g.status)}
                      <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setEditing(g); }}>Settings</Button>
                    </div>
                    {expanded === g.id && <div className="border-t px-4 py-4"><GroupDetailPanel groupId={g.id} onChanged={() => refetch()} /></div>}
                  </Card>
                ))}
              </div>

              {declined.length > 0 && <p className="text-xs text-muted-foreground">{declined.length} declined request{declined.length === 1 ? "" : "s"} hidden.</p>}
            </>
          )}
        </TabsContent>

        <TabsContent value="signup" className="pt-2">
          <SignupSettingsCard courses={courses as CourseOption[]} locked={locked} />
        </TabsContent>
      </Tabs>

      <CreateGroupDialog open={createOpen} onOpenChange={setCreateOpen} courses={courses as CourseOption[]} onCreated={(id) => { refetch(); setExpanded(id); }} />
      <GroupSettingsDialog group={editing} courses={courses as CourseOption[]} onOpenChange={(open) => { if (!open) setEditing(null); }} onSaved={() => refetch()} />
    </div>
  );
}
