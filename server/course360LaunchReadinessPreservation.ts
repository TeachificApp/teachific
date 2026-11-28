import { restoreCourse360LaunchRepairIntegrationSource } from "./course360LaunchRepairIntegrationPreservation";
import { createHash } from "node:crypto";
const hash = (source: string) => createHash("sha256").update(source).digest("hex");
export const course360LaunchReadinessPreservation = [
  {
    "path": "server/_core/index.ts",
    "beforeSha256": "d7b54f588405adebed6cf214f01ec2528fc1abe37fca7f821a0ce58eeaeee3bf",
    "repairedSha256": "7e1ecc268e5991983c3fc4cfdb85272dfe1ed17b3e77616d7bf6f065b219a16a",
    "edits": [
      {
        "start": 2086,
        "end": 2494,
        "before": "",
        "after": "import { course360LaunchLiveness } from \"../lib/course360LaunchReadiness\";\nimport { configuredCourse360LaunchReadinessHandler } from \"../lib/course360LaunchReadinessRuntime\";\nimport { course360LaunchReadinessRecoveryQueueHandler } from \"../lib/course360LaunchReadinessRecovery\";\nimport { course360LaunchReadinessScormExtract, course360LaunchReadinessScormHealth } from \"../lib/course360LaunchReadinessJobs\";\n"
      },
      {
        "start": 8837,
        "end": 9245,
        "before": "",
        "after": "  // Existing /api/health remains the legacy liveness contract, not paid-launch approval.\n  app.get(\"/api/live\", (_req, res) => {\n    res.setHeader(\"Cache-Control\", \"no-store\");\n    res.json(course360LaunchLiveness());\n  });\n  app.get(\"/api/ready/course360-release\", configuredCourse360LaunchReadinessHandler);\n  app.get(\"/api/ready/course360-reconciliation\", course360LaunchReadinessRecoveryQueueHandler);\n\n"
      },
      {
        "start": 11681,
        "end": 12025,
        "before": "",
        "after": "\n  // Existing handlers behind supported managed-job authentication and exact reviewed task binding.\n  // Mounting is not scheduling or proof of durable extraction completion.\n  app.post(\"/api/scheduled/scorm-extract\", course360LaunchReadinessScormExtract);\n  app.post(\"/api/scheduled/scorm-health-check\", course360LaunchReadinessScormHealth);\n"
      }
    ]
  },
  {
    "path": "server/lib/course360PaymentBootstrap.ts",
    "beforeSha256": "37f26ba2dc56053e3ba44bfef8face69c36bd7868bc819cbb2b82e0585fd0987",
    "repairedSha256": "8dac40e73b5dce9b66cdbd39ea14261a9c7059575cc0d9fb3cf8a037fbe09574",
    "edits": [
      {
        "start": 3693,
        "end": 4493,
        "before": "  status = { state: \"verifying\", verifiedAt: null, reason: null };\n  startup = (async () => {\n",
        "after": "  startup = refreshCourse360LaunchReadinessPaymentBootstrap();\n  return startup;\n}\nlet verification: Promise<void> | undefined;\n/** Explicit protected readiness operation only. Re-check current account/endpoint/schema;\n * never creates provider objects, changes keys, applies DDL or invalidates identities. */\nexport function refreshCourse360LaunchReadinessPaymentBootstrap(): Promise<void> {\n  if (verification) return verification;\n  // Do not transiently deny already verified customer traffic merely because an\n  // operator requests a probe. The probe still awaits current verification and\n  // replaces status with blocked if it fails; startup remains fail-closed.\n  if (status.state !== \"ready\") status = { state: \"verifying\", verifiedAt: null, reason: null };\n  verification = (async () => {\n"
      },
      {
        "start": 6800,
        "end": 6874,
        "before": "  });\n  return startup;\n",
        "after": "  }).finally(() => { verification = undefined; });\n  return verification;\n"
      }
    ]
  }
];
/** Reverse ONLY this operational wave; index then feeds the unchanged school-commerce strict inverse. */
export function restoreCourse360LaunchReadinessSource(path: string, source: string): string {
  const entry = course360LaunchReadinessPreservation.find(item => item.path === path);
  if (!entry) return source;
  source = restoreCourse360LaunchRepairIntegrationSource(path, source);
  if (hash(source) !== entry.repairedSha256) throw new Error("Course360 readiness source drift");
  let restored = source;
  for (const edit of [...entry.edits].reverse()) {
    if (restored.slice(edit.start, edit.end) !== edit.after) throw new Error("Course360 readiness inverse mismatch");
    restored = restored.slice(0, edit.start) + edit.before + restored.slice(edit.end);
  }
  if (hash(restored) !== entry.beforeSha256) throw new Error("Course360 readiness inverse hash mismatch");
  return restored;
}
