import { TRPCError } from "@trpc/server";
import type Stripe from "stripe";

// This boundary can only read provider configuration; it cannot create/update it.
type PortalConfigurationReader = {
  billingPortal: {
    configurations: Pick<Stripe["billingPortal"]["configurations"], "list">;
  };
};

const PORTAL_CONFIGURATION_UNAVAILABLE =
  "Self-service billing portal is temporarily unavailable: a platform administrator must verify an existing active default management-only Stripe portal configuration with subscription updates disabled (features.subscription_update.enabled=false) before it can reopen. Contact support for payment-method updates or billing recovery. Existing billing records, payment history and direct school cancellation remain available.";

/** Verify afresh for each portal request; never silently use Stripe's default.
 * Subscription-update deep links are not a substitute: the portal homepage can
 * otherwise expose product switching across the customer's subscriptions.
 */
export async function course360RequireManagementOnlyPortalConfiguration(
  stripe: PortalConfigurationReader
): Promise<string> {
  try {
    const configurations = await stripe.billingPortal.configurations.list({
      active: true,
      is_default: true,
      limit: 2,
    });
    const configuration = configurations?.data?.[0];
    if (
      configurations?.object === "list" &&
      configurations.has_more === false &&
      Array.isArray(configurations.data) &&
      configurations.data.length === 1 &&
      configuration?.object === "billing_portal.configuration" &&
      typeof configuration.id === "string" &&
      /^bpc_[A-Za-z0-9]+$/.test(configuration.id) &&
      configuration.active === true &&
      configuration.is_default === true &&
      configuration.features?.subscription_update?.enabled === false
    ) {
      return configuration.id;
    }
  } catch {
    // Missing SDK support, malformed responses and provider read failures all
    // fail closed. Never leak provider diagnostics or attempt a provider repair.
  }
  throw new TRPCError({
    code: "PRECONDITION_FAILED",
    message: PORTAL_CONFIGURATION_UNAVAILABLE,
  });
}
