/**
 * Course360 connector for Claude (claude.ai, Claude Desktop, Claude Code):
 *   MCP endpoint:            POST /mcp
 *   Discovery:               /.well-known/oauth-protected-resource[/mcp], /.well-known/oauth-authorization-server
 *   OAuth:                   /oauth/register, /oauth/authorize, /oauth/token, /oauth/revoke
 * The consent screen is the app page /connect/claude/:requestId (school admin picks the school).
 */
import express, { type Express, type Request, type Response } from "express";
import { verifySchoolApiKey } from "../lib/integrations/apiKeys";
import { OAuthError, exchangeToken, registerClient, revokeToken, startAuthorization, verifyAccessToken } from "../lib/integrations/claudeOauth";
import { handleMcpMessage, type McpSchool } from "../lib/integrations/mcpServer";
import { publicOrigin } from "../lib/integrations/scope";

function cors(res: Response) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Mcp-Session-Id, Mcp-Protocol-Version, X-API-Key");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Expose-Headers", "WWW-Authenticate, Mcp-Session-Id");
}

function oauthFail(res: Response, e: unknown) {
  if (e instanceof OAuthError) return res.status(e.status).json({ error: e.code, error_description: e.message });
  console.error("[Claude connector]", e instanceof Error ? e.message : e);
  return res.status(500).json({ error: "server_error", error_description: "Something went wrong. Try again." });
}

export function protectedResourceMetadata(req: Request) {
  const origin = publicOrigin(req);
  return {
    resource: `${origin}/mcp`,
    authorization_servers: [origin],
    scopes_supported: ["course360"],
    bearer_methods_supported: ["header"],
    resource_name: "Course360",
    resource_documentation: `${origin}/integrations/claude`,
  };
}

export function authorizationServerMetadata(req: Request) {
  const origin = publicOrigin(req);
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/oauth/authorize`,
    token_endpoint: `${origin}/oauth/token`,
    registration_endpoint: `${origin}/oauth/register`,
    revocation_endpoint: `${origin}/oauth/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    revocation_endpoint_auth_methods_supported: ["none"],
    scopes_supported: ["course360", "offline_access"],
    service_documentation: `${origin}/integrations/claude`,
  };
}

async function authenticate(req: Request): Promise<McpSchool | null> {
  const auth = req.headers.authorization ?? "";
  const token = /^bearer\s+/i.test(auth) ? auth.replace(/^bearer\s+/i, "").trim() : String(req.headers["x-api-key"] ?? "").trim();
  if (!token) return null;
  const oauth = await verifyAccessToken(token);
  if (oauth) return { orgId: oauth.orgId, userId: oauth.userId, via: "oauth" };
  const key = await verifySchoolApiKey(token);
  if (key) return { orgId: key.orgId, userId: null, via: "api_key" };
  return null;
}

export function registerClaudeConnectorRoutes(app: Express) {
  const form = express.urlencoded({ extended: false });

  app.options(["/mcp", "/oauth/*", "/.well-known/*"], (_req, res) => { cors(res); res.status(204).end(); });

  app.get(["/.well-known/oauth-protected-resource", "/.well-known/oauth-protected-resource/mcp"], (req, res) => {
    cors(res); res.json(protectedResourceMetadata(req));
  });
  app.get(["/.well-known/oauth-authorization-server", "/.well-known/oauth-authorization-server/mcp"], (req, res) => {
    cors(res); res.json(authorizationServerMetadata(req));
  });

  app.post("/oauth/register", async (req, res) => {
    cors(res);
    try { res.status(201).json(await registerClient(req.body)); } catch (e) { oauthFail(res, e); }
  });

  app.get("/oauth/authorize", async (req, res) => {
    try {
      const result = await startAuthorization(req.query as Record<string, unknown>);
      if ("redirect" in result) return res.redirect(302, result.redirect!);
      res.redirect(302, `/connect/claude/${encodeURIComponent(result.requestId!)}`);
    } catch (e) {
      const message = e instanceof OAuthError ? e.message : "Course360 couldn't start the Claude sign-in.";
      res.status(400).type("text/plain").send(`Course360 → Claude connection: ${message}`);
    }
  });

  app.post("/oauth/token", form, async (req, res) => {
    cors(res);
    res.setHeader("Cache-Control", "no-store");
    try { res.json(await exchangeToken(req.body ?? {})); } catch (e) { oauthFail(res, e); }
  });

  app.post("/oauth/revoke", form, async (req, res) => {
    cors(res);
    try { if (req.body?.token) await revokeToken(String(req.body.token)); res.status(200).end(); } catch (e) { oauthFail(res, e); }
  });

  // Stateless server: no SSE stream and no sessions to end.
  app.get("/mcp", (_req, res) => { cors(res); res.setHeader("Allow", "POST"); res.status(405).end(); });
  app.delete("/mcp", (_req, res) => { cors(res); res.status(405).end(); });

  app.post("/mcp", async (req, res) => {
    cors(res);
    const school = await authenticate(req).catch(() => null);
    if (!school) {
      const metadata = `${publicOrigin(req)}/.well-known/oauth-protected-resource`;
      res.setHeader("WWW-Authenticate", `Bearer resource_metadata="${metadata}", scope="course360"`);
      return res.status(401).json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Sign in to Course360 to use this connector." } });
    }
    const body = req.body;
    try {
      if (Array.isArray(body)) {
        const replies = (await Promise.all(body.map(m => handleMcpMessage(m, school)))).filter(Boolean);
        return replies.length ? res.json(replies) : res.status(202).end();
      }
      const reply = await handleMcpMessage(body, school);
      return reply ? res.json(reply) : res.status(202).end();
    } catch (e) {
      console.error("[MCP]", e instanceof Error ? e.message : e);
      res.status(500).json({ jsonrpc: "2.0", id: body?.id ?? null, error: { code: -32603, message: "Internal error" } });
    }
  });
}
