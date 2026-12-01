import { useEffect } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import LoadingScreen from "@/components/LoadingScreen";
import { Course360SchoolTrack, Course360ContentTrack } from "@/components/Course360MarketingTracks";
import { Course360CrossToolOffers, type Course360CrossToolOffersProps } from "@/components/Course360CrossToolOffers";
import { Course360CrossToolCheckout } from "@/components/Course360CrossToolCheckout";
import { COURSE360_PUBLIC_OFFERING, course360IsPublicCrossToolOffer } from "@shared/course360PublicOffering";
import { COURSE360_PRICES } from "@shared/course360Pricing";
import { formatCourse360Dollars } from "@shared/course360PriceDisplay";
import {
  BookOpen,
  Users,
  BarChart3,
  Zap,
  Shield,
  Globe,
  CheckCircle2,
  X,
  Play,
  Award,
  FileText,
  Video,
  Layers,
  ArrowRight,
  Star,
  Sparkles,
  TrendingUp,
  Upload,
  Mic,
  Wand2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  COURSE360_HOME_BANNER_ALT,
  COURSE360_HOME_BANNER_URL,
  COURSE360_PLATFORM_LOGO_ALT,
  COURSE360_PLATFORM_LOGO_URL,
} from "@/config/platformBrand";

// ─── Brand colors ─────────────────────────────────────────────────────────────
const TEAL = "#24abbc";
const AQUA = "#4ad9e0";
// Retain former marketing copy and JSX reversibly; only current public offers render.
const SHOW_RETAINED_CONTENT_MARKETING = COURSE360_PUBLIC_OFFERING.studio || COURSE360_PUBLIC_OFFERING.creator;

