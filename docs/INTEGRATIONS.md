# Per-school integrations

Every integration belongs to one school (organization). School admins manage them in
**Integrations** (`/integrations`), always for the school currently selected in the app.

| Integration | Where | What the school does | Platform setup (once) |
|---|---|---|---|
| Zapier | `/integrations/webhooks`, `/integrations/api` | Creates an API key and connects it in the Course360 Zapier app, or pastes a Zapier Catch Hook URL as a webhook | Publish `integrations/zapier-app` with the Zapier CLI (see its README) |
| Claude | `/integrations/claude` | Adds `https://course360.app/mcp` as a custom connector in claude.ai and approves the school | None |
| SendGrid / SMTP.com | `/lms/settings?tab=email` | Saves its own API key, sender (and SMTP.com channel); "Send test email" on `/integrations` really sends one | None |
| Canva | `/integrations/canva` | Connects its own Canva account and imports designs as draft courses | Canva Connect integration + env vars below |

## Zapier
- Events: `new_enrollment`, `course_completed`, `lesson_completed`, `new_order`, `form_submitted`, `new_member`.
- Enrollment, completion and checkout events come from the same de-duplicated school events that drive email automations (`emitEmailWorkflowEvent`), so they fire for every enrollment path.
- Deliveries are signed: `X-Course360-Signature` (and the old `X-Teachific-Signature`) = HMAC-SHA256 of the body with the webhook secret.
- Public REST API (`/api/v1`, `Authorization: Bearer <school API key>`): `GET /me`, `GET /courses`, `GET /members?q=`, `POST /enrollments`, `GET /triggers/:event`, `POST /hooks`, `DELETE /hooks/:id`.
- Zapier needs the Builder plan or above (same rule as before).

## Claude (MCP connector)
- MCP endpoint `POST /mcp` (Streamable HTTP, JSON responses). Tools: school overview, list/get courses, create draft course, add section, add lesson, find students, list enrollments, enroll student.
- OAuth 2.1 with dynamic client registration and PKCE: `/.well-known/oauth-protected-resource`, `/.well-known/oauth-authorization-server`, `/oauth/register`, `/oauth/authorize`, `/oauth/token`, `/oauth/revoke`. The consent screen is `/connect/claude/:requestId`; the admin picks the school. Tokens: 1 hour access, 90-day rotating refresh.
- Claude Code: `claude mcp add --transport http course360 https://course360.app/mcp`. A school API key also works as a bearer token.
- Admins can disconnect a Claude sign-in on `/integrations/claude`.

## Canva
1. Create an integration at https://www.canva.com/developers (Connect API).
2. Scopes: `design:meta:read`, `design:content:read`, `profile:read`.
3. Redirect URL: `https://course360.app/api/integrations/canva/callback`.
4. Railway variables: `CANVA_CLIENT_ID`, `CANVA_CLIENT_SECRET` (optional `CANVA_REDIRECT_URI`, `COURSE360_PUBLIC_URL`).

Import modes: one lesson per page (page images, exact look), one lesson with all pages, or an editable lesson made by AI from the design's PDF (needs the AI Course Generator plan). Imports create draft courses.

Tokens and keys are stored hashed (API keys, Claude tokens) or encrypted with `JWT_SECRET` (Canva tokens), so `JWT_SECRET` must not change.
