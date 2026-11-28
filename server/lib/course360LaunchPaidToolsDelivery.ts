import { and, eq } from "drizzle-orm";
import { int, mysqlEnum, mysqlTable, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";
import type { getDb } from "../db";

import { course360LaunchPaidToolsDeliveries } from "./course360LaunchRepairTables";
export { course360LaunchPaidToolsDeliveries } from "./course360LaunchRepairTables";
/** A claimed/accepted/uncertain delivery is never blindly replayed after restart. */
export async function claimCourse360LaunchPaidToolsRecipient(db: NonNullable<Awaited<ReturnType<typeof getDb>>>, orgId: number, campaignId: number, email: string): Promise<boolean> {
  try {
    await db.insert(course360LaunchPaidToolsDeliveries).values({ orgId, campaignId, email: email.trim().toLowerCase() });
    return true;
  } catch (error) {
    const code = (error as { code?: string; cause?: { code?: string } })?.code ?? (error as { cause?: { code?: string } })?.cause?.code;
    if (code === "ER_DUP_ENTRY") return false;
    throw new Error("Campaign delivery claim storage is unavailable. No provider send was attempted.");
  }
}
export async function completeCourse360LaunchPaidToolsRecipient(db: NonNullable<Awaited<ReturnType<typeof getDb>>>, orgId: number, campaignId: number, email: string, status: "accepted" | "failed" | "uncertain") {
  await db.update(course360LaunchPaidToolsDeliveries).set({ status, completedAt: new Date() }).where(and(eq(course360LaunchPaidToolsDeliveries.orgId, orgId), eq(course360LaunchPaidToolsDeliveries.campaignId, campaignId), eq(course360LaunchPaidToolsDeliveries.email, email.trim().toLowerCase()), eq(course360LaunchPaidToolsDeliveries.status, "claimed")));
}
