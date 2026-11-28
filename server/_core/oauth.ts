import { COOKIE_NAME } from "@shared/const";
import type { Express, Request, Response } from "express";
import * as db from "../db";
import { getSessionCookieOptions } from "./cookies";
import { ENV } from "./env";
import { sdk } from "./sdk";

function getQueryParam(req: Request, key: string): string | undefined {
  const value = req.query[key];
  return typeof value === "string" ? value : undefined;
}
/** Customer identities use Course360 direct authentication. Retain only the
 * explicitly configured EXISTING platform owner's operational callback.
 * Scheduled JWT verification remains in sdk.authenticateRequest, unchanged.
 */
export function registerOAuthRoutes(app: Express) {
  app.get("/api/oauth/callback", async (req: Request, res: Response) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    if (!code || !state) { res.status(400).json({ error: "code and state are required" }); return; }
    try {
      // State redirect must refer to this callback, not an attacker-controlled URL.
      let redirect: URL;
      try { redirect = new URL(Buffer.from(state, "base64").toString("utf8")); }
      catch { res.status(400).json({ error: "Invalid callback state" }); return; }
      if (redirect.pathname !== "/api/oauth/callback" || redirect.hostname.toLowerCase() !== req.hostname.toLowerCase() || (redirect.protocol !== "https:" && process.env.NODE_ENV === "production")) {
        res.status(400).json({ error: "Invalid callback state" }); return;
      }
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
      if (!ENV.ownerOpenId || userInfo.openId !== ENV.ownerOpenId) {
        res.redirect(302, "/login?error=use_course360_signin"); return;
      }
      const existing = await db.getUserByOpenId(userInfo.openId);
      if (!existing || existing.role !== "site_owner") {
        res.status(403).json({ error: "Operational identity not authorized" }); return;
      }
      // Never create users/workspaces, infer privilege, claim a school, or alter
      // an identity's email/password through the scaffold callback.
      const expiresInMs = 30 * 86400000;
      const sessionToken = await sdk.createSessionToken(existing.openId, { name: existing.name || "Platform owner", expiresInMs });
      res.cookie(COOKIE_NAME, sessionToken, { ...getSessionCookieOptions(req), maxAge: expiresInMs });
      res.redirect(302, "/");
    } catch {
      // Do not print provider errors, tokens, or identity information.
      res.status(500).json({ error: "OAuth callback failed" });
    }
  });
}
