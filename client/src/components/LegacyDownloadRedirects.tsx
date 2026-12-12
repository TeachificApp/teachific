/**
 * Old digital-download addresses whose screens were never connected to the
 * server. Each one now forwards to the working page for the same thing.
 */
import { useEffect } from "react";
import { useLocation, useParams, useSearch } from "wouter";

function Forward({ to }: { to: string }) {
  const [, navigate] = useLocation();
  useEffect(() => { navigate(to, { replace: true }); }, [navigate, to]);
  return null;
}

/** /shop/:slug -> /downloads/:slug (the download's sales page). */
export function ShopToDownloadRedirect() {
  const { slug = "" } = useParams<{ slug: string }>();
  const search = useSearch();
  return <Forward to={`/downloads/${encodeURIComponent(slug)}${search ? `?${search}` : ""}`} />;
}

/** /admin/downloads[/new|/:id] -> Course Builder > Digital Downloads. */
export function AdminDownloadsRedirect() {
  const { id } = useParams<{ id?: string }>();
  if (id === "analytics") return <Forward to="/admin/downloads/reports" />;
  const numericId = Number(id);
  const to = Number.isInteger(numericId) && numericId > 0
    ? `/lms/manage/downloads?editDownload=${numericId}`
    : "/lms/manage/downloads";
  return <Forward to={to} />;
}

/** Old LMS Admin tabs that Course Builder names differently. */
const LMS_ADMIN_TAB_ALIASES: Record<string, string> = {
  settings: "courses",
  course: "courses",
  workshops: "products",
  physical: "products",
};

const COURSE_BUILDER_TABS = new Set([
  "courses", "quizzes", "cohorts", "downloads", "products", "webinars", "bundles", "memberships",
  "communities", "orderbumps", "collections", "groups", "instructors", "certificates", "enrollments",
  "orders", "export", "analytics", "affiliates", "trash",
]);

/**
 * /admin/lms?tab=…&editX=… -> the same tab in Course Builder (/lms/manage/:tab).
 * The old LMS Admin screen was an outdated copy of Course Builder; edit links
 * (editCourse, editDownload, editProduct, …) are passed through unchanged.
 */
export function LmsAdminRedirect() {
  const search = useSearch();
  const params = new URLSearchParams(search);
  const rawTab = params.get("tab") ?? "";
  if (rawTab === "site_pages") return <Forward to="/admin/lms/site-pages" />;
  params.delete("tab");
  const legacyCourseId = params.get("courseId");
  if (legacyCourseId && !params.get("editCourse")) {
    params.set("editCourse", legacyCourseId);
    params.delete("courseId");
  }
  const aliased = LMS_ADMIN_TAB_ALIASES[rawTab] ?? rawTab;
  let tab = COURSE_BUILDER_TABS.has(aliased) ? aliased : "courses";
  if (!rawTab && params.get("editDownload")) tab = "downloads";
  if (!rawTab && params.get("editProduct")) tab = "products";
  const query = params.toString();
  return <Forward to={`/lms/manage/${tab}${query ? `?${query}` : ""}`} />;
}
