import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { course360SchoolStripeEndpoints } from "./course360HostedCheckoutTables";
import { and, eq } from "drizzle-orm";
import { resolveProtectedCourse360CheckoutGateway } from "./course360SchoolStripeGateway";

function key() {
  const value = process.env.COURSE360_SCHOOL_GATEWAY_ENCRYPTION_KEY;
  if (!value || !/^[A-Za-z0-9+/]{43}=$/.test(value)) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Protected school payment configuration is unavailable. Ask the platform owner to configure the existing encryption key; do not replace it." });
  const result = Buffer.from(value, "base64");
  if (result.length !== 32 || result.toString("base64") !== value) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Protected school payment configuration is unavailable." });
  return result;
}
export function protectCourse360LaunchSchoolCommerceSetting(orgId: number, secret: string, publishable?: string) {
  if (!Number.isSafeInteger(orgId) || orgId <= 0 || !/^(sk|rk)_(test|live)_[A-Za-z0-9]+$/.test(secret)) throw new TRPCError({ code: "BAD_REQUEST", message: "Enter a valid school Stripe secret key." });
  const mode = secret.split("_")[1];
  if (publishable && !new RegExp(`^pk_${mode}_[A-Za-z0-9]+$`).test(publishable)) throw new TRPCError({ code: "BAD_REQUEST", message: "Publishable and secret keys must use the same Stripe mode." });
  const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(`course360-school-settings-v1:${orgId}`));
  const data = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return ["c360school1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(".");
}
/** Server-only compatibility reader. Legacy raw values remain readable without backfill; never expose either form in RPCs. */
export function openCourse360LaunchSchoolCommerceSetting(orgId: number, value: string): string {
  if (/^(sk|rk)_(test|live)_[A-Za-z0-9]+$/.test(value ?? "")) return value;
  const [version, iv, tag, data, extra] = (value ?? "").split(".");
  if (version !== "c360school1" || !iv || !tag || !data || extra) throw new Error("Protected school key unavailable");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  decipher.setAAD(Buffer.from(`course360-school-settings-v1:${orgId}`)); decipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
}
/** Secret-free status only; no provider reads or writes during settings rendering. */
export async function course360LaunchSchoolCommerceGatewayStatus(db: any, org: any) {
  try {
    const resolved = await resolveProtectedCourse360CheckoutGateway(db, org);
    if (!resolved) return { ready: false, recovery: "Ask the school owner to register its verified merchant and signed endpoint." };
    return { ready: true, recovery: null };
  } catch { return { ready: false, recovery: "Ask the school owner to review the protected merchant, mode, endpoint and encryption-key continuity." }; }
}
export async function assertCourse360LaunchSchoolCommerceEndpointReady(db: any, orgId: number) {
  await db.select({ id: course360SchoolStripeEndpoints.id }).from(course360SchoolStripeEndpoints).where(and(eq(course360SchoolStripeEndpoints.orgId, orgId), eq(course360SchoolStripeEndpoints.active, 1))).limit(1);
}
