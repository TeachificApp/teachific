/** Fixed relative URLs preserve the school's current origin/subdomain. */
export const EMAIL_CAMPAIGNS_RETURN_PATH = "/marketing/email";
export const EMAIL_SENDING_SETUP_PATH = "/lms/settings?tab=email&returnTo=%2Fmarketing%2Femail";
// A fixed presentation marker only: no draft, audience, actor or arbitrary URL
// is transferred to settings. The original campaign remains in its own tab.
export const EMAIL_SENDING_SETUP_NEW_TAB_PATH = `${EMAIL_SENDING_SETUP_PATH}&campaignTab=original`;

export function isEmailSendingAccessError(error: unknown): boolean {
  if (!error || typeof error !== "object" || !("data" in error)) return false;
  const data = error.data;
  if (!data || typeof data !== "object" || !("code" in data)) return false;
  return data.code === "FORBIDDEN" || data.code === "UNAUTHORIZED";
}

export function getEmailSetupNavigation(search: string) {
  const params = new URLSearchParams(search);
  // Only the explicitly supported deep-link is interpreted. Other tabs keep
  // their existing General default; untrusted return URLs are never followed.
  const showCampaignReturn = params.get("tab") === "email" && params.get("returnTo") === EMAIL_CAMPAIGNS_RETURN_PATH;
  return {
    initialTab: params.get("tab") === "email" ? "email" : "general",
    showCampaignReturn,
    returnToOriginalCampaignTab: showCampaignReturn && params.get("campaignTab") === "original",
  };
}
