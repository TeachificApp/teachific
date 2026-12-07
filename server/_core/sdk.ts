import { COOKIE_NAME, IMPERSONATION_ORIGINAL_COOKIE, ONE_YEAR_MS } from "@shared/const";
import { ForbiddenError } from "@shared/_core/errors";
import { parse as parseCookieHeader } from "cookie";
import type { Request } from "express";
import { SignJWT, jwtVerify } from "jose";
import type { User } from "../../drizzle/schema";
import * as db from "../db";
import { randomUUID } from "node:crypto";
import { validateCourse360Session, validateCourse360LegacyActor } from "../lib/course360LaunchAuth";
import { registerCourse360SignedSession } from "../lib/course360LaunchAuthSigned";
import { ENV } from "./env";

// Utility function
const isNonEmptyString = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0;

export type SessionPayload = {
  openId: string;
  appId: string;
  name: string;
  /** Set when this session is an impersonation — contains the real admin's openId */
  impersonatedBy?: string;
};

export type AuthenticatedUser = User & {
  impersonatedBy?: string;
  taskUid?: string;
  isCron?: boolean;
};

class SDKServer {
  private parseCookies(cookieHeader: string | undefined) {
    if (!cookieHeader) {
      return new Map<string, string>();
    }

    const parsed = parseCookieHeader(cookieHeader);
    return new Map(Object.entries(parsed));
  }

  private getSessionSecret() {
    const secret = ENV.cookieSecret;
    if (!secret) throw ForbiddenError("Authentication signing configuration unavailable");
    return new TextEncoder().encode(secret);
  }

  /**
   * Create a session token for a user openId
   * @example
   * const sessionToken = await sdk.createSessionToken(userInfo.openId);
   */
  async createSessionToken(
    openId: string,
    options: { expiresInMs?: number; name?: string } = {}
  ): Promise<string> {
    return this.signSession(
      {
        openId,
        appId: ENV.appId,
        name: options.name || "",
      },
      options
    );
  }

  /**
   * Create an impersonation session token — signs a JWT for the target user
   * with an `impersonatedBy` field containing the admin's openId.
   */
  async createImpersonationToken(
    targetOpenId: string,
    targetName: string,
    adminOpenId: string,
    options: { expiresInMs?: number } = {}
  ): Promise<string> {
    const issuedAt = Date.now();
    const expiresInMs = options.expiresInMs ?? ONE_YEAR_MS;
    const expirationSeconds = Math.floor((issuedAt + expiresInMs) / 1000);
    const secretKey = this.getSessionSecret();

    const token = await new SignJWT({
      openId: targetOpenId,
      appId: ENV.appId,
      name: targetName,
      impersonatedBy: adminOpenId,
    })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setIssuedAt(Math.floor(issuedAt / 1000))
      .setJti(randomUUID())
      .setExpirationTime(expirationSeconds)
      .sign(secretKey);
    await registerCourse360SignedSession(targetOpenId, token, expirationSeconds * 1000, adminOpenId);
    return token;
  }

  async signSession(
    payload: SessionPayload,
    options: { expiresInMs?: number } = {}
  ): Promise<string> {
    const issuedAt = Date.now();
    const expiresInMs = options.expiresInMs ?? ONE_YEAR_MS;
    const expirationSeconds = Math.floor((issuedAt + expiresInMs) / 1000);
    const secretKey = this.getSessionSecret();

    const token = await new SignJWT({
      openId: payload.openId,
      appId: payload.appId,
      name: payload.name,
      ...(payload.impersonatedBy ? { impersonatedBy: payload.impersonatedBy } : {}),
    })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setIssuedAt(Math.floor(issuedAt / 1000))
      .setJti(randomUUID())
      .setExpirationTime(expirationSeconds)
      .sign(secretKey);
    await registerCourse360SignedSession(payload.openId, token, expirationSeconds * 1000);
    return token;
  }

  async verifySession(
    cookieValue: string | undefined | null
  ): Promise<{ openId: string; appId: string; name: string; impersonatedBy?: string; issuedAt?: number; expiresAt?: number } | null> {
    if (!cookieValue) {
      console.warn("[Auth] Missing session cookie");
      return null;
    }

    try {
      const secretKey = this.getSessionSecret();
      const { payload } = await jwtVerify(cookieValue, secretKey, {
        algorithms: ["HS256"],
      });
      const { openId, appId, name, impersonatedBy } = payload as Record<string, unknown>;

      if (
        !isNonEmptyString(openId) ||
        !isNonEmptyString(appId) ||
        appId !== ENV.appId ||
        !isNonEmptyString(name)
      ) {
        console.warn("[Auth] Session payload missing required fields");
        return null;
      }

      return {
        openId,
        appId,
        name,
        issuedAt: typeof payload.iat === "number" ? payload.iat * 1000 : undefined,
        expiresAt: typeof payload.exp === "number" ? payload.exp * 1000 : undefined,
        impersonatedBy: typeof impersonatedBy === "string" ? impersonatedBy : undefined,
      };
    } catch (error) {
      console.warn("[Auth] Session verification failed");
      return null;
    }
  }

  async authenticateRequest(req: Request): Promise<AuthenticatedUser> {
    const cookies = this.parseCookies(req.headers.cookie);
    const sessionCookie = cookies.get(COOKIE_NAME);
    const session = await this.verifySession(sessionCookie);

    if (!session) {
      throw ForbiddenError("Invalid session cookie");
    }

    const sessionUserId = session.openId;
    let user = await db.getUserByOpenId(sessionUserId);

    if (!user) {
      throw ForbiddenError("User not found");
    }
    // Existing signed cookies remain supported; no customer provisioning via scaffold.
    const validated = await validateCourse360Session(sessionCookie ?? "", {
      userId: user.id, ts: session.issuedAt, expiresAt: session.expiresAt,
    });
    if (!validated) throw ForbiddenError("Session revoked");
    user = validated;
    if (session.impersonatedBy) {
      const actor = await db.getUserByOpenId(session.impersonatedBy);
      if (!actor || !["site_owner", "site_admin"].includes(actor.role) || !await validateCourse360LegacyActor(actor.id, session.issuedAt, sessionCookie)) throw ForbiddenError("Impersonation authority revoked");
    }

    // Attach impersonation metadata to the user object
    return { ...user, impersonatedBy: session.impersonatedBy };
  }
}

export const sdk = new SDKServer();
