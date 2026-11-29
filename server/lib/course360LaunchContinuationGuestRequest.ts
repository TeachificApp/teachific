import { TRPCError } from "@trpc/server";
import { getPublicRequestHostname } from "./publicOrgRequestScope";
/** Public school host is routing only. Browser mutations additionally require
 * same-origin JSON transport; no client origin becomes a redirect/identity proof. */
export function assertCourse360GuestMutationRequest(req: any) {
  const headers = req?.headers ?? {}, origin = headers.origin, fetchSite = headers["sec-fetch-site"];
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") throw new TRPCError({ code: "FORBIDDEN", message: "Open the purchase directly on this school's site." });
  if (origin) {
    const host = getPublicRequestHostname(req);
    let parsed: URL; try { parsed = new URL(String(origin)); } catch { throw new TRPCError({ code: "FORBIDDEN", message: "Invalid purchase request origin." }); }
    if (!host || parsed.hostname.toLowerCase() !== host || parsed.username || parsed.password || !["https:", "http:"].includes(parsed.protocol)) throw new TRPCError({ code: "FORBIDDEN", message: "Purchase request must originate on this school host." });
  }
  const contentType = headers["content-type"];
  if (contentType && !String(contentType).toLowerCase().startsWith("application/json")) throw new TRPCError({ code: "FORBIDDEN", message: "Purchase review requires a secure JSON request." });
}
