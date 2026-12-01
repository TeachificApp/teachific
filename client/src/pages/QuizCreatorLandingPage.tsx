import { useEffect, useState } from "react";
import { Link } from "wouter";
import { ArrowRight, CheckCircle2, Image, Layers, ListChecks } from "lucide-react";
import { course360AppPurchaseLoginPath, readCourse360AppPurchaseIntent, type Course360PurchaseTier } from "@shared/course360AppPurchaseIntent";
import { Course360LaunchPaidToolsOfferSelection } from "@/components/Course360LaunchPaidToolsOfferSelection";
import { COURSE360_PLATFORM_LOGO_URL, COURSE360_PLATFORM_LOGO_ALT } from "@/config/platformBrand";

// The complete former marketing copy is preserved in the owner's immutable baseline archive.
// Product, publishing, entitlement and checkout implementations are intentionally untouched.
const LINK = "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold whitespace-normal text-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#4ad9e0]";
const PRIMARY = `${LINK} bg-[#24abbc] text-[#0b1d35] hover:bg-[#4ad9e0]`;
const SECONDARY = `${LINK} border border-white/30 text-white hover:bg-white/10`;
const SELECTOR_GUARDS = "min-w-0 [&_select]:min-h-[44px] [&_select]:max-w-full [&_label]:min-w-0 [&_label]:max-w-full [&_button]:min-h-[44px] [&_a]:min-h-[44px] [&_a]:inline-flex [&_a]:items-center";

const QUESTION_FORMATS = [
  { name: "Multiple choice", detail: "Use text or image-supported answer options, with single- or multiple-answer selection." },
  { name: "True / false", detail: "Check a key concept with a focused binary response and answer feedback." },
  { name: "Hotspot", detail: "Build visual identification questions with image regions and accessible image descriptions." },
  { name: "Matching", detail: "Connect terms, definitions or image-supported pairs to assess relationships." },
  { name: "Fill in the blank", detail: "Set accepted answers for missing words within a question or passage." },
  { name: "Short answer", detail: "Capture written responses and configure sample answers or keyword-based scoring." },
  { name: "Image choice", detail: "Let learners select an image when recognition matters more than a text label." },
];

const BENEFITS = [
  { icon: ListChecks, title: "Ask the question your subject needs", detail: "Combine knowledge checks, visual recognition and written responses instead of forcing every assessment into the same format." },
  { icon: Image, title: "Put context beside the question", detail: "Add image, audio or video media to question content. Use feedback to explain the reasoning behind an answer." },
  { icon: Layers, title: "Keep authoring and delivery distinct", detail: "Create and review in Quiz Creator, then choose supported standalone publication or native course delivery in your selected Course360™ school." },
];

