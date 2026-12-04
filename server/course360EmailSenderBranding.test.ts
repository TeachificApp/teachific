import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { resolveCourse360PlatformSenderName } from "./lib/course360PlatformSenderName";

// All delivery and persistence boundaries are mocks. No provider or DB is used.
const mocks = vi.hoisted(() => ({
  platformSend: vi.fn(),
  platformSetKey: vi.fn(),
  tenantSend: vi.fn(),
  tenantSetKey: vi.fn(),
  getDb: vi.fn(),
  getOrgById: vi.fn(),
  issueToken: vi.fn(),
  limitAuth: vi.fn(),
  observeDelivery: vi.fn(),
  fetch: vi.fn(),
}));
vi.mock("@sendgrid/mail", () => ({
  default: { setApiKey: mocks.platformSetKey, send: mocks.platformSend },
  MailService: class {
    setApiKey = mocks.tenantSetKey;
    send = mocks.tenantSend;
  },
}));
vi.mock("./db", () => ({
  getDb: mocks.getDb,
  getOrgById: mocks.getOrgById,
  getOrgMember: vi.fn(),
  getUserById: vi.fn(),
}));
vi.mock("./lib/course360LaunchAuth", () => ({
  issueCourse360AuthToken: mocks.issueToken,
}));
vi.mock("./lib/course360LaunchAuthSecurity", () => ({
  enforceCourse360AuthLimit: mocks.limitAuth,
  observeCourse360AuthDelivery: mocks.observeDelivery,
  recordCourse360AuthEvent: vi.fn(),
}));
vi.mock("./lib/publicOrgRequestScope", () => ({ resolvePublicOrganizationScope: vi.fn() }));
vi.mock("./_core/cookies", () => ({
  clearCourse360SessionCookies: vi.fn(),
  getSessionCookieOptions: vi.fn(),
}));
vi.mock("./storage", () => ({ storagePut: vi.fn() }));

const VERIFIED_PLATFORM_ADDRESS = "hello@teachific.net";
const PLATFORM_KEY = "test-only-platform-key";
const TENANT_KEY = "test-only-tenant-key";
const RECIPIENT = { name: "Test Learner", email: "learner@example.invalid" };
const CUSTOM_NAMES = ["Acme Academy", "Teachific™", " Teachific Academy ™ "];
const DEFAULT_CASES: Array<[string, string | undefined, string]> = [
  ["missing", undefined, "Course360™"],
  ["empty", "", "Course360™"],
  ["blank", " \t ", "Course360™"],
  ["retired plain", "Teachific", "Course360™"],
  ["retired trademark", "Teachific™", "Course360™"],
  ["retired registered", "Teachific®", "Course360™"],
  ["retired case/space", " teachIFIC™ ", "Course360™"],
  ["current platform", "Course360™", "Course360™"],
  ["custom platform config", "Acme Academy", "Acme Academy"],
];

function setPlatformName(value: string | undefined) {
  vi.stubEnv("SENDGRID_FROM_NAME", value);
}

function mockQueryDatabase(rows: unknown[][]) {
  const limit = vi.fn();
  for (const result of rows) limit.mockResolvedValueOnce(result);
  const query = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    limit,
    orderBy: vi.fn().mockResolvedValue([]),
  };
  const db = {
    select: vi.fn(() => query),
    insert: vi.fn(() => ({ values: vi.fn().mockResolvedValue([]) })),
    update: vi.fn(() => ({ set: vi.fn(() => ({ where: vi.fn().mockResolvedValue([]) })) })),
    execute: vi.fn().mockResolvedValue([]),
  };
  mocks.getDb.mockResolvedValue(db);
  return db;
}

function lastHttpPayload() {
  expect(mocks.fetch).toHaveBeenCalledWith(
    "https://api.sendgrid.com/v3/mail/send",
    expect.objectContaining({ method: "POST" }),
  );
  const request = mocks.fetch.mock.calls.at(-1)![1] as RequestInit;
  return JSON.parse(request.body as string);
}

function context(): TrpcContext {
  return {
    user: null,
    req: { headers: {}, ip: "192.0.2.1", protocol: "https" },
    res: {},
  } as TrpcContext;
}

