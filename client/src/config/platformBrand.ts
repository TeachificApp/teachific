/**
 * Shared Course360™ platform identity.
 * Organization-provided branding must take precedence anywhere an organization
 * logo is available; this is the platform fallback for Course360-owned surfaces.
 */
// Brand files ship with the app (client/public/brand) so they never depend on
// uploaded storage. The old /manus-storage logo was never copied off Manus.
export const COURSE360_PLATFORM_LOGO_URL = "/brand/course360-logo.svg";
/** Square app icon for loading screens and app badges. */
export const COURSE360_PLATFORM_ICON_URL = "/brand/course360-icon.svg";
export const COURSE360_PLATFORM_LOGO_ALT = "Course360™ — Create. Teach. Grow.";

/**
 * Logo from the VITE_APP_LOGO build setting, unless it points at the old
 * Manus storage (those files were never copied over), else the bundled logo.
 */
export function course360ConfiguredLogoUrl(configured: string | undefined | null): string {
  const value = (configured ?? "").trim();
  return value && !value.includes("/manus-storage/") ? value : COURSE360_PLATFORM_LOGO_URL;
}
