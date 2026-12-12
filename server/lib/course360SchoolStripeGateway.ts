import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import Stripe from "stripe";
import { and, eq } from "drizzle-orm";
import { course360SchoolStripeEndpoints as endpoints } from "./course360HostedCheckoutTables";
import type { HostedGateway } from "./course360HostedCheckout";
import { openCourse360LaunchSchoolCommerceSetting } from "./course360LaunchSchoolCommerceGateway";

type Bootstrap = { encryptionKey: Buffer; connectApiKey?: string };
let bootstrap: Bootstrap | undefined;
/** Server bootstrap only. Key must be supplied by protected deployment secret storage; never persisted beside ciphertext. */
export function configureCourse360SchoolStripeGateway(config: Bootstrap): void {
  if (!Buffer.isBuffer(config.encryptionKey) || config.encryptionKey.length !== 32) throw new Error("School gateway encryption requires a 32-byte protected key");
  bootstrap = { encryptionKey: Buffer.from(config.encryptionKey), connectApiKey: config.connectApiKey };
}
function configured() { if (!bootstrap) throw new Error("School gateway encryption bootstrap unavailable"); return bootstrap; }
function aad(row: any, purpose: string) { return Buffer.from(JSON.stringify(["course360-school-v1", row.id, row.orgId, row.gateway, row.accountId, row.livemode, purpose])); }
function seal(value: string, row: any, purpose: string): string {
  const iv = randomBytes(12); const cipher = createCipheriv("aes-256-gcm", configured().encryptionKey, iv); cipher.setAAD(aad(row, purpose));
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(".");
}
function open(value: string, row: any, purpose: string): string {
  const [version, iv, tag, data, excess] = (value ?? "").split(".");
  if (version !== "v1" || !iv || !tag || !data || excess) throw new Error("Invalid protected school gateway ciphertext");
  const cipher = createDecipheriv("aes-256-gcm", configured().encryptionKey, Buffer.from(iv, "base64")); cipher.setAAD(aad(row, purpose)); cipher.setAuthTag(Buffer.from(tag, "base64"));
  return Buffer.concat([cipher.update(Buffer.from(data, "base64")), cipher.final()]).toString("utf8");
}
function assertKeyMode(key: string, live: boolean) { if (!new RegExp(`^(sk|rk)_${live ? "live" : "test"}_`).test(key)) throw new Error("School gateway API key mode mismatch"); }
/** Administrative provisioning helper, intentionally NOT exposed as an RPC or HTTP route.
 * Parent must authenticate school admin and verify merchant account before supplying trusted identities.
 */
