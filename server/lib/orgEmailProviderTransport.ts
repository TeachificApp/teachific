import type { SendEmailOptions } from "../_core/email";

export type OrgEmailProvider = "sendgrid" | "smtp_com";
export type SchoolEmailTransport = {
  provider: OrgEmailProvider;
  apiKey: string;
  fromName: string;
  fromEmail: string;
  smtpComChannel: string;
};

const SENDGRID_SEND = "https://api.sendgrid.com/v3/mail/send";
const SMTP_COM_API = "https://api.smtp.com/v4";
const TIMEOUT_MS = 20_000;

function sendGridPayload(opts: SendEmailOptions, transport: SchoolEmailTransport) {
  const from = { name: opts.fromName || transport.fromName, email: opts.fromEmail || transport.fromEmail };
  return {
    personalizations: [{ to: [{ name: opts.to.name, email: opts.to.email }], subject: opts.subject }],
    from, reply_to: from,
    content: [{ type: "text/html", value: opts.htmlBody }],
    tracking_settings: { click_tracking: { enable: false }, open_tracking: { enable: false } },
    ...(opts.listUnsubscribeUrl ? { headers: unsubscribeHeaders(opts.listUnsubscribeUrl) } : {}),
  };
}
function unsubscribeHeaders(url: string) {
  return { "List-Unsubscribe": `<${url}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
}
async function request(url: string, apiKey: string, options: RequestInit = {}) {
  return fetch(url, {
    ...options,
    headers: { Accept: "application/json", "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    redirect: "error",
  });
}

/** Exactly one submission, no retry/fallback. True means accepted, not delivered. */
export async function submitSchoolEmail(opts: SendEmailOptions, transport: SchoolEmailTransport): Promise<boolean> {
  try {
    if (transport.provider === "sendgrid") {
      const response = await request(SENDGRID_SEND, transport.apiKey, { method: "POST", body: JSON.stringify(sendGridPayload(opts, transport)) });
      return response.status === 202;
    }
    const from = { name: opts.fromName || transport.fromName, address: opts.fromEmail || transport.fromEmail };
    const response = await request(`${SMTP_COM_API}/messages`, transport.apiKey, {
      method: "POST",
      body: JSON.stringify({
        channel: transport.smtpComChannel,
        recipients: { to: [{ name: opts.to.name, address: opts.to.email }] },
        originator: { from, reply_to: from },
        subject: opts.subject,
        // The API applies the MIME encoding; content is raw HTML, not pre-encoded.
        body: { parts: [{ type: "text/html", charset: "UTF-8", encoding: "quoted-printable", content: opts.htmlBody }] },
        ...(opts.listUnsubscribeUrl ? { custom_headers: unsubscribeHeaders(opts.listUnsubscribeUrl) } : {}),
      }),
    });
    if (!response.ok) return false;
    const body = await response.json();
    return body?.status === "success" && typeof body?.data?.msg_id === "string" && body.data.msg_id.trim().length > 0;
  } catch {
    // Provider bodies/errors may contain keys or customer data; never expose them.
    return false;
  }
}

/** Validates API access/payload or active channel only; never submits a deliverable message. */
export async function validateSchoolEmailTransport(transport: SchoolEmailTransport): Promise<boolean> {
  try {
    if (transport.provider === "sendgrid") {
      const payload = sendGridPayload({ to: { name: "Configuration check", email: transport.fromEmail }, subject: "Course360 configuration check (sandbox)", htmlBody: "<p>Sandbox configuration check; not delivered.</p>" }, transport);
      const response = await request(SENDGRID_SEND, transport.apiKey, { method: "POST", body: JSON.stringify({ ...payload, mail_settings: { sandbox_mode: { enable: true } } }) });
      return response.status === 200;
    }
    const response = await request(`${SMTP_COM_API}/channels/${encodeURIComponent(transport.smtpComChannel)}`, transport.apiKey, { method: "GET" });
    if (!response.ok) return false;
    const body = await response.json();
    if (body?.status !== "success" || !body?.data || typeof body.data !== "object") return false;
    const channels = Array.isArray(body.data.items) ? body.data.items : [body.data];
    return channels.some((channel: any) => channel?.label === transport.smtpComChannel && channel?.status === "active");
  } catch {
    return false;
  }
}
