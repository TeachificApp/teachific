import { useMemo, type ReactNode } from "react";
import { useParams, useSearch } from "wouter";
import { BookOpen } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { getSubdomain } from "@/hooks/useSubdomain";
import { useOrgTheme, OrgThemeProvider } from "@/contexts/OrgThemeContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { useOrgBranding } from "@/hooks/useOrgBranding";

export function safeCollectionSlug(value: unknown): string | undefined {
  return typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,99}$/i.test(value) ? value : undefined;
}

export function publicCollectionHref(path: string, orgSlug?: string) {
  if (!/^\/(?!\/)/.test(path) || /[\\\r\n]/.test(path)) return "/education-library";
  const slug = safeCollectionSlug(orgSlug);
  return `${path}${slug ? `${path.includes("?") ? "&" : "?"}orgSlug=${encodeURIComponent(slug)}` : ""}`;
}

export function publicCollectionImage(value: unknown): string | undefined {
  if (typeof value !== "string" || /[\\\r\n]/.test(value)) return undefined;
  if (/^\/(?!\/)/.test(value)) return value;
  try { const url = new URL(value); return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined; } catch { return undefined; }
}

export function usePublicCollectionScope() {
  const params = useParams<{ orgSlug?: string; id?: string }>();
  const search = useSearch();
  const hostSlug = safeCollectionSlug(getSubdomain());
  const hostname = window.location.hostname;
  const isHintHost = ["course360.app", "www.course360.app", "localhost", "127.0.0.1"].includes(hostname) || /\.(?:manus\.(?:computer|space)|up\.railway\.app)$/.test(hostname);
  // A real school host/custom domain must never inherit branding from a forged hint.
  const orgSlug = hostSlug ?? (isHintHost ? safeCollectionSlug(params.orgSlug) ?? safeCollectionSlug(new URLSearchParams(search).get("orgSlug")) : undefined);
  const hint = !hostSlug && isHintHost ? orgSlug : undefined;
  const input = useMemo(() => orgSlug ? { orgSlug } : {}, [orgSlug]);
  const id = params.id && /^[1-9]\d*$/.test(params.id) && Number.isSafeInteger(Number(params.id)) ? Number(params.id) : null;
  return { orgSlug, input, id, href: (path: string) => publicCollectionHref(path, hint), key: `${hostname}:${orgSlug ?? "host"}` };
}

export function Course360PublicCollectionShell({ children, orgSlug, href }: { children: ReactNode; orgSlug?: string; href: (path: string) => string }) {
  const inherited = useOrgTheme();
  const themeQuery = trpc.lms.publicSchool.themeBySlug.useQuery({ slug: orgSlug ?? "" }, { enabled: !!orgSlug, staleTime: 60_000, retry: false });
  const theme = themeQuery.data;
  const name = theme?.orgName || "Education Library";
  const logo = publicCollectionImage(theme?.adminLogoUrl || inherited.adminLogoUrl);
  const primary = theme?.studentPrimaryColor || theme?.primaryColor || inherited.primaryColor;
  useOrgBranding({ schoolName: name, faviconUrl: publicCollectionImage(theme?.faviconUrl), seoDescription: theme?.seoDescription });
  return <ThemeProvider defaultTheme={(theme?.studentTheme as "light" | "dark") ?? inherited.studentTheme ?? "light"}>
    <OrgThemeProvider theme={theme ? {
      primaryColor: primary, accentColor: theme.studentAccentColor || theme.accentColor || inherited.accentColor,
      buttonColor: primary, buttonTextColor: "#ffffff", fontFamily: theme.fontFamily || inherited.fontFamily,
    } : inherited}>
      <div className="min-h-screen bg-background text-foreground">
        <a href="#education-main" className="sr-only focus:not-sr-only focus:block focus:p-3">Skip to content</a>
        <header className="border-b border-border bg-card text-card-foreground">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-5">
            <a href={href("/education-library")} className="flex items-center gap-3 rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--org-primary)]">
              {logo ? <img src={logo} alt="" className="h-9 max-w-36 object-contain" /> : <BookOpen aria-hidden="true" className="h-8 w-8 text-[var(--org-primary)]" />}
              <span className="font-semibold">{name}</span>
            </a>
            <nav aria-label="School navigation" className="flex flex-wrap gap-5 text-sm">
              <a className="rounded hover:underline focus-visible:ring-2 focus-visible:ring-[var(--org-primary)]" href={href("/education-library")}>Education Library</a>
              <a className="rounded hover:underline focus-visible:ring-2 focus-visible:ring-[var(--org-primary)]" href={href("/collections")}>Collections</a>
              <a className="rounded hover:underline focus-visible:ring-2 focus-visible:ring-[var(--org-primary)]" href={href("/login")}>Sign in</a>
            </nav>
          </div>
        </header>
        <main id="education-main" className="mx-auto max-w-6xl px-4 py-10">{children}</main>
        <footer className="mt-12 bg-[#071A2B] px-4 py-8 text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-4 text-sm">
            <span>{name}</span>
            <a href="https://www.soundmedianow.com" target="_blank" rel="noreferrer" className="underline underline-offset-4 focus-visible:outline focus-visible:outline-2">Designed by SoundMedia, Inc.</a>
          </div>
        </footer>
      </div>
    </OrgThemeProvider>
  </ThemeProvider>;
}

export type PublicCollectionCourseCard = {
  id: number; title: string; slug?: string | null; type?: string | null; _source?: string;
  coverImageUrl?: string | null; thumbnailUrl?: string | null; description?: string | null;
  price?: number | string | null; isFree?: boolean;
};

export function Course360PublicCourseCards({ courses, href }: { courses: PublicCollectionCourseCard[]; href: (path: string) => string }) {
  return <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
    {courses.map(course => {
      const image = publicCollectionImage(course.coverImageUrl || course.thumbnailUrl);
      const nativeSlug = safeCollectionSlug(course.slug);
      const path = course._source === "digital_product" ? course.slug ? `/shop/${encodeURIComponent(course.slug)}` : undefined : nativeSlug ? `/courses/${encodeURIComponent(nativeSlug)}` : undefined;
      return <article key={`${course._source ?? "course"}:${course.id}`} className="overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-sm">
        {image ? <img loading="lazy" src={image} alt="" className="aspect-video w-full object-cover" /> : <div className="flex aspect-video items-center justify-center bg-muted text-[var(--org-primary)]"><BookOpen aria-hidden="true" className="h-10 w-10" /></div>}
        <div className="space-y-3 p-5">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{course.type || "Course"}</p>
          <h3 className="text-lg font-semibold">{path ? <a href={href(path)} className="rounded hover:underline focus-visible:ring-2 focus-visible:ring-[var(--org-primary)]">{course.title}</a> : course.title}</h3>
          {course.description && <p className="line-clamp-2 text-sm text-muted-foreground">{course.description}</p>}
          <p className="text-sm font-medium">{course.isFree ? "Free" : course.price != null && Number(course.price) > 0 ? `$${Number(course.price).toFixed(2)}` : "View course for enrollment details"}</p>
          {path ? <a href={href(path)} className="inline-block rounded text-sm font-semibold text-[var(--org-primary)] underline focus-visible:ring-2 focus-visible:ring-[var(--org-primary)]">View {course.type === "download" ? "download" : "course"}</a> : <p className="text-sm text-muted-foreground">Course link unavailable</p>}
        </div>
      </article>;
    })}
  </div>;
}
