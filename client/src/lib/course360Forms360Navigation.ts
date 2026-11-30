/** Menu-only policy; existing Forms routes and implementations remain unchanged. */
export const FORMS360_URL = "https://forms360.app";

export function getCourse360FormsMenuDestination(path: string): string | null {
  return path === "/lms/forms" || path === "/admin/general-forms"
    ? FORMS360_URL
    : null;
}

export function getCourse360FormsMenuLinkProps(path: string): { href?: string } {
  return getCourse360FormsMenuDestination(path) === null
    ? {}
    : { href: FORMS360_URL };
}

export function openCourse360FormsMenu(path: string): boolean {
  if (getCourse360FormsMenuDestination(path) === null) return false;
  window.open(FORMS360_URL, "_blank", "noopener,noreferrer");
  return true;
}