export async function provisionCourse360SchoolStripeEndpoint(db: any, input: { orgId: number; gateway: "own_gateway" | "connect"; accountId: string; livemode: boolean; signingSecret: string; merchantApiKey?: string; endpointId?: string }): Promise<{ endpointId: string }> {
  if (!Number.isSafeInteger(input.orgId) || input.orgId <= 0 || !/^acct_[A-Za-z0-9]+$/.test(input.accountId) || !/^whsec_[A-Za-z0-9]+$/.test(input.signingSecret)) throw new Error("Invalid school endpoint provisioning contract");
  if (input.gateway !== "own_gateway" && input.gateway !== "connect") throw new Error("Unsupported school gateway");
  const key = input.gateway === "own_gateway" ? input.merchantApiKey : configured().connectApiKey;
  if (!key) throw new Error("School endpoint API key unavailable"); assertKeyMode(key, input.livemode);
  const prior = await db.select().from(endpoints).where(and(eq(endpoints.orgId, input.orgId), eq(endpoints.gateway, input.gateway), eq(endpoints.accountId, input.accountId), eq(endpoints.livemode, Number(input.livemode)), eq(endpoints.active, 1)));
  if (prior.length > 1) throw new Error("Ambiguous school endpoint requires owner-mediated recovery");
  if (prior.length === 1) {
    if (open(prior[0].signingSecretCiphertext, prior[0], "webhook") !== input.signingSecret || input.gateway === "own_gateway" && open(prior[0].merchantKeyCiphertext, prior[0], "merchant") !== key) throw new Error("Endpoint or merchant rotation requires reviewed continuity; existing bindings were preserved");
    return { endpointId: prior[0].id };
  }
  if (input.endpointId !== undefined && !/^[A-Za-z0-9-]{1,64}$/.test(input.endpointId)) throw new Error("Invalid school endpoint identifier");
  const row = { id: input.endpointId ?? randomUUID(), orgId: input.orgId, gateway: input.gateway, accountId: input.accountId, livemode: Number(input.livemode), active: 1 };
  await db.insert(endpoints).values({ ...row, signingSecretCiphertext: seal(input.signingSecret, row, "webhook"), merchantKeyCiphertext: input.gateway === "own_gateway" ? seal(key, row, "merchant") : null });
  return { endpointId: row.id };
}
export async function resolveCourse360SchoolStripeEndpoint(db: any, endpointId: string) {
  if (!/^[A-Za-z0-9-]{1,64}$/.test(endpointId ?? "")) throw new Error("Invalid school endpoint identifier");
  const [row] = await db.select().from(endpoints).where(and(eq(endpoints.id, endpointId), eq(endpoints.active, 1))).limit(1);
  if (!row) throw new Error("School endpoint unavailable");
  if (!["connect", "own_gateway"].includes(row.gateway) || !/^acct_[A-Za-z0-9]+$/.test(row.accountId) || ![0, 1].includes(row.livemode)) throw new Error("Invalid protected endpoint account binding");
  const signingSecret = open(row.signingSecretCiphertext, row, "webhook");
  const key = row.gateway === "own_gateway" ? open(row.merchantKeyCiphertext, row, "merchant") : configured().connectApiKey;
  if (!key || !/^whsec_[A-Za-z0-9]+$/.test(signingSecret)) throw new Error("School endpoint secrets unavailable"); assertKeyMode(key, row.livemode === 1);
  const gateway: HostedGateway = { gateway: row.gateway, accountId: row.accountId, stripe: new Stripe(key, { apiVersion: "2024-06-20" as any }), requestOptions: row.gateway === "connect" ? { stripeAccount: row.accountId } : {} };
  return { orgId: row.orgId, livemode: row.livemode === 1, signingSecret, gateway };
}
/** Retained encrypted rows permit historical reconciliation; ambiguous rotations must be resolved administratively. */
export async function resolveRegisteredCourse360HostedGateway(db: any, orgId: number, accountId: string, gateway: string, livemode: boolean): Promise<HostedGateway | null> {
  const rows = await db.select().from(endpoints).where(and(eq(endpoints.orgId, orgId), eq(endpoints.accountId, accountId), eq(endpoints.gateway, gateway), eq(endpoints.livemode, Number(livemode)), eq(endpoints.active, 1)));
  if (!rows.length) return null;
  if (rows.length !== 1) throw new Error("Ambiguous school gateway registry binding");
  return (await resolveCourse360SchoolStripeEndpoint(db, rows[0].id)).gateway;
}

/** Prefer protected merchant keys for new checkout; select only the owning school's saved gateway.
 * Missing registry fails new charges closed in the hosted caller; ambiguous configuration never falls back.
 */
export async function resolveProtectedCourse360CheckoutGateway(db: any, org: any): Promise<HostedGateway | null> {
  const gateway = org.paymentGateway === "own_gateway" ? "own_gateway" : org.paymentGateway === "teachific_pay" && org.stripeConnectStatus === "active" ? "connect" : null;
  if (!gateway) return null;
  const clauses = [eq(endpoints.orgId, org.id), eq(endpoints.gateway, gateway), eq(endpoints.active, 1)];
  if (gateway === "connect") clauses.push(eq(endpoints.accountId, org.stripeConnectAccountId ?? ""));
  let rows = await db.select().from(endpoints).where(and(...clauses));
  if (!rows.length && gateway === "connect") {
    // Stripe Connect schools share the platform's single Connect webhook, so the
    // school's registry row can be created automatically once the account is live.
    const made = await ensureCourse360ConnectSchoolEndpoint(db, org).catch((error: any) => {
      console.warn("[SchoolPayments] Could not register Connect school endpoint", org.id, error?.message ?? error);
      return null;
    });
    if (made) rows = await db.select().from(endpoints).where(and(...clauses));
  }
  if (!rows.length) return null;
  if (rows.length !== 1) throw new Error("School checkout requires one explicit protected account/mode endpoint");
  if (gateway === "own_gateway" && org.ownStripeSecretKeyEncrypted) {
    const saved = openCourse360LaunchSchoolCommerceSetting(org.id, org.ownStripeSecretKeyEncrypted);
    if (saved !== open(rows[0].merchantKeyCiphertext, rows[0], "merchant")) throw new Error("Selected own gateway changed; verify and register the selected merchant before new checkout");
  }
  return (await resolveCourse360SchoolStripeEndpoint(db, rows[0].id)).gateway;
}
/** Historical account resolution deliberately does not follow a school's newly selected gateway. */
export async function resolveProtectedCourse360PurchaseGateway(db: any, purchase: { orgId: number; accountId: string; gateway: string }): Promise<HostedGateway | null> {
  const rows = await db.select().from(endpoints).where(and(eq(endpoints.orgId, purchase.orgId), eq(endpoints.accountId, purchase.accountId), eq(endpoints.gateway, purchase.gateway), eq(endpoints.active, 1)));
  if (!rows.length) return null;
  if (rows.length !== 1) throw new Error("Historical purchase requires an explicit protected account/mode binding");
  return (await resolveCourse360SchoolStripeEndpoint(db, rows[0].id)).gateway;
}

