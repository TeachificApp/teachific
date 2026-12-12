/**
 * Public workshop page, /workshops/:idOrSlug.
 *
 * - Everyone sees the sales page built in the workshop's page builder, with
 *   "Register" buttons that go to the school's hosted checkout. Without blocks
 *   it falls back to a layout built from the workshop's settings.
 * - Registered attendees see the attendee page and the meeting link.
 *
 * School admins add ?preview=admin to see a draft, and &view=member to preview
 * the attendee page.
 */
import { useMemo } from "react";
import { useParams, useSearch } from "wouter";
import { CalendarDays, Loader2, MapPin, Users, Video } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { RenderBlock } from "@/pages/lms/CourseLanding";
import type { Block } from "@/components/BlockPreview";

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">{children}</div>;
}

function formatWhen(start: Date | string | null | undefined, end: Date | string | null | undefined, timezone?: string | null) {
  if (!start) return null;
  const opts: Intl.DateTimeFormatOptions = { dateStyle: "full", timeStyle: "short", ...(timezone ? { timeZone: timezone } : {}) };
  try {
    const s = new Date(start).toLocaleString(undefined, opts);
    if (!end) return s;
    return `${s} to ${new Date(end).toLocaleString(undefined, opts)}`;
  } catch {
    return new Date(start).toLocaleString();
  }
}

const FORMAT_LABEL: Record<string, string> = { in_person: "In person", virtual: "Online", hybrid: "In person and online" };

