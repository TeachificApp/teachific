import { beforeEach, describe, expect, it, vi } from "vitest";

const organizationId = 77;
import { lmsCourses, lmsEnrollments, lmsCertificateTemplates, organizations, users } from "../drizzle/schema";
import { course360LaunchCorrectiveRegressionDb } from "./course360LaunchCorrectiveRegressionDb";
let mockDb: ReturnType<typeof course360LaunchCorrectiveRegressionDb>;
const insertedCertificate = vi.fn();
const sendCertificateEmail = vi.fn().mockResolvedValue(true);
const generateCertificatePdf = vi.fn().mockResolvedValue(Buffer.from("certificate"));
vi.mock("./db", () => ({ getDb: async () => mockDb }));

vi.mock("./storage", () => ({
  storagePut: vi.fn().mockResolvedValue({ url: "https://files.example.test/certificate.pdf" }),
}));

vi.mock("./lib/certificateGenerator", () => ({
  generateCertificatePdf,
}));

vi.mock("./lib/certificateEmail", () => ({ sendCertificateEmail }));

const { issueCertificateIfEnabled } = await import("./routers/lmsHelpers");

describe("Course360 certificate issuance organization scope", () => {
  beforeEach(() => {
    mockDb = course360LaunchCorrectiveRegressionDb();
    const insert = mockDb.insert;
    mockDb.insert = (table: any) => ({ values: (values: any) => { insertedCertificate(values); return insert(table).values(values); } });
    insertedCertificate.mockReset();
    sendCertificateEmail.mockReset().mockResolvedValue(true);
  });

  it("falls back to the completed course organization template and records and emails the same organization identity", async () => {
    mockDb.seed(lmsCourses, [{ id: 14, orgId: organizationId, hasCertificate: true, title: "Org-owned course", certificateTemplateId: 999, creditHours: "1.5", certificateTitleOverride: null }]);
    mockDb.seed(lmsEnrollments, [{ id: 31, orgId: organizationId, userId: 22, courseId: 14, status: "active", enrollmentType: "full", completedAt: new Date(), progressPercent: "100" }]);
    mockDb.seed(users, [{ id: 22, name: "Taylor Learner", email: "taylor@example.test", displayName: null, credentials: null }]);
    mockDb.seed(organizations, [{ id: organizationId, name: "Northstar Learning", logoUrl: "https://assets.example.test/northstar.png", customSenderEmail: "learning@northstar.example", customSenderName: "Northstar Learning", senderDomainVerified: true }]);
    mockDb.seed(lmsCertificateTemplates, [{ id: 123, orgId: organizationId, isDefault: true, titleText: "Certificate of Completion", showPlatformAttribution: true }]);

    await issueCertificateIfEnabled(mockDb as any, 31, 22, 14, "learner");

    expect(insertedCertificate).toHaveBeenCalledWith(expect.objectContaining({
      orgId: organizationId,
      userId: 22,
      courseId: 14,
      enrollmentId: 31,
      templateId: 123,
    }));
    expect(sendCertificateEmail).toHaveBeenCalledWith(expect.objectContaining({
      organizationName: "Northstar Learning",
      organizationLogoUrl: "https://assets.example.test/northstar.png",
      senderEmail: "learning@northstar.example",
      senderName: "Northstar Learning",
    }));
    expect(generateCertificatePdf).toHaveBeenCalledWith(expect.objectContaining({
      template: expect.objectContaining({
        organizationName: "Northstar Learning",
        showPlatformAttribution: true,
      }),
    }));
  });
});
