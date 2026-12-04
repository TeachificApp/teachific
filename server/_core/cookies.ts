import type { CookieOptions, Request } from "express";
import { getPublicRequestHostname } from "../lib/publicOrgRequestScope";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);
const PLATFORM_COOKIE_DOMAINS = ["course360.app"] as const;

function isIpAddress(host: string) {
  // Basic IPv4 check and IPv6 presence detection.
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return true;
  return host.includes(":");
}

function isSecureRequest(req: Request) {
  if (req.protocol === "https") return true;

  const forwardedProto = req.headers["x-forwarded-proto"];
  if (!forwardedProto) return false;

  const protoList = Array.isArray(forwardedProto)
    ? forwardedProto
    : forwardedProto.split(",");

  return protoList.some(proto => proto.trim().toLowerCase() === "https");
}

/**
 * Return a cookie domain only for approved platform roots and their direct
 * organization subdomains. Custom organization domains remain host-only.
 */
export function getPlatformSessionCookieDomain(hostname: string): string | undefined {
  const normalized = hostname.trim().toLowerCase().replace(/\.$/, "");
  for (const rootDomain of PLATFORM_COOKIE_DOMAINS) {
    if (normalized === rootDomain || normalized === `www.${rootDomain}` || normalized.endsWith(`.${rootDomain}`)) {
      return `.${rootDomain}`;
    }
  }
  return undefined;
}

export function getSessionCookieOptions(
  req: Request
): Pick<CookieOptions, "domain" | "httpOnly" | "path" | "sameSite" | "secure"> {
  // const hostname = req.hostname;
  // const shouldSetDomain =
  //   hostname &&
  //   !LOCAL_HOSTS.has(hostname) &&
  //   !isIpAddress(hostname) &&
  //   hostname !== "127.0.0.1" &&
  //   hostname !== "::1";

  // In production, share platform sessions across each approved platform's
  // organization subdomains while keeping custom organization domains isolated.
  // Reuse the retained origin + Cloudflare zone + direct-school-host validator;
  // generic forwarded-host headers are never cookie-domain authority.
  const hostname = getPublicRequestHostname(req) ?? "";
  const domain = getPlatformSessionCookieDomain(hostname);

  return {
    httpOnly: true,
    path: "/",
    sameSite: "none",
    secure: isSecureRequest(req),
    ...(domain ? { domain } : {}),
  };
}

/** Main auth.logout must await this helper; cookie clearing alone is not revocation. */
export async function clearCourse360SessionCookies(req: Request, res: import("express").Response): Promise<void> {
  const names = ["teachific_session", "teachific_session_lax", "teachific_session_host", "app_session_id", "app_original_session_id"];
  try {
    const { course360SessionCookieValues, verifySessionToken } = await import("./context");
    const { revokeCourse360SessionToken } = await import("../lib/course360LaunchAuth");
    for (const token of course360SessionCookieValues(req.headers.cookie)) {
      const legacy = token.startsWith("c360s1.") ? undefined : verifySessionToken(token) ?? undefined;
      if (token.startsWith("c360s1.") || legacy) await revokeCourse360SessionToken(token, legacy);
    }
    // SDK-issued local/legacy sessions and the stored impersonation original are
    // revoked as well. This does not invoke OAuth or operational provider APIs.
    const { sdk } = await import("./sdk");
    const { getUserByOpenId } = await import("../db");
    for (const part of (req.headers.cookie ?? "").split(";")) {
      const index = part.indexOf("=");
      if (!["app_session_id", "app_original_session_id"].includes(part.slice(0, index).trim())) continue;
      let token: string;
      try { token = decodeURIComponent(part.slice(index + 1).trim()); } catch { continue; }
      const session = await sdk.verifySession(token);
      if (!session || session.openId.startsWith("cron_")) continue;
      const user = await getUserByOpenId(session.openId);
      if (user) await revokeCourse360SessionToken(token, { userId: user.id, ts: session.issuedAt, expiresAt: session.expiresAt });
    }
  } finally {
    const { domain, ...hostOptions } = getSessionCookieOptions(req);
    for (const name of names) {
      res.clearCookie(name, { ...hostOptions, maxAge: -1 });
      if (domain) res.clearCookie(name, { ...hostOptions, domain, maxAge: -1 });
    }
  }
}
