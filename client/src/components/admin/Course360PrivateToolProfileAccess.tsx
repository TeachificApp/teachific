import { useId, useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { Course360PrivateTool, Course360PrivateToolProfileMode } from "@shared/course360PublicOffering";

type ActiveMode = Exclude<Course360PrivateToolProfileMode, "disabled">;

/** Query-bearing child never mounts for school admins or learners. Server checks
 * persisted actor role, selected school and membership again in its transaction. */
export function Course360PrivateToolProfileAccess({ userId }: { userId: number }) {
  const { user, loading, error } = useAuth();
  if (loading || error || (user?.role !== "site_owner" && user?.role !== "site_admin")) return null;
  return <PlatformPrivateToolAccess key={userId} userId={userId} />;
}

function PlatformPrivateToolAccess({ userId }: { userId: number }) {
  const id = useId();
  const [notice, setNotice] = useState("");
  const [choices, setChoices] = useState<Partial<Record<string, ActiveMode>>>({});
  const query = trpc.adminUser.getProfileAppAccess.useQuery({ userId }, { retry: false, staleTime: 0 });
  const mutation = trpc.adminUser.setProfileAppAccess.useMutation({
    onSuccess: async () => {
      setChoices({});
      setNotice("Private tool policy saved. School role unchanged.");
      await query.refetch();
    },
    onError: async () => {
      setChoices({}); setNotice("");
      // Never automatically retry a rejected grant against a different school.
      await query.refetch();
    },
  });
  const save = (product: Course360PrivateTool, mode: Course360PrivateToolProfileMode) => {
    if (!query.data || query.data.targetUserId !== userId || query.isFetching || mutation.isPending) return;
    setNotice("");
    mutation.mutate({ userId, orgId: query.data.orgId, product, mode });
  };
  const copyPaymentLink = async (product: Course360PrivateTool) => {
    // Fixed main origin and private route, no tenant redirect, token, email or
    // org parameter. Recipient must sign in and select the approved school.
    const link = `https://course360.app/${product}`;
    try { await navigator.clipboard.writeText(link); setNotice("Payment request link copied. No email was sent."); }
    catch { setNotice(`Copy this payment request link: ${link}. No email was sent.`); }
  };
  const disabled = mutation.isPending || query.isFetching;
  const data = query.data;
  return (
    <section aria-labelledby={`${id}-title`} className="rounded-xl border border-[#4ad9e0] bg-white p-5 shadow-sm space-y-4 text-gray-800">
      <div>
        <h3 id={`${id}-title`} className="text-sm font-semibold text-[#0b1d35]">Private creation tools</h3>
        <p className="mt-1 text-xs text-gray-600">Platform administrators only. These settings apply to this user in your selected active school only, not their other schools.</p>
      </div>
      {query.isLoading && <p role="status" className="text-sm text-gray-600">Loading private tool access…</p>}
      {query.isError ? (
        <div role="alert" className="space-y-2 text-sm text-red-700">
          <p>Private tool access could not be loaded. {query.error.message}</p>
          <Button type="button" size="sm" variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Retry private tool access</Button>
        </div>
      ) : data && data.targetUserId === userId ? (
        <>
          <p className="rounded-lg bg-[#eaf9fb] px-3 py-2 text-sm text-[#0b1d35]">School: <strong>{data.orgName}</strong> (#{data.orgId}) · User #{data.targetUserId}</p>
          <fieldset disabled={disabled} aria-describedby={`${id}-scope`} className="space-y-4">
            <legend className="sr-only">Private Web tool approval for this user and school</legend>
            {(["studio", "creator"] as const).map(product => {
              const mode = product === "studio" ? data.studioMode : data.creatorWebMode;
              const enabled = mode !== "disabled";
              const choice = enabled ? mode : choices[`${data.orgId}:${product}`] ?? "complimentary";
              const label = product === "studio" ? "Studio Web" : "Creator Web";
              return (
                <div key={product} className="space-y-2 rounded-lg border border-gray-100 p-3">
                  <div className="flex items-center justify-between gap-4">
                    <Label htmlFor={`${id}-${product}`} className="text-sm">{label} access</Label>
                    <Switch className="data-[state=checked]:bg-[#24abbc] focus-visible:ring-[#0b1d35]" id={`${id}-${product}`} checked={enabled} disabled={disabled} onCheckedChange={value => save(product, value ? choice : "disabled")} />
                  </div>
                  <Label htmlFor={`${id}-${product}-mode`} className="block text-xs text-gray-600">{label} activation mode</Label>
                  <select id={`${id}-${product}-mode`} value={choice} disabled={disabled} className="w-full rounded-md border border-gray-300 bg-white p-2 text-sm focus-visible:outline-[#0b1d35]" onChange={event => {
                    const next = event.target.value as ActiveMode;
                    if (enabled) save(product, next);
                    else setChoices(current => ({ ...current, [`${data.orgId}:${product}`]: next }));
                  }}>
                    <option value="complimentary">Activate without payment</option>
                    <option value="payment_required">Require payment before activation</option>
                  </select>
                  <p className="text-xs text-gray-600">{mode === "disabled" ? "Disabled — no private tool approval." : mode === "complimentary" ? "Complimentary — no payment required. School author permission still applies." : "Payment required — activation depends on a verified subscription. This approval alone does not activate the tool."}</p>
                  {mode === "payment_required" && <div className="space-y-2">
                    <Button type="button" size="sm" variant="outline" disabled={disabled} onClick={() => void copyPaymentLink(product)}>Copy {label} payment request link</Button>
                    <p className="text-xs text-gray-500">The recipient opens {`https://course360.app/${product}`}, signs in normally, and selects {data.orgName} (#{data.orgId}). No email is sent and this link does not grant access or switch schools.</p>
                  </div>}
                </div>
              );
            })}
          </fieldset>
          <p id={`${id}-scope`} className="text-xs leading-relaxed text-gray-600">Off by default. Each switch reflects only an explicit platform-admin profile approval for this school and user. Existing paid access, school plans, and other manual grants do not initialize these switches. Enabling a tool does not promote the user's LMS school role; existing school author permission is still required. Creator Desktop is not granted. No subscription or billing record is changed. Payment-required approval is not complimentary access.</p>
          {query.isFetching && <p role="status" className="text-xs text-gray-600">Refreshing selected-school access…</p>}
        </>
      ) : null}
      {mutation.isPending && <p role="status" className="text-sm text-[#0b1d35]">Saving private tool policy…</p>}
      {mutation.isError && <p role="alert" className="text-sm text-red-700">Private tool policy was not saved. {mutation.error.message} Reloaded the selected-school state; review it before trying again.</p>}
      {notice && <p role="status" className="text-sm text-[#0b1d35]">{notice}</p>}
    </section>
  );
}
