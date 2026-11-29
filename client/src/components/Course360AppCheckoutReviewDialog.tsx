import { useRef, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Course360CheckoutConsent } from "./Course360CheckoutConsent";
import { useCourse360CheckoutConsent } from "@/hooks/useCourse360CheckoutConsent";
import type { Course360PurchaseApp, Course360PurchaseTier } from "@shared/course360AppPurchaseIntent";
import type { Course360CheckoutAcknowledgement } from "@shared/course360CheckoutConsent";
export function Course360AppCheckoutReviewDialog({ open, onOpenChange, app, tier, interval, onSubmit }: {
  open: boolean; onOpenChange: (open: boolean) => void; app: Course360PurchaseApp;
  tier: Course360PurchaseTier; interval: "monthly" | "annual";
  onSubmit: (input: { accessTier: Course360PurchaseTier; interval: "monthly" | "annual"; origin: string; billingAcknowledgement: Course360CheckoutAcknowledgement }) => Promise<unknown>;
}) {
  const consent = useCourse360CheckoutConsent(open ? { target: "standalone", product: app, selection: tier, interval, origin: window.location.origin } : null);
  const lock = useRef(false), [pending, setPending] = useState(false), [error, setError] = useState<string | null>(null);
  async function submit() {
    if (lock.current || !consent.accepted) return;
    lock.current = true; setPending(true); setError(null);
    try { const billingAcknowledgement = await consent.prepare(); await onSubmit({ accessTier: tier, interval, origin: window.location.origin, billingAcknowledgement }); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Secure Checkout is unavailable."); }
    finally { lock.current = false; setPending(false); }
  }
  return <Dialog open={open} onOpenChange={next => { if (!lock.current) { setError(null); onOpenChange(next); } }}>
    <DialogContent className="bg-white text-slate-900 max-h-[90dvh] overflow-y-auto" showCloseButton={!pending} onEscapeKeyDown={event => { if (lock.current) event.preventDefault(); }} onInteractOutside={event => { if (lock.current) event.preventDefault(); }}>
      <DialogHeader><DialogTitle>Review app Checkout</DialogTitle><DialogDescription>Review the server-confirmed price, selected access mode, card, trial and automatic-renewal terms. No checkout starts until you explicitly agree.</DialogDescription></DialogHeader>
      <Course360CheckoutConsent consent={consent} disabled={pending} />
      {error && <p role="alert" className="text-red-800 text-sm">{error}</p>}
      <div className="flex flex-col-reverse sm:flex-row justify-end gap-3"><button type="button" disabled={pending} onClick={() => { setError(null); onOpenChange(false); }} className="rounded border px-4 py-2">Cancel / keep selected offer</button><button type="button" disabled={pending || !consent.accepted || consent.loading} onClick={() => void submit()} className="rounded bg-teal-700 text-white px-4 py-2 disabled:opacity-50">{pending ? "Checking reviewed terms…" : "Continue to reviewed app Checkout"}</button></div>
    </DialogContent>
  </Dialog>;
}
