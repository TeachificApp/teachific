import { TRPCError } from "@trpc/server";
import { course360IsPublicAppPurchase } from "../../shared/course360PublicOffering";

/** Apply BEFORE provider, reservation, account creation or upgrade side effects. */
export function assertCourse360PublicAppPurchase(product: unknown): void {
  if (!course360IsPublicAppPurchase(product)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "This tool is not available for registration, purchase or upgrade. Access is managed by a platform administrator in your school profile." });
  }
}

/** Definitions and historical fulfillment remain retained, but no new package sales. */
export function assertCourse360PublicCrossToolPurchase(): void {
  throw new TRPCError({ code: "FORBIDDEN", message: "This package is not available for registration, purchase or upgrade. Choose an LMS plan or the separate Quiz Creator add-on." });
}
