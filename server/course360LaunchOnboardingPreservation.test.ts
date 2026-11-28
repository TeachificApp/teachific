import { restoreCourse360LaunchRepairSource } from "./course360LaunchRepairPreservation";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { COURSE360_LAUNCH_ONBOARDING_INVERSES, restoreCourse360LaunchOnboardingSource } from "./course360LaunchOnboardingPreservation";
const inventory: Readonly<Record<string, string>> = {
  "server/stripeWebhookRoutes.ts": "281ae609d1547f5e8e94a04386e138b448a4b3399700c36d84fa4262136952eb",
  "server/stripeRouter.ts": "037b1acccb75ff9d01449197d61fc5b23c5ced6296fa10d5dc15b25278734e57",
  "server/sendgrid.ts": "4661da7b50b5c5a3b91731c5b25fcdaf991b421f4230779b56d8e9ff61422e83",
  "server/emailTemplates.ts": "e7dd5b7cc72c9e724a867dd23f40dc8bd70a0beedcdf85051b625a62d87f771c",
  "server/lib/course360PaymentLedger.ts": "7a8969f7a8f23b63061be52810f5a52a6e079a81e383a1bbf79ee12fcb261c56",
  "server/lib/course360CrossToolFulfillment.ts": "4f4463afff392aef7ed9a475548ad2077b264f1820f8ffc4333e57df07be92e5",
  "server/lib/course360CrossToolOnboardingReadiness.ts": "1ba4fa67601b26dce72139bb2d99b4d377051da249f8400c885ea74120da7ca8",
  "server/lib/course360CrossToolCatalog.ts": "d1b7784f392e398fe54d975b2855dcb343bdbab9abaa6532f5bda3602eb5cb21",
  "server/lib/funnel360Scope.ts": "e34c349b7353f40c3e64a14f78faab9b2b6a2531acd98e41e2b063a07aea5255",
  "server/lib/courseVisibilityEntitlement.ts": "05ba5a713d2e2defb82184d46305d4a2741f60c8693e87f578e815a63856e464",
  "shared/subscriptionEntitlement.ts": "4034b56da9bb1165976c48f6aec9f0ae9c966e45bf4673be4c37d55451cacc67",
  "shared/course360Pricing.ts": "102f39c2995ee5bd5af45366e725e3df418fb8002d647809b62ed102202201dd",
  "shared/course360CrossToolOffers.ts": "94c18185810e4dac8185f8376a1af846558ead0ba8532363f00fc3b62cb3ff18",
  "shared/tierLimits.ts": "024127c5371f5f53f074e4d1c9e9fce8fa9791265e31700751c285d509e0eb04",
  "server/starterTrialVisibility.test.ts": "5d350ef3975ba487c696f812bc469803ad403e10cd7c964f6ec9834e6e2a3d68",
  "server/course360CrossToolOffers.test.ts": "b0c1e84aefebdd4a96385791b39dc9b5003cccbef8ebfa504adbfb3334c0b76c",
  "server/course360CrossToolCaller.test.ts": "6b9c19f21473e2ca35d5e0c9a5a77481546d1f1756209e67d0735d5b11d5a94b",
  "server/subscriptionEntitlement.test.ts": "f6501fffcaa6dce60040e346ee8ed2fa01cacb25a62fdd5ce1daa1578bd113ca",
  "server/courseVisibilityEntitlement.test.ts": "03f6235b93caba7332253bb26c27e5c1aa57420c57b8ec2eccf5b52a1f428a55",
  "server/course360CrossToolTrademarkConsistency.test.ts": "833bbd82176496df48fb67abf9dc55bef02300a2003035dad66c8fa51a7ab900"
};
const owned = ["server/stripeWebhookRoutes.ts", "server/stripeRouter.ts", "server/sendgrid.ts", "server/emailTemplates.ts", "server/lib/course360PaymentLedger.ts", "server/lib/course360CrossToolFulfillment.ts", "server/lib/course360CrossToolOnboardingReadiness.ts", "server/lib/course360CrossToolCatalog.ts", "server/lib/funnel360Scope.ts", "server/lib/courseVisibilityEntitlement.ts", "shared/subscriptionEntitlement.ts"];
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const source = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
describe("strict launch onboarding reversible source preservation", () => {
  it.each(owned)("restores independently inventoried original bytes for %s", path => {
    const original = restoreCourse360LaunchOnboardingSource(path, source(path));
    expect(hash(original)).toBe(inventory[path]);
    expect(restoreCourse360LaunchOnboardingSource(path, original)).toBe(original);
  });
  it.each(owned)("rejects unrelated edits rather than weakening %s hash guards", path => {
    expect(() => restoreCourse360LaunchOnboardingSource(path, source(path) + "\n")).toThrow("Unexpected onboarding source bytes");
  });
  it("has only the 11 owned baseline inverses and never alters old tests or approved commercial catalog", () => {
    expect(COURSE360_LAUNCH_ONBOARDING_INVERSES.map(entry => entry.path).sort()).toEqual([...owned].sort());
    for (const entry of COURSE360_LAUNCH_ONBOARDING_INVERSES) expect(entry.baselineSha256).toBe(inventory[entry.path]);
    for (const path of ["shared/course360Pricing.ts", "shared/course360CrossToolOffers.ts", "shared/tierLimits.ts", "server/starterTrialVisibility.test.ts", "server/course360CrossToolOffers.test.ts", "server/course360CrossToolCaller.test.ts", "server/subscriptionEntitlement.test.ts", "server/courseVisibilityEntitlement.test.ts", "server/course360CrossToolTrademarkConsistency.test.ts"])
      expect(hash(restoreCourse360LaunchRepairSource(path, source(path)))).toBe(inventory[path]);
    expect(restoreCourse360LaunchOnboardingSource("not-owned.ts", "unchanged")).toBe("unchanged");
  });
});
