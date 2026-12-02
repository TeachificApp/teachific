import { useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { course360AppPurchasePrice, course360AppPurchaseLoginPath, readCourse360AppPurchaseIntent, type Course360PurchaseApp, type Course360PurchaseTier } from "@shared/course360AppPurchaseIntent";
import { formatCourse360Dollars } from "@shared/course360PriceDisplay";
import { Course360AppBillingRecovery } from "./Course360AppBillingRecovery";
import { Course360CheckoutConsent } from "./Course360CheckoutConsent";
import { useCourse360CheckoutConsent } from "@/hooks/useCourse360CheckoutConsent";
import { isCourse360StripeCheckoutUrl } from "./Course360CrossToolCheckout";
import type { Course360CheckoutAcknowledgement } from "@shared/course360CheckoutConsent";
import { course360IsPublicAppPurchase } from "@shared/course360PublicOffering";
import { course360PublicAppTier } from "@/lib/course360PublicAppModes";

/** Additional SKU panel; existing marketing cards/copy/amounts remain untouched. */
export function Course360AppSkuSelector({ app }: { app: Course360PurchaseApp }) {
  // Keep the legacy selector reversible, but do not mount even its query/consent
  // hooks for a private app injected by an old page, link, or saved intent.
  if (!course360IsPublicAppPurchase(app)) return null;
  return <Course360PublicAppSkuSelector app={app} />;
}

function Course360PublicAppSkuSelector({ app }: { app: Course360PurchaseApp }) {
  const { user } = useAuth();
  const [initial] = useState(() => readCourse360AppPurchaseIntent(app, window.location.search));
  const [selectedTier, setSelectedTier] = useState<Course360PurchaseTier>(course360PublicAppTier(app, initial?.tier ?? "desktop"));
  const tier = course360PublicAppTier(app, selectedTier);
  const setTier = (value: Course360PurchaseTier) => setSelectedTier(course360PublicAppTier(app, value));
  const [interval, setInterval] = useState<"monthly" | "annual">(initial?.interval ?? "monthly");
  const [busy, setBusy] = useState(false);
  const studio = trpc.billing.createStudioSingleCheckout.useMutation();
  const creator = trpc.billing.createCreatorSingleCheckout.useMutation();
  const quiz = trpc.billing.createQuizCreatorCheckout.useMutation();
  const intent = { app, tier, interval };
  const consent = useCourse360CheckoutConsent(user ? { target: "standalone", product: app, selection: tier, interval, origin: window.location.origin } : null);
  const lock = useRef(false);
  const [error, setError] = useState<string | null>(null);
  async function purchase() {
    if (!user) { window.location.assign(course360AppPurchaseLoginPath(intent)); return; }
    if (lock.current || !consent.accepted) return;
    lock.current = true;
    setBusy(true);
    try {
      setError(null);
      const billingAcknowledgement = await consent.prepare();
      const input = { accessTier: tier, interval, origin: window.location.origin, billingAcknowledgement };
      const mutation = app === "studio" ? studio : app === "creator" ? creator : quiz;
      const submit = mutation.mutateAsync as (payload: { accessTier: Course360PurchaseTier; interval: "monthly" | "annual"; origin: string; billingAcknowledgement: Course360CheckoutAcknowledgement }) => ReturnType<typeof mutation.mutateAsync>;
      const result = await submit(input);
      if (!isCourse360StripeCheckoutUrl(result.checkoutUrl)) throw new Error("Secure app checkout did not return a safe Stripe URL.");
      window.location.assign(result.checkoutUrl);
    } catch (error) { const message = error instanceof Error ? error.message : "App checkout is unavailable."; setError(message); toast.error(message); lock.current = false; setBusy(false); }
  }
  return <section className="rounded-2xl border border-teal-400/30 bg-white/5 p-6 space-y-4 text-white" aria-label="Choose app access">
    <h3 className="text-lg font-semibold">{app === "quiz_creator" ? "Quiz Creator Web" : "Choose Web, Desktop, or Web + Desktop"}</h3>
    <div className="flex flex-wrap gap-4 items-end">
      <label className="space-y-1">App access
        <select disabled={busy} className="block rounded-lg bg-slate-900 border border-white/30 p-2 text-white" value={tier} onChange={event => setTier(event.target.value as Course360PurchaseTier)}>
          <option value="web">Web</option>{app !== "quiz_creator" && <><option value="desktop">Desktop</option><option value="bundle">Bundle — Web + Desktop</option></>}
        </select>
      </label>
      <label className="space-y-1">Billing interval
        <select disabled={busy} className="block rounded-lg bg-slate-900 border border-white/30 p-2 text-white" value={interval} onChange={event => setInterval(event.target.value as "monthly" | "annual")}>
          <option value="monthly">Monthly</option><option value="annual">Annual</option>
        </select>
      </label>
      <p className="font-semibold py-2">{formatCourse360Dollars(course360AppPurchasePrice(intent))}/{interval === "monthly" ? "month" : "year"}</p>
      <Button className="bg-teal-700 hover:bg-teal-800 text-white" disabled={busy || (!!user && (!consent.accepted || consent.loading))} onClick={purchase}>{busy ? "Opening checkout…" : user ? "Continue with selected app access" : "Sign in to continue with selected app access"}</Button>
    </div>
    {user && <Course360CheckoutConsent consent={consent} disabled={busy} />}
    {error && <p role="alert" className="text-red-200">{error}</p>}
    {initial && <p role="status" className="text-sm text-teal-200">Your selected app access and billing interval have been restored. Review them before continuing.</p>}
    <Course360AppBillingRecovery app={app} />
  </section>;
}
