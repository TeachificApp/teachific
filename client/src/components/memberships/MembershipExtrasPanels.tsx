/**
 * Membership editor panels that the old LMS Admin memberships screen had:
 * discount codes, sales/member pages, and Stripe sync.
 */
import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { ExternalLink, Eye, Loader2, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";

// ─── Discount codes ───────────────────────────────────────────────────────────

type Coupon = {
  id: number;
  code: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  maxUses: number | null;
  usedCount: number;
  expiresAt: string | Date | null;
  isActive: boolean;
  targetScope: "all" | "content_types" | "products";
  targetContentTypes: string | null;
  targetProducts: string | null;
};

function parseJsonArray(value: string | null): any[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** How a school coupon relates to one membership. */
export function couponScopeForMembership(coupon: Pick<Coupon, "targetScope" | "targetContentTypes" | "targetProducts">, membershipId: number): "only_this" | "shared" | "none" {
  if (coupon.targetScope === "all") return "shared";
  if (coupon.targetScope === "content_types") {
    return parseJsonArray(coupon.targetContentTypes).includes("membership") ? "shared" : "none";
  }
  const targets = parseJsonArray(coupon.targetProducts);
  const hit = targets.some((t: any) => t?.contentType === "membership" && t?.productId === membershipId);
  if (!hit) return "none";
  return targets.length === 1 ? "only_this" : "shared";
}

function describeDiscount(c: Pick<Coupon, "discountType" | "discountValue">) {
  return c.discountType === "percentage" ? `${c.discountValue}% off` : `$${Number(c.discountValue).toFixed(2)} off`;
}

export function MembershipDiscountCodes({ membershipId }: { membershipId: number }) {
  const utils = trpc.useUtils();
  const { data: coupons = [], isLoading } = trpc.lms.coupons.list.useQuery({ includeInactive: true });
  const relevant = useMemo(
    () => (coupons as Coupon[])
      .map(c => ({ coupon: c, scope: couponScopeForMembership(c, membershipId) }))
      .filter(r => r.scope !== "none"),
    [coupons, membershipId],
  );

  const refresh = () => utils.lms.coupons.list.invalidate();
  const create = trpc.lms.coupons.create.useMutation({
    onSuccess: () => { toast.success("Discount code created"); refresh(); resetForm(); },
    onError: e => toast.error(e.message),
  });
  const update = trpc.lms.coupons.update.useMutation({ onSuccess: refresh, onError: e => toast.error(e.message) });
  const remove = trpc.lms.coupons.delete.useMutation({
    onSuccess: () => { toast.success("Discount code deleted"); refresh(); },
    onError: e => toast.error(e.message),
  });

  const [code, setCode] = useState("");
  const [discountType, setDiscountType] = useState<"percentage" | "fixed">("percentage");
  const [discountValue, setDiscountValue] = useState("");
  const [maxUses, setMaxUses] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const resetForm = () => { setCode(""); setDiscountValue(""); setMaxUses(""); setExpiresAt(""); setDiscountType("percentage"); };

  const handleCreate = () => {
    const value = Number(discountValue);
    const normalized = code.trim().toUpperCase();
    if (!normalized) { toast.error("Enter a code"); return; }
    if (!Number.isFinite(value) || value <= 0) { toast.error("Enter a discount amount above zero"); return; }
    if (discountType === "percentage" && value > 100) { toast.error("A percentage discount can't be more than 100%"); return; }
    const uses = maxUses.trim() ? Number(maxUses) : null;
    if (uses !== null && (!Number.isInteger(uses) || uses <= 0)) { toast.error("Max uses must be a whole number above zero"); return; }
    create.mutate({
      code: normalized,
      discountType,
      discountValue: value,
      maxUses: uses,
      expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59`) : null,
      targetScope: "products",
      targetContentTypes: [],
      targetProducts: [{ contentType: "membership", productId: membershipId }],
    });
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h3 className="font-semibold">Discount codes</h3>
        <p className="text-sm text-muted-foreground mt-1">
          Buyers enter these codes on the checkout page. Codes made here only work for this membership.
          School-wide codes that also apply are listed too; edit those on the <a className="underline" href="/sales/coupons">Coupons</a> page.
        </p>
      </div>

      <div className="rounded-lg border p-4 space-y-4">
        <p className="text-sm font-medium">New code for this membership</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Code</Label>
            <Input value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="e.g. WELCOME20" maxLength={64} />
          </div>
          <div className="space-y-1.5">
            <Label>Discount</Label>
            <div className="flex gap-2">
              <Select value={discountType} onValueChange={v => setDiscountType(v as any)}>
                <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="percentage">Percent</SelectItem>
                  <SelectItem value="fixed">Amount ($)</SelectItem>
                </SelectContent>
              </Select>
              <Input type="number" min="0" step="0.01" value={discountValue} onChange={e => setDiscountValue(e.target.value)} placeholder={discountType === "percentage" ? "20" : "10.00"} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Max uses (optional)</Label>
            <Input type="number" min="1" value={maxUses} onChange={e => setMaxUses(e.target.value)} placeholder="Unlimited" />
          </div>
          <div className="space-y-1.5">
            <Label>Expires (optional)</Label>
            <Input type="date" value={expiresAt} onChange={e => setExpiresAt(e.target.value)} />
          </div>
        </div>
        <Button size="sm" onClick={handleCreate} disabled={create.isPending} className="gap-1.5">
          {create.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
          Add code
        </Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading codes…</p>
      ) : relevant.length === 0 ? (
        <p className="text-sm text-muted-foreground">No discount codes apply to this membership yet.</p>
      ) : (
        <div className="divide-y rounded-lg border">
          {relevant.map(({ coupon, scope }) => {
            const expired = coupon.expiresAt ? new Date(coupon.expiresAt).getTime() < Date.now() : false;
            const usedUp = coupon.maxUses != null && coupon.usedCount >= coupon.maxUses;
            return (
              <div key={coupon.id} className="flex flex-wrap items-center gap-3 p-3">
                <div className="flex-1 min-w-[180px]">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold">{coupon.code}</span>
                    <span className="text-sm text-muted-foreground">{describeDiscount(coupon)}</span>
                    {scope === "shared" && <Badge variant="outline" className="text-xs">School-wide</Badge>}
                    {expired && <Badge variant="outline" className="text-xs text-red-600 border-red-200">Expired</Badge>}
                    {usedUp && <Badge variant="outline" className="text-xs text-amber-700 border-amber-200">Used up</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Used {coupon.usedCount}{coupon.maxUses != null ? ` of ${coupon.maxUses}` : ""} times
                    {coupon.expiresAt ? ` · expires ${new Date(coupon.expiresAt).toLocaleDateString()}` : ""}
                  </p>
                </div>
                {scope === "only_this" ? (
                  <>
                    <div className="flex items-center gap-2 text-sm">
                      <Switch
                        checked={coupon.isActive}
                        onCheckedChange={v => update.mutate({ id: coupon.id, isActive: v })}
                        aria-label={`Turn ${coupon.code} ${coupon.isActive ? "off" : "on"}`}
                      />
                      {coupon.isActive ? "On" : "Off"}
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${coupon.code}`}
                      onClick={() => { if (confirm(`Delete discount code ${coupon.code}?`)) remove.mutate({ id: coupon.id }); }}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </>
                ) : (
                  <span className="text-xs text-muted-foreground">{coupon.isActive ? "On" : "Off"}</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Sales page & member page ─────────────────────────────────────────────────

export function MembershipPagesPanel({ membershipId }: { membershipId: number }) {
  const { data, isLoading } = trpc.membershipExtras.getPages.useQuery({ membershipId });
  const builder = (page: "sales" | "member") => `/products/memberships/${membershipId}/page-builder?page=${page}`;
  const publicUrl = `${window.location.origin}/memberships/${membershipId}`;

  const card = (opts: { title: string; body: string; count: number; page: "sales" | "member"; previewHref: string }) => (
    <div className="rounded-lg border p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-medium">{opts.title}</h4>
        <Badge variant="outline" className="text-xs">
          {isLoading ? "…" : opts.count ? `${opts.count} block${opts.count === 1 ? "" : "s"}` : "Not built yet"}
        </Badge>
      </div>
      <p className="text-sm text-muted-foreground">{opts.body}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" className="gap-1.5" onClick={() => { window.location.href = builder(opts.page); }}>
          <Pencil className="h-3.5 w-3.5" /> Open builder
        </Button>
        <Button size="sm" variant="outline" className="gap-1.5" asChild>
          <a href={opts.previewHref} target="_blank" rel="noopener noreferrer"><Eye className="h-3.5 w-3.5" /> Preview</a>
        </Button>
      </div>
    </div>
  );

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h3 className="font-semibold">Sales and member pages</h3>
        <p className="text-sm text-muted-foreground mt-1">
          Both pages live at one address. Visitors see the sales page; signed-in active members see the member page.
        </p>
        <div className="mt-3 flex items-center gap-2">
          <Input readOnly value={publicUrl} className="font-mono text-xs" onFocus={e => e.currentTarget.select()} />
          <Button
            size="sm"
            variant="outline"
            onClick={() => { navigator.clipboard?.writeText(publicUrl); toast.success("Link copied"); }}
          >
            Copy
          </Button>
          <Button size="sm" variant="ghost" asChild>
            <a href={publicUrl} target="_blank" rel="noopener noreferrer" aria-label="Open public page"><ExternalLink className="h-4 w-4" /></a>
          </Button>
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {card({
          title: "Sales page",
          body: "What visitors see before joining. Its buttons take buyers to checkout.",
          count: data?.salesBlocks.length ?? 0,
          page: "sales",
          previewHref: `/memberships/${membershipId}?preview=admin`,
        })}
        {card({
          title: "Member page",
          body: "What members see after joining: a welcome, how to get started, and links to what's included.",
          count: data?.memberBlocks.length ?? 0,
          page: "member",
          previewHref: `/memberships/${membershipId}?preview=admin&view=member`,
        })}
      </div>
    </div>
  );
}

// ─── Stripe sync ──────────────────────────────────────────────────────────────

export function MembershipStripeSync({ membershipId }: { membershipId: number }) {
  const utils = trpc.useUtils();
  const sync = trpc.membershipExtras.syncStripe.useMutation({
    onSuccess: r => {
      utils.lms.memberships.getMembers.invalidate({ membershipId });
      if (r.errors) toast.error(`Synced with ${r.errors} error${r.errors === 1 ? "" : "s"}`);
      else toast.success(r.checked ? "Members are in sync with Stripe" : "No Stripe subscriptions found for this membership");
    },
    onError: e => toast.error(e.message),
  });
  const r = sync.data;

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div>
        <h3 className="font-semibold">Sync with Stripe</h3>
        <p className="text-sm text-muted-foreground mt-1">
          Stripe normally updates member access automatically. If a renewal, cancellation or failed payment didn't
          show up here, sync to re-check every subscription for this membership in your school's Stripe account.
          Members whose subscription has ended lose access; active subscribers keep or regain it. Refunded or
          disputed purchases stay removed.
        </p>
      </div>
      <Button onClick={() => sync.mutate({ membershipId })} disabled={sync.isPending} className="gap-1.5">
        {sync.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
        Sync now
      </Button>
      {r && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { label: "Checked", value: r.checked },
              { label: "Active", value: r.active },
              { label: "Ended", value: r.ended },
              { label: "Problems", value: r.errors + r.skipped },
            ].map(s => (
              <div key={s.label} className="rounded-lg border p-3 text-center">
                <div className="text-xl font-semibold">{s.value}</div>
                <div className="text-xs text-muted-foreground">{s.label}</div>
              </div>
            ))}
          </div>
          {r.details.some(d => !d.result.startsWith("Stripe status")) && (
            <ul className="space-y-1 text-sm">
              {r.details.filter(d => !d.result.startsWith("Stripe status")).map((d, i) => (
                <li key={i} className="text-red-700">User #{d.userId}: {d.result}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
