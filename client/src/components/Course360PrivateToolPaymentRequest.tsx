import { useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { useCourse360CheckoutConsent } from "@/hooks/useCourse360CheckoutConsent";
import { Course360CheckoutConsent } from "./Course360CheckoutConsent";
import { isCourse360StripeCheckoutUrl } from "./Course360CrossToolCheckout";
import { COURSE360_PRICES } from "@shared/course360Pricing";
import { formatCourse360Dollars } from "@shared/course360PriceDisplay";
import type { Course360PrivateTool } from "@shared/course360PublicOffering";

/** Mounted ONLY after the server confirms this exact profile's payment-required approval. */
export function Course360PrivateToolPaymentRequest({ app, orgId, retry, navigateToCheckout = url => window.location.assign(url) }: { app: Course360PrivateTool; orgId: number; retry: () => void; navigateToCheckout?: (url: string) => void }) {
  const [interval, setInterval] = useState<"monthly" | "annual">("monthly");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = useRef(false);
  const mounted = useRef(true);
  const identity = `${app}:${orgId}:${interval}`;
  const current = useRef(identity); current.current = identity;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const studio = trpc.billing.createStudioSingleCheckout.useMutation();
  const creator = trpc.billing.createCreatorSingleCheckout.useMutation();
  const consent = useCourse360CheckoutConsent({ target: "standalone", product: app, selection: "web", interval, origin: window.location.origin, orgId });
  const label = app === "studio" ? "Studio" : "Creator Web";
  async function pay() {
    if (locked.current || !consent.accepted || !consent.quote || consent.quote.trialDays !== 0 || !Number.isSafeInteger(orgId) || orgId < 1) return;
    locked.current = true; setPending(true); setError(null);
    try {
      const billingAcknowledgement = await consent.prepare();
      if (!mounted.current || current.current !== identity) throw new Error("School or payment selection changed. Reload the approved request.");
      const input = { accessTier: "web" as const, interval, origin: window.location.origin, orgId, billingAcknowledgement };
      const result = app === "studio" ? await studio.mutateAsync(input) : await creator.mutateAsync(input);
      if (!mounted.current || current.current !== identity) throw new Error("School or payment selection changed. Reload the approved request.");
      if (!isCourse360StripeCheckoutUrl(result.checkoutUrl)) throw new Error("Secure checkout did not return a trusted Stripe destination.");
      navigateToCheckout(result.checkoutUrl);
    } catch (failure) {
      locked.current = false;
      if (mounted.current) { setError(failure instanceof Error ? failure.message : "Payment request is unavailable. Reload your school profile access."); setPending(false); }
    }
  }
  return <main className="min-h-screen bg-[#0b1d35] text-white p-6 sm:p-10">
    <section className="mx-auto max-w-2xl space-y-5 rounded-2xl border border-[#24abbc]/30 p-6" aria-labelledby="private-payment-heading">
      <p className="text-sm font-semibold text-[#4ad9e0]">Course360™ · Administrator-approved request</p>
      <h1 id="private-payment-heading" className="text-2xl font-bold">Payment required before activation</h1>
      <p>Your platform administrator approved {label} for your profile in school #{orgId}. Access remains inactive until the server verifies a current paid Web subscription for this same school and profile.</p>
      <p className="text-sm text-white/70">This is a private payment request, not a public signup or upgrade offer. A trial, payment return link or pending payment does not activate the tool.</p>
      <label className="block space-y-2">Billing interval
        <select value={interval} disabled={pending} onChange={event => setInterval(event.target.value as "monthly" | "annual")} className="block w-full rounded-lg border border-white/30 bg-[#0b1d35] p-3">
          <option value="monthly">Monthly</option><option value="annual">Annual</option>
        </select>
      </label>
      <p className="text-lg font-semibold">{formatCourse360Dollars(COURSE360_PRICES[`${app}_web`][interval])} USD / {interval === "annual" ? "year" : "month"}</p>
      <div className="[&>section]:border-[#4ad9e0] [&>section]:bg-[#eaf9fb] [&_input]:accent-[#0b1d35] [&_button:focus-visible]:outline-[#0b1d35]"><Course360CheckoutConsent consent={consent} disabled={pending} /></div>
      {consent.quote && consent.quote.trialDays !== 0 && <p role="alert" className="text-red-200">Private activation requires payment with no introductory trial. Reload current billing terms or contact your administrator.</p>}
      {error && <p role="alert" className="text-red-200">{error}</p>}
      <button type="button" disabled={pending || consent.loading || !consent.accepted || !consent.quote || consent.quote.trialDays !== 0} onClick={() => { void pay(); }} className="min-h-11 rounded-lg bg-[#24abbc] px-4 py-3 font-semibold text-[#0b1d35] disabled:opacity-50">{pending ? "Opening secure payment…" : "Pay to activate approved Web access"}</button>
      <div className="flex flex-wrap gap-4 text-sm">
        <button type="button" disabled={pending} className="underline" onClick={retry}>Check activation status</button>
        <a href={`/${app}/billing`} className="underline">Existing billing and payment history</a>
        <a href="/lms" className="underline">Back to LMS</a>
      </div>
      <p className="text-sm text-white/70">Your saved projects and main-account Media Library are preserved. Changing schools requires a separate administrator approval.</p>
      <a href="https://www.soundmedianow.com" target="_blank" rel="noreferrer" className="inline-block text-sm text-white/70 underline">Designed by SoundMedia, Inc.</a>
    </section>
  </main>;
}