/** Platform-level Stripe Connect webhook secret ("Events on connected accounts"), shared by every Connect school. */
export function course360ConnectWebhookSecret(env: Record<string, string | undefined> = process.env): string | null {
  const value = env.COURSE360_CONNECT_WEBHOOK_SECRET?.trim();
  return value && /^whsec_[A-Za-z0-9]+$/.test(value) ? value : null;
}
/** Mode of the platform key used for Connect charges; null when the gateway bootstrap is not ready. */
export function course360ConnectLivemode(): boolean | null {
  const key = bootstrap?.connectApiKey;
  if (!key) return null;
  if (/^(sk|rk)_live_/.test(key)) return true;
  if (/^(sk|rk)_test_/.test(key)) return false;
  return null;
}
export function course360ConnectEndpointId(orgId: number, accountId: string, livemode: boolean): string {
  return `connect-${orgId}-${accountId.replace(/^acct_/, "")}-${livemode ? "live" : "test"}`.slice(0, 64);
}
/**
 * Registers the school's Connect account in the protected registry using the shared
 * platform Connect webhook. Needs COURSE360_SCHOOL_GATEWAY_ENCRYPTION_KEY and
 * COURSE360_CONNECT_WEBHOOK_SECRET. Only an active account that Stripe reports as able
 * to take charges is registered; anything else returns null and checkout stays closed.
 */
export async function ensureCourse360ConnectSchoolEndpoint(db: any, org: any): Promise<{ endpointId: string } | null> {
  if (!bootstrap?.connectApiKey) return null;
  if (!org || !Number.isSafeInteger(org.id) || org.id <= 0 || org.isActive === false) return null;
  if (org.paymentGateway !== "teachific_pay" || org.stripeConnectStatus !== "active" || !/^acct_[A-Za-z0-9]+$/.test(org.stripeConnectAccountId ?? "")) return null;
  const signingSecret = course360ConnectWebhookSecret();
  const livemode = course360ConnectLivemode();
  if (!signingSecret || livemode == null) return null;
  const accountId: string = org.stripeConnectAccountId;
  const existing = await db.select().from(endpoints).where(and(eq(endpoints.orgId, org.id), eq(endpoints.gateway, "connect"), eq(endpoints.accountId, accountId), eq(endpoints.livemode, Number(livemode)), eq(endpoints.active, 1)));
  if (existing.length === 1) return { endpointId: existing[0].id };
  if (existing.length > 1) return null;
  const stripe = new Stripe(bootstrap.connectApiKey, { apiVersion: "2024-06-20" as any });
  const account: any = await stripe.accounts.retrieve(accountId);
  if (!account || account.id !== accountId || !account.charges_enabled) return null;
  const endpointId = course360ConnectEndpointId(org.id, accountId, livemode);
  try {
    return await provisionCourse360SchoolStripeEndpoint(db, { orgId: org.id, gateway: "connect", accountId, livemode, signingSecret, endpointId });
  } catch (error) {
    // A concurrent request may have inserted the same deterministic row first.
    const [row] = await db.select().from(endpoints).where(and(eq(endpoints.id, endpointId), eq(endpoints.orgId, org.id), eq(endpoints.active, 1))).limit(1);
    if (row) return { endpointId: row.id };
    throw error;
  }
}
