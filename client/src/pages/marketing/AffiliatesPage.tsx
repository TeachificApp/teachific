/**
 * Affiliates dashboard (Pro and up): the school's affiliate members, the sales they
 * referred, and the commission owed and paid to each of them.
 */
import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { useOrgScope } from "@/hooks/useOrgScope";
import UpgradePromptDialog from "@/components/UpgradePromptDialog";
import { PLAN_LABELS } from "@shared/tierLimits";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { toast } from "sonner";
import {
  Share2, Plus, MoreVertical, Edit, Trash2, Copy, Lock, MousePointerClick, ShoppingCart,
  DollarSign, Clock, CheckCircle2, Wallet, Ban, Link2,
} from "lucide-react";

const fmt = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n || 0);
const dateFmt = (d: any) => (d ? new Date(d).toLocaleDateString() : "");

type Member = {
  id: number; name: string; email: string; code: string; commissionType: string; commissionValue: number;
  isActive: boolean; clicks: number; sales: number; revenue: number; pending: number; owed: number; paid: number;
};

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800 border-amber-200",
  approved: "bg-blue-100 text-blue-800 border-blue-200",
  paid: "bg-green-100 text-green-800 border-green-200",
  void: "bg-gray-100 text-gray-600 border-gray-200",
};
const STATUS_LABELS: Record<string, string> = { pending: "Pending", approved: "Owed", paid: "Paid", void: "Void" };