// ─── Navigation ───────────────────────────────────────────────────────────────
function LandingNav({ user }: { user?: { name?: string | null; email?: string | null } | null }) {
  return (
    <nav className="fixed top-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-sm border-b border-gray-100 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Logo */}
        <a href="/" className="flex items-center gap-1 select-none">
          <img
            src={COURSE360_PLATFORM_LOGO_URL}
            alt={COURSE360_PLATFORM_LOGO_ALT}
            className="h-11 w-32 object-contain object-left"
          />
        </a>

        {/* Nav links */}
        <div className="hidden md:flex items-center gap-8">
          <a href="#run-your-school" className="text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors">
            Run Your School
          </a>
          <a href={SHOW_RETAINED_CONTENT_MARKETING ? "#create-content" : "#quiz-creator"} className="text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors">
            {SHOW_RETAINED_CONTENT_MARKETING ? "Create Content" : "Quiz Creator"}
          </a>
          <a href="#pricing" className="text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors">
            Pricing
          </a>
          {/* Products dropdown */}
          <div className="relative group">
            <button className="text-sm font-medium text-gray-600 hover:text-gray-900 transition-colors flex items-center gap-1">
              Tools <span className="text-xs opacity-60">&#9662;</span>
            </button>
            <div className="absolute top-full left-0 mt-2 w-60 bg-white rounded-xl shadow-xl border border-gray-100 py-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-150 z-50">
              {COURSE360_PUBLIC_OFFERING.creator && (
              <a href="/creator-pro" className="flex items-start gap-3 px-4 py-3 hover:bg-gray-50 transition-colors">
                <span className="text-base mt-0.5">✏️</span>
                <div>
                  <div className="text-sm font-semibold text-gray-900">Course360™ Creator</div>
                  <div className="text-xs text-gray-500">eLearning authoring tool</div>
                </div>
              </a>
              )}
              {COURSE360_PUBLIC_OFFERING.studio && (
              <a href="/studio-pro" className="flex items-start gap-3 px-4 py-3 hover:bg-gray-50 transition-colors">
                <span className="text-base mt-0.5">🎦</span>
                <div>
                  <div className="text-sm font-semibold text-gray-900">Course360™ Studio</div>
                  <div className="text-xs text-gray-500">Course authoring &amp; hosting</div>
                </div>
              </a>
              )}
              <a href="/quiz-creator-pro" className="flex items-start gap-3 px-4 py-3 hover:bg-gray-50 transition-colors">
                <span className="text-base mt-0.5">📝</span>
                <div>
                  <div className="text-sm font-semibold text-gray-900">Course360™ Quiz Creator</div>
                  <div className="text-xs text-gray-500">Standalone quiz builder</div>
                </div>
              </a>
            </div>
          </div>
        </div>

        {/* Auth buttons — context-aware */}
        <div className="flex items-center gap-3">
          {user ? (
            <>
              <span className="text-sm text-gray-500 hidden sm:block">
                {user.name ?? user.email}
              </span>
              <a
                href="/lms"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-white px-4 py-2 rounded-lg transition-all hover:opacity-90 hover:shadow-md"
                style={{ background: `linear-gradient(135deg, ${TEAL}, ${AQUA})` }}
              >
                Go to Dashboard <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </>
          ) : (
            <>
              <a
                href="/login"
                className="text-sm font-semibold text-gray-700 hover:text-gray-900 transition-colors"
              >
                Log In
              </a>
              <a
                href="/register"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-white px-4 py-2 rounded-lg transition-all hover:opacity-90 hover:shadow-md"
                style={{ background: `linear-gradient(135deg, ${TEAL}, ${AQUA})` }}
               >
                Start 14-Day Trial <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}

// ─── Hero ──────────────────────────────────────────────────────────────────────
function HeroSection() {
  return (
    <section id="hero" className="relative pt-32 pb-24 overflow-hidden bg-white">
      {/* Background gradient blobs */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute -top-40 -right-40 w-[600px] h-[600px] rounded-full opacity-10 blur-3xl"
          style={{ background: `radial-gradient(circle, ${AQUA}, ${TEAL})` }}
        />
        <div
          className="absolute -bottom-20 -left-20 w-[400px] h-[400px] rounded-full opacity-8 blur-3xl"
          style={{ background: `radial-gradient(circle, ${TEAL}, transparent)` }}
        />
      </div>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <div className="mx-auto mb-10 max-w-5xl pt-1">
          <img
            src={COURSE360_HOME_BANNER_URL}
            alt={COURSE360_HOME_BANNER_ALT}
            className="w-full rounded-2xl border border-teal-100 bg-white shadow-2xl"
          />
        </div>
        <div
          className="mb-6 inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full border"
          style={{ color: TEAL, borderColor: `${TEAL}40`, background: `${TEAL}10` }}
        >
          <Sparkles className="w-3 h-3" /> Course tools for online educators
        </div>

        <h1
          className="text-5xl sm:text-6xl lg:text-7xl font-extrabold text-gray-900 leading-tight tracking-tight mb-6"
          style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
        >
          Run Your School.
          <br />
          <span style={{ color: TEAL }}>{SHOW_RETAINED_CONTENT_MARKETING ? "Create Content." : "Build Better Quizzes."}</span>
        </h1>

        <p className="text-lg font-semibold text-gray-700 mb-4">{SHOW_RETAINED_CONTENT_MARKETING ? "Build Your Knowledge Into an Online School — or create the content that powers one." : "Build Your Knowledge Into an Online School — with Quiz Creator available as a separate add-on."}</p>
        <p className="max-w-2xl mx-auto text-xl text-gray-500 leading-relaxed mb-10">
          Run Your School with the LMS Learning Delivery Platform: deliver, manage, enroll, sell, and report.
          {SHOW_RETAINED_CONTENT_MARKETING ? <>Create Content with the Content Creator Platform: interactive authoring, capture and editing, and assessments.
          Two focused approaches. One Course360™ family.</> : <>Build assessments with Course360™ Quiz Creator, purchased separately from your school plan.
          Choose LMS delivery, the Quiz Creator add-on, or both with separate subscriptions.</>}
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-6">
          <a
            href="#run-your-school"
            className="inline-flex items-center gap-2 text-base font-bold px-8 py-4 rounded-xl text-white shadow-lg transition-all hover:shadow-xl hover:scale-105"
            style={{ background: `linear-gradient(135deg, ${TEAL}, ${AQUA})` }}
           >
            Run Your School <ArrowRight className="w-4 h-4" />
          </a>
          <a
            href={SHOW_RETAINED_CONTENT_MARKETING ? "#create-content" : "#quiz-creator"}
            className="inline-flex items-center gap-2 text-base font-semibold text-gray-700 px-8 py-4 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 transition-all"
          >
            <Layers className="w-4 h-4" style={{ color: TEAL }} /> {SHOW_RETAINED_CONTENT_MARKETING ? "Create Content" : "Explore Quiz Creator"}
          </a>
        </div>
        <p className="text-sm text-gray-600 mb-12">School plans start with a 14-day trial. A card is required at secure checkout first; your subscription renews afterward unless cancelled.</p>

        {/* Trust bar */}
        <div className="flex flex-wrap items-center justify-center gap-6 text-sm text-gray-400">
          {[
            "Course and quiz tools",
            "Organization workspaces",
            "Plan options",
          ].map((t) => (
            <span key={t} className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" style={{ color: TEAL }} />
              {t}
            </span>
          ))}
        </div>

      </div>
    </section>
  );
}

// ─── Features ─────────────────────────────────────────────────────────────────
const FEATURES = [
  {
    icon: Wand2,
    title: "AI Course & Page Builder",
    description:
      "Use AI-assisted drafts as a starting point for course outlines, lesson content, and school pages. Review and refine the draft before you publish it for your learners.",
    color: TEAL,
  },
  {
    icon: BookOpen,
    title: "Powerful Course Builder",
    description:
      "Build multi-section courses with video lessons, quizzes, downloadable resources, and drip scheduling.",
    color: TEAL,
  },
  {
    icon: Video,
    title: "Course360™ Studio™",
    description:
      "Create Content with browser-based screen, camera, and audio capture. Edit your recordings into lesson media, then choose how to use them in your learning workflow.",
    color: TEAL,
  },
  {
    icon: Users,
    title: "Member Management",
    description:
      "Invite students, manage group enrollments, assign roles, track progress, and issue certificates — all from a single, intuitive dashboard.",
    color: TEAL,
  },
  {
    icon: BarChart3,
    title: "Deep Analytics",
    description:
      "Run Your School with learning and sales reporting. Review learner progress, completions, and quiz results; analytics and export options depend on your school plan.",
    color: TEAL,
  },
  {
    icon: Globe,
    title: "Branded School Page",
    description:
      "Launch a fully branded public school page where students can browse your catalog, enroll, and access their courses — all under your name.",
    color: TEAL,
  },
  {
    icon: Zap,
    title: "Marketing & Sales Tools",
    description:
      "Connect your school catalog to sales pages and checkout. Use coupons, campaigns, funnels, and affiliate tools where included in your plan, with your team in control.",
    color: TEAL,
  },
  {
    icon: Upload,
    title: "SCORM & HTML5 Support",
    description:
      "Bring SCORM 1.2, SCORM 2004, and HTML5 learning content into your organization-owned library. Deliver supported packages through your school's learning workflow.",
    color: TEAL,
  },
  {
    icon: Shield,
    title: "Enterprise-Grade Security",
    description:
      "Manage organization roles, content access, and learner sessions. Keep school administration and your organization-owned content separate from public platform marketing.",
    color: TEAL,
  },
  {
    icon: Layers,
    title: "Bundles & Memberships",
    description:
      "Package your school courses into bundles and offer membership access. Choose the course and membership limits that fit your organization and delivery model.",
    color: TEAL,
  },
];

function FeaturesSection() {
  return (
    <section id="features" className="py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <div
            className="mb-4 inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full border"
            style={{ color: TEAL, borderColor: `${TEAL}40`, background: `${TEAL}10` }}
          >
            Everything You Need
          </div>
          <h2
            className="text-4xl sm:text-5xl font-extrabold text-gray-900 mb-4 tracking-tight"
            style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
          >
            Your school. Your content. A connected workflow.
          </h2>
          <p className="max-w-2xl mx-auto text-lg text-gray-500">
            {SHOW_RETAINED_CONTENT_MARKETING ? <>Run Your School with delivery and management tools. Create Content with focused authoring,
            media, and assessment workflows. Choose the plans you need without replacing your organization's content.</> : <>Run Your School with LMS delivery and management tools. Add Quiz Creator separately for assessment authoring,
            while keeping your organization's catalog and learners in your control.</>}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {FEATURES.filter(f => f.title !== "Course360™ Studio™" || COURSE360_PUBLIC_OFFERING.studio).map((f) => {
            const Icon = f.icon;
            return (
              <div
                key={f.title}
                className="group relative p-6 rounded-2xl border border-gray-100 bg-white hover:shadow-lg transition-all duration-300 hover:-translate-y-1"
              >
                <div
                  className="w-11 h-11 rounded-xl flex items-center justify-center mb-4"
                  style={{ background: `${f.color}15` }}
                >
                  <Icon className="w-5 h-5" style={{ color: f.color }} />
                </div>
                <h3 className="text-base font-bold text-gray-900 mb-2">{f.title}</h3>
                <p className="text-sm text-gray-500 leading-relaxed">{f.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ─── How It Works ─────────────────────────────────────────────────────────────
function HowItWorksSection() {
  const steps = [
    {
      number: "01",
      title: "Create Your School",
      description:
        "Choose your LMS plan and complete secure checkout first for the card-backed 14-day trial. Set up your organization's school, branding, and public catalog.",
      icon: Sparkles,
    },
    {
      number: "02",
      title: "Build Your Courses",
      description:
        SHOW_RETAINED_CONTENT_MARKETING
          ? "Create Content with interactive authoring, browser capture and editing, or assessment tools. Bring existing course files and resources into your school library, then review before publishing."
          : "Build courses in your LMS and bring existing course files and resources into your school library. For dedicated assessment authoring, choose the separate Quiz Creator add-on. Review before publishing.",
      icon: BookOpen,
    },
    {
      number: "03",
      title: "Enroll Your Students",
      description:
        "Run Your School by inviting learners, managing groups, and sharing your public catalog. Sell course or membership access with the tools included in your plan.",
      icon: Users,
    },
    {
      number: "04",
      title: "Track & Grow",
      description:
        "Review learner progress, completions, quiz performance, and school reporting. Use those results to improve your content and delivery; advanced reporting and campaigns depend on your plan.",
      icon: TrendingUp,
    },
  ];

  return (
    <section id="how-it-works" className="py-24 bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <div
            className="mb-4 inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full border"
            style={{ color: TEAL, borderColor: `${TEAL}40`, background: `${TEAL}10` }}
          >
            Simple Process
          </div>
          <h2
            className="text-4xl sm:text-5xl font-extrabold text-gray-900 mb-4 tracking-tight"
            style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
          >
            Create the content. Run the school.
          </h2>
          <p className="max-w-xl mx-auto text-lg text-gray-500">
            Start with the workflow you need today. Connect content creation with school delivery
            when you're ready — with your catalog and learners still in your organization's control.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {steps.map((step) => {
            const Icon = step.icon;
            return (
              <div key={step.number} className="relative z-10 text-center">
                <div
                  className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-sm"
                  style={{
                    background: `linear-gradient(135deg, ${TEAL}20, ${AQUA}20)`,
                    border: `2px solid ${TEAL}30`,
                  }}
                >
                  <Icon className="w-7 h-7" style={{ color: TEAL }} />
                </div>
                <div className="text-xs font-bold tracking-widest mb-2" style={{ color: TEAL }}>
                  {step.number}
                </div>
                <h3 className="text-base font-bold text-gray-900 mb-2">{step.title}</h3>
                <p className="text-sm text-gray-500 leading-relaxed">{step.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ─── Testimonials ─────────────────────────────────────────────────────────────
// These testimonials were previously approved for the Course360 homepage by the
// platform owner. They are intentionally static marketing copy, not generated
// content or seeded into organization-scoped page templates.
function TestimonialsSection() {
  const testimonials = [
    {
      quote:
        "Course360™ replaced three separate tools I was paying for. The SCORM support alone saved me hours every week, and my students love the clean learning experience.",
      name: "Dr. Sarah Mitchell",
      role: "Medical Education Director",
      rating: 5,
    },
    {
      quote:
        "I launched my first course in under an hour. The analytics dashboard showed me exactly which lessons students were dropping off, so I could fix them fast.",
      name: "James Okafor",
      role: "Corporate Trainer",
      rating: 5,
    },
    {
      quote:
        "The branded school page looks incredibly professional. My students can't believe I built it myself — they think I hired a developer.",
      name: "Priya Sharma",
      role: "Yoga & Wellness Instructor",
      rating: 5,
    },
  ];

  return (
    <section aria-labelledby="testimonials-heading" className="py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <h2
            id="testimonials-heading"
            className="text-4xl sm:text-5xl font-extrabold text-gray-900 mb-4 tracking-tight"
            style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
          >
            Educators love Course360™
          </h2>
          <p className="text-lg text-gray-500">Real results from real creators.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {testimonials.map((testimonial) => (
            <article
              key={testimonial.name}
              className="p-6 rounded-2xl border border-gray-100 bg-gray-50 flex flex-col"
            >
              <div className="flex gap-0.5 mb-4" aria-label={`${testimonial.rating} out of 5 stars`}>
                {Array.from({ length: testimonial.rating }).map((_, index) => (
                  <Star key={index} className="w-4 h-4 fill-yellow-400 text-yellow-400" aria-hidden="true" />
                ))}
              </div>
              <blockquote className="text-gray-700 text-sm leading-relaxed flex-1 mb-4">
                “{testimonial.quote}”
              </blockquote>
              <footer>
                <div className="font-semibold text-gray-900 text-sm">{testimonial.name}</div>
                <div className="text-xs text-gray-400">{testimonial.role}</div>
              </footer>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

// ─── Pricing ──────────────────────────────────────────────────────────────────
type PricingTier = {
  name: string;
  price: string;
  period: string;
  description: string;
  cta: string;
  highlighted: boolean;
  badge?: string;
  features: string[];
};

const PRICING_TIERS: PricingTier[] = [
  {
    name: "Starter",
    price: formatCourse360Dollars(COURSE360_PRICES.starter.monthly),
    period: "per month",
    description: "For creators building their course and membership catalog. Includes a 14-day card-backed trial.",
    cta: "Start 14-Day Trial",
    highlighted: false,
    features: [
      "Up to 5 courses",
      "Up to 1,000 students",
      "1 TB storage",
      "1 membership tier",
      "SCORM 1.2 & 2004 support",
      "Stripe payments — 0% platform fee",
    ],
  },
  {
    name: "Builder",
    price: formatCourse360Dollars(COURSE360_PRICES.builder.monthly),
    period: "per month",
    description: "For schools using courses, communities, and multiple instructors. Includes a 14-day card-backed trial.",
    cta: "Start 14-Day Trial",
    highlighted: true,
    features: [
      "Up to 20 courses",
      "Up to 5,000 students",
      "2 TB storage",
      "3 membership tiers",
      "Community access",
      "Custom domain",
      "Stripe payments — 0% platform fee",
    ],
  },
  {
    name: "Pro",
    price: formatCourse360Dollars(COURSE360_PRICES.pro.monthly),
    period: "per month",
    description: "For schools using analytics, email marketing, and broader plan limits. Includes a 14-day card-backed trial.",
    cta: "Start 14-Day Trial",
    highlighted: false,
    features: [
      "Up to 50 courses",
      "Up to 15,000 students",
      "5 TB storage",
      "10 membership tiers",
      "Email campaigns",
      "Deep analytics & exports",
      "White-label branding",
      "Affiliate platform",
      "SSO / SAML",
      "Stripe payments — 0% platform fee",
    ],
  },
  {
    name: "Enterprise",
    price: "Custom",
    period: "contact us",
    description: "For organizations that need a custom plan and service configuration.",
    cta: "Contact Sales",
    highlighted: false,
    features: [
      "Custom plan limits",
      "Custom storage allocation",
      "Dedicated account manager",
      "Custom onboarding & training",
      "Service-level planning",
      "Custom integrations & API",
      "Audit logs & compliance reports",
            "Stripe payments — 0% platform fee",
    ],
  },
];
type ComparisonRow = { feature: string; starter: boolean | string; builder: boolean | string; pro: boolean | string; enterprise: boolean | string };
const COMPARISON_FEATURES: ComparisonRow[] = [
  { feature: "Courses", starter: "5", builder: "20", pro: "50", enterprise: "Unlimited" },
  { feature: "Students", starter: "1,000", builder: "5,000", pro: "15,000", enterprise: "Unlimited" },
  { feature: "Storage", starter: "1 TB", builder: "2 TB", pro: "5 TB", enterprise: "Unlimited" },
  { feature: "Video lessons", starter: true, builder: true, pro: true, enterprise: true },
  { feature: "Quiz builder", starter: true, builder: true, pro: true, enterprise: true },
  { feature: "Public school page", starter: true, builder: true, pro: true, enterprise: true },
  { feature: "SCORM support", starter: true, builder: true, pro: true, enterprise: true },
  { feature: "Course360™ Studio™", starter: false, builder: true, pro: true, enterprise: true },
  { feature: "Membership tiers", starter: "1", builder: "3", pro: "10", enterprise: "Unlimited" },
  { feature: "Community", starter: false, builder: true, pro: true, enterprise: true },
  { feature: "Custom domain", starter: false, builder: true, pro: true, enterprise: true },
  { feature: "White-label branding", starter: false, builder: false, pro: true, enterprise: true },
  { feature: "Email campaigns", starter: false, builder: false, pro: true, enterprise: true },
  { feature: "Deep analytics", starter: false, builder: false, pro: true, enterprise: true },
  { feature: "Affiliate platform", starter: false, builder: false, pro: true, enterprise: true },
  { feature: "SSO / SAML", starter: false, builder: false, pro: true, enterprise: true },
  { feature: "Platform transaction fee", starter: "0%", builder: "0%", pro: "0%", enterprise: "0%" },
  { feature: "Stripe payment gateway", starter: true, builder: true, pro: true, enterprise: true },
  { feature: "Group registrations", starter: false, builder: false, pro: true, enterprise: true },
  { feature: "Dedicated support", starter: false, builder: false, pro: false, enterprise: true },
];

function PricingSection() {
  return (
    <section id="pricing" className="py-24 bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-16">
          <div
            className="mb-4 inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-full border"
            style={{ color: TEAL, borderColor: `${TEAL}40`, background: `${TEAL}10` }}
          >
            Simple Pricing
          </div>
          <h2
            className="text-4xl sm:text-5xl font-extrabold text-gray-900 mb-4 tracking-tight"
            style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
          >
            Run Your School: LMS plans
          </h2>
          <p className="text-xl text-gray-500 max-w-2xl mx-auto">
            Every paid plan begins with a 14-day card-backed trial, then continues as a paid subscription unless cancelled before renewal.
          </p>
        </div>

        {/* Pricing cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-20 items-start">
          {PRICING_TIERS.map((tier) => (
            <div
              key={tier.name}
              className={`relative rounded-2xl p-8 flex flex-col ${
                tier.highlighted
                  ? "shadow-2xl border-2"
                  : "border border-gray-200 bg-white"
              }`}
              style={
                tier.highlighted
                  ? {
                      background: `linear-gradient(160deg, #fff 0%, ${TEAL}08 100%)`,
                      borderColor: TEAL,
                    }
                  : {}
              }
            >
              {tier.badge && (
                <div
                  className="absolute -top-3 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full text-xs font-bold text-white shadow"
                  style={{ background: `linear-gradient(135deg, ${TEAL}, ${AQUA})` }}
                >
                  {tier.badge}
                </div>
              )}

              <div className="mb-6">
                <h3 className="text-lg font-bold text-gray-900 mb-1">{tier.name}</h3>
                <div className="flex items-baseline gap-1 mb-2">
                  <span
                    className="text-4xl font-extrabold"
                    style={{
                      color: tier.highlighted ? TEAL : "inherit",
                      fontFamily: "'Plus Jakarta Sans', sans-serif",
                    }}
                  >
                    {tier.price}
                  </span>
                  <span className="text-sm text-gray-400">/ {tier.period}</span>
                </div>
                <p className="text-sm text-gray-500">{tier.description}</p>
              </div>

              <ul className="space-y-2.5 flex-1 mb-8">
                {tier.features.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-gray-700">
                    <CheckCircle2
                      className="w-4 h-4 mt-0.5 shrink-0"
                      style={{ color: TEAL }}
                    />
                    {f}
                  </li>
                ))}
              </ul>

              <a
                href={
                  tier.name === "Enterprise"
                    ? "mailto:hello@course360.app"
                    : `/register?plan=${tier.name.toLowerCase()}`
                }
                className={`w-full text-center py-3 px-6 rounded-xl text-sm font-bold transition-all block ${
                  tier.highlighted
                    ? "text-white shadow-md hover:shadow-lg hover:opacity-90"
                    : "text-gray-700 border border-gray-200 bg-white hover:bg-gray-50"
                }`}
                style={
                  tier.highlighted
                    ? { background: `linear-gradient(135deg, ${TEAL}, ${AQUA})` }
                    : {}
                }
              >
                {tier.cta}
              </a>
            </div>
          ))}
        </div>

        {/* Comparison table */}
        <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-sm">
          <div className="px-6 py-5 border-b border-gray-100">
            <h3 className="text-lg font-bold text-gray-900">Full Feature Comparison</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50">
                  <th className="text-left px-6 py-3 font-semibold text-gray-600 w-1/3">
                    Feature
                  </th>
                  <th className="text-center px-3 py-3 font-semibold text-gray-600">Starter</th>
                  <th className="text-center px-3 py-3 font-bold" style={{ color: TEAL }}>Builder</th>
                  <th className="text-center px-3 py-3 font-semibold text-gray-600">Pro</th>
                  <th className="text-center px-3 py-3 font-semibold text-gray-600">Enterprise</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_FEATURES.filter(row => row.feature !== "Course360™ Studio™" || COURSE360_PUBLIC_OFFERING.studio).map((row, i) => (
                  <tr
                    key={row.feature}
                    className={i % 2 === 0 ? "bg-white" : "bg-gray-50/50"}
                  >
                    <td className="px-6 py-3 text-gray-700">{row.feature}</td>
                    {(["starter", "builder", "pro", "enterprise"] as const).map((tier) => (
                      <td key={tier} className="px-4 py-3 text-center">
                        {typeof row[tier] === "boolean" ? (
                          row[tier] ? (
                            <CheckCircle2
                              className="w-4 h-4 mx-auto"
                              style={{ color: TEAL }}
                            />
                          ) : (
                            <X className="w-4 h-4 mx-auto text-gray-300" />
                          )
                        ) : (
                          <span
                            className={`font-medium ${tier === "pro" ? "font-semibold" : ""}`}
                            style={tier === "pro" ? { color: TEAL } : { color: "#4b5563" }}
                          >
                            {row[tier] as string}
                          </span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── Final CTA ────────────────────────────────────────────────────────────────
function CtaSection() {
  return (
    <section
      className="py-24 relative overflow-hidden"
      style={{ background: `linear-gradient(135deg, ${TEAL}, ${AQUA})` }}
    >
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-0 right-0 w-96 h-96 rounded-full bg-white/10 blur-3xl" />
        <div className="absolute bottom-0 left-0 w-64 h-64 rounded-full bg-white/10 blur-3xl" />
      </div>
      <div className="relative max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <h2
          className="text-4xl sm:text-5xl font-extrabold text-white mb-6 tracking-tight"
          style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
        >
          Run Your School.
          <br />
          {SHOW_RETAINED_CONTENT_MARKETING ? "Create Content. Grow what’s next." : "Assess Learning. Grow what’s next."}
        </h2>
        <p className="text-xl text-white/80 mb-10 max-w-xl mx-auto">
          Give your learners a school you control and content built for the way they learn.
          {COURSE360_PUBLIC_OFFERING.creatorSchoolPackages ? "Choose school delivery, content creation, or a school + Creator Web package." : "Choose an LMS school plan and, when you need it, Quiz Creator as a separate paid add-on."}
        </p>
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <a
            href="/register"
            className="inline-flex items-center gap-2 text-base font-bold px-8 py-4 rounded-xl bg-white hover:bg-gray-50 shadow-lg transition-all hover:shadow-xl hover:scale-105"
            style={{ color: TEAL }}
          >
            Create Your Account <ArrowRight className="w-4 h-4" />
          </a>
          <a
            href="/login"
            className="inline-flex items-center gap-2 text-base font-semibold px-8 py-4 rounded-xl border-2 border-white/40 text-white hover:bg-white/10 transition-all"
          >
            Already have an account? Log In
          </a>
        </div>
      </div>
    </section>
  );
}

// ─── Footer ───────────────────────────────────────────────────────────────────
function LandingFooter() {
  return (
    <footer className="bg-gray-900 text-gray-400 py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-8 mb-10">
          <div className="sm:col-span-1">
            <div
              className="text-2xl font-extrabold mb-3"
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            >
              <span className="text-white">Course</span>
              <span style={{ color: AQUA }}>360</span>
              <span className="text-white text-lg">™</span>
            </div>
            <p className="text-sm leading-relaxed mb-3">
              Tools for online educators, trainers, and course creators.
            </p>
            <p className="text-xs leading-relaxed text-gray-500">
              Host SCORM 1.2 &amp; SCORM 2004 content, build and sell online courses, manage
              learners, and track completions with a learning management system (LMS).
              Supports HTML5 eLearning, quiz builder, custom subdomains, and course analytics.
            </p>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-widest text-gray-500 mb-4">
              Platform
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <a href="#features" className="hover:text-white transition-colors">
                  Features
                </a>
              </li>
              <li>
                <a href="#pricing" className="hover:text-white transition-colors">
                  Pricing
                </a>
              </li>
              <li>
                <a href="#how-it-works" className="hover:text-white transition-colors">
                  How It Works
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-widest text-gray-500 mb-4">
              Standalone Tools
            </h4>
            <ul className="space-y-2 text-sm">
              {COURSE360_PUBLIC_OFFERING.creator && (
              <li>
                <a href="/creator-pro" className="hover:text-white transition-colors">
                  Course360™ Creator
                </a>
              </li>
              )}
              {COURSE360_PUBLIC_OFFERING.studio && (
              <li>
                <a href="/studio-pro" className="hover:text-white transition-colors">
                  Course360™ Studio
                </a>
              </li>
              )}
              <li>
                <a href="/quiz-creator-pro" className="hover:text-white transition-colors">
                  Course360™ Quiz Creator
                </a>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-widest text-gray-500 mb-4">
              Resources
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <a href="#" className="hover:text-white transition-colors">
                  Documentation
                </a>
              </li>
              <li>
                <a href="#" className="hover:text-white transition-colors">
                  Blog
                </a>
              </li>
              <li>
                <a href="mailto:hello@course360.app" className="hover:text-white transition-colors">
                  Contact Us
                </a>
              </li>
              <li>
                <a href="/support" className="hover:text-white transition-colors">
                  Support Center
                </a>
              </li>
            </ul>
          </div>
          <div>
            <h4 className="text-xs font-semibold uppercase tracking-widest text-gray-500 mb-4">
              Legal
            </h4>
            <ul className="space-y-2 text-sm">
              <li>
                <a href="/privacy" className="hover:text-white transition-colors">
                  Privacy Policy
                </a>
              </li>
              <li>
                <a href="/terms" className="hover:text-white transition-colors">
                  Terms of Service
                </a>
              </li>
              <li>
                <a href="/policies" className="hover:text-white transition-colors">
                  All Policies
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-gray-800 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-xs">© {new Date().getFullYear()} Course360™. All rights reserved. <a href="https://soundmedianow.com/" target="_blank" rel="noopener noreferrer" className="underline hover:opacity-80 transition-opacity">a SoundMedia, Inc. brand</a></p>
          <p className="text-xs">Built for educators, by educators. <a href="https://www.soundmedianow.com" target="_blank" rel="noreferrer" className="underline text-gray-300 hover:text-white">Designed by SoundMedia, Inc.</a></p>
        </div>
      </div>
    </footer>
  );
}

// ─── Main Export ──────────────────────────────────────────────────────────────
export default function LandingPage({ crossToolOffers }: { params?: Record<string, string | undefined>; crossToolOffers?: Course360CrossToolOffersProps } = {}) {
  const { user, loading } = useAuth();

  useEffect(() => {
    document.title = SHOW_RETAINED_CONTENT_MARKETING ? "Course360™ — Run Your School. Create Content." : "Course360™ — Run Your School. Quiz Creator Add-on.";
  }, []);

  // Show branded loading screen only while we're waiting for the server
  if (loading) return <LoadingScreen />;

  return (
    <div className="min-h-screen bg-white">
      <LandingNav user={user} />
      <HeroSection />
      <Course360SchoolTrack />
      <PricingSection />
      <Course360ContentTrack />
      <FeaturesSection />
      <HowItWorksSection />
      <TestimonialsSection />
      {/* Gate the entire mount: neither injected offers nor the default query/checkout adapter may run. */}
      {course360IsPublicCrossToolOffer(undefined) && (crossToolOffers !== undefined ? <Course360CrossToolOffers {...crossToolOffers} /> : <Course360CrossToolCheckout />)}
      <CtaSection />
      <LandingFooter />
    </div>
  );
}