const enrollmentOptions = {
  to: RECIPIENT,
  courseTitle: "Sample Course",
  courseSlug: "sample-course",
  orgSlug: "sample-school",
  orgCustomDomain: "school.example.invalid",
  orgDomainVerificationStatus: "verified",
  accessToken: "test-access-token",
};
const certificateOptions = {
  to: RECIPIENT,
  courseTitle: "Sample Course",
  certificateUrl: "https://school.example.invalid/certificate?token=test-certificate-token",
  pdfBuffer: Buffer.from("test-only-pdf"),
  issuedAt: new Date("2026-12-04T00:00:00Z"),
};

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("SENDGRID_API_KEY", PLATFORM_KEY);
  vi.stubEnv("JWT_SECRET", "test-only-encryption-secret");
  vi.stubEnv("SENDGRID_FROM_EMAIL", VERIFIED_PLATFORM_ADDRESS);
  vi.stubEnv("SENDGRID_FROM_NAME", "Teachific™");
  vi.stubEnv("LMS_FROM_NAME", undefined);
  vi.stubEnv("LMS_FROM_EMAIL", undefined);
  vi.stubEnv("VITE_SITE_URL", "https://course360.app");
  vi.stubGlobal("fetch", mocks.fetch);
  mocks.fetch.mockResolvedValue({ ok: true, status: 202 });
  mocks.platformSend.mockResolvedValue([]);
  mocks.tenantSend.mockResolvedValue([]);
  mocks.getDb.mockImplementation(() => { throw new Error("Unexpected mocked DB access"); });
  mocks.getOrgById.mockImplementation(() => { throw new Error("Unexpected org lookup"); });
  mocks.issueToken.mockResolvedValue("test-magic-token");
  mocks.limitAuth.mockResolvedValue(undefined);
  mocks.observeDelivery.mockImplementation((_req, _method, _userId, deliver) => deliver());
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("pure platform-only sender-name resolver", () => {
  it.each(DEFAULT_CASES)("resolves the %s platform default", (_label, input, expected) => {
    expect(resolveCourse360PlatformSenderName(input)).toBe(expected);
  });
  it.each(["Teachific Academy", "My Teachific Campaign", " Course360™ ", "Acme Teachific School"])(
    "preserves non-default configured identity exactly: %s",
    (input) => expect(resolveCourse360PlatformSenderName(input)).toBe(input),
  );
  it("handles null without depending on environment", () => {
    expect(resolveCourse360PlatformSenderName(null)).toBe("Course360™");
  });
});

