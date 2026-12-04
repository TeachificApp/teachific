/**
 * Resolve only the platform's configured sender-name default. Do not apply this
 * to organization, campaign, or other explicit sender overrides. Addresses and
 * transport configuration are deliberately outside this helper's scope.
 */
export function resolveCourse360PlatformSenderName(configuredName?: string | null): string {
  const name = configuredName?.trim();
  if (!name || /^teachific(?:[™®])?$/i.test(name)) return "Course360™";
  // Preserve non-default configured identities exactly, including whitespace.
  return configuredName!;
}
