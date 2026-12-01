import { useQuizStore } from "../store/quizStore";
import { McqEditor } from "./editors/McqEditor";
import { TfEditor, FillBlankEditor, ShortAnswerEditor, ImageChoiceEditor } from "./editors/SimpleEditors";
import { HotspotEditor } from "./editors/HotspotEditor";
import { ImageLabelingEditor } from "./editors/ImageLabelingEditor";
import { ImageComparisonEditor } from "./editors/ImageComparisonEditor";
import { MatchingEditor } from "./editors/MatchingEditor";
import { OrderingEditor, DragWordsEditor, DropdownEditor, NumericEditor, LikertEditor, EssayEditor, DragDropEditor } from "./editors/AdvancedEditors";
import { BranchingEditor } from "./BranchingEditor";
import type { QuizQuestion, QuestionData, BranchRule } from "../types/quiz";
import { Upload, Trash2, Music, Video, Image, Palette, GitBranch } from "lucide-react";
import RichTextEditor from "@/components/RichTextEditor";
import { QuizQuestionLibraryMedia } from "./QuizQuestionLibraryMedia";

const TYPE_LABELS: Record<string, string> = {
  mcq: "Multiple Choice",
  tf: "True / False",
  matching: "Matching",
  hotspot: "Hotspot",
  image_labeling: "Image Labeling",
  image_comparison: "Image Comparison",
  fill_blank: "Fill in the Blank",
  short_answer: "Short Answer",
  image_choice: "Image Choice",
  ordering: "Sequence / Ordering",
  drag_drop: "Drag & Drop",
  drag_words: "Drag the Words",
  dropdown: "Select from Lists",
  numeric: "Numeric",
  likert: "Likert Scale",
  essay: "Essay",
};

function conditionalAnswerOptions(question: QuizQuestion) {
  if (question.type === "tf") {
    return [{ value: "true", label: "True" }, { value: "false", label: "False" }];
  }
  if (question.type === "mcq" || question.type === "image_choice") {
    const choices = (question.data as any)?.choices;
    return Array.isArray(choices)
      ? choices
        .filter((choice: any) => typeof choice?.id === "string" && choice.id)
        .map((choice: any) => ({ value: choice.id, label: choice.text || choice.id }))
      : [];
  }
  return [];
}