export default function WorkshopPublicPage() {
  const { id = "" } = useParams<{ id: string }>();
  const params = new URLSearchParams(useSearch());
  const preview = params.get("preview") === "admin";
  const previewAttendee = preview && params.get("view") === "member";
  const { user } = useAuth();

  const pageQuery = trpc.workshopPages.getPublicPage.useQuery(
    { idOrSlug: id, preview },
    { enabled: id.length > 0, retry: false },
  );
  const page = pageQuery.data;
  const showAttendeePage = !!page && (previewAttendee || (page.isRegistered && !preview));
  const blocks = useMemo<Block[]>(
    () => ((showAttendeePage ? page?.memberBlocks : page?.salesBlocks) ?? []) as Block[],
    [page, showAttendeePage],
  );

  if (pageQuery.isLoading) {
    return <Centered><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></Centered>;
  }
  if (!page) {
    return (
      <Centered>
        <h1 className="text-2xl font-semibold text-gray-900">Workshop not found</h1>
        <p className="text-gray-500">This workshop doesn't exist or isn't open yet.</p>
      </Centered>
    );
  }

  const label = page.isFree ? "Free" : `$${page.price.toFixed(2)}`;
  const checkoutHref = `/checkout/workshop/${encodeURIComponent(page.slug)}`;
  const blocked = !page.isRegistered && (page.enrollmentClosed || page.isFull);
  const ctaText = page.isRegistered ? "You're registered" : page.isFull ? "Sold out" : page.enrollmentClosed ? "Registration closed" : page.isFree ? "Register free" : "Register now";
  const onRegister = () => {
    if (page.isRegistered || blocked) return;
    window.location.href = checkoutHref;
  };
  const course = { ...page, orgId: page.orgId };
  const when = formatWhen(page.startDate, page.endDate, page.timezone);

  const previewBanner = page.isPreview && (
    <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
      Preview of the {showAttendeePage ? "attendee page" : "sales page"}
      {page.status !== "published" ? " (not published: hidden from the public)" : ""}
      {" · "}
      <a className="font-medium underline" href={`/workshops/${page.id}?preview=admin${showAttendeePage ? "" : "&view=member"}`}>
        View the {showAttendeePage ? "sales page" : "attendee page"}
      </a>
    </div>
  );

  const registeredBar = page.isRegistered && !showAttendeePage && !page.isPreview && (
    <div className="bg-emerald-50 px-4 py-2 text-center text-sm text-emerald-900">
      You're registered. <a className="font-medium underline" href={`/workshops/${page.id}`}>Go to your attendee page</a>
    </div>
  );

  const details = (
    <ul className="space-y-2 text-sm text-gray-700">
      {when && <li className="flex items-start gap-2"><CalendarDays className="mt-0.5 h-4 w-4 text-gray-400" />{when}</li>}
      <li className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 text-gray-400" />{FORMAT_LABEL[page.format] ?? page.format}{page.location ? ` · ${page.location}` : ""}</li>
      {page.spotsLeft !== null && !page.isRegistered && (
        <li className="flex items-start gap-2"><Users className="mt-0.5 h-4 w-4 text-gray-400" />{page.spotsLeft === 0 ? "No seats left" : `${page.spotsLeft} seat${page.spotsLeft === 1 ? "" : "s"} left`}</li>
      )}
    </ul>
  );

  const joinLink = showAttendeePage && page.virtualUrl && (
    <div className="mx-auto max-w-3xl px-4 pt-6">
      <a href={page.virtualUrl} target="_blank" rel="noopener noreferrer"
        className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 font-medium text-white hover:bg-emerald-700">
        <Video className="h-4 w-4" /> Join the online session
      </a>
    </div>
  );

  if (blocks.length > 0) {
    return (
      <div className="min-h-screen bg-white">
        {previewBanner}
        {registeredBar}
        {joinLink}
        {blocks.map(block => (
          <RenderBlock
            key={block.id}
            block={block}
            course={course}
            onEnroll={onRegister}
            enrolling={false}
            ctaText={ctaText}
            price={label}
            slug={page.slug}
            user={user as any}
          />
        ))}
      </div>
    );
  }

  if (showAttendeePage) {
    return (
      <div className="min-h-screen bg-gray-50">
        {previewBanner}
        <main className="mx-auto max-w-3xl space-y-6 px-4 py-12">
          <div className="text-center">
            <h1 className="text-3xl font-bold text-gray-900">You're registered for {page.title}</h1>
            <p className="mt-3 text-gray-600">Here are the details you need.</p>
          </div>
          <div className="rounded-2xl border bg-white p-6 shadow-sm">{details}</div>
        </main>
        {joinLink}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {previewBanner}
      {registeredBar}
      <main className="mx-auto max-w-3xl px-4 py-10">
        <div className="overflow-hidden rounded-2xl border bg-white shadow-sm">
          {page.coverImageUrl && <img src={page.coverImageUrl} alt="" className="h-56 w-full object-cover" />}
          <div className="space-y-4 p-6 sm:p-8">
            <h1 className="text-3xl font-bold text-gray-900">{page.title}</h1>
            {page.shortDescription && <p className="text-lg text-gray-600">{page.shortDescription}</p>}
            {details}
            {page.description && <p className="whitespace-pre-line text-gray-700">{page.description}</p>}
            {page.instructorName && (
              <div className="flex items-start gap-3 rounded-xl bg-gray-50 p-4">
                {page.instructorImageUrl && <img src={page.instructorImageUrl} alt="" className="h-12 w-12 rounded-full object-cover" />}
                <div>
                  <p className="font-medium text-gray-900">{page.instructorName}</p>
                  {page.instructorBio && <p className="text-sm text-gray-600">{page.instructorBio}</p>}
                </div>
              </div>
            )}
            <div className="flex items-center gap-4 pt-2">
              {!page.isRegistered && (
                <span className="text-2xl font-semibold text-gray-900">
                  {label}
                  {page.compareAtPrice && page.compareAtPrice > page.price && (
                    <span className="ml-2 text-base font-normal text-gray-400 line-through">${page.compareAtPrice.toFixed(2)}</span>
                  )}
                </span>
              )}
              <Button size="lg" disabled={page.isRegistered || blocked} onClick={onRegister}>{ctaText}</Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
