import type { Request, Response } from "express";
import { sdk } from "../_core/sdk";
import { scormExtractHeartbeatHandler, scormHealthCheckHandler } from "../routes/scormExtractor";

type Job = "scorm-extract" | "scorm-health-check";
type JobIdentity = { isCron?: boolean; taskUid?: string };
/** Supported cryptographically verified managed job identity AND exact owner-reviewed task binding.
 * No secret bearer bypass, browser role, host, payload taskUid, sandbox cron or startup schedule creation. */
export function course360LaunchReadinessJobHandler(job: Job, deps: {
  authenticate: (req: Request) => Promise<JobIdentity>;
  taskUid: () => string | undefined;
  run: (req: Request, res: Response) => Promise<void>;
}) {
  return async (req: Request, res: Response): Promise<void> => {
    res.setHeader("Cache-Control", "no-store");
    let actor: JobIdentity;
    try { actor = await deps.authenticate(req); }
    catch { res.status(403).json({ error: "managed_job_required" }); return; }
    if (!actor.isCron || !actor.taskUid) { res.status(403).json({ error: "managed_job_required" }); return; }
    const expected = deps.taskUid();
    if (!expected) { res.status(503).json({ error: "reviewed_task_binding_required", job }); return; }
    if (expected !== actor.taskUid) { res.status(403).json({ error: "managed_job_binding_mismatch" }); return; }
    // Retain status semantics but suppress old raw stacks, storage URLs, slugs and provider/SQL errors.
    const safeResponse = Object.create(res) as Response;
    let code = 200;
    safeResponse.status = ((value: number) => { code = value; return safeResponse; }) as Response["status"];
    safeResponse.json = ((body: any) => {
      if (code >= 400 || body?.skipped === "no-db") return res.status(code >= 400 ? code : 503).json({ error: "managed_job_dependency_failed", job });
      return res.status(code).json({ ok: body?.ok === true, job, accepted: code === 202,
        completionVerified: false, checked: typeof body?.checked === "number" ? body.checked : undefined,
        healedCount: Array.isArray(body?.healed) ? body.healed.length : undefined,
        requeuedCount: Array.isArray(body?.requeued) ? body.requeued.length : undefined,
        skipped: typeof body?.skipped === "string" && ["no-pending", "no-url", "too-large"].includes(body.skipped) ? body.skipped : undefined });
    }) as Response["json"];
    try { await deps.run(req, safeResponse); }
    catch { if (!res.headersSent) res.status(500).json({ error: "managed_job_failed", job }); }
  };
}
export const course360LaunchReadinessScormExtract = course360LaunchReadinessJobHandler("scorm-extract", {
  authenticate: req => sdk.authenticateRequest(req), taskUid: () => process.env.COURSE360_SCORM_EXTRACT_TASK_UID,
  run: scormExtractHeartbeatHandler,
});
export const course360LaunchReadinessScormHealth = course360LaunchReadinessJobHandler("scorm-health-check", {
  authenticate: req => sdk.authenticateRequest(req), taskUid: () => process.env.COURSE360_SCORM_HEALTH_CHECK_TASK_UID,
  run: scormHealthCheckHandler,
});
