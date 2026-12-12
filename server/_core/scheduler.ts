/**
 * In-process scheduler (replaces the Manus heartbeat cron service).
 *
 * Every minute it looks for:
 *  - email campaigns with status "scheduled" whose scheduledAt has passed
 *  - email workflow steps with status "scheduled" whose dueAt has passed
 * and runs the existing send functions. Both send functions re-check status and
 * claim the row before sending, so a duplicate tick (or a second replica) does
 * not send twice.
 *
 * Disable with COURSE360_SCHEDULER_DISABLED=true (e.g. on a worker-less replica).
 */
import { and, asc, eq, lte } from "drizzle-orm";
import { emailCampaigns, emailWorkflowExecutions } from "../../drizzle/schema";
import { getDb } from "../db";

const TICK_MS = 60_000;
const BATCH = 25;
let running = false;
const GROUP_SEAT_SYNC_MS = 15 * 60_000;
let lastGroupSeatSync = 0;
let timer: NodeJS.Timeout | undefined;

export async function runSchedulerTick(now = new Date()) {
  if (running) return { skipped: true as const };
  running = true;
  const result = { campaigns: 0, workflowSteps: 0, errors: 0 };
  try {
    const db = await getDb();
    if (!db) return result;
    // New members (signups, invites) get a saved school selection within a minute.
    try {
      const { backfillActiveOrganizations } = await import("../lib/activeOrgBackfill");
      await backfillActiveOrganizations();
    } catch (error) {
      console.error("[ActiveOrg] Backfill failed:", error instanceof Error ? error.message : error);
    }

    // Team-purchase groups follow the buyer's purchase (refunds, renewals).
    if (now.getTime() - lastGroupSeatSync >= GROUP_SEAT_SYNC_MS) {
      lastGroupSeatSync = now.getTime();
      try {
        const { syncTeamPurchaseGroups } = await import("../lib/groupSeats/service");
        await syncTeamPurchaseGroups(db);
      } catch (error) {
        console.error("[GroupSeats] Sync failed:", error instanceof Error ? error.message : error);
      }
    }

    const dueCampaigns = await db
      .select({ id: emailCampaigns.id })
      .from(emailCampaigns)
      .where(and(eq(emailCampaigns.status, "scheduled"), lte(emailCampaigns.scheduledAt, now)))
      .orderBy(asc(emailCampaigns.scheduledAt))
      .limit(BATCH);
    if (dueCampaigns.length) {
      const { executeCampaignSend } = await import("../routers/emailCampaignRouter");
      for (const { id } of dueCampaigns) {
        try { await executeCampaignSend(id); result.campaigns++; }
        catch (error) { result.errors++; console.error(`[Scheduler] Campaign ${id} failed:`, error instanceof Error ? error.message : error); }
      }
    }

    const dueSteps = await db
      .select({ id: emailWorkflowExecutions.id })
      .from(emailWorkflowExecutions)
      .where(and(eq(emailWorkflowExecutions.status, "scheduled"), lte(emailWorkflowExecutions.dueAt, now)))
      .orderBy(asc(emailWorkflowExecutions.dueAt))
      .limit(BATCH * 4);
    if (dueSteps.length) {
      const { executeEmailWorkflowExecution } = await import("../lib/emailWorkflowEngine");
      for (const { id } of dueSteps) {
        try { await executeEmailWorkflowExecution(id); result.workflowSteps++; }
        catch (error) { result.errors++; console.error(`[Scheduler] Workflow step ${id} failed:`, error instanceof Error ? error.message : error); }
      }
    }
  } catch (error) {
    result.errors++;
    console.error("[Scheduler] Tick failed:", error instanceof Error ? error.message : error);
  } finally {
    running = false;
  }
  return result;
}

export function startScheduler() {
  if (timer || process.env.COURSE360_SCHEDULER_DISABLED === "true" || process.env.NODE_ENV === "test") return;
  timer = setInterval(() => { void runSchedulerTick(); }, TICK_MS);
  timer.unref?.();
  console.log("[Scheduler] Started (email campaigns and workflow steps, every 60s).");
}

export function stopScheduler() {
  if (timer) clearInterval(timer);
  timer = undefined;
}
