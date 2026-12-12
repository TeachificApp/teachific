import { TRPCError } from "@trpc/server";
import { eq } from "drizzle-orm";
import { orgSubscriptions } from "../../drizzle/schema";
import { getEffectiveSubscriptionPlan } from "../../shared/subscriptionEntitlement";
import { getLimits, PLAN_LABELS } from "../../shared/tierLimits";
import {
  COURSE_SETTING_PLAN_FEATURES,
  courseSettingRequiredPlan,
  type CourseSettingPlanGate,
} from "../../shared/courseSettingsPlanGates";

function isPlatformAdministrator(role: string | null | undefined) {
  return role === "site_owner" || role === "site_admin";
}

/** True when the school's current (paid-up) plan includes this course setting. */
export async function schoolCanUseCourseSetting(
  db: any,
  orgId: number,
  role: string | null | undefined,
  gate: CourseSettingPlanGate,
): Promise<boolean> {
  if (isPlatformAdministrator(role)) return true;
  const [subscription] = await db.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, orgId)).limit(1);
  const plan = getEffectiveSubscriptionPlan(subscription?.plan, subscription?.status, subscription ?? null);
  return Boolean(getLimits(plan)[COURSE_SETTING_PLAN_FEATURES[gate].feature]);
}

export function courseSettingPlanError(gate: CourseSettingPlanGate) {
  const { label } = COURSE_SETTING_PLAN_FEATURES[gate];
  return new TRPCError({
    code: "FORBIDDEN",
    message: `${label} needs the ${PLAN_LABELS[courseSettingRequiredPlan(gate)]} plan or higher. Upgrade your school's plan to turn it on.`,
  });
}

export async function assertSchoolCanUseCourseSetting(
  db: any,
  orgId: number,
  role: string | null | undefined,
  gate: CourseSettingPlanGate,
) {
  if (!(await schoolCanUseCourseSetting(db, orgId, role, gate))) throw courseSettingPlanError(gate);
}
