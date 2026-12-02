import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
const PINS = {
  "shared/course360Pricing.ts": "102f39c2995ee5bd5af45366e725e3df418fb8002d647809b62ed102202201dd",
  "shared/course360AppPurchaseIntent.ts": "f2255fc9c2518def5f1f46cd26a9198a5b5f28c53e5dd2d1b8c10716605ad83d",
  "shared/course360PublicOffering.ts": "6915fe3c905d0e2dcf0cb74bad204f9a0f5b10d2120438611bbd844ba367c58e",
  "server/stripePlans.ts": "2a362ad0a23feff4de1e8473134c4890b13d67d8db30f2fb2d54700ffd871834",
  "server/stripeRouter.ts": "63b92e8c59a93e50728c308c78fa0112e7925071f930de0b9e0af57eb19b96ae",
  "client/src/components/Course360AppBillingRecovery.tsx": "a6a79653c13274afd3339caa06b9b27fa50260d368f9ae64c3d8ad25f8a39e54",
  "client/src/lib/course360DesktopReadiness.ts": "d75ea3a5dff2e0404c1fe8c4831d309be44b2d4d74742a4e00e4347b0ebef0a8",
  "client/src/App.tsx": "7df56c6b7e1c8b423859c20c605d75470c0c23b544070b542c93eb9deeda7318",
  "client/src/pages/LandingPage.tsx": "e916e83ed1541b52a89222a48045d8d6b63bd652888d62c9b0d0f6c437073ad7",
  "client/src/config/platformBrand.ts": "521a40a69f6b278ae7f18f91ddea89037704ee1312987db68bf22686383f1eda"
} as const;
describe("Web-only Quiz offer preserves existing Desktop and platform functionality", () => {
  it.each(Object.entries(PINS))("retains immutable existing file %s", (path, hash) => expect(sha(read(path))).toBe(hash));
  it("retains the entire original multi-mode offer implementation under a reversible public Quiz branch", () => {
    const current = read("client/src/components/Course360LaunchPaidToolsOfferSelection.tsx");
    const old = current.replace('import { Course360QuizWebOfferSelection } from "./Course360QuizWebOfferSelection";\n', '').replace('import { course360PublicAppTier } from "@/lib/course360PublicAppModes";\n', '').replace('  if (course360PublicAppTier(app, "desktop") === "web") return <Course360QuizWebOfferSelection interval={interval} onInterval={onInterval} />;\n', '');
    expect(sha(old)).toBe("e98b7bfec72219e0a0299a51de4e9aa6a5cbe80dc7cce2206cf61a0ce509c0ac");
  });
  it("preserves the original download handler and successful download screen", () => {
    const source = read("client/src/pages/DesktopDownloadPage.tsx");
    const handler = source.slice(source.indexOf("  const handleDownload ="), source.indexOf("  return (", source.indexOf("  const handleDownload =")));
    expect(sha(handler)).toBe("1671d1f3d47ca81398fb393c8198836a7332d93f476f078aaaab4b349ad5b1b5");
    expect(source).toContain('onClick={() => handleDownload("windows", data.windows)}');
    expect(source).toContain('onClick={() => data.mac ? handleDownload("mac", data.mac) : undefined}');
    expect(source).toContain('trpc.billing.getDesktopDownloads.useQuery({ app }');
  });
  it("keeps existing Bundle browser access and Desktop role metadata without advertising a new higher offer", () => {
    const source = read("client/src/pages/QuizCreatorDashboard.tsx");
    expect(source).toContain('!["web", "bundle"].includes(qcRole)');
    expect(source).toContain('qcRole === "desktop" || qcRole === "bundle"');
    expect(source).toContain("View Web Plan");
    expect(source).not.toContain("Upgrade to Pro");
    expect(source).not.toContain("Encrypted export requires Pro.");
  });
});
