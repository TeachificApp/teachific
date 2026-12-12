/**
 * Public membership page, /memberships/:id.
 *
 * - Everyone sees the sales page built in the membership's page builder, with
 *   "Join" buttons that go to hosted checkout. Without blocks it falls back to
 *   a simple layout from the membership's settings.
 * - Signed-in active members see the member page instead.
 *
 * School admins add ?preview=admin to see an inactive membership, and
 * &view=member to preview the member page.
 */
import { useMemo } from "react";
import { useParams, useSearch } from "wouter";
import { Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { RenderBlock } from "@/pages/lms/CourseLanding";
import type { Block } from "@/components/BlockPreview";

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">{children}</div>;
}

function priceLabel(price: number, interval: string) {
  if (!price) return "Free";
  const amount = `$${price.toFixed(2)}`;
  if (interval === "monthly") return `${amount}/month`;
  if (interval === "yearly") return `${amount}/year`;
  return amount;
}

export default function MembershipPublicPage() {
  const { id = "" } = useParams<{ id: string }>();
  const params = new URLSearchParams(useSearch());
  const preview = params.get("preview") === "admin";
  const previewMember = preview && params.get("view") === "member";
  const membershipId = Number(id);
  const { user } = useAuth();

  const pageQuery = trpc.membershipExtras.getPublicPage.useQuery(
    { membershipId, preview },
    { enabled: Number.isInteger(membershipId) && membershipId > 0, retry: false },
  );
  const page = pageQuery.data;
  const showMemberPage = !!page && (previewMember || (page.isMember && !preview));
  const blocks = useMemo<Block[]>(
    () => ((showMemberPage ? page?.memberBlocks : page?.salesBlocks) ?? []) as Block[],
    [page, showMemberPage],
  );

  if (pageQuery.isLoading) {
    return <Centered><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></Centered>;
  }
  if (!page) {
    return (
      <Centered>
        <h1 className="text-2xl font-semibold text-gray-900">Membership not found</h1>
        <p className="text-gray-500">This membership doesn't exist or isn't available.</p>
      </Centered>
    );
  }

  const label = priceLabel(page.price, page.billingInterval);
  const checkoutHref = `/checkout/membership/${page.id}`;
  const closed = page.enrollmentClosed && !page.isMember;
  const ctaText = page.isMember ? "You're a member" : closed ? "Enrollment closed" : page.price ? "Join now" : "Join free";
  const onJoin = () => {
    if (page.isMember || closed) return;
    window.location.href = checkoutHref;
  };
  const course = { ...page, title: page.name, orgId: page.orgId };

  const previewBanner = page.isPreview && (
    <div className="bg-amber-100 px-4 py-2 text-center text-sm text-amber-900">
      Preview of the {showMemberPage ? "member page" : "sales page"}
      {!page.isActive ? " (inactive: not visible to the public yet)" : ""}
      {" · "}
      <a className="font-medium underline" href={`/memberships/${page.id}?preview=admin${showMemberPage ? "" : "&view=member"}`}>
        View the {showMemberPage ? "sales page" : "member page"}
      </a>
    </div>
  );

  const memberBar = page.isMember && !showMemberPage && !page.isPreview && (
    <div className="bg-emerald-50 px-4 py-2 text-center text-sm text-emerald-900">
      You're a member. <a className="font-medium underline" href={`/memberships/${page.id}`}>Go to your member page</a>
    </div>
  );

  if (blocks.length > 0) {
    return (
      <div className="min-h-screen bg-white">
        {previewBanner}
        {memberBar}
        {blocks.map(block => (
          <RenderBlock
            key={block.id}
            block={block}
            course={course}
            onEnroll={onJoin}
            enrolling={false}
            ctaText={ctaText}
            price={label}
            slug={String(page.id)}
            user={user as any}
          />
        ))}
      </div>
    );
  }

  if (showMemberPage) {
    return (
      <div className="min-h-screen bg-gray-50">
        {previewBanner}
        <main className="mx-auto max-w-3xl px-4 py-12 text-center">
          <h1 className="text-3xl font-bold text-gray-900">Welcome to {page.name}</h1>
          <p className="mt-3 text-gray-600">Your membership is active. You'll find everything it includes under My Courses in your account.</p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {previewBanner}
      {memberBar}
      <main className="mx-auto max-w-3xl px-4 py-10">
        <div className="space-y-4 rounded-2xl border bg-white p-6 shadow-sm sm:p-8">
          <h1 className="text-3xl font-bold text-gray-900">{page.name}</h1>
          {page.description && <p className="whitespace-pre-line text-gray-700">{page.description}</p>}
          {page.includedCount > 0 && (
            <p className="text-sm text-gray-500">Includes {page.includedCount} item{page.includedCount === 1 ? "" : "s"}</p>
          )}
          {page.trialDays > 0 && !page.isMember && (
            <p className="text-sm text-gray-500">{page.trialDays}-day free trial</p>
          )}
          <div className="flex items-center gap-4 pt-2">
            {!page.isMember && <span className="text-2xl font-semibold text-gray-900">{label}</span>}
            <Button size="lg" disabled={page.isMember || closed} onClick={onJoin}>{ctaText}</Button>
          </div>
        </div>
      </main>
    </div>
  );
}
