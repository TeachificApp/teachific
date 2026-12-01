import { ArrowRight, BookOpen, Building2, GraduationCap, Lightbulb, ListChecks, Users } from "lucide-react";

/** Public marketing only: never changes tenant content, product access or plan entitlements. */
export function Course360EducationBusinessAudience() {
  const audiences = [
    { icon: Lightbulb, title: "Course creators", detail: "Turn your expertise into courses and learning experiences you can offer under your own brand." },
    { icon: BookOpen, title: "Independent educators", detail: "Bring your teaching, learners and resources together without piecing together a different tool for every task." },
    { icon: Users, title: "Training organizations", detail: "Organize programs, enroll groups and follow learner progress in a focused teaching workspace." },
    { icon: GraduationCap, title: "Academies", detail: "Build a recognizable home for your programs, your community and the knowledge you share." },
    { icon: Building2, title: "Educational institutions", detail: "Support structured learning with branded course delivery, learner management and reporting." },
  ];
  return <section id="who-its-for" aria-labelledby="education-business-audience-heading" className="py-20 bg-white">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mb-10">
        <p className="text-sm font-bold uppercase tracking-widest c360-text mb-4">Built around your expertise</p>
        <h2 id="education-business-audience-heading" className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0b1d35] mb-5">You’re an Educator. You Shouldn’t Have to Be a Tech Expert.</h2>
        <p className="text-lg text-slate-600 leading-relaxed">Spend more time teaching and less time managing. Course360™ brings course creation, learning delivery and the business behind your teaching into one LMS, with plans that fit your next stage.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {audiences.map(({ icon: Icon, title, detail }) => <article key={title} className="rounded-2xl border border-slate-200 p-6 bg-slate-50/60">
          <Icon className="h-6 w-6 text-[#24abbc] mb-4" aria-hidden="true" />
          <h3 className="font-bold text-lg text-[#0b1d35] mb-2">{title}</h3>
          <p className="text-sm text-slate-600 leading-relaxed">{detail}</p>
        </article>)}
      </div>
      <p className="text-sm text-slate-500 mt-6">Start with the capabilities you need today. Course, learner and feature limits vary by LMS plan.</p>
    </div>
  </section>;
}

/** A discovery link, not a second product pitch/pricing grid inside the LMS page. */
export function Course360QuizCreatorDiscovery() {
  return <section id="quiz-creator" aria-labelledby="quiz-discovery-heading" className="scroll-mt-28 bg-[#0b1d35] py-16 text-white">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
      <div className="max-w-2xl">
        <p className="text-sm font-bold uppercase tracking-widest text-[#4ad9e0] mb-4">A separate tool · Quiz Creator</p>
        <h2 id="quiz-discovery-heading" className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-4">Looking for a dedicated quiz-building tool?</h2>
        <p className="text-slate-200 text-lg leading-relaxed">Meet Course360™ Quiz Creator. Explore its assessment workflow, supported question formats and pricing on its own dedicated page. Quiz Creator is purchased separately; an LMS plan does not automatically include it.</p>
      </div>
      <a href="/quiz-creator-pro" className="inline-flex min-h-12 items-center justify-center gap-3 rounded-xl bg-[#24abbc] px-6 py-4 text-base font-bold text-[#0b1d35] hover:bg-[#4ad9e0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#4ad9e0] shrink-0">
        <ListChecks className="h-5 w-5" aria-hidden="true" /> Explore Quiz Creator <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </a>
    </div>
  </section>;
}
