import { restoreCourse360BlockToolsSource } from "./course360LaunchBlockToolsPreservation";
const readCourse360BlockToolsHistoricalSource = (path: string) => restoreCourse360BlockToolsSource(path, readFileSync(path, "utf8"));
// Preserve raw binary inventory bytes; only changed, strictly owned text is reconstructed.
const readCourse360BlockToolsHistoricalBytes = (path: string) => {
  const bytes = readFileSync(path), source = bytes.toString("utf8");
  const historical = restoreCourse360BlockToolsSource(path, source);
  return historical === source ? bytes : Buffer.from(historical, "utf8");
};
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COURSE360_FORMS360_NAV_INVERSES, COURSE360_FORMS360_NEW_PINS, COURSE360_FORMS360_HISTORICAL_STATES, restoreCourse360Forms360Source } from "./course360LaunchForms360Preservation";
import { COURSE360_LAUNCH_REPAIR_INVERSES, restoreCourse360LaunchRepairSource } from "./course360LaunchRepairPreservation";
import { COURSE360_LAUNCH_REPAIR_INTEGRATION_INVERSES, restoreCourse360LaunchRepairIntegrationSource } from "./course360LaunchRepairIntegrationPreservation";

const archive = "/home/ubuntu/course360-forms360-navigation-2026-11-30";
const inventory = JSON.parse(readFileSync(`${archive}/baseline-hashes.json`, "utf8")) as Record<string, string>;
const hash = (source: string | Buffer) => createHash("sha256").update(source).digest("hex");

describe("exact additive Forms360 menu preservation", () => {
  it.each(COURSE360_FORMS360_NAV_INVERSES)("$path restores the validated webinar checkpoint exactly", row => {
    const current = readFileSync(row.path, "utf8"), original = readFileSync(`${archive}/baseline/${row.path}`, "utf8");
    expect(hash(current)).toBe(row.approvedSha256);
    expect(hash(original)).toBe(row.baselineSha256);
    expect(row.baselineSha256).toBe(inventory[row.path]);
    expect(row.edits.every(edit => edit.before === "")).toBe(true);
    expect(restoreCourse360Forms360Source(row.path, current)).toBe(original);
    expect(restoreCourse360Forms360Source(row.path, original)).toBe(original);
  });
  it.each(COURSE360_FORMS360_NAV_INVERSES)("$path rejects appended removed and partially inverted bytes", row => {
    const current = readFileSync(row.path, "utf8"), edit = row.edits.find(item => item.after.length > 0)!;
    expect(() => restoreCourse360Forms360Source(row.path, current + "\n")).toThrow();
    expect(() => restoreCourse360Forms360Source(row.path, current.slice(1))).toThrow();
    expect(() => restoreCourse360Forms360Source(row.path, current.replace(edit.after, "/*partial-unreviewed*/"))).toThrow();
  });
  it.each(COURSE360_FORMS360_NEW_PINS)("$path pins new navigation behavior without allowing drift", row => {
    const current = readFileSync(row.path, "utf8");
    expect(inventory[row.path]).toBeUndefined();
    expect(hash(current)).toBe(row.approvedSha256);
    expect(restoreCourse360Forms360Source(row.path, current)).toBe(current);
    expect(() => restoreCourse360Forms360Source(row.path, current + "\n")).toThrow();
    expect(() => restoreCourse360Forms360Source(row.path, current.slice(1))).toThrow();
  });
  it.each(COURSE360_FORMS360_HISTORICAL_STATES)("$path accepts only exact older $sha256 bytes already pinned by $pinnedBy", row => {
    const original = readFileSync(`${archive}/baseline/${row.path}`, "utf8");
    const integration = row.pinnedBy.endsWith("IntegrationPreservation.ts");
    const pin = integration ? COURSE360_LAUNCH_REPAIR_INTEGRATION_INVERSES.find(item => item.path === row.path)
      : COURSE360_LAUNCH_REPAIR_INVERSES.find(item => item.path === row.path);
    expect(pin?.[row.pinField]).toBe(row.sha256);
    const historical = integration ? restoreCourse360LaunchRepairIntegrationSource(row.path, original)
      : restoreCourse360LaunchRepairSource(row.path, original);
    expect(hash(historical)).toBe(row.sha256);
    expect(restoreCourse360Forms360Source(row.path, historical)).toBe(historical);
    expect(() => restoreCourse360Forms360Source(row.path, historical + "\n")).toThrow();
    expect(() => restoreCourse360Forms360Source(row.path, historical.slice(1))).toThrow();
    const other = row.path === "client/src/components/DashboardLayout.tsx" ? "client/src/pages/admin/PlatformAdminPage.tsx" : "client/src/components/DashboardLayout.tsx";
    expect(() => restoreCourse360Forms360Source(other, historical)).toThrow();
  });
  it("retains every validated original path using only the exact reviewed inverses", () => {
    expect(Object.keys(inventory)).toHaveLength(1722);
    for (const [path, digest] of Object.entries(inventory)) {
      expect(hash(readFileSync(`${archive}/baseline/${path}`)), path).toBe(digest);
      const current = readCourse360BlockToolsHistoricalBytes(path), inverse = COURSE360_FORMS360_NAV_INVERSES.find(row => row.path === path);
      expect(inverse ? hash(restoreCourse360Forms360Source(path, current.toString("utf8"))) : hash(current), path).toBe(digest);
    }
  });
  it("preserves all previous test bytes and both native form builders and public delivery routes", () => {
    const tests = Object.keys(inventory).filter(path => /\.(test|spec)\.[jt]sx?$/.test(path));
    expect(tests).toHaveLength(401);
    for (const path of tests) expect(hash(readCourse360BlockToolsHistoricalSource(path)), path).toBe(inventory[path]);
    for (const path of ["client/src/App.tsx", "client/src/pages/lms/FormsPage.tsx", "client/src/pages/lms/FormBuilderPage.tsx", "client/src/pages/lms/FormResponsesPage.tsx", "client/src/pages/lms/FormAnalyticsPage.tsx", "client/src/pages/admin/GeneralFormBuilder.tsx", "server/formsRouter.ts", "server/routers/formBuilderRouter.ts", "server/routers/generalFormRouter.ts", "drizzle/schema.ts", "todo.md", "package.json", "pnpm-lock.yaml"]) {
      expect(hash(readFileSync(path)), path).toBe(inventory[path]);
    }
  });
  it("retains the complete previous webinar pin literals and restoration body after the additive entry overlay", () => {
    const path = "server/course360LaunchWebinarPreservation.ts", current = readFileSync(path, "utf8"), original = readFileSync(`${archive}/baseline/${path}`, "utf8");
    expect(restoreCourse360Forms360Source(path, current)).toBe(original);
    const inverse = COURSE360_FORMS360_NAV_INVERSES.find(row => row.path === path)!;
    expect(inverse.edits.every(edit => edit.before === "")).toBe(true);
    expect(hash(readFileSync("server/course360LaunchContinuationReviewFixPreservation.ts"))).toBe(inventory["server/course360LaunchContinuationReviewFixPreservation.ts"]);
  });
});
