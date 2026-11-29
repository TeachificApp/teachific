import { useEffect, useState } from "react";
export type Course360QuestionBankMergeReviewItem = {
  questionId: string; reviewHash: string; existing: unknown; choices: unknown[]; tags: unknown[];
  proposed: unknown; proposedChoices: unknown; proposedTarget: { folderId: number | null; tagIds: number[] };
};
export type Course360QuestionBankMergeApproval = { questionId: string; reviewHash: string };
export function Course360QuestionBankMergeReview({ reviews, busy, error, draftChanged, onApprove, onReload, onCancel }: {
  reviews: Course360QuestionBankMergeReviewItem[]; busy: boolean; error: string | null; draftChanged: boolean;
  onApprove: (approvals: Course360QuestionBankMergeApproval[]) => void; onReload: () => void; onCancel: () => void;
}) {
  const fingerprint = JSON.stringify(reviews.map(row => [row.questionId, row.reviewHash]));
  const [checked, setChecked] = useState<string[]>([]);
  useEffect(() => setChecked([]), [fingerprint]);
  const allReviewed = reviews.length > 0 && reviews.every(row => checked.includes(row.reviewHash));
  const display = (value: unknown) => JSON.stringify(value, null, 2) ?? "Not set";
  return <section aria-label="Exact Question Bank replacement review" className="space-y-4 min-w-0">
    <h3 className="font-semibold">Review existing versus proposed questions</h3>
    <p className="text-sm">Nothing has been overwritten. Default export keeps existing content. Replacement is permitted only after you review and explicitly approve this exact saved snapshot.</p>
    {draftChanged && <p role="alert" className="text-amber-900">Your editor draft changed. It is retained. Cancel this review, then use Sync selected questions to save and review the new draft. Reloading the saved preview never replaces or saves your editor draft.</p>}
    {reviews.map(row => <article key={`${row.questionId}:${row.reviewHash}`} className="rounded-lg border p-3 space-y-3 min-w-0">
      <h4 className="font-semibold">Question {row.questionId}</h4>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
        <div className="min-w-0"><h5 className="font-semibold">Existing Question Bank content</h5>
          <p className="text-xs">Question, media, options, points, feedback and saved native data</p><pre className="whitespace-pre-wrap break-all text-xs bg-slate-50 text-slate-900 p-2 rounded">{display(row.existing)}</pre>
          <h6 className="font-semibold text-sm">Existing answers</h6><pre className="whitespace-pre-wrap break-all text-xs">{display(row.choices)}</pre>
          <h6 className="font-semibold text-sm">Existing tags</h6><pre className="whitespace-pre-wrap break-all text-xs">{display(row.tags)}</pre>
        </div>
        <div className="min-w-0"><h5 className="font-semibold">Proposed saved QuizMaker content</h5>
          <p className="text-xs">Question, media, options, points, feedback and native settings</p><pre className="whitespace-pre-wrap break-all text-xs bg-teal-50 text-slate-900 p-2 rounded">{display(row.proposed)}</pre>
          <h6 className="font-semibold text-sm">Proposed answers</h6><pre className="whitespace-pre-wrap break-all text-xs">{display(row.proposedChoices)}</pre>
          <h6 className="font-semibold text-sm">Proposed folder and tags</h6><pre className="whitespace-pre-wrap break-all text-xs">{display(row.proposedTarget)}</pre>
        </div>
      </div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={checked.includes(row.reviewHash)} disabled={busy || draftChanged} onChange={event => setChecked(current => event.target.checked ? [...current, row.reviewHash] : current.filter(hash => hash !== row.reviewHash))} className="mt-1 accent-teal-700" />I reviewed question {row.questionId}, its answers, tags and options in this exact snapshot.</label>
    </article>)}
    {error && <p role="alert" className="text-red-800 text-sm">{error}</p>}
    {busy && <p role="status">Checking the exact saved review snapshot…</p>}
    <div className="flex flex-col sm:flex-row flex-wrap gap-2">
      <button type="button" disabled={busy} onClick={onCancel} className="rounded border px-3 py-2 text-sm">Cancel review / retain existing questions</button>
      <button type="button" disabled={busy} onClick={() => { setChecked([]); onReload(); }} className="rounded border px-3 py-2 text-sm">Reload saved preview / keep editor draft</button>
      <button type="button" disabled={busy || draftChanged || !allReviewed} onClick={() => { if (!busy && !draftChanged && allReviewed) { setChecked([]); onApprove(reviews.map(({ questionId, reviewHash }) => ({ questionId, reviewHash }))); } }} className="org-primary-button rounded px-3 py-2 text-sm disabled:opacity-50">Approve reviewed replacements and sync</button>
    </div>
  </section>;
}
