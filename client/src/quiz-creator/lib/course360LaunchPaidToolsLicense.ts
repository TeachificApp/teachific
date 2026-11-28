export type Course360LaunchPaidToolsQuizAuthority = {
  orgId: number; userId: number; role: "web" | "bundle"; checkedAt: number; questionLimit: number | null;
};
/** Local storage, license prefixes and file metadata never establish paid Web access. */
export function course360LaunchPaidToolsQuizQuestionLimit(authority: Course360LaunchPaidToolsQuizAuthority | null, now = Date.now()) {
  if (!authority || !Number.isSafeInteger(authority.orgId) || authority.orgId <= 0 || !Number.isSafeInteger(authority.userId) || authority.userId <= 0 || now < authority.checkedAt || now - authority.checkedAt >= 35_000) return 10;
  return authority.role === "web" ? 20 : Infinity;
}
export function course360LaunchPaidToolsQuizAuthorityFromRole(role: any, orgId: number | null, userId: number | undefined): Course360LaunchPaidToolsQuizAuthority | null {
  if (!userId || !orgId || role?.userId !== userId || role?.orgId !== orgId || !role?.isActive || !["web", "bundle"].includes(role?.role)) return null;
  return { orgId, userId, role: role.role, checkedAt: Date.now(), questionLimit: role.role === "web" ? 20 : null };
}
