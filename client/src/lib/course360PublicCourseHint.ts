/** A public read hint only; school/custom host authority is never replaced. */
export function publicCourseSchoolHint(hostname: string, search: URLSearchParams): string | undefined {
  const isHintHost = ["course360.app", "www.course360.app", "localhost", "127.0.0.1"].includes(hostname)
    || /\.(?:manus\.(?:computer|space)|up\.railway\.app)$/.test(hostname);
  if (!isHintHost) return undefined;
  const slug = search.get("orgSlug");
  return typeof slug === "string" && /^[a-z0-9][a-z0-9-]{0,99}$/i.test(slug) ? slug : undefined;
}
