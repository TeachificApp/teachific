/**
 * Scheduled-job handles.
 *
 * This used to register cron callbacks with the Manus heartbeat service. Scheduled
 * work now runs in-process (see ./scheduler.ts), which reads due rows straight
 * from the database: scheduled email campaigns (status "scheduled", scheduledAt
 * in the past) and email workflow steps (status "scheduled", dueAt in the past).
 *
 * The functions below keep their old signatures so callers can still store a
 * task id on their row, but they no longer call any external service.
 */
import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";

export type HeartbeatJob = {
  name: string;
  /** Kept for compatibility; the in-process scheduler uses the row's due time. */
  cron: string;
  /** Callback path. MUST start with `/api/scheduled/`. */
  path: string;
  method?: "POST" | "PUT";
  payload?: unknown;
  description?: string;
};

export type HeartbeatJobUpdate = Partial<Omit<HeartbeatJob, "name">> & {
  enable?: boolean;
};

const validateCallbackPath = (path: string): void => {
  if (!path || !path.startsWith("/api/scheduled/")) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "callback path must start with /api/scheduled/",
    });
  }
};

/** Returns a local task id to persist on the business row. */
export async function createHeartbeatJob(
  job: HeartbeatJob,
  _userSession: string
): Promise<{ taskUid: string; nextExecutionAt?: string | null }> {
  validateCallbackPath(job.path);
  return { taskUid: `local-${job.name}-${randomUUID()}`, nextExecutionAt: null };
}

export async function updateHeartbeatJob(
  _taskUid: string,
  patch: HeartbeatJobUpdate,
  _userSession: string
): Promise<{ nextExecutionAt?: string | null }> {
  if (patch.path !== undefined) validateCallbackPath(patch.path);
  return { nextExecutionAt: null };
}

/** No-op: the scheduler skips rows whose status is no longer "scheduled". */
export async function deleteHeartbeatJob(
  _taskUid: string,
  _userSession: string
): Promise<void> {}