describe("actual requestMagicLink handler -> SendGrid payload", () => {
  it.each(DEFAULT_CASES)("%s platform name yields corrected magic-link sender", async (_label, value, expected) => {
    setPlatformName(value);
    mockQueryDatabase([
      [{ id: 7, name: RECIPIENT.name, email: RECIPIENT.email }],
      [{ role: "site_owner" }],
    ]);
    const { customAuthRouter } = await import("./customAuthRouter");
    const result = await customAuthRouter.createCaller(context()).requestMagicLink({
      email: RECIPIENT.email,
      redirectTo: "/dashboard",
    });
    expect(result.success).toBe(true);
    expect(mocks.issueToken).toHaveBeenCalledWith({ userId: 7, purpose: "magic_login", redirectTo: "/dashboard" });
    expect(mocks.limitAuth).toHaveBeenCalledWith(expect.anything(), "request_magic", RECIPIENT.email);
    expect(mocks.observeDelivery).toHaveBeenCalledWith(expect.anything(), "magic_delivery", 7, expect.any(Function));
    expect(mocks.platformSend).toHaveBeenCalledTimes(1);
    const payload = mocks.platformSend.mock.calls[0][0];
    expect(payload.from).toEqual({ email: VERIFIED_PLATFORM_ADDRESS, name: expected });
    expect(payload.to).toBe(RECIPIENT.email);
    expect(payload.subject).toBe("Your Course360™ sign-in link");
    expect(payload.html).toContain("https://course360.app/magic-link/verify?token=test-magic-token");
    expect(payload.trackingSettings).toEqual({
      clickTracking: { enable: false, enableText: false },
      openTracking: { enable: false },
    });
    expect(payload).not.toHaveProperty("replyTo");
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});

describe("direct platform fallback payloads", () => {
  it.each(DEFAULT_CASES)("enrollment: %s", async (_label, value, expected) => {
    setPlatformName(value);
    const { sendEnrollmentEmail } = await import("./lib/enrollmentEmail");
    expect(await sendEnrollmentEmail(enrollmentOptions)).toBe(true);
    const payload = lastHttpPayload();
    expect(payload.from).toEqual({ name: expected, email: VERIFIED_PLATFORM_ADDRESS });
    expect(payload.reply_to).toEqual(payload.from);
    expect(payload.content[0].value).toContain(
      "https://school.example.invalid/auth/access?token=test-access-token&next=" +
      encodeURIComponent("https://school.example.invalid/courses/sample-course"),
    );
    expect(mocks.getDb).not.toHaveBeenCalled();
    expect(mocks.getOrgById).not.toHaveBeenCalled();
  });
  it.each(DEFAULT_CASES)("certificate: %s", async (_label, value, expected) => {
    setPlatformName(value);
    const { sendCertificateEmail } = await import("./lib/certificateEmail");
    expect(await sendCertificateEmail(certificateOptions)).toBe(true);
    const payload = lastHttpPayload();
    expect(payload.from).toEqual({ name: expected, email: VERIFIED_PLATFORM_ADDRESS });
    expect(payload.reply_to).toEqual(payload.from);
    expect(payload.content[0].value).toContain(certificateOptions.certificateUrl);
    expect(payload.attachments[0].content).toBe(certificateOptions.pdfBuffer.toString("base64"));
    expect(payload.attachments[0].filename).toBe("certificate-sample-course.pdf");
    expect(mocks.getDb).not.toHaveBeenCalled();
  });
  it.each(DEFAULT_CASES)("form notification through publicSubmit: %s", async (_label, value, expected) => {
    setPlatformName(value);
    mockQueryDatabase([[{
      id: 41, orgId: null, status: "published", title: "Sample Form",
      notifyEmails: JSON.stringify(["admin@example.invalid"]), submissionCount: 0,
    }]]);
    const { formsRouter } = await import("./formsRouter");
    expect(await formsRouter.createCaller(context()).publicSubmit({
      formId: 41, answers: { "1": "Answer" }, respondentEmail: RECIPIENT.email,
    })).toMatchObject({ success: true });
    expect(mocks.platformSend).toHaveBeenCalledTimes(1);
    const payload = mocks.platformSend.mock.calls[0][0];
    expect(payload.from).toEqual({ email: VERIFIED_PLATFORM_ADDRESS, name: expected });
    expect(payload.subject).toBe("New submission: Sample Form");
    expect(payload.to).toBe("admin@example.invalid");
    expect(payload).not.toHaveProperty("replyTo");
  });
});

describe("explicit school/campaign identities are not canonicalized", () => {
  it.each(CUSTOM_NAMES)("explicit sendEmail name survives: %s", async (name) => {
    const { sendEmail } = await import("./sendgrid");
    expect(await sendEmail({ to: RECIPIENT.email, subject: "Campaign", html: "<b>Body</b>", text: "Exact body",
      fromName: name, fromEmail: "campaign@example.invalid", replyTo: "reply@example.invalid" })).toBe(true);
    expect(mocks.platformSend.mock.calls[0][0]).toMatchObject({
      from: { name, email: "campaign@example.invalid" }, replyTo: "reply@example.invalid", text: "Exact body",
    });
  });
  it.each(CUSTOM_NAMES)("sendOrgEmail school name survives: %s", async (name) => {
    const { sendOrgEmail } = await import("./sendgrid");
    expect(await sendOrgEmail({ to: RECIPIENT.email, subject: "School", html: "Body" }, {
      customSenderName: name, customSenderEmail: "school@example.invalid",
    })).toBe(true);
    expect(mocks.platformSend.mock.calls[0][0].from).toEqual({ name, email: "school@example.invalid" });
  });
  it.each(CUSTOM_NAMES)("certificate school sender and reply identity survive: %s", async (name) => {
    const { sendCertificateEmail } = await import("./lib/certificateEmail");
    expect(await sendCertificateEmail({ ...certificateOptions, senderName: name,
      senderEmail: "school@example.invalid", organizationName: name })).toBe(true);
    const payload = lastHttpPayload();
    expect(payload.from).toEqual({ name, email: "school@example.invalid" });
    expect(payload.reply_to).toEqual(payload.from);
    expect(payload.content[0].value).toContain(name.trim());
  });
  it.each(CUSTOM_NAMES)("dedicated LMS name is an explicit override: %s", async (name) => {
    vi.stubEnv("LMS_FROM_NAME", name);
    vi.stubEnv("LMS_FROM_EMAIL", "learning@example.invalid");
    const { sendEnrollmentEmail } = await import("./lib/enrollmentEmail");
    expect(await sendEnrollmentEmail(enrollmentOptions)).toBe(true);
    const payload = lastHttpPayload();
    expect(payload.from).toEqual({ name, email: "learning@example.invalid" });
    expect(payload.reply_to).toEqual(payload.from);
  });
  it.each(CUSTOM_NAMES)("enrollment retains real org-aware delivery path with school sender: %s", async (name) => {
    const { encryptOrgKey } = await import("./sendgrid");
    mockQueryDatabase([[{
      ownSendGridKeyEncrypted: encryptOrgKey(TENANT_KEY),
      customSenderName: name, customSenderEmail: "school@example.invalid", name: "Organization Name",
    }]]);
    const { sendEnrollmentEmail } = await import("./lib/enrollmentEmail");
    expect(await sendEnrollmentEmail({ ...enrollmentOptions, orgId: 31 })).toBe(true);
    const payload = lastHttpPayload();
    expect(payload.from).toEqual({ name, email: "school@example.invalid" });
    expect(payload.reply_to).toEqual(payload.from);
    expect(mocks.fetch.mock.calls[0][1].headers.Authorization).toBe(`Bearer ${TENANT_KEY}`);
    expect(mocks.platformSend).not.toHaveBeenCalled();
  });
  it("retains tenant-key transport isolation and opts-over-org sender precedence", async () => {
    const { sendOrgEmail, encryptOrgKey } = await import("./sendgrid");
    expect(await sendOrgEmail({ to: RECIPIENT.email, subject: "Campaign", html: "Body",
      fromName: "Campaign Name", fromEmail: "campaign@example.invalid", replyTo: "reply@example.invalid" }, {
      customSenderName: "School Name", customSenderEmail: "school@example.invalid",
      ownSendGridKeyEncrypted: encryptOrgKey(TENANT_KEY),
    })).toBe(true);
    expect(mocks.tenantSetKey).toHaveBeenCalledWith(TENANT_KEY);
    expect(mocks.tenantSend.mock.calls[0][0]).toMatchObject({
      from: { name: "Campaign Name", email: "campaign@example.invalid" }, replyTo: "reply@example.invalid",
    });
    expect(mocks.platformSend).not.toHaveBeenCalled();
    expect(mocks.platformSetKey).toHaveBeenCalledTimes(1);
    expect(mocks.platformSetKey).toHaveBeenCalledWith(PLATFORM_KEY);
  });
  it("org without an explicit sender gets only the corrected platform display fallback", async () => {
    const { sendOrgEmail } = await import("./sendgrid");
    expect(await sendOrgEmail({ to: RECIPIENT.email, subject: "Default", html: "Body" }, {})).toBe(true);
    expect(mocks.platformSend.mock.calls[0][0].from).toEqual({ name: "Course360™", email: VERIFIED_PLATFORM_ADDRESS });
  });
  it("a missing platform key still skips delivery", async () => {
    vi.stubEnv("SENDGRID_API_KEY", undefined);
    const { sendEmail } = await import("./sendgrid");
    expect(await sendEmail({ to: RECIPIENT.email, subject: "Skip", html: "Body" })).toBe(false);
    expect(mocks.platformSend).not.toHaveBeenCalled();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});