function StatTile({ icon: Icon, label, value, hint }: { icon: any; label: string; value: string; hint?: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-2 text-muted-foreground text-xs font-medium"><Icon className="h-4 w-4" />{label}</div>
        <p className="text-2xl font-semibold mt-1 tabular-nums">{value}</p>
        {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
      </CardContent>
    </Card>
  );
}

export default function AffiliatesPage() {
  const { orgId, ready } = useOrgScope();
  const enabled = ready && !!orgId;
  const utils = trpc.useUtils();
  const overview = trpc.schoolAffiliates.overview.useQuery({ orgId: orgId! }, { enabled });
  const membersQuery = trpc.schoolAffiliates.listMembers.useQuery({ orgId: orgId! }, { enabled });
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "paid" | "void">("all");
  const [memberFilter, setMemberFilter] = useState<string>("all");
  const [tab, setTab] = useState("members");
  const referralsQuery = trpc.schoolAffiliates.listReferrals.useQuery(
    { orgId: orgId!, status: statusFilter, affiliateId: memberFilter === "all" ? undefined : Number(memberFilter) },
    { enabled },
  );

  const refresh = () => {
    void utils.schoolAffiliates.overview.invalidate();
    void utils.schoolAffiliates.listMembers.invalidate();
    void utils.schoolAffiliates.listReferrals.invalidate();
  };
  const onError = (e: { message: string }) => toast.error(e.message);
  const createMut = trpc.schoolAffiliates.createMember.useMutation({ onSuccess: r => { toast.success(`Affiliate added with code ${r.code}`); setFormOpen(false); refresh(); }, onError });
  const updateMut = trpc.schoolAffiliates.updateMember.useMutation({ onSuccess: () => { toast.success("Affiliate updated"); setFormOpen(false); refresh(); }, onError });
  const removeMut = trpc.schoolAffiliates.removeMember.useMutation({
    onSuccess: r => { toast.success(r.removed ? "Affiliate removed" : "Affiliate has sales history, so they were switched off instead"); setRemoveTarget(null); refresh(); },
    onError,
  });
  const statusMut = trpc.schoolAffiliates.setReferralStatus.useMutation({ onSuccess: r => { toast.success(`${r.changed} sale${r.changed === 1 ? "" : "s"} updated`); refresh(); }, onError });
  const payMut = trpc.schoolAffiliates.markPaid.useMutation({
    onSuccess: r => { toast.success(`Recorded ${fmt(r.total)} paid for ${r.paidCount} sale${r.paidCount === 1 ? "" : "s"}`); setPayTarget(null); setPayNote(""); refresh(); },
    onError,
  });

  const planAllowed = overview.data?.planAllowed ?? true;
  const requiredPlan = overview.data?.requiredPlan ?? "pro";
  const [upgradeOpen, setUpgradeOpen] = useState(false);
  const guard = (fn: () => void) => () => { if (!planAllowed) { setUpgradeOpen(true); return; } fn(); };

  // Member form
  const [formOpen, setFormOpen] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [commissionType, setCommissionType] = useState<"percentage" | "fixed">("percentage");
  const [commissionValue, setCommissionValue] = useState("20");
  const [isActive, setIsActive] = useState(true);
  const openCreate = () => { setEditId(null); setName(""); setEmail(""); setCode(""); setCommissionType("percentage"); setCommissionValue("20"); setIsActive(true); setFormOpen(true); };
  const openEdit = (m: Member) => { setEditId(m.id); setName(m.name); setEmail(m.email); setCode(m.code); setCommissionType(m.commissionType === "fixed" ? "fixed" : "percentage"); setCommissionValue(String(m.commissionValue)); setIsActive(m.isActive); setFormOpen(true); };
  const submitForm = () => {
    const value = Number(commissionValue);
    if (!name.trim() || !email.trim() || !Number.isFinite(value) || value < 0) { toast.error("Enter a name, email and commission"); return; }
    if (editId) updateMut.mutate({ orgId: orgId!, affiliateId: editId, name, email, commissionType, commissionValue: value, isActive });
    else createMut.mutate({ orgId: orgId!, name, email, commissionType, commissionValue: value, code: code.trim() || undefined });
  };

  const [removeTarget, setRemoveTarget] = useState<Member | null>(null);
  const [payTarget, setPayTarget] = useState<Member | null>(null);
  const [payNote, setPayNote] = useState("");
  const [linksFor, setLinksFor] = useState<Member | null>(null);

  const members = (membersQuery.data ?? []) as Member[];
  const referrals = (referralsQuery.data ?? []) as any[];
  const totals = overview.data?.totals;
  const courses = overview.data?.courses ?? [];
  const pendingIds = useMemo(() => referrals.filter(r => r.status === "pending").map(r => r.id as number), [referrals]);

  const copy = (text: string, label = "Link copied") => {
    navigator.clipboard.writeText(text).then(() => toast.success(label)).catch(() => toast.message(text));
  };
  const shareLink = (slug: string | null, refCode: string) => `${overview.data?.schoolBaseUrl ?? ""}/courses/${slug ?? ""}?ref=${encodeURIComponent(refCode)}`;

  if (!enabled || overview.isLoading) {
    return <div className="p-6 max-w-7xl mx-auto space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-28 w-full" /><Skeleton className="h-64 w-full" /></div>;
  }

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 max-w-7xl mx-auto">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Share2 className="h-6 w-6 text-primary" />Affiliates</h1>
          <p className="text-muted-foreground mt-0.5">Partners who share your courses with their own link and earn a commission on each sale.</p>
        </div>
        <Button className="gap-2" onClick={guard(openCreate)}>{planAllowed ? <Plus className="h-4 w-4" /> : <Lock className="h-4 w-4" />}Add Affiliate</Button>
      </div>

      {!planAllowed && (
        <Card className="border-amber-300 bg-amber-50">
          <CardContent className="p-4 flex items-center gap-3 flex-wrap">
            <Lock className="h-5 w-5 text-amber-700" />
            <div className="flex-1 min-w-[220px]">
              <p className="font-medium text-amber-900">Affiliates are part of the {PLAN_LABELS[requiredPlan]} plan and above</p>
              <p className="text-sm text-amber-800">Upgrade to add affiliates, track their sales and pay commission. Your existing history stays visible here.</p>
            </div>
            <Button variant="outline" onClick={() => setUpgradeOpen(true)}>See plans</Button>
          </CardContent>
        </Card>
      )}

      {totals && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatTile icon={ShoppingCart} label="Referred sales" value={String(totals.sales)} hint={`${fmt(totals.revenue)} in revenue`} />
          <StatTile icon={MousePointerClick} label="Link visits" value={String(totals.clicks)} hint={`${totals.activeMembers} active of ${totals.members} affiliates`} />
          <StatTile icon={Clock} label="Awaiting review" value={fmt(totals.pending)} hint="Approve to make it owed" />
          <StatTile icon={Wallet} label="Owed / paid" value={fmt(totals.owed)} hint={`${fmt(totals.paid)} paid so far`} />
        </div>
      )}

      {courses.length === 0 && (
        <Card><CardContent className="p-4 text-sm text-muted-foreground flex items-center gap-2">
          <Link2 className="h-4 w-4" />
          No course has affiliate tracking on yet. Turn it on in a course's Settings tab, under Affiliate Tracking, so affiliates can earn from it.
        </CardContent></Card>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="members">Members ({members.length})</TabsTrigger>
          <TabsTrigger value="sales">Sales &amp; payouts</TabsTrigger>
        </TabsList>

        <TabsContent value="members" className="mt-4">
          {membersQuery.isLoading ? <Skeleton className="h-40 w-full" /> : !members.length ? (
            <Card><CardContent className="flex flex-col items-center justify-center py-16 gap-3">
              <Share2 className="h-12 w-12 text-muted-foreground/40" />
              <p className="text-muted-foreground">No affiliates yet.</p>
              <Button onClick={guard(openCreate)}><Plus className="h-4 w-4 mr-2" />Add your first affiliate</Button>
            </CardContent></Card>
          ) : (
            <Card><CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-muted-foreground border-b">
                  <tr>
                    <th className="text-left font-medium px-4 py-2">Affiliate</th>
                    <th className="text-left font-medium px-3 py-2">Code</th>
                    <th className="text-left font-medium px-3 py-2">Commission</th>
                    <th className="text-right font-medium px-3 py-2">Visits</th>
                    <th className="text-right font-medium px-3 py-2">Sales</th>
                    <th className="text-right font-medium px-3 py-2">Pending</th>
                    <th className="text-right font-medium px-3 py-2">Owed</th>
                    <th className="text-right font-medium px-3 py-2">Paid</th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {members.map(m => (
                    <tr key={m.id} className={m.isActive ? "" : "opacity-60"}>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2"><span className="font-medium">{m.name}</span>{!m.isActive && <Badge variant="outline" className="text-xs">Off</Badge>}</div>
                        <div className="text-xs text-muted-foreground">{m.email}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <button className="font-mono text-xs flex items-center gap-1 hover:text-primary" onClick={() => copy(m.code, "Code copied")}>{m.code}<Copy className="h-3 w-3" /></button>
                      </td>
                      <td className="px-3 py-2.5 text-xs">{m.commissionType === "fixed" ? `${fmt(m.commissionValue)} / sale` : `${m.commissionValue}%`}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{m.clicks}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{m.sales}<div className="text-xs text-muted-foreground">{fmt(m.revenue)}</div></td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{fmt(m.pending)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums font-medium">{fmt(m.owed)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{fmt(m.paid)}</td>
                      <td className="px-2 py-2.5 text-right whitespace-nowrap">
                        {m.owed > 0 && <Button size="sm" variant="outline" className="h-7 text-xs mr-1" onClick={guard(() => setPayTarget(m))}>Record payout</Button>}
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Actions for ${m.name}`}><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => setLinksFor(m)}><Link2 className="h-4 w-4 mr-2" />Share links</DropdownMenuItem>
                            <DropdownMenuItem onClick={() => { setMemberFilter(String(m.id)); setStatusFilter("all"); setTab("sales"); }}><ShoppingCart className="h-4 w-4 mr-2" />View sales</DropdownMenuItem>
                            <DropdownMenuItem onClick={guard(() => openEdit(m))}><Edit className="h-4 w-4 mr-2" />Edit</DropdownMenuItem>
                            {m.isActive && <DropdownMenuItem onClick={() => updateMut.mutate({ orgId: orgId!, affiliateId: m.id, isActive: false })}><Ban className="h-4 w-4 mr-2" />Switch off</DropdownMenuItem>}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-destructive" onClick={() => setRemoveTarget(m)}><Trash2 className="h-4 w-4 mr-2" />Remove</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent></Card>
          )}
        </TabsContent>

        <TabsContent value="sales" className="mt-4 space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <Select value={statusFilter} onValueChange={v => setStatusFilter(v as any)}>
              <SelectTrigger className="w-40 h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="pending">Pending review</SelectItem>
                <SelectItem value="approved">Owed</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="void">Void</SelectItem>
              </SelectContent>
            </Select>
            <Select value={memberFilter} onValueChange={setMemberFilter}>
              <SelectTrigger className="w-52 h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All affiliates</SelectItem>
                {members.map(m => <SelectItem key={m.id} value={String(m.id)}>{m.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="flex-1" />
            {pendingIds.length > 0 && (
              <Button size="sm" className="gap-1" disabled={statusMut.isPending} onClick={guard(() => statusMut.mutate({ orgId: orgId!, referralIds: pendingIds, status: "approved" }))}>
                <CheckCircle2 className="h-4 w-4" />Approve {pendingIds.length} pending
              </Button>
            )}
          </div>
          <Card><CardContent className="p-0 overflow-x-auto">
            {referralsQuery.isLoading ? <Skeleton className="h-40 w-full" /> : !referrals.length ? (
              <p className="text-sm text-muted-foreground p-6 text-center">No referred sales yet. Sales appear here when a buyer who came through an affiliate link pays for a course with affiliate tracking on.</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-xs text-muted-foreground border-b">
                  <tr>
                    <th className="text-left font-medium px-4 py-2">Date</th>
                    <th className="text-left font-medium px-3 py-2">Affiliate</th>
                    <th className="text-left font-medium px-3 py-2">Course</th>
                    <th className="text-left font-medium px-3 py-2">Buyer</th>
                    <th className="text-right font-medium px-3 py-2">Sale</th>
                    <th className="text-right font-medium px-3 py-2">Commission</th>
                    <th className="text-left font-medium px-3 py-2">Status</th>
                    <th className="px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {referrals.map(r => (
                    <tr key={r.id}>
                      <td className="px-4 py-2.5 whitespace-nowrap">{dateFmt(r.createdAt)}</td>
                      <td className="px-3 py-2.5">{r.affiliateName}<div className="text-xs text-muted-foreground font-mono">{r.affiliateCode}</div></td>
                      <td className="px-3 py-2.5">{r.contentTitle}</td>
                      <td className="px-3 py-2.5 text-xs">{r.buyerName || r.buyerEmail || "—"}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{fmt(r.saleAmount)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums font-medium">{fmt(r.commissionAmount)}<div className="text-xs text-muted-foreground font-normal">{r.commissionLabel}</div></td>
                      <td className="px-3 py-2.5">
                        <span className={`inline-flex text-xs px-2 py-0.5 rounded-full border ${STATUS_STYLES[r.status] ?? ""}`}>{STATUS_LABELS[r.status] ?? r.status}</span>
                        {r.status === "paid" && <div className="text-xs text-muted-foreground mt-0.5">{dateFmt(r.paidAt)}{r.payoutNote ? ` · ${r.payoutNote}` : ""}</div>}
                      </td>
                      <td className="px-2 py-2.5 text-right whitespace-nowrap">
                        {r.status === "pending" && <Button size="sm" variant="outline" className="h-7 text-xs mr-1" onClick={guard(() => statusMut.mutate({ orgId: orgId!, referralIds: [r.id], status: "approved" }))}>Approve</Button>}
                        {(r.status === "pending" || r.status === "approved") && <Button size="sm" variant="ghost" className="h-7 text-xs text-muted-foreground" onClick={() => statusMut.mutate({ orgId: orgId!, referralIds: [r.id], status: "void" })}>Void</Button>}
                        {r.status === "void" && <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={guard(() => statusMut.mutate({ orgId: orgId!, referralIds: [r.id], status: "pending" }))}>Restore</Button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent></Card>
          <p className="text-xs text-muted-foreground">New sales start as Pending. Approve them once the refund window has passed; approved commission shows as Owed. Pay your affiliate the way you've agreed (PayPal, bank transfer…), then use Record payout to mark it Paid. A sale refunded in Stripe is voided automatically.</p>
        </TabsContent>
      </Tabs>

      {/* Add / edit affiliate */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editId ? "Edit affiliate" : "Add affiliate"}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2"><Label>Name</Label><Input value={name} onChange={e => setName(e.target.value)} placeholder="Jordan Smith" /></div>
            <div className="space-y-2"><Label>Email</Label><Input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="jordan@example.com" /></div>
            {!editId && (
              <div className="space-y-2">
                <Label>Referral code (optional)</Label>
                <Input value={code} onChange={e => setCode(e.target.value.replace(/[^A-Za-z0-9_-]/g, "").toUpperCase())} placeholder="Leave blank to generate one" maxLength={64} />
                <p className="text-xs text-muted-foreground">Their links end in ?ref=CODE.</p>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2"><Label>Commission type</Label>
                <Select value={commissionType} onValueChange={v => setCommissionType(v as any)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="percentage">Percent of sale</SelectItem><SelectItem value="fixed">Fixed amount per sale</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="space-y-2"><Label>{commissionType === "percentage" ? "Percent" : "Amount (USD)"}</Label>
                <Input type="number" min="0" max={commissionType === "percentage" ? 100 : undefined} step="0.01" value={commissionValue} onChange={e => setCommissionValue(e.target.value)} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">A course's own commission % (set in its Affiliate Tracking settings) takes priority over this rate.</p>
            {editId && <div className="flex items-center gap-2"><Switch checked={isActive} onCheckedChange={setIsActive} /><Label>Active</Label></div>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button onClick={submitForm} disabled={createMut.isPending || updateMut.isPending}>{editId ? "Save" : "Add affiliate"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Share links */}
      <Dialog open={!!linksFor} onOpenChange={o => { if (!o) setLinksFor(null); }}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Share links for {linksFor?.name}</DialogTitle>
            <DialogDescription>Send these to your affiliate. A buyer who opens one is credited to them for 30 days.</DialogDescription>
          </DialogHeader>
          {courses.length === 0 ? (
            <p className="text-sm text-muted-foreground">Turn on Affiliate Tracking in a course's settings first.</p>
          ) : (
            <div className="space-y-2 max-h-[50vh] overflow-y-auto">
              {courses.map((c: any) => {
                const url = linksFor ? shareLink(c.slug, linksFor.code) : "";
                return (
                  <div key={c.id} className="flex items-center gap-2 border rounded-lg px-3 py-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{c.title}{c.commissionPctOverride != null && <span className="text-xs text-muted-foreground font-normal"> · {c.commissionPctOverride}% course rate</span>}</p>
                      <p className="text-xs text-muted-foreground truncate font-mono">{url}</p>
                    </div>
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => copy(url)}><Copy className="h-3 w-3 mr-1" />Copy</Button>
                  </div>
                );
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Record payout */}
      <Dialog open={!!payTarget} onOpenChange={o => { if (!o) setPayTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record payout to {payTarget?.name}</DialogTitle>
            <DialogDescription>Marks all of their approved sales as paid ({fmt(payTarget?.owed ?? 0)}). Course360™ doesn't send the money: pay them first, then record it here.</DialogDescription>
          </DialogHeader>
          <div className="space-y-2"><Label>Note (optional)</Label><Input value={payNote} onChange={e => setPayNote(e.target.value)} placeholder="e.g. PayPal, Dec 12" maxLength={255} /></div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button disabled={payMut.isPending} onClick={() => payTarget && payMut.mutate({ orgId: orgId!, affiliateId: payTarget.id, note: payNote.trim() || undefined })}><DollarSign className="h-4 w-4 mr-1" />Mark {fmt(payTarget?.owed ?? 0)} paid</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Remove */}
      <Dialog open={!!removeTarget} onOpenChange={o => { if (!o) setRemoveTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {removeTarget?.name}?</DialogTitle>
            <DialogDescription>Their links stop working. If they already have sales, they're switched off instead so their payout history is kept.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoveTarget(null)}>Cancel</Button>
            <Button variant="destructive" disabled={removeMut.isPending} onClick={() => removeTarget && removeMut.mutate({ orgId: orgId!, affiliateId: removeTarget.id })}>Remove</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {upgradeOpen && (
        <UpgradePromptDialog
          open
          onClose={() => setUpgradeOpen(false)}
          requiredPlan={requiredPlan}
          featureName="Affiliates"
          featureDescription="Give partners their own links, track the sales they bring in, and manage commission payouts."
        />
      )}
    </div>
  );
}
