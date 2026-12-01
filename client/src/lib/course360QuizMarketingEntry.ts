import { isCourse360PlatformRoot } from "./platformRoot";

/** Public marketing entry only; never identity, school membership or paid-tool access. */
export function isCourse360QuizMarketingEntry(location: Pick<Location, "hostname" | "pathname">): boolean {
  return location.pathname === "/quiz-creator-pro"
    && isCourse360PlatformRoot({ hostname: location.hostname, pathname: "/" });
}
