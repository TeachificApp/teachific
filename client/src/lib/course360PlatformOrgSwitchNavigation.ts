import { course360LaunchOwnerSafeReturnPath } from "./course360LaunchOwnerNavigation";

/** Navigation only; callers must await server-authorized exact-school selection. */
export function course360PlatformOrgSwitchDestination(
  role: string | null | undefined,
  slug: string | null | undefined,
  location: Pick<Location, "hostname" | "protocol">,
): string {
  const hostname = location.hostname.toLowerCase();
  const platformRoot = hostname === "course360.app" || hostname === "www.course360.app";
  const platformSchool = /^[a-z0-9-]+\.course360\.app$/.test(hostname);
  const support = role === "site_owner" || role === "site_admin";
  // Preview/custom domains have host-only cookies. Never transfer sessions or
  // send their authenticated administration flow to another registrable domain.
  // Support on the platform root can administer its saved school in this shell.
  if (location.protocol !== "https:" || (!platformRoot && !platformSchool) || (support && platformRoot)) return "/lms";
  if (!slug) return "/lms";
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error("Invalid organization hostname");
  return `https://${slug}.course360.app/lms`;
}

/** Do not reload sign-in/recovery itself when an outstanding request fails. */
export function course360PlatformOrgSwitchLoginRedirect(pathname: string, search = ""): string | null {
  if (["/login", "/register", "/account-setup", "/forgot-password", "/reset-password", "/verify-email", "/magic-link"].some(path => pathname === path || pathname.startsWith(`${path}/`))) return null;
  const returnPath = course360LaunchOwnerSafeReturnPath(`${pathname}${search}`);
  return returnPath ? `/login?returnPath=${encodeURIComponent(returnPath)}` : "/login";
}
