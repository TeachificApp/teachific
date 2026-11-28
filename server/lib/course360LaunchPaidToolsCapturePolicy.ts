export const COURSE360_LAUNCH_PAID_TOOLS_DENIED_CAPTURE_POLICY = "camera=(), microphone=(), geolocation=(), payment=(self), usb=(), magnetometer=(), accelerometer=(), gyroscope=()";
/** Proposal only: not mounted. Owner must approve and certify deployed HTTPS captures.
 * Resolve authenticated identity and exact Studio Web capability server-side before
 * calling with authenticatedStudioWeb=true. Never infer either from a URL/email.
 * The top-level SPA response needs a narrow same-origin policy; iframe ancestry
 * cannot become trusted merely because its request has an authenticated cookie.
 */
export function proposedCourse360LaunchPaidToolsCapturePolicy(input: {
  ownerApproved: boolean; authenticatedStudioWeb: boolean; method: string; path: string;
  secureTransport: boolean; secFetchSite?: string; secFetchDest?: string;
}) {
  const path = input.path.split("?")[0];
  const captureRoute = path === "/studio" || path.startsWith("/studio/");
  const topLevelDocument = input.secFetchDest === "document" && ["same-origin", "none"].includes(input.secFetchSite ?? "");
  if (!input.ownerApproved || !input.authenticatedStudioWeb || !input.secureTransport || input.method !== "GET" || !captureRoute || !topLevelDocument) return COURSE360_LAUNCH_PAID_TOOLS_DENIED_CAPTURE_POLICY;
  return "camera=(self), microphone=(self), geolocation=(), payment=(self), usb=(), magnetometer=(), accelerometer=(), gyroscope=()";
}
