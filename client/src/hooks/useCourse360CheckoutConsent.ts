import { useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { course360CheckoutDisclosureSchema, course360CheckoutRequestIdentity, type Course360CheckoutAcknowledgement, type Course360CheckoutDisclosure, type Course360CheckoutDisclosureRequest } from "@shared/course360CheckoutConsent";

/** Narrow forward mount contract. No fetch/provider fallback if the route is absent. */
type DisclosureApi = { getCheckoutDisclosure: { useMutation: () => { mutateAsync: (request: Course360CheckoutDisclosureRequest) => Promise<unknown> } } };
export function useCourse360CheckoutConsent(request: Course360CheckoutDisclosureRequest | null) {
  const api = (trpc.billing as unknown as DisclosureApi).getCheckoutDisclosure.useMutation();
  const signature = request ? course360CheckoutRequestIdentity(request) : "";
  const [quote, setQuote] = useState<Course360CheckoutDisclosure | null>(null);
  const [acceptedHash, setAcceptedHash] = useState<string | null>(null);
  const [loading, setLoading] = useState(false), [error, setError] = useState<string | null>(null);
  const current = useRef(signature), generation = useRef(0), busy = useRef(false);
  current.current = signature;
  const validQuote = quote && signature && course360CheckoutRequestIdentity(quote.request) === signature ? quote : null;
  const accepted = !!validQuote && acceptedHash === validQuote.disclosureHash && validQuote.expiresAt > Date.now();
  useEffect(() => { generation.current++; busy.current = false; setLoading(false); setQuote(null); setAcceptedHash(null); setError(null); }, [signature]);
  useEffect(() => {
    if (!validQuote) return;
    const timer = window.setTimeout(() => { setAcceptedHash(null); setError("Billing terms expired. Reload and explicitly accept fresh terms."); }, Math.max(0, validQuote.expiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [validQuote]);
  async function readFresh() {
    if (!request || !signature) throw new Error("Complete checkout details before loading billing terms.");
    const fresh = course360CheckoutDisclosureSchema.parse(await api.mutateAsync(request));
    if (current.current !== signature || course360CheckoutRequestIdentity(fresh.request) !== signature || fresh.expiresAt <= Date.now()) throw new Error("Checkout details or billing terms changed. Reload billing terms.");
    return fresh;
  }
  async function reload() {
    if (busy.current) return;
    busy.current = true; const run = ++generation.current; setLoading(true); setError(null); setAcceptedHash(null);
    try { const fresh = await readFresh(); if (generation.current === run) setQuote(fresh); }
    catch (failure) { if (generation.current === run) { setQuote(null); setError(failure instanceof Error ? failure.message : "Billing terms unavailable."); } }
    finally { if (generation.current === run) { busy.current = false; setLoading(false); } }
  }
  async function prepare(): Promise<Course360CheckoutAcknowledgement> {
    if (busy.current || !validQuote || !accepted) throw new Error("Review current billing terms and explicitly accept them before Checkout.");
    busy.current = true; const run = ++generation.current; setLoading(true); setError(null);
    try {
      const fresh = await readFresh();
      if (generation.current !== run) throw new Error("Checkout details changed. Reload billing terms.");
      if (fresh.disclosureHash !== validQuote.disclosureHash) {
        setQuote(fresh); setAcceptedHash(null);
        throw new Error("Billing price or trial eligibility changed. Review and explicitly accept the refreshed terms.");
      }
      // A new same-payload signature is safe only after deliberately accepting that exact disclosure.
      setQuote(fresh);
      return { version: 1, accepted: true, quoteToken: fresh.quoteToken, disclosureHash: fresh.disclosureHash };
    } catch (failure) { if (generation.current === run) setError(failure instanceof Error ? failure.message : "Billing terms unavailable."); throw failure; }
    finally { if (generation.current === run) { busy.current = false; setLoading(false); } }
  }
  return { quote: validQuote, accepted, setAccepted: (value: boolean) => setAcceptedHash(value && validQuote && !loading ? validQuote.disclosureHash : null), loading, error, reload, prepare, canLoad: !!request && !loading };
}
export type Course360CheckoutConsentState = ReturnType<typeof useCourse360CheckoutConsent>;
