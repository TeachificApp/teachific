import { restoreCourse360LaunchRepairIntegrationSource } from "./course360LaunchRepairIntegrationPreservation";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import ts from "typescript";
import { COURSE360_LAUNCH_OWNER_INVERSES, restoreCourse360LaunchOwnerSource } from "./course360LaunchOwnerPreservation";
const BASELINE_HASHES: Readonly<Record<string, string>> = {
  "client/src/components/OrgSwitcher.tsx": "a77f38129cd9023d76822573fd686f7c6d26cbcc619feb6685eade62d9d39d23",
  "client/src/components/DashboardLayout.tsx": "400c76fef40748fd7ea4c3f0e17132523768b3124100d27493408d5639ee3650",
  "client/src/hooks/useOrgScope.ts": "9f3a766bd8ea98870f3dd53bdafe9b191234fa7ce01f7503f2548c7675b3cd73",
  "client/src/pages/lms/LmsDashboardPage.tsx": "71107cb762dc3961dde24c626a1703edbbaf95c7bd5a84c408dfe4a3a44db7b0",
  "client/src/pages/auth/LoginPage.tsx": "53ce01686ec0211f1d009cf05f0e6022fd1b8c1c09464e6726734de3e69c3138",
  "client/src/lib/course360AppLoginReturn.ts": "7e6ca18abfda6873ad6dd5b5ff6092483711833010460df2bc6e9216f42724dd",
};
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
const source = (path: string) => restoreCourse360LaunchRepairIntegrationSource(path, readFileSync(resolve(process.cwd(), path), "utf8"));
function jsxEvidence(path: string, text: string) {
  const tree = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const copy: string[] = [], artwork: string[] = [], layout: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node) && node.text.trim()) copy.push(node.text.replace(/\s+/g, " ").trim());
    if (ts.isJsxAttribute(node)) {
      if (["src", "alt"].includes(node.name.getText(tree))) artwork.push(node.getText(tree));
      if (["className", "style"].includes(node.name.getText(tree))) layout.push(node.getText(tree));
    }
    ts.forEachChild(node, visit);
  }; visit(tree); return { copy, artwork, layout };
}
function expectSubsequence(before: readonly string[], after: readonly string[]) {
  let position = 0; for (const value of after) if (value === before[position]) position++;
  expect(position).toBe(before.length);
}
describe("strict owner-navigation additive/reversible source preservation", () => {
  it.each(Object.entries(BASELINE_HASHES))("restores exact independently recorded original for %s", (path, expected) => {
    const original = restoreCourse360LaunchOwnerSource(path, source(path));
    expect(sha256(original)).toBe(expected); expect(restoreCourse360LaunchOwnerSource(path, original)).toBe(original);
  });
  it.each(Object.keys(BASELINE_HASHES))("rejects unrelated source edits rather than weakening %s preservation", path => {
    expect(() => restoreCourse360LaunchOwnerSource(path, source(path) + "\n")).toThrow(/Unexpected owner-navigation source bytes/);
  });
  it("contains inverses for all and only six owned existing files, with independently pinned hashes", () => {
    expect(COURSE360_LAUNCH_OWNER_INVERSES.map(item => item.path).sort()).toEqual(Object.keys(BASELINE_HASHES).sort());
    for (const item of COURSE360_LAUNCH_OWNER_INVERSES) expect(item.baselineSha256).toBe(BASELINE_HASHES[item.path]);
    expect(restoreCourse360LaunchOwnerSource("not-owned.ts", "unchanged")).toBe("unchanged");
  });
  it.each(Object.keys(BASELINE_HASHES).filter(path => path.endsWith(".tsx")))("retains all original copy, artwork, and layout tokens in %s", path => {
    const current = source(path); const original = restoreCourse360LaunchOwnerSource(path, current);
    const before = jsxEvidence(path, original), after = jsxEvidence(path, current);
    expectSubsequence(before.copy, after.copy); expect(after.artwork).toEqual(before.artwork);
    expectSubsequence(before.layout, after.layout);
  });
  it("leaves the original trademark hash assertions and inverse guards present and unchanged", () => {
    const oldSuite = source("server/course360CrossToolTrademarkConsistency.test.ts");
    expect(oldSuite).toContain('expect(sha256(login)).toBe("ca64376de4307663933ded8bf4d5de43014df0080ca66a73f20a9e54b4269edc")');
    expect(oldSuite).toContain('"client/src/components/DashboardLayout.tsx": "f83ff821ef0682b59889b9e7882600da543bbe216919991d17a43a31a181a15f"');
    expect(oldSuite).toContain("normalizeTrademark(restoreCourse360MobileEditorSource(file, text))");
  });
});
