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
