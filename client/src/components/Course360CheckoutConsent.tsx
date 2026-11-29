import { useId } from "react";
import type { Course360CheckoutConsentState } from "@/hooks/useCourse360CheckoutConsent";
export function Course360CheckoutConsent({ consent, disabled = false }: { consent: Course360CheckoutConsentState; disabled?: boolean }) {
  const id = useId(), quote = consent.quote;
  const money = (cents: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
  return <section aria-label="Current server billing terms" className="rounded-lg border border-teal-400/40 bg-teal-50 text-slate-900 p-4 space-y-3 text-sm min-w-0 break-words">
    <h3 className="font-semibold">Review current billing terms before Checkout</h3>
    <p>This disclosure is for your platform purchase, not a school student's course purchase. Existing marketing prices do not confirm trial eligibility.</p>
    {!quote && <p>Load fresh server billing terms for these exact checkout details.</p>}
    {quote && <>
      <p className="font-semibold">{quote.label} · {money(quote.recurringAmountCents)} USD / {quote.interval === "annual" ? "year" : "month"}</p>
      <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div><dt className="font-semibold">Card</dt><dd>A card is required at secure Stripe Checkout.</dd></div>
        <div><dt className="font-semibold">Trial</dt><dd>{quote.trialDays === 14 ? "Card-required 14-day trial confirmed for these details." : "No introductory trial is available for these details."}</dd></div>
        <div><dt className="font-semibold">First charge</dt><dd>{quote.firstChargeTiming === "after_trial" ? `Base amount due now: ${money(quote.amountDueNowCents)} USD. First recurring charge: ${money(quote.recurringAmountCents)} USD after the 14-day trial starts at Checkout.` : `First base charge: ${money(quote.amountDueNowCents)} USD at Checkout.`}</dd></div>
        <div><dt className="font-semibold">Automatic renewal</dt><dd>{money(quote.recurringAmountCents)} USD {quote.interval === "annual" ? "each year, billed all at once (not monthly installments)" : "each month"}, unless cancelled before renewal.</dd></div>
      </dl>
      <p>Stripe confirms applicable taxes, any permitted discount, the final total and exact first-charge date before payment confirmation. Loading terms does not start a trial or create an account. This does not change abandoned-trial, refund or dispute policy.</p>
      <label htmlFor={id} className="flex items-start gap-3 leading-relaxed">
        <input id={id} type="checkbox" checked={consent.accepted} disabled={disabled || consent.loading || quote.expiresAt <= Date.now()} onChange={event => consent.setAccepted(event.target.checked)} className="mt-1 accent-teal-700" />
        <span>I explicitly accept these current card, trial, first-charge and automatic-renewal terms for this exact purchase.</span>
      </label>
    </>}
    {consent.error && <p role="alert" className="text-red-800">{consent.error}</p>}
    {consent.loading && <p role="status">Checking current billing terms…</p>}
    <button type="button" disabled={disabled || !consent.canLoad} onClick={() => void consent.reload()} className="font-semibold underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700 disabled:opacity-50">{quote ? "Reload billing terms" : "Load billing terms"}</button>
  </section>;
}