export function QuestionEditor() {
  const { quiz, activeQuestionId, updateQuestion, deleteQuestion } = useQuizStore();
  const question = quiz.questions.find((q) => q.id === activeQuestionId);

  if (!question) {
    return (
      <div className="flex-1 flex items-center justify-center text-gray-400">
        <div className="text-center">
          <div className="text-5xl mb-3">📝</div>
          <p className="text-sm">Select a question from the list, or add a new one</p>
        </div>
      </div>
    );
  }

  const update = (updates: Partial<QuizQuestion>) => updateQuestion(question.id, updates);
  const updateData = (data: QuestionData) => update({ data });
  const updateQuestionFeedback = (kind: "correct" | "incorrect", html: string) => {
    update({ feedback: { ...question.feedback, [kind]: html } });
  };
  const questionIndex = quiz.questions.findIndex((candidate) => candidate.id === question.id);
  const conditionalParents = quiz.questions.filter((candidate, index) =>
    index < questionIndex && conditionalAnswerOptions(candidate).length > 0,
  );
  const selectedConditionalParent = conditionalParents.find(
    (candidate) => candidate.id === question.showWhen?.parentQuestionId,
  );
  const conditionalAnswers = selectedConditionalParent ? conditionalAnswerOptions(selectedConditionalParent) : [];

  const uploadFile = (accept: string, callback: (url: string, name: string) => void) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = accept;
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => callback(reader.result as string, file.name);
      reader.readAsDataURL(file);
    };
    input.click();
  };

  const uploadStemImage = () => {
    uploadFile("image/*", (url, name) => update({ image: { url, alt: name } }));
  };

  const uploadAudio = () => {
    uploadFile("audio/*", (url) => update({ audio: { url, label: "Audio" } }));
  };

  const uploadVideo = () => {
    uploadFile("video/*", (url) => update({ video: { url, type: "file" } }));
  };

  const uploadFeedbackImage = () => {
    uploadFile("image/*", (url, name) => update({ feedbackImage: { url, alt: name } }));
  };

  const uploadFeedbackVideo = () => {
    uploadFile("video/*", (url) => update({ feedbackVideo: { url, type: "file" } }));
  };

  const uploadBackground = () => {
    uploadFile("image/*", (url) => update({ backgroundImageUrl: url }));
  };

  return (
    <div className="flex-1 overflow-y-auto p-6 space-y-6">
      {/* Question header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-3">
            <span className="px-2.5 py-1 rounded-full text-xs font-bold text-white" style={{ background: "#24abbc" }}>
              Q{question.order}
            </span>
            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
              {TYPE_LABELS[question.type]}
            </span>
          </div>
          <textarea
            value={question.stem}
            onChange={(e) => update({ stem: e.target.value })}
            placeholder="Enter your question here..."
            rows={3}
            className="w-full px-4 py-3 text-base font-medium border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-400/50 focus:border-teal-400 resize-none"
          />
        </div>
        <button
          onClick={() => deleteQuestion(question.id)}
          className="p-2 text-gray-300 hover:text-red-400 transition-colors shrink-0 mt-8"
          title="Delete question"
        >
          <Trash2 className="w-4 h-4" />
        </button>
      </div>

      {["mcq", "image_choice", "hotspot", "matching", "fill_blank", "dropdown", "drag_words", "drag_drop", "image_labeling"].includes(question.type) && <fieldset className="rounded-xl border p-3 text-sm"><legend>Scoring policy</legend><label><input type="checkbox" checked={question.scoring?.partialCredit === true} onChange={e => update({ scoring: { ...question.scoring, partialCredit: e.target.checked } })} /> Enable partial credit for this question</label><label className="ml-3">Wrong choices <select value={question.scoring?.wrongChoicePolicy || "zero"} onChange={e => update({ scoring: { ...question.scoring, wrongChoicePolicy: e.target.value as "zero" | "subtract" } })}><option value="zero">Any wrong choice: zero</option><option value="subtract">Subtract wrong selections</option></select></label><p className="text-xs text-muted-foreground">Exact historical scoring is retained unless explicitly enabled.</p></fieldset>}
      {question.type === "fill_blank" && <fieldset className="rounded border p-3 text-sm"><legend>Blank answer matching</legend>{((question.data as any).blanks || []).map((blank: any) => <label key={blank.id} className="block">{blank.id} <select value={blank.gradingMode || "exact"} onChange={e => updateData({ ...question.data, blanks: (question.data as any).blanks.map((b: any) => b.id === blank.id ? { ...b, gradingMode: e.target.value } : b) } as any)}><option value="exact">Exact accepted answers</option><option value="keyword">All accepted answer keywords</option></select></label>)}</fieldset>}
      {question.type === "hotspot" && <fieldset className="rounded border p-3 text-sm"><legend>Per-zone feedback and weight</legend>{((question.data as any).regions || []).map((region: any) => <div key={region.id}><label>{region.label || region.id} feedback <input value={region.feedback || ""} onChange={e => updateData({ ...question.data, regions: (question.data as any).regions.map((z: any) => z.id === region.id ? { ...z, feedback: e.target.value } : z) } as any)} /></label><label> Weight <input type="number" min="0.01" step="0.01" value={region.scoreWeight ?? 1} onChange={e => updateData({ ...question.data, regions: (question.data as any).regions.map((z: any) => z.id === region.id ? { ...z, scoreWeight: Number(e.target.value) } : z) } as any)} /></label></div>)}</fieldset>}
      {/* Media attachments */}
      <div className="space-y-3">
        {/* Image */}
        {question.image ? (
          <div className="relative rounded-xl overflow-hidden border border-gray-200">
            <img src={question.image.url} alt={question.image.alt} className="w-full max-h-48 object-cover" />
            <button
              onClick={() => update({ image: null })}
              className="absolute top-2 right-2 bg-white/80 hover:bg-white text-gray-600 hover:text-red-500 rounded-full p-1.5 shadow transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : null}

        {/* Audio */}
        {question.audio ? (
          <div className="flex items-center gap-3 p-3 bg-purple-50 rounded-xl border border-purple-100">
            <Music className="w-4 h-4 text-purple-500 shrink-0" />
            <audio src={question.audio.url} controls className="flex-1 h-8" />
            <button
              onClick={() => update({ audio: null })}
              className="text-gray-400 hover:text-red-500 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : null}

        {/* Video */}
        {question.video ? (
          <div className="relative rounded-xl overflow-hidden border border-gray-200">
            <video src={question.video.url} controls className="w-full max-h-48" />
            <button
              onClick={() => update({ video: null })}
              className="absolute top-2 right-2 bg-white/80 hover:bg-white text-gray-600 hover:text-red-500 rounded-full p-1.5 shadow transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : null}

        {/* Background indicator */}
        {question.backgroundImageUrl && (
          <div className="flex items-center gap-2 p-2 bg-amber-50 rounded-lg border border-amber-100">
            <Palette className="w-3.5 h-3.5 text-amber-600" />
            <span className="text-xs text-amber-700">Custom background set</span>
            <button
              onClick={() => update({ backgroundImageUrl: undefined, backgroundColor: undefined })}
              className="ml-auto text-gray-400 hover:text-red-500"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}

        {/* Add media buttons */}
        <p className="text-xs text-muted-foreground">Local draft attachments below are embedded in this quiz, not uploaded to the main-account Media Library.</p>
        <div className="flex flex-wrap gap-2">
          {!question.image && (
            <button
              onClick={uploadStemImage}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-gray-500 hover:text-teal-600 border border-gray-200 hover:border-teal-300 rounded-lg transition-colors"
            >
              <Image className="w-3.5 h-3.5" /> Local Image
            </button>
          )}
          {!question.audio && (
            <button
              onClick={uploadAudio}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-gray-500 hover:text-purple-600 border border-gray-200 hover:border-purple-300 rounded-lg transition-colors"
            >
              <Music className="w-3.5 h-3.5" /> Local Audio
            </button>
          )}
          {!question.video && (
            <button
              onClick={uploadVideo}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-gray-500 hover:text-blue-600 border border-gray-200 hover:border-blue-300 rounded-lg transition-colors"
            >
              <Video className="w-3.5 h-3.5" /> Local Video
            </button>
          )}
          {!question.backgroundImageUrl && (
            <button
              onClick={uploadBackground}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs text-gray-500 hover:text-amber-600 border border-gray-200 hover:border-amber-300 rounded-lg transition-colors"
            >
              <Palette className="w-3.5 h-3.5" /> Local Background
            </button>
          )}
        </div>
        <QuizQuestionLibraryMedia key={`${quiz.meta.id}:${question.id}`} questionId={question.id} />
      </div>

      {/* Divider */}
      <div className="border-t border-gray-100" />

      {/* Type-specific editor */}
      <div>
        <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-3">Answer</p>
        {question.type === "mcq" && (
          <McqEditor data={question.data as any} onChange={updateData} />
        )}
        {question.type === "tf" && (
          <TfEditor data={question.data as any} onChange={updateData} />
        )}
        {question.type === "matching" && (
          <MatchingEditor data={question.data as any} onChange={updateData} />
        )}
        {question.type === "hotspot" && (
          <HotspotEditor data={question.data as any} onChange={updateData} />
        )}
        {question.type === "image_labeling" && (
          <ImageLabelingEditor data={question.data as any} image={question.image} onChange={updateData} />
        )}
        {question.type === "image_comparison" && (
          <ImageComparisonEditor data={question.data as any} onChange={updateData} />
        )}
        {question.type === "fill_blank" && (
          <FillBlankEditor data={question.data as any} onChange={updateData} />
        )}
        {question.type === "short_answer" && (
          <ShortAnswerEditor data={question.data as any} onChange={updateData} />
        )}
        {question.type === "image_choice" && (
          <ImageChoiceEditor data={question.data as any} onChange={updateData} />
        )}
        {question.type === "ordering" && (
          <OrderingEditor data={question.data as any} onChange={updateData} />
        )}
        {question.type === "drag_drop" && (
          <DragDropEditor data={question.data as any} onChange={updateData} />
        )}
        {question.type === "drag_words" && (
          <DragWordsEditor data={question.data as any} onChange={updateData} />
        )}
        {question.type === "dropdown" && (
          <DropdownEditor data={question.data as any} onChange={updateData} />
        )}
        {question.type === "numeric" && (
          <NumericEditor data={question.data as any} onChange={updateData} />
        )}
        {question.type === "likert" && (
          <LikertEditor data={question.data as any} onChange={updateData} />
        )}
        {question.type === "essay" && (
          <EssayEditor data={question.data as any} onChange={updateData} />
        )}
      </div>

      {/* Divider */}
      <div className="border-t border-gray-100" />

      {/* Question settings */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Points</label>
          <input
            type="number"
            min={0}
            max={100}
            value={question.points}
            onChange={(e) => update({ points: Number(e.target.value) })}
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-400/50"
          />
        </div>
        <div className="flex items-end pb-2">
          <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
            <input
              type="checkbox"
              checked={question.required}
              onChange={(e) => update({ required: e.target.checked })}
              className="accent-teal-500"
            />
            Required
          </label>
        </div>
      </div>

      {/* Group assignment & answer lock */}
      <div className="grid grid-cols-2 gap-4">
        {/* Group selector */}
        <div>
          <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Question Group</label>
          <select
            value={question.groupId || ""}
            onChange={(e) => update({ groupId: e.target.value || undefined })}
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-400/50"
          >
            <option value="">No group</option>
            {(quiz.meta.groups || []).map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          {question.groupId && (() => {
            const group = (quiz.meta.groups || []).find((g) => g.id === question.groupId);
            return group ? (
              <div className="flex items-center gap-1.5 mt-1">
                <span className="w-3 h-3 rounded-full inline-block" style={{ backgroundColor: group.color }} />
                <span className="text-xs text-gray-400">{group.name}</span>
              </div>
            ) : null;
          })()}
        </div>
        {/* Lock answer order */}
        <div className="flex items-end pb-2">
          <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
            <input
              type="checkbox"
              checked={question.lockAnswerOrder ?? false}
              onChange={(e) => update({ lockAnswerOrder: e.target.checked })}
              className="accent-amber-500"
            />
            <span className="leading-tight">
              Lock answer order
              <span className="block text-xs text-gray-400">Override quiz-level shuffle</span>
            </span>
          </label>
        </div>
      </div>

      {/* Conditional question visibility */}
      <div className="rounded-xl border border-teal-100 bg-teal-50/50 p-4">
        <label className="block text-xs font-semibold uppercase tracking-wide text-teal-800">Conditional visibility</label>
        <p className="mt-1 text-xs text-teal-700">Optionally show this question only when an earlier supported question has a selected answer.</p>
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <select
            value={question.showWhen?.parentQuestionId ?? ""}
            onChange={(event) => {
              const parent = conditionalParents.find((candidate) => candidate.id === event.target.value);
              const firstAnswer = parent ? conditionalAnswerOptions(parent)[0] : undefined;
              update({ showWhen: parent && firstAnswer
                ? { parentQuestionId: parent.id, expectedAnswer: firstAnswer.value }
                : undefined });
            }}
            className="w-full rounded-lg border border-teal-200 bg-white px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-teal-400/50"
          >
            <option value="">Always show this question</option>
            {conditionalParents.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>After: {candidate.stem || `Question ${candidate.order + 1}`}</option>
            ))}
          </select>
          {selectedConditionalParent && (
            <select
              value={question.showWhen?.expectedAnswer ?? ""}
              onChange={(event) => update({ showWhen: { parentQuestionId: selectedConditionalParent.id, expectedAnswer: event.target.value } })}
              className="w-full rounded-lg border border-teal-200 bg-white px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-teal-400/50"
            >
              {conditionalAnswers.map((answer) => <option key={answer.value} value={answer.value}>Show when answer is: {answer.label}</option>)}
            </select>
          )}
        </div>
        {conditionalParents.length === 0 && <p className="mt-2 text-xs text-gray-500">Add an earlier multiple-choice, image-choice, or true/false question to enable this setting.</p>}
      </div>

      {/* Feedback mode and question-level feedback */}
      <div>
        <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Feedback mode</label>
        <div className="grid gap-3 md:grid-cols-2">
          <button type="button" onClick={() => update({ feedbackMode: "question" })} className={`rounded-lg border p-3 text-left transition-colors ${question.feedbackMode === "question" ? "border-teal-500 bg-teal-50" : "border-gray-200 hover:border-teal-300"}`}>
            <span className="block text-sm font-semibold text-gray-800">Question-based</span>
            <span className="mt-1 block text-xs text-gray-600">Show the same correct or incorrect feedback for this question, regardless of the option selected.</span>
          </button>
          <button type="button" onClick={() => update({ feedbackMode: "answer" })} className={`rounded-lg border p-3 text-left transition-colors ${(question.feedbackMode ?? "answer") === "answer" ? "border-teal-500 bg-teal-50" : "border-gray-200 hover:border-teal-300"}`}>
            <span className="block text-sm font-semibold text-gray-800">Answer-based</span>
            <span className="mt-1 block text-xs text-gray-600">Show feedback for the learner’s selected answer and the correct answer’s rationale when needed.</span>
          </button>
        </div>
        {question.feedbackMode === "question" && (
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-emerald-700">Correct feedback</label>
              <RichTextEditor value={question.feedback?.correct ?? ""} onChange={(html) => updateQuestionFeedback("correct", html)} placeholder="Explain why this question was answered correctly. Add images or video from the toolbar when helpful." minHeight={100} maxHeight={260} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-red-700">Incorrect feedback</label>
              <RichTextEditor value={question.feedback?.incorrect ?? ""} onChange={(html) => updateQuestionFeedback("incorrect", html)} placeholder="Explain what learners should understand after an incorrect response. Add images or video from the toolbar when helpful." minHeight={100} maxHeight={260} />
            </div>
          </div>
        )}
        {(question.feedbackMode ?? "answer") === "answer" && <p className="mt-3 rounded-lg border border-[color:color-mix(in_srgb,var(--org-primary)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)] px-3 py-2 text-xs text-[var(--org-primary)]">Add option feedback in the answer editor above. When no answer-specific feedback is available, the shared explanation below is shown.</p>}
        <label className="mt-4 block text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">Why the correct answer is correct</label>
        <RichTextEditor value={question.explanationHtml ?? question.explanation ?? ""} onChange={(html) => update({ explanationHtml: html, explanation: html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() })} placeholder="Give the shared rationale for the correct answer. Use the image or video controls in the toolbar when helpful." minHeight={120} maxHeight={360} />
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-gray-600">
              <span className="flex items-center gap-1"><Image className="h-3.5 w-3.5 text-[var(--org-primary)]" />Feedback Image</span>
              {question.feedbackImage && <button type="button" onClick={() => update({ feedbackImage: null })} className="text-red-600 hover:text-red-700"><Trash2 className="h-3.5 w-3.5" /></button>}
            </div>
            {question.feedbackImage ? <img src={question.feedbackImage.url} alt={question.feedbackImage.alt} className="max-h-32 w-full rounded bg-white object-contain" /> : <button type="button" onClick={uploadFeedbackImage} className="flex w-full items-center justify-center gap-1 rounded border border-dashed border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] px-3 py-2 text-xs text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]"><Upload className="h-3.5 w-3.5" />Attach Local Feedback Image</button>}
          </div>
          <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-gray-600">
              <span className="flex items-center gap-1"><Video className="h-3.5 w-3.5 text-[var(--org-primary)]" />Feedback Video</span>
              {question.feedbackVideo && <button type="button" onClick={() => update({ feedbackVideo: null })} className="text-red-600 hover:text-red-700"><Trash2 className="h-3.5 w-3.5" /></button>}
            </div>
            {question.feedbackVideo ? <video src={question.feedbackVideo.url} controls className="max-h-32 w-full rounded bg-black" /> : <button type="button" onClick={uploadFeedbackVideo} className="flex w-full items-center justify-center gap-1 rounded border border-dashed border-[color:color-mix(in_srgb,var(--org-primary)_45%,transparent)] px-3 py-2 text-xs text-[var(--org-primary)] hover:bg-[color:color-mix(in_srgb,var(--org-primary)_10%,transparent)]"><Upload className="h-3.5 w-3.5" />Attach Local Feedback Video</button>}
          </div>
        </div>
      </div>

      {/* Branching / Conditional Logic */}
      {quiz.meta.branchingEnabled && (
        <div className="border-t border-gray-100 pt-4">
          <BranchingEditor
            question={question}
            allQuestions={quiz.questions}
            onUpdate={(rules: BranchRule[]) => update({ branchRules: rules })}
          />
        </div>
      )}
    </div>
  );
}
