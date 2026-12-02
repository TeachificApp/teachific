import { course360AppPurchasePrice } from "@shared/course360AppPurchaseIntent";
import { formatCourse360Dollars } from "@shared/course360PriceDisplay";
import { Course360AppBillingRecovery } from "./Course360AppBillingRecovery";

/** Only the public Web offer; the original multi-mode selector remains retained separately. */
export function Course360QuizWebOfferSelection({ interval, onInterval }: {
  interval: "monthly" | "annual"; onInterval: (interval: "monthly" | "annual") => void;
}) {
  return <section className="rounded-2xl border border-[#24abbc]/30 bg-white/5 p-6 space-y-4 text-white text-left" aria-label="Choose app access">
    <h3 className="text-lg font-semibold">Quiz Creator Web</h3>
    <div className="flex flex-wrap gap-4 items-end">
      <p className="py-2 font-semibold">Browser-based quiz authoring</p>
      <label className="space-y-1">Billing interval
        <select className="block min-h-[44px] max-w-full rounded-lg bg-[#0b1d35] border border-white/30 p-2 text-white" value={interval} onChange={event => onInterval(event.target.value === "annual" ? "annual" : "monthly")}>
          <option value="monthly">Monthly</option><option value="annual">Annual</option>
        </select>
      </label>
      <p className="font-semibold py-2">{formatCourse360Dollars(course360AppPurchasePrice({ app: "quiz_creator", tier: "web", interval }))}/{interval === "monthly" ? "month" : "year"}</p>
    </div>
    <p className="text-sm text-[#4ad9e0]" role="status">All purchase buttons on this page use Quiz Creator Web and the selected billing interval.</p>
    <div className="rounded-lg border border-amber-300/30 p-3 text-sm text-amber-100" aria-label="Purchase clarification">
      <p><strong>Purchase clarification — applies before payment:</strong> The 14-day trial requires a payment method and server-confirmed eligibility. Cancel before renewal; monthly renews monthly and annual is billed upfront. Review the actual checkout disclosure before authorizing payment.</p>
      <p className="mt-2">Web authoring permits 20 questions per quiz. Native enrolled delivery has a 500-question snapshot ceiling and currently excludes branching/draw. AI generates up to 20 multiple-choice/true-false questions from a topic plus public URL, not arbitrary document input. Direct encrypted server import is not supported.</p>
      <p className="mt-2">Quiz Creator is a separate paid add-on, not included automatically with an LMS school plan. School storage, team access and LMS plan limits remain separate.</p>
    </div>
    <Course360AppBillingRecovery app="quiz_creator" />
  </section>;
}
