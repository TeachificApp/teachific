import { load } from "cheerio";
import { validateQuizQuestionDependencies } from "../../shared/quizQuestionDependency";

/** Never traverse arbitrary author JSON: unknown fields and every grading/link identity stay untouched. */
export function replaceCourse360QuizText(questions: any[], find: string, replacement: string) {
  let count = 0;
  const literal = (value: string, insert = replacement) => value.split(/(\{\{[^{}]*\}\})/g).map(part => {
    if (part.startsWith("{{") && part.endsWith("}}")) return part;
    const occurrences = part.split(find).length - 1;
    count += occurrences;
    return occurrences ? part.split(find).join(insert) : part;
  }).join("");
  const html = (value: string) => {
    // Parse only to locate original text spans; splice originals so tags, URLs, attributes and markup stay byte-stable.
    const $ = load(value, { sourceCodeLocationInfo: true });
    const spans: { start: number; end: number }[] = [];
    const walk = (node: any, hidden = false) => {
      const skip = hidden || ["script", "style", "template"].includes(node.name);
      const location = node.sourceCodeLocation;
      if (!skip && node.type === "text" && location) spans.push({ start: location.startOffset, end: location.endOffset });
      for (const child of node.children ?? []) walk(child, skip);
    };
    walk($.root()[0]);
    let result = value;
    const escaped = replacement.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    for (const span of spans.sort((a, b) => b.start - a.start)) {
      const text = value.slice(span.start, span.end).split(/(&(?:#[0-9]+|#x[0-9a-f]+|[a-z][a-z0-9]+);)/gi)
        .map(part => /^&(?:#|[a-z])/i.test(part) && part.endsWith(";") ? part : literal(part, escaped)).join("");
      result = result.slice(0, span.start) + text + result.slice(span.end);
    }
    return result;
  };
  const fields = (object: any, keys: string[], htmlKeys: string[] = []) => {
    if (!object || typeof object !== "object") return;
    for (const key of keys) if (typeof object[key] === "string") object[key] = htmlKeys.includes(key) ? html(object[key]) : literal(object[key]);
  };
  const list = (value: any, keys: string[], htmlKeys: string[] = []) => {
    if (Array.isArray(value)) for (const item of value) fields(item, keys, htmlKeys);
  };
  const strings = (object: any, key: string) => {
    if (Array.isArray(object[key])) object[key] = object[key].map((value: unknown) => typeof value === "string" ? literal(value) : value);
  };
  const updated = JSON.parse(JSON.stringify(questions));
  for (const q of updated) {
    fields(q, ["stem", "stemHtml", "explanation", "explanationHtml"], ["stemHtml", "explanationHtml"]);
    fields(q.feedback, ["correct", "incorrect", "partial"]);
    fields(q.image, ["alt"]); fields(q.feedbackImage, ["alt"]); fields(q.audio, ["label"]);
    const d = q.data;
    if (!d || typeof d !== "object") continue;
    switch (q.type) {
      case "mcq": case "image_choice": list(d.choices, ["text", "label", "feedback", "feedbackHtml"], ["feedbackHtml"]); break;
      case "tf": fields(d, ["trueFeedback", "falseFeedback"]); break;
      case "matching": list(d.pairs, ["premise", "response"]); strings(d, "extraDistractors"); break;
      case "hotspot": fields(d, ["imageAlt"]); list(d.regions, ["label", "feedback"]); break;
      case "image_labeling": list(d.labels, ["text"]); break;
      case "image_comparison": fields(d, ["comparisonLabelA", "comparisonLabelB"]); break;
      case "ordering": list(d.items, ["text"]); break;
      case "drag_drop": list(d.items, ["text"]); list(d.targets, ["label"]); break;
      case "fill_blank": case "drag_words": case "dropdown":
        fields(d, ["template"]);
        // Dropdown correctness is positional: retain each index while changing its displayed option text.
        if (q.type === "dropdown" && Array.isArray(d.blanks)) for (const blank of d.blanks) strings(blank, "options");
        break;
      case "numeric": fields(d, ["unit"]); break;
      case "likert": list(d.statements, ["text"]); strings(d, "scaleLabels"); break;
      case "essay": fields(d, ["placeholder"]); break;
    }
  }
  return { questions: updated as any[], count };
}

/** Validate references again after server-side transformations, including answer/branch identities. */
export function course360QuizStructureError(questions: any[]): string | null {
  const dependency = validateQuizQuestionDependencies(JSON.stringify(questions));
  if (dependency) return dependency;
  const byId = new Map(questions.map((q, index) => [String(q.id), { q, index }]));
  for (const [index, q] of questions.entries()) {
    if (q.showWhen) {
      const parent = byId.get(q.showWhen.parentQuestionId)?.q;
      const valid = parent?.type === "tf" ? ["true", "false"] : (parent?.data?.choices ?? []).map((choice: any) => choice.id);
      if (!valid.includes(q.showWhen.expectedAnswer)) return "Conditional questions must reference an existing parent answer.";
    }
    if (q.branchRules !== undefined && !Array.isArray(q.branchRules)) return "Branch rules must be an array.";
    const ruleIds = new Set<string>();
    for (const rule of q.branchRules ?? []) {
      if (!rule || typeof rule.id !== "string" || !rule.id || ruleIds.has(rule.id)) return "Branch rules require unique identifiers.";
      ruleIds.add(rule.id);
      const condition = rule.condition, target = rule.target;
      if (!condition || !["correct", "incorrect", "choice", "score_above", "score_below", "always"].includes(condition.type)) return "Branch conditions are invalid.";
      if (condition.type === "choice" && !(q.data?.choices ?? []).some((choice: any) => choice.id === condition.choiceId)) return "Branch conditions must reference an existing answer choice.";
      if (["score_above", "score_below"].includes(condition.type) && (!Number.isFinite(condition.threshold) || condition.threshold < 0 || condition.threshold > 100)) return "Branch score thresholds must be between 0 and 100.";
      if (!target || !["question", "end", "result", "next"].includes(target.type)) return "Branch targets are invalid.";
      if (target.type === "question" && (byId.get(String(target.questionId))?.index ?? -1) <= index) return "Branch targets must reference a later question in this quiz; cycles are not allowed.";
    }
  }
  return null;
}
