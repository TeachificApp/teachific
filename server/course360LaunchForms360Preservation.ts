import { restoreCourse360BlockToolsSource } from "./course360LaunchBlockToolsPreservation";
import { createHash } from "node:crypto";
const hash = (source: string) => createHash("sha256").update(source).digest("hex");
/** Exact additive Forms360 menu delta over the validated webinar checkpoint.
 * Existing guards retain every original pin; unknown/partial bytes fail closed. */
export const COURSE360_FORMS360_NAV_INVERSES = [
  {
    "path": "client/src/components/DashboardLayout.tsx",
    "baselineSha256": "d67542521a472827d29f6a01d257afe54835e68955c8a9b1c4d5a96914c2077e",
    "approvedSha256": "87f30395076bb5e54911f907456d4616e94f2f117f4772a3fadd0e0e8d94e70b",
    "edits": [
      {
        "start": 1,
        "end": 2,
        "before": "",
        "after": "import { openCourse360FormsMenu } from \"@/lib/course360Forms360Navigation\";\n"
      },
      {
        "start": 694,
        "end": 695,
        "before": "",
        "after": "                                        if (openCourse360FormsMenu(sub.path)) return;\n"
      }
    ]
  },
  {
    "path": "client/src/pages/admin/PlatformAdminPage.tsx",
    "baselineSha256": "60fe899c27107ec3ce51099967b230ae925c429a14cab21e9d9f17d344e7722e",
    "approvedSha256": "6ef6819d485d22f49c633fbb44e6beffac712994ce555df878e45b29290e70c9",
    "edits": [
      {
        "start": 2,
        "end": 3,
        "before": "",
        "after": "import { getCourse360FormsMenuLinkProps } from \"@/lib/course360Forms360Navigation\";\n"
      },
      {
        "start": 350,
        "end": 351,
        "before": "",
        "after": "                        {...getCourse360FormsMenuLinkProps(entry.path)}\n"
      }
    ]
  },
  {
    "path": "server/course360LaunchWebinarPreservation.ts",
    "baselineSha256": "c1429dfea957bd4d6e5a44120bb9cc8daa9088b46b3a92076d0da3402700a5a2",
    "approvedSha256": "ca12917cd40d7abdeeeaa8d3c6c23aaf051c7f939b13a7bf51588146e09d3a11",
    "edits": [
      {
        "start": 1,
        "end": 2,
        "before": "",
        "after": "import { COURSE360_FORMS360_NAV_INVERSES, COURSE360_FORMS360_NEW_PINS, COURSE360_FORMS360_HISTORICAL_STATES, restoreCourse360Forms360Source } from \"./course360LaunchForms360Preservation\";\n"
      },
      {
        "start": 119,
        "end": 120,
        "before": "",
        "after": "  , ...COURSE360_FORMS360_NAV_INVERSES.filter(item => !item.path.startsWith(\"server/\"))\n"
      },
      {
        "start": 142,
        "end": 143,
        "before": "",
        "after": "  , ...COURSE360_FORMS360_NEW_PINS\n"
      },
      {
        "start": 145,
        "end": 147,
        "before": "",
        "after": "  source = restoreCourse360Forms360Source(path, source);\n  if (COURSE360_FORMS360_HISTORICAL_STATES.some(item => item.path === path && item.sha256 === hash(source))) return source;\n"
      }
    ]
  }
] as const;
export const COURSE360_FORMS360_NEW_PINS = [
  {
    "path": "client/src/lib/course360Forms360Navigation.ts",
    "approvedSha256": "efde822d62aa62027f83b29ab8e912875dd90f5d2d8e7fd8ee5632d256db6112"
  },
  {
    "path": "server/course360LaunchForms360Navigation.test.ts",
    "approvedSha256": "52e7318c73ebc21d445bf8a4f6809aeaa58c5867a29c7b6f63da4c8418c29f70"
  }
] as const;
export const COURSE360_FORMS360_HISTORICAL_STATES = [
  {
    "path": "client/src/components/DashboardLayout.tsx",
    "sha256": "400c76fef40748fd7ea4c3f0e17132523768b3124100d27493408d5639ee3650",
    "pinnedBy": "server/course360LaunchRepairPreservation.ts",
    "pinField": "baselineSha256"
  },
  {
    "path": "client/src/components/DashboardLayout.tsx",
    "sha256": "7f0dafcad5b50a0104ddbd443708cf6413789efe72614a3de21e060b22c6b9e1",
    "pinnedBy": "server/course360LaunchRepairIntegrationPreservation.ts",
    "pinField": "baselineSha256"
  },
  {
    "path": "client/src/pages/admin/PlatformAdminPage.tsx",
    "sha256": "b463d2e41b4bda10faf53c6afe00ca0cdeefccae858e0f1a3a13a45f075470f8",
    "pinnedBy": "server/course360LaunchRepairPreservation.ts",
    "pinField": "baselineSha256"
  }
] as const;
export function restoreCourse360Forms360Source(path: string, source: string): string {
  source = restoreCourse360BlockToolsSource(path, source);
  const record = COURSE360_FORMS360_NAV_INVERSES.find(item => item.path === path);
  const digest = hash(source);
  const pin = COURSE360_FORMS360_NEW_PINS.find(item => item.path === path);
  if (!record) {
    if (pin && digest !== pin.approvedSha256) throw new Error(`Unexpected new Forms360 source bytes: ${path}`);
    return source;
  }
  if (digest === record.baselineSha256) return source;
  if (COURSE360_FORMS360_HISTORICAL_STATES.some(item => item.path === path && item.sha256 === digest)) return source;
  if (digest !== record.approvedSha256) throw new Error(`Unexpected Forms360 source bytes: ${path}`);
  const lines = source.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  for (const edit of [...record.edits].reverse()) {
    if (lines.slice(edit.start, edit.end).join("") !== edit.after) throw new Error(`Unexpected Forms360 fragment: ${path}`);
    lines.splice(edit.start, edit.end - edit.start, ...(edit.before.match(/[^\n]*\n|[^\n]+$/g) ?? []));
  }
  const restored = lines.join("");
  if (hash(restored) !== record.baselineSha256) throw new Error(`Forms360 baseline mismatch: ${path}`);
  return restored;
}
