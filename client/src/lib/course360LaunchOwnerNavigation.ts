/** UI hints only. Protected procedures independently authorize the exact school. */
export function course360LaunchOwnerIsPlatformAdmin(role: string | null | undefined): boolean {
  return role === "site_owner" || role === "site_admin";
}

export function course360LaunchOwnerIsSchoolAdmin(role: string | null | undefined): boolean {
  return role === "org_super_admin" || role === "org_admin";
}

export function course360LaunchOwnerCanManageSchool(globalRole: string | null | undefined, schoolRole: string | null | undefined): boolean {
  return course360LaunchOwnerIsPlatformAdmin(globalRole) || course360LaunchOwnerIsSchoolAdmin(schoolRole);
}

/** Full host transition; callers must await authorized persisted scope first. */
export function course360LaunchOwnerNavigate(url: string): void {
  window.location.href = url;
}

/** Preserve useful internal destinations without accepting external/ambiguous URLs. */
export function course360LaunchOwnerSafeReturnPath(value: string): string {
  if (!value.startsWith("/") || value.startsWith("//") || /\\|%5c|%2f|%0[0-9a-f]|%1[0-9a-f]|%7f|[\u0000-\u001f\u007f]/i.test(value)) return "";
  try {
    const destination = new URL(value, "https://course360.app");
    if (destination.origin !== "https://course360.app") return "";
    return `${destination.pathname}${destination.search}${destination.hash}`;
  } catch { return ""; }
}
