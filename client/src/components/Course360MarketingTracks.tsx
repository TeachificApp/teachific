import { useState } from "react";
import { ArrowRight, BookOpen, CheckCircle2, FileText, Users, Video } from "lucide-react";
import { COURSE360_PUBLIC_OFFERING } from "@shared/course360PublicOffering";
import { COURSE360_PRICES } from "@shared/course360Pricing";
import { formatCourse360Dollars } from "@shared/course360PriceDisplay";

/** Public platform copy only. Never seed this copy into an organization-owned school. */
export function Course360SchoolTrack() {
  return (
    <section id="run-your-school" aria-labelledby="school-track-heading" className="scroll-mt-20 bg-slate-50 py-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid gap-10 lg:grid-cols-2 items-center">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest c360-text mb-4">LMS · Learning Delivery Platform</p>
          <h2 id="school-track-heading" className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 mb-5">Stop Piecing Together Your Education Business.</h2>
          <p className="text-lg leading-relaxed text-slate-600 mb-6">
            Your expertise deserves more than a folder of course files. Bring your courses, learners,
            enrollments and reporting together in a learning experience that feels like your business.
          </p>
          <p className="text-base leading-relaxed text-slate-600 mb-8">
            Build a recognizable learning brand, create new ways to share what you know and support
            your learners from their first lesson to their next milestone. Your knowledge stays at the center.
          </p>
          <a href="#pricing" className="inline-flex items-center gap-2 rounded-xl c360-action px-6 py-3 font-semibold text-white c360-hover-action focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 c360-focus-outline">
            Compare LMS plans <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
        <div className="rounded-2xl border c360-aqua-border bg-white p-7 sm:p-9 shadow-sm">
          <h3 className="font-bold text-xl text-slate-900 mb-6">Simplify the Technology Behind Your Teaching.</h3>
          <ul className="space-y-5">
            {[
              [BookOpen, "Create learning worth coming back to", "Bring lessons, resources, SCORM and HTML5 content into an organized course catalog."],
              [Users, "Make every learner feel connected", "Welcome learners, organize groups and guide access to the courses that fit their goals."],
              [CheckCircle2, "Build your next opportunity", "Offer courses and memberships, then use progress and completion insights to improve the experience."],
            ].map(([Icon, title, description]) => {
              const TrackIcon = Icon as typeof BookOpen;
              return <li key={String(title)} className="flex items-start gap-4">
                <div className="rounded-lg c360-soft p-2.5"><TrackIcon className="h-5 w-5 c360-text" aria-hidden="true" /></div>
                <div><h4 className="font-semibold text-slate-900">{String(title)}</h4><p className="text-sm text-slate-600 leading-relaxed mt-1">{String(description)}</p></div>
              </li>;
            })}
          </ul>
          <p className="text-sm text-slate-600 mt-7 border-t border-slate-100 pt-5">
            Choose Starter, Builder, or Pro for your education business. White-label branding is a Pro feature,
            not a Builder feature. Plan limits and feature availability still apply.
          </p>
        </div>
      </div>
    </section>
  );
}

const CONTENT_TOOLS = [
  { key: "creator_web", name: "Course360™ Creator", icon: BookOpen, title: "Interactive authoring", description: "Build structured lessons, interactive learning screens, and reusable course projects. Shape the learning experience before you deliver it.", href: "/creator-pro", cta: "Explore Creator" },
  { key: "studio_web", name: "Course360™ Studio", icon: Video, title: "Capture and edit", description: "Capture screen, camera, or audio in the browser and edit recordings into lesson media. Keep video creation focused on what you want to teach.", href: "/studio-pro", cta: "Explore Studio" },
  { key: "quiz_creator_web", name: "Course360™ Quiz Creator", icon: FileText, title: "Build assessments", description: "Create questions and assessments to check understanding. Use the assessment workflow that fits your content and delivery needs.", href: "/quiz-creator-pro", cta: "Explore Quiz Creator" },
] as const;

