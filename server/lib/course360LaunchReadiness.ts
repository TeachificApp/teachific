import type { Request, Response } from "express";

export type Course360LaunchReadinessCheck = { state: "ready" | "blocked" | "unknown"; category: string; checkedAt: string };
export type Course360LaunchReadinessDependencies = {
  env?: NodeJS.ProcessEnv;
  now?: () => number;
  timeoutMs?: number;
  probes: Record<string, () => Promise<boolean>>;
};
const categories: Record<string, string> = {
  database: "database_unavailable", paymentSchema: "payment_schema_0109_required",
  quizSchema: "quiz_file_key_schema_0111_required", campaignSchema: "campaign_delivery_schema_0112_required",
  authSchema: "auth_schema_0110_required", schoolSchema: "school_schema_0107_0108_required",
  onboardingSchema: "onboarding_schema_required", platformPayment: "platform_payment_verification_required",
  schoolCatalog: "approved_school_catalog_unavailable", packageCatalog: "approved_package_catalog_unavailable",
  emailConfiguration: "email_transport_configuration_required", schoolGateway: "protected_school_gateway_configuration_required",
};
export const COURSE360_LAUNCH_READINESS_REQUIRED = Object.freeze(Object.keys(categories));
/** Accept only immutable hexadecimal commit identities, never arbitrary environment strings. */
export function course360LaunchReleaseIdentity(env: NodeJS.ProcessEnv = process.env) {
  const revision = env.COURSE360_RELEASE_REVISION ?? env.RAILWAY_GIT_COMMIT_SHA;
  return { sourceRevision: typeof revision === "string" && /^[a-f0-9]{40}$/i.test(revision) ? revision.toLowerCase() : null,
    sourceBaseline: "4878683c73ef8da5bde1e880d45bb96b12c4997a", schemaContract: "0110",
    artifactVerified: false as const };
}
export function course360LaunchLiveness(env: NodeJS.ProcessEnv = process.env, now = Date.now()) {
  return { status: "ok" as const, timestamp: new Date(now).toISOString(), release: course360LaunchReleaseIdentity(env), commercialReadiness: "not_asserted" as const };
}
async function bounded(probe: () => Promise<boolean>, timeoutMs: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try { return await Promise.race([Promise.resolve().then(probe), new Promise<boolean>(resolve => { timer = setTimeout(() => resolve(false), timeoutMs); })]); }
  finally { if (timer) clearTimeout(timer); }
}
/** An operator-triggered read-only observation, not a scheduler, schema migration or delivery claim. */
export async function inspectCourse360LaunchReadiness(deps: Course360LaunchReadinessDependencies) {
  const now = deps.now ?? Date.now;
  const checkedAt = new Date(now()).toISOString();
  const timeoutMs = Math.min(20000, Math.max(1, deps.timeoutMs ?? 15000));
  const entries = await Promise.all(COURSE360_LAUNCH_READINESS_REQUIRED.map(async name => {
    if (!deps.probes[name]) return [name, { state: "unknown", category: categories[name], checkedAt }] as const;
    let ready = false;
    try { ready = await bounded(deps.probes[name], timeoutMs) === true; } catch { /* Never expose SQL, provider payloads or credentials. */ }
    return [name, { state: ready ? "ready" : "blocked", category: ready ? "verified_read_only" : categories[name], checkedAt }] as const;
  }));
  const checks = Object.fromEntries(entries) as Record<string, Course360LaunchReadinessCheck>;
  const release = course360LaunchReleaseIdentity(deps.env);
  const dependencyReady = entries.every(([, check]) => check.state === "ready");
  return { status: dependencyReady && !!release.sourceRevision ? "ready" as const : "blocked" as const,
    ready: dependencyReady && !!release.sourceRevision, checkedAt, validUntil: new Date(now() + 30000).toISOString(), release, checks,
    evidence: { backupRestore: "unverified", deployedAcceptance: "unverified", emailDelivery: "unverified", perSchoolMerchantDelivery: "unverified", workerExecution: "unverified" },
    launchApproved: false as const };
}
/** Authorization is checked before any dependency probing; customers, tenant admins and jobs cannot inspect release gates. */
export function course360LaunchReadinessHandler(deps: {
  authorize: (req: Request) => Promise<boolean>;
  inspect: () => ReturnType<typeof inspectCourse360LaunchReadiness>;
}) {
  let running: ReturnType<typeof inspectCourse360LaunchReadiness> | undefined;
  return async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Vary", "Cookie");
    try { if (!await deps.authorize(req)) return res.status(403).json({ error: "platform_operator_required" }); }
    catch { return res.status(403).json({ error: "platform_operator_required" }); }
    try {
      // Coalesce concurrent operator probes; no durable state or result cache.
      if (!running) running = deps.inspect().finally(() => { running = undefined; });
      const result = await running;
      return res.status(result.ready ? 200 : 503).json(result);
    } catch { return res.status(503).json({ error: "readiness_unavailable", launchApproved: false }); }
  };
}
