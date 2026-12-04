import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { submitSchoolEmail, validateSchoolEmailTransport, type SchoolEmailTransport } from "./lib/orgEmailProviderTransport";
import { decryptSmtpComKey, encryptSmtpComKey } from "./lib/orgEmailProviderCrypto";

const transport: SchoolEmailTransport = { provider: "smtp_com", apiKey: "synthetic-api-key", fromName: "Saved School", fromEmail: "school@example.invalid", smtpComChannel: "school/channel ?" };
const opts = { to: { name: "Learner", email: "learner@example.invalid" }, subject: "School update — é", htmlBody: '<p>Raw é = <a href="https://school.invalid/api/email/click?x=1">Tracked</a></p>', listUnsubscribeUrl: "https://school.invalid/api/email/unsubscribe?token=synthetic" };
let api: ReturnType<typeof vi.fn>;
beforeEach(() => { api = vi.fn(); vi.stubGlobal("fetch", api); vi.stubEnv("JWT_SECRET", "synthetic-testing-secret-not-live"); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("SMTP.com fixed-host submission", () => {
  it("uses official raw-parts schema, preserved tracking/html, sender profile and unsubscribe headers", async () => {
    api.mockResolvedValue(json({ status: "success", data: { msg_id: "synthetic-receipt" } }));
    expect(await submitSchoolEmail({ ...opts, fromName: "Profile", fromEmail: "profile@example.invalid" }, transport)).toBe(true);
    const [url, request] = api.mock.calls[0];
    expect(url).toBe("https://api.smtp.com/v4/messages");
    expect(request.headers).toEqual({ Authorization: "Bearer synthetic-api-key", Accept: "application/json", "Content-Type": "application/json" });
    expect(request.redirect).toBe("error"); expect(request.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(request.body)).toEqual({ channel: transport.smtpComChannel, recipients: { to: [{ name: "Learner", address: "learner@example.invalid" }] }, originator: { from: { name: "Profile", address: "profile@example.invalid" }, reply_to: { name: "Profile", address: "profile@example.invalid" } }, subject: opts.subject, body: { parts: [{ type: "text/html", charset: "UTF-8", encoding: "quoted-printable", content: opts.htmlBody }] }, custom_headers: { "List-Unsubscribe": `<${opts.listUnsubscribeUrl}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } });
    expect(api).toHaveBeenCalledTimes(1);
  });
  it.each([400, 401, 429, 500, 302])("rejects HTTP %s without retries/fallback", async status => {
    api.mockResolvedValue(json({ status: "success", data: { msg_id: "id" } }, status));
    expect(await submitSchoolEmail(opts, transport)).toBe(false); expect(api).toHaveBeenCalledTimes(1);
  });
  it.each([{ status: "fail", data: { msg_id: "id" } }, { status: "error" }, { status: "success" }, { status: "success", data: {} }, { status: "success", data: { msg_id: " " } }, { status: "success", data: { msg_id: 123 } }, null])("rejects malformed or unsuccessful JSend %j", async body => {
    api.mockResolvedValue(json(body)); expect(await submitSchoolEmail(opts, transport)).toBe(false); expect(api).toHaveBeenCalledTimes(1);
  });
  it("rejects malformed JSON and network failure without leaking provider details", async () => {
    const error = vi.spyOn(console, "error"); api.mockResolvedValue(new Response("not json"));
    expect(await submitSchoolEmail(opts, transport)).toBe(false);
    api.mockRejectedValue(new Error("synthetic-api-key secret provider body"));
    expect(await submitSchoolEmail(opts, transport)).toBe(false); expect(error).not.toHaveBeenCalled(); error.mockRestore();
  });
  it("sets a 20-second timeout and does not retry an abort", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout"); api.mockRejectedValue(new DOMException("timeout", "TimeoutError"));
    expect(await submitSchoolEmail(opts, transport)).toBe(false); expect(timeout).toHaveBeenCalledWith(20_000); expect(api).toHaveBeenCalledTimes(1); timeout.mockRestore();
  });
});
describe("safe non-delivery validation", () => {
  it.each([false, true])("accepts exact active channel in documented shape items=%s", async items => {
    const channel = { label: transport.smtpComChannel, status: "active", smtp_username: "private" };
    api.mockResolvedValue(json({ status: "success", data: items ? { items: [channel] } : channel }));
    expect(await validateSchoolEmailTransport(transport)).toBe(true);
    expect(api.mock.calls[0][0]).toBe(`https://api.smtp.com/v4/channels/${encodeURIComponent(transport.smtpComChannel)}`);
    expect(api.mock.calls[0][1].method).toBe("GET"); expect(api.mock.calls[0][1].body).toBeUndefined();
  });
  it.each([{ status: "success", data: { label: "wrong", status: "active" } }, { status: "success", data: { label: transport.smtpComChannel, status: "canceled" } }, { status: "fail", data: { label: transport.smtpComChannel, status: "active" } }, { status: "success", data: { items: [] } }, null])("rejects inactive/mismatched/malformed channel %j", async body => {
    api.mockResolvedValue(json(body)); expect(await validateSchoolEmailTransport(transport)).toBe(false); expect(api).toHaveBeenCalledTimes(1);
  });
  it.each([200, 202, 400, 401, 500])("SendGrid sandbox only accepts documented HTTP 200, actual=%s", async status => {
    api.mockResolvedValue(json({}, status));
    expect(await validateSchoolEmailTransport({ ...transport, provider: "sendgrid" })).toBe(status === 200);
    const [url, req] = api.mock.calls[0]; expect(url).toBe("https://api.sendgrid.com/v3/mail/send"); expect(JSON.parse(req.body).mail_settings).toEqual({ sandbox_mode: { enable: true } });
  });
  it("SendGrid marketing requires HTTP 202 and preserves disabled native tracking", async () => {
    api.mockResolvedValue(json({}, 202)); expect(await submitSchoolEmail(opts, { ...transport, provider: "sendgrid" })).toBe(true);
    const body = JSON.parse(api.mock.calls[0][1].body); expect(body.tracking_settings).toEqual({ click_tracking: { enable: false }, open_tracking: { enable: false } }); expect(body.content[0].value).toBe(opts.htmlBody);
  });
});
describe("versioned SMTP key encryption", () => {
  it("round-trips with unique salt/nonce, authenticates ciphertext and owning school", () => {
    const encrypted = encryptSmtpComKey("synthetic-smtp-key", 6); expect(encrypted).not.toContain("synthetic-smtp-key");
    expect(encrypted).not.toBe(encryptSmtpComKey("synthetic-smtp-key", 6)); expect(decryptSmtpComKey(encrypted, 6)).toBe("synthetic-smtp-key");
    expect(() => decryptSmtpComKey(encrypted, 9)).toThrow("Unable to decrypt");
    const tampered = encrypted.slice(0, -2) + (encrypted.endsWith("ff") ? "00" : "ff"); expect(() => decryptSmtpComKey(tampered, 6)).toThrow("Unable to decrypt");
    vi.stubEnv("JWT_SECRET", "wrong-synthetic-secret"); expect(() => decryptSmtpComKey(encrypted, 6)).toThrow("Unable to decrypt");
  });
  it.each(["", " "])("refuses a missing actual JWT_SECRET (%j), never uses a default", value => {
    vi.stubEnv("JWT_SECRET", value); expect(() => encryptSmtpComKey("synthetic", 6)).toThrow("JWT_SECRET"); expect(() => decryptSmtpComKey("anything", 6)).toThrow("JWT_SECRET");
  });
  it.each(["", "a:b", "smtp-com:v1:zz:aa:bb:cc", "smtp-com:v2:a:b:c:d"])("rejects malformed ciphertext %j", value => { expect(() => decryptSmtpComKey(value, 6)).toThrow("Unable to decrypt"); });
});