export function Course360ContentTrack() {
  const showRetainedContentMarketing = COURSE360_PUBLIC_OFFERING.studio || COURSE360_PUBLIC_OFFERING.creator;
  const [interval, setInterval] = useState<"monthly" | "annual">("monthly");
  return (
    <section id={showRetainedContentMarketing ? "create-content" : "quiz-creator"} aria-labelledby="content-track-heading" className="scroll-mt-20 py-20 bg-[#0b1d35] text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8 mb-10">
          <div className="max-w-2xl">
            <p className="text-sm font-bold uppercase tracking-widest c360-aqua-text mb-4">{showRetainedContentMarketing ? "Content Creator Platform" : "Quiz Creator · Separate Paid Add-on"}</p>
            <h2 id="content-track-heading" className="text-4xl sm:text-5xl font-extrabold tracking-tight mb-5">{showRetainedContentMarketing ? "Create Content" : "Quiz Creator"}</h2>
            <p className="text-lg text-slate-200 leading-relaxed">{showRetainedContentMarketing ? <>Start with the learning experience. Author interactive courses with Creator,
              capture and edit lesson media with Studio, and build assessments with Quiz Creator.</> : <>Build questions and assessments with Course360™ Quiz Creator. Purchase it separately from your LMS school plan;
              school subscriptions do not automatically include the Quiz Creator add-on.</>}</p>
          </div>
          <div className="shrink-0">
            <p id="content-billing-label" className="text-sm font-semibold text-slate-200 mb-2">Standalone web plan pricing · USD</p>
            <div role="group" aria-labelledby="content-billing-label" className="inline-flex gap-1 rounded-xl border border-slate-600 p-1">
              {(["monthly", "annual"] as const).map(value => <button key={value} type="button" aria-pressed={interval === value} onClick={() => setInterval(value)} className={`rounded-lg px-4 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 c360-focus-aqua-outline ${interval === value ? "bg-white text-slate-900" : "text-slate-200 hover:bg-white/10"}`}>{value === "monthly" ? "Monthly" : "Annual"}</button>)}
            </div>
          </div>
        </div>
        <div className={showRetainedContentMarketing ? "grid md:grid-cols-3 gap-6" : "grid gap-6 max-w-2xl"}>
          {CONTENT_TOOLS.filter(tool => tool.key === "creator_web" ? COURSE360_PUBLIC_OFFERING.creator
            : tool.key === "studio_web" ? COURSE360_PUBLIC_OFFERING.studio : COURSE360_PUBLIC_OFFERING.quizCreator).map(tool => {
            const Icon = tool.icon;
            return <article key={tool.key} className="rounded-2xl border border-slate-600 bg-white/5 p-7 flex flex-col">
              <Icon className="h-7 w-7 c360-aqua-text mb-6" aria-hidden="true" />
              <p className="text-sm font-semibold c360-aqua-text mb-2">{tool.title}</p>
              <h3 className="text-2xl font-bold mb-4">{tool.name}</h3>
              <p className="text-sm leading-relaxed text-slate-200 mb-6 flex-1">{tool.description}</p>
              <p className="text-2xl font-bold">{formatCourse360Dollars(COURSE360_PRICES[tool.key][interval])}<span className="text-sm font-normal text-slate-200"> / {interval === "annual" ? "year" : "month"}</span></p>
              <p className="text-sm text-slate-200 mt-2 mb-6">{interval === "annual" ? "Billed upfront annually — the full yearly amount is charged at once." : "Billed monthly."}</p>
              <a href={tool.href} className="inline-flex justify-between items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold text-slate-900 c360-hover-soft focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 c360-focus-aqua-outline">{tool.cta}<ArrowRight className="h-4 w-4" aria-hidden="true" /></a>
            </article>;
          })}
        </div>
        <p className="text-sm text-slate-200 mt-7 max-w-4xl leading-relaxed">
          {COURSE360_PUBLIC_OFFERING.creatorSchoolPackages ? <>These are separate standalone web plans, not automatic access to every tool. Explore each product for its existing
          plans and purchase options. Need delivery and interactive authoring together? Compare the school + Creator Web packages below.
          Your school's main content library remains organization-owned; choosing a creation tool does not move or replace it.</> : <>Quiz Creator is a separate subscription, not an included school-plan entitlement. Web authoring supports up to 20 questions per quiz.
          Explore Quiz Creator for supported access modes, delivery limits, and purchase options. Your school's main content library remains organization-owned.</>}
        </p>
      </div>
    </section>
  );
}
