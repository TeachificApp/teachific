import { z } from "zod";

const common = { interval: z.enum(["monthly", "annual"]), origin: z.string().url() };
const identity = { name: z.string().trim().min(1).max(100), email: z.string().trim().email().max(320) };
/** Platform purchases only. School student commerce is intentionally a separate contract. */
export const course360CheckoutDisclosureRequestSchema = z.discriminatedUnion("target", [
  z.object({ ...common, ...identity, target: z.literal("new_school"), product: z.literal("platform"), selection: z.enum(["starter", "builder", "pro"]), blueprintInstallToken: z.string().min(32).max(255).optional() }).strict(),
  z.object({ ...common, target: z.literal("school"), product: z.literal("platform"), selection: z.enum(["starter", "builder", "pro"]) }).strict(),
  z.object({ ...common, target: z.literal("standalone"), product: z.enum(["studio", "creator", "quiz_creator"]), selection: z.enum(["web", "desktop", "bundle"]), orgId: z.number().int().positive().optional() }).strict(),
  z.object({ ...common, ...identity, target: z.literal("package_new_school"), product: z.literal("package"), selection: z.enum(["builder_creator_web", "pro_creator_web"]) }).strict(),
  z.object({ ...common, target: z.literal("package_existing_school"), product: z.literal("package"), selection: z.enum(["builder_creator_web", "pro_creator_web"]) }).strict(),
]);
export type Course360CheckoutDisclosureRequest = z.infer<typeof course360CheckoutDisclosureRequestSchema>;
export const course360CheckoutAcknowledgementSchema = z.object({
  version: z.literal(1), accepted: z.literal(true), quoteToken: z.string().min(32).max(2048),
  disclosureHash: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();
export type Course360CheckoutAcknowledgement = z.infer<typeof course360CheckoutAcknowledgementSchema>;
export const course360CheckoutDisclosureSchema = z.object({
  version: z.literal(1), request: course360CheckoutDisclosureRequestSchema,
  label: z.string(), recurringAmountCents: z.number().int().nonnegative(), currency: z.literal("usd"),
  interval: z.enum(["monthly", "annual"]), cardRequired: z.literal(true), trialDays: z.union([z.literal(0), z.literal(14)]),
  firstChargeTiming: z.enum(["after_trial", "at_checkout"]), firstChargeAt: z.null(),
  amountDueNowCents: z.number().int().nonnegative(), automaticRenewal: z.literal(true),
  providerConfirmationRequired: z.literal(true), issuedAt: z.number().int(), expiresAt: z.number().int(),
  disclosureHash: z.string().regex(/^[a-f0-9]{64}$/), quoteToken: z.string().min(32).max(2048),
}).strict();
export type Course360CheckoutDisclosure = z.infer<typeof course360CheckoutDisclosureSchema>;
/** Deterministic request identity, not source normalization or payment/authentication proof. */
export function course360CheckoutRequestIdentity(request: Course360CheckoutDisclosureRequest): string {
  const parsed = course360CheckoutDisclosureRequestSchema.parse(request);
  return JSON.stringify(Object.fromEntries(Object.entries(parsed).sort(([a], [b]) => a.localeCompare(b))));
}