export default function QuizCreatorLandingPage() {
  useEffect(() => { document.title = "Course360™ Quiz Creator — Dedicated Quiz & Assessment Authoring"; }, []);
  const [initialSelection] = useState(() => readCourse360AppPurchaseIntent("quiz_creator", window.location.search));
  const [accessTier, setAccessTier] = useState<Course360PurchaseTier>(initialSelection?.tier ?? "desktop");
  const [billing, setBilling] = useState<"monthly" | "annual">(initialSelection?.interval ?? "monthly");
  const purchasePath = course360AppPurchaseLoginPath({ app: "quiz_creator", tier: accessTier, interval: billing });

  return (
    <div className="min-h-screen min-w-0 bg-[#0b1d35] text-white font-sans break-words">
      <a href="#quiz-main" className={`${PRIMARY} sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50`}>Skip to content</a>
      <header className="border-b border-white/15">
        <nav aria-label="Quiz Creator navigation" className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <Link href="/quiz-creator-pro" className={`${LINK} min-w-0 justify-start px-0`}>
            <img src={COURSE360_PLATFORM_LOGO_URL} alt={COURSE360_PLATFORM_LOGO_ALT} className="h-10 w-24 shrink-0 object-contain" />
            <span className="border-l border-white/25 pl-3 text-lg font-bold text-[#4ad9e0]">Quiz Creator</span>
          </Link>
          <div className="flex flex-wrap items-center gap-1 sm:gap-2">
            <a href="#formats" className={LINK}>Question formats</a>
            <a href="#pricing" className={LINK}>Pricing</a>
            <Link href="/" className={`${LINK} text-[#4ad9e0]`}>Explore Course360™ LMS</Link>
            <Link href="/login" className={SECONDARY}>Sign in</Link>
          </div>
        </nav>
      </header>

      <main id="quiz-main">
        <section aria-labelledby="quiz-headline" className="mx-auto max-w-6xl px-4 pb-14 pt-12 sm:px-6 sm:pt-20">
          <div className="grid min-w-0 items-center gap-10 lg:grid-cols-[1.15fr_1fr]">
            <div className="min-w-0">
              <p className="mb-5 text-sm font-semibold tracking-wide text-[#4ad9e0]">Course360™ Quiz Creator · Standalone assessment authoring</p>
              <h1 id="quiz-headline" className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl lg:text-6xl">Build quizzes that <span className="text-[#4ad9e0]">go beyond recall.</span></h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/80">Create focused assessments with varied question formats, media and feedback. Course360™ Quiz Creator is for independent educators, course creators, trainers, academies and institutions.</p>
              <p className="mt-5 max-w-xl leading-relaxed text-white/80">Use a dedicated quiz-authoring workspace, without making an LMS school plan your starting point. Quiz Creator has its own subscription, separate from Course360™ LMS.</p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <a href="#pricing" className={PRIMARY}>Choose your Quiz Creator plan <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" /></a>
                <Link href="/quiz-creator-app" className={SECONDARY}>Open Quiz Creator</Link>
              </div>
              <p className="mt-4 text-sm leading-relaxed text-white/70">Already subscribed? Sign in to use your existing access. Available features depend on your selected mode and delivery method.</p>
            </div>

            <figure className="min-w-0 rounded-2xl border border-white/20 bg-white p-5 text-[#0b1d35] shadow-xl sm:p-7">
              <figcaption className="mb-6 border-b border-[#0b1d35]/15 pb-4 text-sm font-semibold">Illustrative quiz preview — not an app demo</figcaption>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide">
                <span>Knowledge check</span><span className="rounded bg-[#4ad9e0]/25 px-3 py-2">Multiple choice</span>
              </div>
              <p className="text-xl font-bold leading-snug">Which approach best checks a learner’s ability to apply a concept?</p>
              <ul className="mt-5 space-y-3 text-sm">
                {["Recall a definition", "Choose an action in a realistic scenario", "Repeat the lesson title"].map((answer, index) => (
                  <li key={answer} className={`flex items-start gap-3 rounded-lg border p-4 ${index === 1 ? "border-[#24abbc] bg-[#4ad9e0]/15" : "border-[#0b1d35]/20"}`}>
                    <span aria-hidden="true" className="mt-0.5 inline-block h-4 w-4 shrink-0 rounded-full border border-[#0b1d35]/50" />
                    <span>{answer}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-5 border-l-4 border-[#24abbc] bg-[#0b1d35]/5 p-4 text-sm leading-relaxed"><strong>Feedback example:</strong> A realistic decision asks learners to apply what they know, not just recognize a phrase.</div>
            </figure>
          </div>
          <div className={`mt-12 ${SELECTOR_GUARDS}`}>
            <Course360LaunchPaidToolsOfferSelection app="quiz_creator" tier={accessTier} onTier={setAccessTier} interval={billing} onInterval={setBilling} />
          </div>
        </section>

        <section aria-labelledby="benefits-heading" className="border-y border-white/15 bg-white/[0.03] px-4 py-16 sm:px-6">
          <div className="mx-auto max-w-6xl">
            <p className="mb-3 text-sm font-semibold text-[#4ad9e0]">A workspace for assessment, not a whole school</p>
            <h2 id="benefits-heading" className="max-w-2xl text-3xl font-bold sm:text-4xl">Make every question purposeful.</h2>
            <div className="mt-9 grid gap-7 md:grid-cols-3">
              {BENEFITS.map(({ icon: Icon, title, detail }) => (
                <article key={title} className="min-w-0 border-t border-[#24abbc] pt-6">
                  <Icon aria-hidden="true" className="mb-4 h-7 w-7 text-[#4ad9e0]" />
                  <h3 className="text-xl font-semibold">{title}</h3>
                  <p className="mt-3 leading-relaxed text-white/80">{detail}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section id="formats" aria-labelledby="formats-heading" className="mx-auto max-w-6xl scroll-mt-6 px-4 py-16 sm:px-6">
          <p className="mb-3 text-sm font-semibold text-[#4ad9e0]">Question formats</p>
          <h2 id="formats-heading" className="text-3xl font-bold sm:text-4xl">Match the format to the learning goal.</h2>
          <p className="mt-4 max-w-3xl leading-relaxed text-white/80">Start with these supported authoring formats. Choose the interaction that fits your subject, then review scoring and feedback for your intended delivery method.</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {QUESTION_FORMATS.map(({ name, detail }) => (
              <article key={name} className="min-w-0 rounded-xl border border-white/20 p-6">
                <CheckCircle2 aria-hidden="true" className="mb-4 h-5 w-5 text-[#4ad9e0]" />
                <h3 className="text-lg font-semibold">{name}</h3>
                <p className="mt-3 text-sm leading-relaxed text-white/80">{detail}</p>
              </article>
            ))}
            <aside className="rounded-xl bg-[#24abbc]/15 p-6 sm:col-span-2">
              <h3 className="text-lg font-semibold">More ways to ask</h3>
              <p className="mt-3 text-sm leading-relaxed text-white/80">The authoring workspace also includes ordering, drag-and-drop, drag words, dropdown, numeric, Likert and essay formats, plus image labeling and comparison. Scoring and review behavior vary by question type; this is not a claim that every mode or delivery path has identical capabilities.</p>
            </aside>
          </div>
        </section>

        <section aria-labelledby="workflow-heading" className="border-y border-white/15 bg-white/[0.03] px-4 py-16 sm:px-6">
          <div className="mx-auto max-w-6xl">
            <h2 id="workflow-heading" className="text-3xl font-bold sm:text-4xl">From learning goal to learner-ready quiz.</h2>
            <ol className="mt-9 grid gap-7 md:grid-cols-3">
              {[
                ["01", "Build", "Choose your question types, add text and media, and configure answers, scoring and feedback. Web authoring supports up to 20 questions per quiz."],
                ["02", "Review", "Use the quiz preview to check prompts, answer choices and feedback before publication. AI can assist with up to 20 multiple-choice or true/false questions from a topic plus a public URL."],
                ["03", "Publish", "For native Course360™ course delivery, save and publish a supported quiz, then add it as a new quiz lesson in your selected school. Review the curriculum before enrolling learners."],
              ].map(([step, title, detail]) => (
                <li key={step} className="min-w-0">
                  <p className="mb-3 text-sm font-semibold text-[#4ad9e0]">{step}</p>
                  <h3 className="text-xl font-semibold">{title}</h3>
                  <p className="mt-3 leading-relaxed text-white/80">{detail}</p>
                </li>
              ))}
            </ol>
            <aside aria-label="Native course delivery limits" className="mt-10 rounded-xl border border-[#24abbc]/50 p-6">
              <h3 className="text-lg font-semibold">Native course publishing has explicit limits.</h3>
              <p className="mt-3 leading-relaxed text-white/80">Native enrolled delivery has a 500-question snapshot ceiling and does not support advanced branching or question draws. Disable branching and draw settings before native course assignment; your advanced configuration is preserved in the authoring workspace. This ceiling does not increase the standalone Web authoring limit of 20 questions per quiz.</p>
              <p className="mt-3 leading-relaxed text-white/80">Native course assignment requires the appropriate school access and a published quiz. It creates a new lesson; it does not publish your course or replace an existing lesson. An LMS subscription and Quiz Creator access remain separate.</p>
            </aside>
          </div>
        </section>

        <section id="pricing" aria-labelledby="pricing-heading" className="mx-auto max-w-6xl scroll-mt-6 px-4 py-16 sm:px-6">
          <div className="max-w-3xl">
            <p className="mb-3 text-sm font-semibold text-[#4ad9e0]">Quiz Creator pricing</p>
            <h2 id="pricing-heading" className="text-3xl font-bold sm:text-4xl">Your quiz tool. Your access choice.</h2>
            <p className="mt-4 leading-relaxed text-white/80">Choose Web, Desktop or Bundle — Web + Desktop, then monthly or annual billing. The selector shows the price for your choice. Quiz Creator is a separate subscription, not automatically included with a Course360™ LMS plan.</p>
          </div>
          <div className="my-8 grid gap-4 md:grid-cols-3">
            {[
              ["Web", "For browser-based authoring", "Author in your browser with up to 20 questions per quiz."],
              ["Desktop", "For a desktop access choice", "Desktop alone does not unlock browser authoring. Confirm the supported signed installer with the owner before purchase."],
              ["Bundle", "For Web + Desktop access", "Includes both access modes. The Web question limit still applies to browser authoring; desktop installation must be confirmed separately."],
            ].map(([name, audience, detail]) => (
              <article key={name} className="min-w-0 rounded-xl border border-white/20 p-6">
                <h3 className="text-xl font-semibold">{name}</h3>
                <p className="mt-2 text-sm font-semibold text-[#4ad9e0]">{audience}</p>
                <p className="mt-3 text-sm leading-relaxed text-white/80">{detail}</p>
              </article>
            ))}
          </div>
          <div className={SELECTOR_GUARDS}>
            <Course360LaunchPaidToolsOfferSelection app="quiz_creator" tier={accessTier} onTier={setAccessTier} interval={billing} onInterval={setBilling} />
          </div>
          <div className="mt-6 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <Link href={purchasePath} className={PRIMARY}>Continue with selected Quiz Creator access <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0" /></Link>
            <p className="max-w-xl text-sm leading-relaxed text-white/80">The 14-day trial requires a payment method and server-confirmed eligibility. Annual billing charges the full yearly amount upfront. Review the actual checkout disclosure before payment.</p>
          </div>
        </section>

        <section aria-labelledby="lms-heading" className="border-y border-[#24abbc]/40 bg-[#24abbc]/10 px-4 py-12 sm:px-6">
          <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-2xl">
              <p className="mb-3 text-sm font-semibold text-[#4ad9e0]">Two tools. Different jobs.</p>
              <h2 id="lms-heading" className="text-2xl font-bold sm:text-3xl">Need a home for your education business?</h2>
              <p className="mt-4 leading-relaxed text-white/80">Course360™ LMS is the separate platform for courses and learner management. Explore it when you need a learning business platform, not just a quiz-authoring tool.</p>
            </div>
            <Link href="/" className={`${SECONDARY} shrink-0`}>Explore Course360™ LMS <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-col justify-between gap-6 sm:flex-row sm:flex-wrap">
          <div><p className="font-bold">Course360™ <span className="text-[#4ad9e0]">Quiz Creator</span></p><p className="mt-2 text-sm text-white/75">Focused quiz and assessment authoring.</p></div>
          <nav aria-label="Quiz Creator footer" className="flex flex-wrap gap-2">
            <Link href="/" className={LINK}>Course360™ LMS</Link>
            <Link href="/quiz-creator-pro" className={LINK}>Quiz Creator</Link>
            <Link href="/help" className={LINK}>Help</Link>
            <Link href="/login" className={LINK}>Sign in</Link>
          </nav>
        </div>
        <div className="mt-6 flex flex-col justify-between gap-3 border-t border-white/15 pt-5 text-sm text-white/75 sm:flex-row sm:flex-wrap sm:items-center">
          <p>© {new Date().getFullYear()} Course360™. All rights reserved.</p>
          <a href="https://www.soundmedianow.com" target="_blank" rel="noreferrer" className={`${LINK} px-0 underline underline-offset-4`}>Designed by SoundMedia, Inc.</a>
        </div>
      </footer>
    </div>
  );
}
