import { trpc } from "@/lib/trpc";
import { COURSE360_PLATFORM_ICON_URL } from "@/config/platformBrand";

/**
 * "Powered by Course360™" badge for school-facing pages. Always shown unless
 * the school is on Pro or Enterprise and has turned on white-label; the
 * server decides, so a lapsed plan brings the badge back.
 */
export function PoweredByCourse360({
  orgId,
  orgSlug,
  className = "",
  color,
}: {
  orgId?: number | null;
  orgSlug?: string | null;
  className?: string;
  color?: string;
}) {
  const enabled = Boolean(orgId || orgSlug);
  const { data } = trpc.orgs.publicBranding.useQuery(
    { orgId: orgId ?? undefined, slug: orgId ? undefined : orgSlug ?? undefined },
    { enabled, staleTime: 5 * 60_000 },
  );
  // Until the answer arrives (or with no school), show the platform badge.
  if (enabled && data && !data.showCourse360Branding) return null;
  return (
    <a
      href="https://course360.app"
      target="_blank"
      rel="noopener noreferrer"
      className={`inline-flex items-center gap-1.5 text-xs opacity-70 hover:opacity-100 transition-opacity no-underline ${className}`}
      style={color ? { color } : undefined}
    >
      <img src={COURSE360_PLATFORM_ICON_URL} alt="" className="h-4 w-4 rounded" />
      Powered by <span className="font-semibold">Course360™</span>
    </a>
  );
}
