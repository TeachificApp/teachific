import { afterEach, describe, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ platform: vi.fn(), tenant: vi.fn(), key: vi.fn(), tenantKey: vi.fn() }));
vi.mock("@sendgrid/mail", () => ({ default: { setApiKey: m.key, send: m.platform }, MailService: class { setApiKey = m.tenantKey; send = m.tenant; } }));
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.resetModules(); });
describe("launch actual retained transport safe failure and white-label preservation", () => {
  it("missing credentials returns false and never invokes either provider client", async () => {
    vi.resetModules(); vi.stubEnv("SENDGRID_API_KEY", ""); vi.stubEnv("JWT_SECRET", "synthetic-key"); m.platform.mockClear(); m.tenant.mockClear();
    const { sendEmail } = await import("./sendgrid");
    expect(await sendEmail({ to: "recipient@example.test", subject: "Synthetic onboarding", html: "Synthetic" })).toBe(false);
    expect(m.platform).not.toHaveBeenCalled(); expect(m.tenant).not.toHaveBeenCalled();
  });
  it("provider errors stay false with no raw body, message, address or setup token in logs", async () => {
    vi.resetModules(); vi.stubEnv("SENDGRID_API_KEY", "SG_synthetic_fixture"); vi.stubEnv("SENDGRID_FROM_EMAIL", "hello@teachific.net"); vi.stubEnv("JWT_SECRET", "synthetic-key");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    m.platform.mockRejectedValueOnce({ response: { body: { token: "never-log-token", mailbox: "private@example.test" } }, message: "never-log-message" });
    const { sendEmail } = await import("./sendgrid");
    expect(await sendEmail({ to: "recipient@example.test", subject: "Synthetic", html: "Token: never-log-token" })).toBe(false);
    expect(spy).toHaveBeenCalledWith("[SendGrid] Send failed; provider details withheld.");
    expect(JSON.stringify(spy.mock.calls)).not.toMatch(/never-log|private@example/);
  });
  it("approved platform sender stays configured and tenant clients/sender identities remain isolated", async () => {
    vi.resetModules(); vi.stubEnv("SENDGRID_API_KEY", "SG_platform_synthetic"); vi.stubEnv("SENDGRID_FROM_EMAIL", "hello@teachific.net"); vi.stubEnv("SENDGRID_FROM_NAME", "Course360™"); vi.stubEnv("JWT_SECRET", "synthetic-key");
    m.platform.mockResolvedValue({}); m.tenant.mockResolvedValue({}); m.key.mockClear();
    const { sendEmail, sendOrgEmail, encryptOrgKey } = await import("./sendgrid");
    expect(await sendEmail({ to: "recipient@example.test", subject: "Synthetic", html: "Synthetic" })).toBe(true);
    expect(m.platform.mock.calls.at(-1)?.[0].from).toEqual({ email: "hello@teachific.net", name: "Course360™" });
    const encrypted = encryptOrgKey("SG_tenant_synthetic");
    expect(await sendOrgEmail({ to: "recipient@example.test", subject: "School", html: "School" }, { ownSendGridKeyEncrypted: encrypted, customSenderName: "School Brand", customSenderEmail: "hello@school.example.test" })).toBe(true);
    expect(m.tenant.mock.calls.at(-1)?.[0].from).toEqual({ email: "hello@school.example.test", name: "School Brand" });
    expect(m.tenantKey).toHaveBeenCalledWith("SG_tenant_synthetic"); expect(m.key).not.toHaveBeenCalledWith("SG_tenant_synthetic");
  });
});
