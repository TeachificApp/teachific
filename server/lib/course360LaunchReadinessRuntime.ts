import { eq, sql } from "drizzle-orm";
import type { Request } from "express";
import { users, platformTrialSignupFulfillments, userActivityLogs, orgSubscriptions } from "../../drizzle/schema";
import { getDb } from "../db";
import { createContext } from "../_core/context";
import { course360LaunchReadinessHandler, inspectCourse360LaunchReadiness } from "./course360LaunchReadiness";
import { probeCourse360LaunchSchema } from "./course360LaunchReadinessSchema";
import { refreshCourse360LaunchReadinessPaymentBootstrap, getCourse360PaymentBootstrapStatus } from "./course360PaymentBootstrap";
import * as paymentTables from "./course360PaymentTables";
import * as authTables from "./course360LaunchAuthTables";
import { course360LaunchPaidToolsQuizKeys } from "./course360LaunchPaidToolsLicense";
import { course360LaunchPaidToolsDeliveries } from "./course360LaunchPaidToolsDelivery";
import * as schoolTables from "./course360HostedCheckoutTables";
import { course360HostedCheckoutPurchases } from "./course360HostedCheckout";
import { getCourse360LaunchOnboardingSchoolReadiness } from "./course360LaunchOnboardingCatalog";
import { getCourse360CrossToolCatalog } from "./course360CrossToolCatalog";
import { isCourse360LaunchOnboardingConfigured } from "./course360CrossToolOnboardingReadiness";
import { getCourse360LaunchSchoolCommerceReadiness } from "./course360LaunchSchoolCommerce";

/** Uses normal custom/compatible session resolution; a cron, impersonation, email or school admin cannot become a release operator. */
export async function resolveCourse360LaunchReadinessOperator(req: Request): Promise<number | null> {
  const context = await createContext({ req, res: {} as any, info: {} as any });
  const user = context.user as (typeof context.user & { isCron?: boolean });
  if (!user || user.isCron || user.impersonatedBy || !Number.isSafeInteger(user.id) || user.id <= 0 || !["site_owner", "site_admin"].includes(user.role)) return null;
  const db = await getDb();
  if (!db) return null;
  const [actor] = await db.select({ id: users.id, role: users.role }).from(users).where(eq(users.id, user.id)).limit(1);
  return actor && ["site_owner", "site_admin"].includes(actor.role) ? actor.id : null;
}
export async function inspectConfiguredCourse360LaunchReadiness() {
  // All provider calls use retained read-only verification paths. No catalog reconciliation/creation.
  const payment = refreshCourse360LaunchReadinessPaymentBootstrap();
  return inspectCourse360LaunchReadiness({ probes: {
    database: async () => { const db = await getDb(); if (!db) return false; await db.execute(sql`SELECT 1`); return true; },
    paymentSchema: async () => probeCourse360LaunchSchema(await getDb(), { tables: Object.values(paymentTables), binaryIdentity: true,
      indexes: { course360_payment_inbox: ["PRIMARY", "c360_inbox_event_uq"], course360_payment_checkouts: ["PRIMARY", "c360_checkout_session_uq"], course360_payment_app_subscriptions: ["c360_app_subscription_uq"] },
      indexColumns: { course360_payment_inbox: { c360_inbox_event_uq: ["endpoint", "account_id", "livemode", "event_id"] }, course360_payment_checkouts: { c360_checkout_session_uq: ["account_id", "livemode", "session_id"] }, course360_payment_app_subscriptions: { c360_app_subscription_uq: ["account_id", "livemode", "subscription_id"] } } }),
    quizSchema: async () => probeCourse360LaunchSchema(await getDb(), { tables: [course360LaunchPaidToolsQuizKeys], indexes: { course360_launch_quiz_file_keys: ["course360_launch_quiz_key_identity"] }, indexColumns: { course360_launch_quiz_file_keys: { course360_launch_quiz_key_identity: ["org_id", "user_id"] } } }),
    campaignSchema: async () => probeCourse360LaunchSchema(await getDb(), { tables: [course360LaunchPaidToolsDeliveries], indexes: { course360_launch_campaign_deliveries: ["course360_launch_campaign_delivery_recipient"] }, indexColumns: { course360_launch_campaign_deliveries: { course360_launch_campaign_delivery_recipient: ["campaign_id", "email"] } } }),
    authSchema: async () => probeCourse360LaunchSchema(await getDb(), { tables: Object.values(authTables),
      indexes: { course360_auth_state: ["PRIMARY"], course360_auth_sessions: ["PRIMARY"], course360_auth_tokens: ["PRIMARY"], course360_auth_limits: ["PRIMARY"], course360_auth_events: ["PRIMARY"] },
      indexColumns: { course360_auth_state: { PRIMARY: ["user_id"] }, course360_auth_sessions: { PRIMARY: ["token_hash"] }, course360_auth_tokens: { PRIMARY: ["token_hash"] }, course360_auth_limits: { PRIMARY: ["bucket"] }, course360_auth_events: { PRIMARY: ["id"] } } }),
    schoolSchema: async () => probeCourse360LaunchSchema(await getDb(), { tables: [...Object.values(schoolTables), course360HostedCheckoutPurchases],
      indexes: { course360_hosted_checkout_purchases: ["course360_hosted_account_session_uq"], course360_entitlement_targets: ["course360_target_identity_uq"], course360_recurring_bindings: ["course360_recurring_account_sub_uq", "course360_recurring_purchase_uq"] },
      indexColumns: { course360_hosted_checkout_purchases: { course360_hosted_account_session_uq: ["gateway", "account_id", "stripe_session_id"] }, course360_entitlement_targets: { course360_target_identity_uq: ["org_id", "user_id", "family", "resource_id"] }, course360_recurring_bindings: { course360_recurring_account_sub_uq: ["account_id", "subscription_id", "livemode"], course360_recurring_purchase_uq: ["purchase_id"] } } }),
    onboardingSchema: async () => probeCourse360LaunchSchema(await getDb(), { tables: [platformTrialSignupFulfillments, userActivityLogs, orgSubscriptions] }),
    platformPayment: async () => { await payment; return getCourse360PaymentBootstrapStatus().state === "ready"; },
    schoolCatalog: async () => { await payment; return (await getCourse360LaunchOnboardingSchoolReadiness()).ready; },
    packageCatalog: async () => { await payment; return (await getCourse360CrossToolCatalog()).ready; },
    emailConfiguration: async () => isCourse360LaunchOnboardingConfigured(),
    schoolGateway: async () => getCourse360LaunchSchoolCommerceReadiness().ready,
  } });
}
export const configuredCourse360LaunchReadinessHandler = course360LaunchReadinessHandler({
  authorize: async req => (await resolveCourse360LaunchReadinessOperator(req)) !== null,
  inspect: inspectConfiguredCourse360LaunchReadiness,
});
