import { COURSE360_PUBLIC_OFFERING } from "@shared/course360PublicOffering";
import { Button } from "@/components/ui/button";
import { Course360AppBillingRecovery } from "./Course360AppBillingRecovery";
import { course360AppPurchasePrice, type Course360PurchaseApp, type Course360PurchaseTier } from "@shared/course360AppPurchaseIntent";
import { formatCourse360Dollars } from "@shared/course360PriceDisplay";
import { Course360QuizWebOfferSelection } from "./Course360QuizWebOfferSelection";
import { course360PublicAppTier } from "@/lib/course360PublicAppModes";

export function Course360LaunchPaidToolsOfferSelection({ app, tier, onTier, interval, onInterval }: {
  app: Course360PurchaseApp; tier: Course360PurchaseTier; onTier: (tier: Course360PurchaseTier) => void;
  interval: "monthly" | "annual"; onInterval: (interval: "monthly" | "annual") => void;
}) {
  if (course360PublicAppTier(app, "desktop") === "web") return <Course360QuizWebOfferSelection interval={interval} onInterval={onInterval} />;
  return <section className="rounded-2xl border border-[#24abbc]/30 bg-white/5 p-6 space-y-4 text-white text-left" aria-label="Choose app access">
    <h3 className="text-lg font-semibold">Choose Web, Desktop, or Web + Desktop</h3>
    <div className="flex flex-wrap gap-4 items-end">
      <label className="space-y-1">App access
        <select className="block rounded-lg bg-[#0b1d35] border border-white/30 p-2 text-white" value={tier} onChange={event => onTier(event.target.value as Course360PurchaseTier)}>
          <option value="web">Web</option><option value="desktop">Desktop</option><option value="bundle">Bundle — Web + Desktop</option>
        </select>
      </label>
      <label className="space-y-1">Billing interval
        <select className="block rounded-lg bg-[#0b1d35] border border-white/30 p-2 text-white" value={interval} onChange={event => onInterval(event.target.value as "monthly" | "annual")}>
          <option value="monthly">Monthly</option><option value="annual">Annual</option>
        </select>
      </label>
      <p className="font-semibold py-2">{formatCourse360Dollars(course360AppPurchasePrice({ app, tier, interval }))}/{interval === "monthly" ? "month" : "year"}</p>
    </div>
    <p className="text-sm text-[#4ad9e0]" role="status">All purchase buttons on this page use the selected <strong>{tier === "bundle" ? "Bundle — Web + Desktop" : tier === "web" ? "Web" : "Desktop"}</strong> mode and billing interval. Web unlocks browser authoring; Desktop alone does not. Bundle includes both. Desktop release URLs are not installation or activation certification: confirm the supported signed installer with the owner before purchasing Desktop or Bundle.</p>
    <div className="rounded-lg border border-amber-300/30 p-3 text-sm text-amber-100" aria-label="Purchase clarification">
      <p><strong>Purchase clarification — applies before payment:</strong> the retained feature descriptions below do not override these current delivery and billing limits. The 14-day trial requires a payment method and is subject to server-confirmed eligibility. Cancel before renewal; monthly renews monthly and annual is billed upfront. Review the actual checkout disclosure before authorizing payment.</p>
      {app === "studio" && <p className="mt-2">Current Web processing uses up to 8 MiB input, 120 source seconds per render, 1080p/60 input and 720p/30 output, with a 16 MiB output ceiling. It does not currently deliver 4K rendered MP4. Up to ten highlights depend on sufficient transcript content; YouTube downloading is not supported. Camera and microphone recording await a narrow same-origin policy decision and deployed permission tests.</p>}
      {app === "creator" && <p className="mt-2">AI narration scripts are text, not generated audio. Collaboration, role-play, SAML and on-premise require a separately verified delivery agreement; xAPI remains coming soon. Recording requires Studio capture and browser permission certification, not an assumed Creator recorder. Native installers and limitless AI processing are not certified by this Web offer.</p>}
      {app === "quiz_creator" && <p className="mt-2">Web authoring permits 20 questions per quiz. Local file keys do not activate paid status. Native enrolled delivery has a 500-question snapshot ceiling and currently excludes branching/draw. AI generates up to 20 multiple-choice/true-false questions from a topic plus public URL, not arbitrary document input. Older encrypted files must be opened locally with their original key before cloud publishing; direct encrypted server import is not supported.</p>}
      {COURSE360_PUBLIC_OFFERING.studio ? <p className="mt-2">School plans include Studio Web where explicitly allowed, not Creator, Quiz or Desktop by assumption. School storage and team-seat policies are separate; enterprise unlimited seats/SAML/on-premise claims require owner verification rather than an automatic grant.</p> : <p className="mt-2">Quiz Creator is a separate paid add-on, not included automatically with an LMS school plan. School storage and team-seat policies are separate; enterprise unlimited seats/SAML/on-premise claims require owner verification rather than an automatic grant.</p>}
    </div>
    <Course360AppBillingRecovery app={app} />
  </section>;
}
