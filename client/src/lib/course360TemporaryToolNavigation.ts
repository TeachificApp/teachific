/** Temporary UI-link hold only. Routes, APIs, tools and saved menus remain unchanged. */
import type { SiteNavLinkItem } from "@/hooks/useSiteNavMenu";
import { course360LaunchOwnerIsPlatformAdmin } from "./course360LaunchOwnerNavigation";

export function isCourse360TemporarilyHiddenToolLink(
  href: string,
  currentOrigin = "https://course360.app",
): boolean {
  try {
    const base = new URL(currentOrigin);
    const destination = new URL(href, base);
    if (!/^https?:$/.test(destination.protocol)) return false;
    const host = destination.hostname;
    const isCourse360Host = host === base.hostname ||
      host === "course360.app" || host.endsWith(".course360.app") ||
      host === "teachific.app" || host.endsWith(".teachific.app");
    if (!isCourse360Host) return false;
    const path = destination.pathname.replace(/\/+$/, "");
    return path === "/marketing/social" || path.startsWith("/marketing/social/") ||
      path === "/lms/teach-games" || path.startsWith("/lms/teach-games/") ||
      path === "/teach-games" || path.startsWith("/teach-games/");
  } catch {
    return false;
  }
}

export function filterCourse360TemporarilyHiddenToolLinks(
  items: SiteNavLinkItem[],
  globalRole: string | null | undefined,
  currentOrigin = "https://course360.app",
): SiteNavLinkItem[] {
  if (course360LaunchOwnerIsPlatformAdmin(globalRole)) return items;
  const filtered = items.flatMap((item) => {
    const children = item.children
      ? filterCourse360TemporarilyHiddenToolLinks(item.children, globalRole, currentOrigin)
      : undefined;
    // Preserve unrelated child destinations even when their parent targets a held tool.
    if (isCourse360TemporarilyHiddenToolLink(item.href, currentOrigin)) return children ?? [];
    return [children && children !== item.children ? { ...item, children } : item];
  });
  return filtered.length === items.length && filtered.every((item, index) => item === items[index])
    ? items
    : filtered;
}
