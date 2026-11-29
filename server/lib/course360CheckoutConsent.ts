import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { publicProcedure } from "../_core/trpc";
import type { TrpcContext } from "../_core/context";
import { COURSE360_PRICES, course360StripeCents, type Course360PriceKey } from "../../shared/course360Pricing";
import { COURSE360_CROSS_TOOL_OFFERS } from "../../shared/course360CrossToolOffers";
import { course360CheckoutAcknowledgementSchema, course360CheckoutDisclosureRequestSchema, course360CheckoutDisclosureSchema, course360CheckoutRequestIdentity, type Course360CheckoutDisclosure, type Course360CheckoutDisclosureRequest } from "../../shared/course360CheckoutConsent";

/** Supplied only by the billing integrator after current origin, actor, school,
 * catalog/provider identity and unchanged trial-history rules are checked.
 * Must be reread inside reservation transaction before ANY write/provider call. */
export type Course360CheckoutConsentAuthority = {
  actorBinding: string; schoolBinding: string; accountId: string; livemode: boolean;
  priceId: string; recurringAmountCents: number; currency: "usd"; interval: "monthly" | "annual";
  trialEligible: boolean;
};
const sha = (text: string) => createHash("sha256").update(text).digest("hex");
function authorityIdentity(authority: Course360CheckoutConsentAuthority) {
  if (!authority.actorBinding || !authority.schoolBinding || !/^acct_[A-Za-z0-9_]+$/.test(authority.accountId) || !/^price_[A-Za-z0-9_]+$/.test(authority.priceId) || typeof authority.livemode !== "boolean" || typeof authority.trialEligible !== "boolean") throw new Error("Current checkout authority is required.");
  return JSON.stringify([authority.actorBinding, authority.schoolBinding, authority.accountId, authority.livemode, authority.priceId, authority.recurringAmountCents, authority.currency, authority.interval, authority.trialEligible]);
}
function terms(request: Course360CheckoutDisclosureRequest, authority: Course360CheckoutConsentAuthority) {
  const offer = request.product === "package" ? COURSE360_CROSS_TOOL_OFFERS[request.selection as keyof typeof COURSE360_CROSS_TOOL_OFFERS] : null;
  const key = (request.product === "platform" ? request.selection : `${request.product}_${request.selection}`) as Course360PriceKey;
  const entry = offer ?? COURSE360_PRICES[key];
  if (!entry || authority.interval !== request.interval || authority.currency !== "usd" || authority.recurringAmountCents !== course360StripeCents(entry[request.interval])) throw new Error("The current configured price no longer matches the approved catalog. Reload billing terms.");
  return { version: 1 as const, request, label: entry.name, recurringAmountCents: authority.recurringAmountCents,
    currency: "usd" as const, interval: request.interval, cardRequired: true as const,
    trialDays: authority.trialEligible ? 14 as const : 0 as const,
    firstChargeTiming: authority.trialEligible ? "after_trial" as const : "at_checkout" as const,
    firstChargeAt: null, amountDueNowCents: authority.trialEligible ? 0 : authority.recurringAmountCents,
    automaticRenewal: true as const, providerConfirmationRequired: true as const };
}
function hashes(request: Course360CheckoutDisclosureRequest, authority: Course360CheckoutConsentAuthority) {
  const authorityHash = sha(authorityIdentity(authority));
  const disclosure = terms(request, authority);
  return { requestHash: sha(course360CheckoutRequestIdentity(request)), authorityHash,
    disclosureHash: sha(JSON.stringify([disclosure, authorityHash])), disclosure };
}
/** No environment reads, persistence, provider calls or trial consumption. Raw signed
 * quote stays in browser memory only; it is NOT an auth or payment bearer token. */
export function createCourse360CheckoutConsentService(deps: { signingKey: Buffer; now?: () => number }) {
  if (deps.signingKey.length < 32) throw new Error("A stable server-only signing key of at least 32 bytes is required.");
  const key = Buffer.from(deps.signingKey), now = deps.now ?? Date.now;
  const sign = (value: string) => createHmac("sha256", key).update(value).digest("hex");
  return {
    issue(raw: Course360CheckoutDisclosureRequest, authority: Course360CheckoutConsentAuthority): Course360CheckoutDisclosure {
      const request = course360CheckoutDisclosureRequestSchema.parse(raw);
      const { disclosure, ...digest } = hashes(request, authority);
      const issuedAt = now(), expiresAt = issuedAt + 5 * 60 * 1000;
      // Token contains hashes/times/nonce, never customer identity or price credentials.
      const body = Buffer.from(JSON.stringify({ version: 1, ...digest, issuedAt, expiresAt, nonce: randomUUID() })).toString("base64url");
      return course360CheckoutDisclosureSchema.parse({ ...disclosure, issuedAt, expiresAt, disclosureHash: digest.disclosureHash, quoteToken: `${body}.${sign(body)}` });
    },
    verify(rawAcknowledgement: unknown, rawRequest: Course360CheckoutDisclosureRequest, currentAuthority: Course360CheckoutConsentAuthority): { disclosureHash: string; accepted: true } {
      const ack = course360CheckoutAcknowledgementSchema.parse(rawAcknowledgement);
      const [body, signature, extra] = ack.quoteToken.split(".");
      if (!body || extra || !/^[a-f0-9]{64}$/.test(signature ?? "") || !timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(sign(body), "hex"))) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Billing acknowledgement is invalid. Review current billing terms." });
      let token: { version?: number; issuedAt?: number; expiresAt?: number; disclosureHash?: string; requestHash?: string; authorityHash?: string };
      try { token = JSON.parse(Buffer.from(body, "base64url").toString("utf8")); } catch { throw new Error("Invalid billing quote."); }
      const time = now();
      if (token.version !== 1 || !Number.isSafeInteger(token.issuedAt) || !Number.isSafeInteger(token.expiresAt) || token.issuedAt! > time || token.expiresAt! <= time || token.expiresAt! - token.issuedAt! !== 300000) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Billing terms expired. Reload and explicitly accept fresh terms." });
      const request = course360CheckoutDisclosureRequestSchema.parse(rawRequest);
      const current = hashes(request, currentAuthority);
      if (token.requestHash !== current.requestHash || token.authorityHash !== current.authorityHash || token.disclosureHash !== current.disclosureHash || ack.disclosureHash !== current.disclosureHash) throw new TRPCError({ code: "CONFLICT", message: "Billing price, trial eligibility or checkout details changed. Reload and explicitly accept fresh terms." });
      return { disclosureHash: current.disclosureHash, accepted: true };
    },
  };
}
/** Add to billing/stripeRouter. Resolver must be read-only and authorize each target;
 * public name/email lookup is never login or paid authority. */
export function course360CheckoutConsentProcedures(deps: {
  service: ReturnType<typeof createCourse360CheckoutConsentService>;
  resolveAuthority: (ctx: TrpcContext, request: Course360CheckoutDisclosureRequest) => Promise<Course360CheckoutConsentAuthority>;
}) {
  return { getCheckoutDisclosure: publicProcedure.input(course360CheckoutDisclosureRequestSchema).mutation(async ({ ctx, input }) => deps.service.issue(input, await deps.resolveAuthority(ctx, input))) };
}
