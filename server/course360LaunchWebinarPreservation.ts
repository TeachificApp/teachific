import { createHash } from "node:crypto";
import { COURSE360_FORMS360_NAV_INVERSES, COURSE360_FORMS360_NEW_PINS, COURSE360_FORMS360_HISTORICAL_STATES, restoreCourse360Forms360Source } from "./course360LaunchForms360Preservation";
const hash = (source: string) => createHash("sha256").update(source).digest("hex");
/** Exact owner-requested webinar duplication delta over checkpoint 6941a458.
 * All historical pins and assertions run after these literal inverses.
 * Unknown, partial, removed and appended bytes fail closed. */
export const COURSE360_WEBINAR_INVERSES = [
  {
    "path": "client/src/pages/admin/WebinarsAdmin.tsx",
    "baselineSha256": "70e9e8ecb9012c5dbbb80802117dc461345d682a98ec9f200e1202ac61dece59",
    "approvedSha256": "6f9038f93612ca547fce28eeb7c88818b34a33d8321d6706729ee051c4ff9616",
    "edits": [
      {
        "start": 28,
        "end": 29,
        "before": "",
        "after": "import { readCourse360DuplicateSource, useCourse360WebinarDuplication } from \"@/components/admin/Course360WebinarDuplicateDialog\";\n"
      },
      {
        "start": 48,
        "end": 49,
        "before": "",
        "after": "  const duplication = useCourse360WebinarDuplication((draft) => onEdit(draft.id));\n"
      },
      {
        "start": 134,
        "end": 153,
        "before": "",
        "after": "      {/* Mobile duplication shortcut: original table/actions remain intact. */}\n      {webinars.length > 0 && (\n        <div className=\"sm:hidden space-y-2\">\n          {webinars.filter(w => typeFilter === \"all\" || w.type === typeFilter).map(w => {\n            const duplicateSource = readCourse360DuplicateSource(w);\n            if (!duplicateSource) return null;\n            return (\n              <div key={duplicateSource.id} className=\"flex items-center justify-between gap-2 rounded-lg border p-3\">\n                <span className=\"text-sm font-medium truncate\">{duplicateSource.title}</span>\n                <Button size=\"sm\" variant=\"outline\" disabled={duplication.isPending} onClick={() => duplication.requestDuplicate(w)}>\n                  <Copy className=\"w-3.5 h-3.5 mr-1\" />Duplicate\n                </Button>\n              </div>\n            );\n          })}\n        </div>\n      )}\n      {duplication.dialog}\n\n"
      },
      {
        "start": 207,
        "end": 211,
        "before": "",
        "after": "                      </Button>\n                      <Button size=\"icon\" variant=\"ghost\" className=\"h-7 w-7\" title=\"Duplicate Webinar\" aria-label={`Duplicate ${w.title}`}\n                        disabled={duplication.isPending} onClick={() => duplication.requestDuplicate(w)}>\n                        <Copy className=\"w-3.5 h-3.5\" />\n"
      }
    ]
  },
  {
    "path": "client/src/pages/admin/WebinarsPage.tsx",
    "baselineSha256": "4bc4d677538bb72efc8bc205517e65f0fe6eeb25b448feb39786e0389612f55b",
    "approvedSha256": "a93dea42a5b602eda02f467884165e12e9d17af0f2abc5a8466c9a12ac742247",
    "edits": [
      {
        "start": 6,
        "end": 7,
        "before": "",
        "after": "import { useCourse360WebinarDuplication } from \"@/components/admin/Course360WebinarDuplicateDialog\";\n"
      },
      {
        "start": 50,
        "end": 51,
        "before": "",
        "after": "  Copy,\n"
      },
      {
        "start": 64,
        "end": 67,
        "before": "",
        "after": "  const duplication = useCourse360WebinarDuplication((draft, schoolHint) => {\n    navigate(`/lms/webinars/${draft.id}/edit${schoolHint ? `?orgId=${schoolHint}` : \"\"}`);\n  });\n"
      },
      {
        "start": 174,
        "end": 177,
        "before": "",
        "after": "                          <DropdownMenuItem disabled={duplication.isPending} onClick={() => duplication.requestDuplicate(w)}>\n                            <Copy className=\"w-4 h-4 mr-2\" />Duplicate\n                          </DropdownMenuItem>\n"
      },
      {
        "start": 248,
        "end": 251,
        "before": "",
        "after": "                            <DropdownMenuItem disabled={duplication.isPending} onClick={() => duplication.requestDuplicate(w)}>\n                              <Copy className=\"w-4 h-4 mr-2\" />Duplicate\n                            </DropdownMenuItem>\n"
      },
      {
        "start": 275,
        "end": 277,
        "before": "",
        "after": "\n      {duplication.dialog}\n"
      }
    ]
  },
  {
    "path": "server/course360LaunchContinuationReviewFixPreservation.ts",
    "baselineSha256": "874af6ad52219d3346107c73c2c79ff958898810258f9f3c09ac902930079677",
    "approvedSha256": "a891d89fb1d36e0e980c7c4321f5daace7f787063e068baf1844adc9eaa3901c",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { restoreCourse360WebinarSource } from \"./course360LaunchWebinarPreservation\";\n"
      },
      {
        "start": 167,
        "end": 168,
        "before": "",
        "after": " source=restoreCourse360WebinarSource(path,source);\n"
      }
    ]
  },
  {
    "path": "server/routers/webinarAdminRouter.ts",
    "baselineSha256": "4f52dab9d76febf4498c23aae8af97644d648e10ed76b372cbd2248b6c56b51f",
    "approvedSha256": "4789f4726843b99b27a8ea8c01b73c128b6e5483675420a11fd8e38e2e1c0a3f",
    "edits": [
      {
        "start": 19,
        "end": 21,
        "before": "",
        "after": "\nimport { duplicateWebinarProcedure } from \"./webinarDuplicationRouter\";\n"
      },
      {
        "start": 136,
        "end": 137,
        "before": "",
        "after": "  duplicate: duplicateWebinarProcedure,\n"
      }
    ]
  }
  , ...COURSE360_FORMS360_NAV_INVERSES.filter(item => !item.path.startsWith("server/"))
] as const;
export const COURSE360_WEBINAR_NEW_PINS = [
  {
    "path": "server/lib/course360WebinarDuplication.ts",
    "approvedSha256": "abebcdd71c728a974c82d9c5e9ef3ff05afad8c04eafc37c4745cb16e1e62265"
  },
  {
    "path": "server/routers/webinarDuplicationRouter.ts",
    "approvedSha256": "06d4d8067ca95649720f2fa91264156f7e13b3de1398e7356067570bc032f7c6"
  },
  {
    "path": "client/src/components/admin/Course360WebinarDuplicateDialog.tsx",
    "approvedSha256": "11f27abc9eff79508e316910ab62171c99a37fd043b0d93ebb7403ffa0b85ee3"
  },
  {
    "path": "server/course360LaunchWebinarDuplication.test.ts",
    "approvedSha256": "33e1c94655d3dc63b4163721671030976376af610059728bb571ca3d6f35bcf7"
  },
  {
    "path": "server/course360LaunchWebinarDuplicationUi.test.tsx",
    "approvedSha256": "5d75ad1fb22f4d756b494649cbcf6684649f03ada21c565c26c7a67c5d578e63"
  }
  , ...COURSE360_FORMS360_NEW_PINS
] as const;
export function restoreCourse360WebinarSource(path: string, source: string): string {
  source = restoreCourse360Forms360Source(path, source);
  if (COURSE360_FORMS360_HISTORICAL_STATES.some(item => item.path === path && item.sha256 === hash(source))) return source;
  const record = COURSE360_WEBINAR_INVERSES.find(item => item.path === path);
  const pin = COURSE360_WEBINAR_NEW_PINS.find(item => item.path === path);
  if (!record) {
    if (pin && hash(source) !== pin.approvedSha256) throw new Error(`Unexpected additive webinar source bytes: ${path}`);
    return source;
  }
  const digest = hash(source);
  if (digest === record.baselineSha256) return source;
  if (digest !== record.approvedSha256) throw new Error(`Unexpected webinar source bytes: ${path}`);
  const lines = source.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  for (const edit of [...record.edits].reverse()) {
    if (lines.slice(edit.start, edit.end).join("") !== edit.after) throw new Error(`Unexpected webinar source fragment: ${path}`);
    lines.splice(edit.start, edit.end - edit.start, ...(edit.before.match(/[^\n]*\n|[^\n]+$/g) ?? []));
  }
  const restored = lines.join("");
  if (hash(restored) !== record.baselineSha256) throw new Error(`Webinar baseline reconstruction mismatch: ${path}`);
  return restored;
}
