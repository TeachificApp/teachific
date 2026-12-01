import { TRPCError } from "@trpc/server";
import { course360IsPrivateTool } from "../../shared/course360PublicOffering";
import { assertCourse360PublicAppPurchase } from "./course360PublicOfferingGuard";

/** This is NOT a public offering. Only a persisted administrator payment request
 * for this exact selected school/profile can authorize a Web-only purchase.
 * No email, paid history, support role or client success hint is approval. */
export async function assertCourse360PrivateToolPurchase(input: {
  orgId?: number | null;
  userId?: number | null;
  product: unknown;
  selection: string;
}): Promise<void> {
  if (!course360IsPrivateTool(input.product)) {
    assertCourse360PublicAppPurchase(input.product);
    return;
  }
  if (input.selection !== "web" || !Number.isSafeInteger(input.orgId) || !input.orgId || input.orgId < 1 || !Number.isSafeInteger(input.userId) || !input.userId || input.userId < 1) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This is not a public purchase or upgrade. A platform administrator must request Web payment for your exact school profile; select that school and reload the approved payment request." });
  }
  // Dynamic imports avoid a bootstrap cycle: capabilities use the payment ledger,
  // whose reservation boundary independently invokes this same guard.
  const { requireCourse360AppOrganization } = await import("./course360AppCapabilities");
  const scope = await requireCourse360AppOrganization(input.userId, input.orgId);
  const author = scope.member && (["org_super_admin", "org_admin", "sub_admin"].includes(scope.member.role) || scope.member.memberSubRole === "instructor");
  if (scope.orgId !== input.orgId || !author) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Current author membership in the selected approved school is required before paying for this private Web tool." });
  }
  const { getCourse360PrivateToolProfilePolicy } = await import("./course360PrivateToolProfiles");
  if (await getCourse360PrivateToolProfilePolicy(input.orgId, input.userId, input.product) !== "payment_required") {
    throw new TRPCError({ code: "FORBIDDEN", message: "No current administrator payment request exists for this tool in your selected school profile. Complimentary or historical access is not a purchase or upgrade approval." });
  }
}
