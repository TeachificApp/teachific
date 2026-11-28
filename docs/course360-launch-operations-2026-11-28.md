# Course360™ launch operations — November 28, 2026

**Source baseline:** `4878683c73ef8da5bde1e880d45bb96b12c4997a`. This is a source-level repair contract, not a deployment, payment, email, backup or launch-approval receipt. No customer data, production schema, provider settings, scheduler, DNS, environment or published artifact was accessed or modified for these repairs. Preserve the approved prices/tier limits, card-required 14-day platform trial, Course360™ identity, school white-label sender/branding and approved `hello@teachific.net`; this document authorizes no offer or configuration changes.

## Probe contracts

| Path | Access | Meaning |
| --- | --- | --- |
| `GET /api/health` | Anonymous, unchanged | Legacy HTTP 200 liveness with the original `status`, `timestamp`, `paymentBootstrap` fields. A startup `ready` is not continuing commercial certification. |
| `GET /api/live` | Anonymous | Process liveness, safe revision identity or `null`, schema contract `0110`, `commercialReadiness: not_asserted`. No DB/provider probes. |
| `GET /api/ready/course360-release` | Normal non-impersonated persisted platform `site_owner`/`site_admin` session only | Operator-triggered read-only dependency readiness, HTTP 200 if all checks and immutable revision identity pass, otherwise 503. Unauthorized callers receive 403 **before** any dependency probes. |
| `GET /api/ready/course360-reconciliation` | Same platform operator boundary | Aggregate failed/pending/stale Inbox count/oldest age and pending-onboarding count/oldest age, with no event payload, mailbox, raw token, provider error or customer records returned. |

New responses use `Cache-Control: no-store`; protected responses vary on Cookie. Readiness sanitizes failures to fixed categories. It checks a live DB connection; all current payment/auth/school/onboarding Drizzle columns using `SELECT ... LIMIT 0`; table engines and critical unique indexes using `information_schema`; current own payment account/endpoint; retained read-only six school-price and four package-price validators; retained email configuration; and protected school gateway-key configuration. It **never** reconciles/creates prices, installs schema, rotates credentials or provisions merchant endpoints. Each required probe is bounded to 15 seconds. Concurrent requests within the handler coalesce; underlying catalog caches are retained (up to 60 seconds) and underlying already-issued read-only calls may finish after the reporting deadline.

The returned revision accepts only a full 40-character hexadecimal `COURSE360_RELEASE_REVISION`, or the existing `RAILWAY_GIT_COMMIT_SHA` fallback. Missing or invalid revision blocks this gate, not public login/recovery. Neither variable was added/changed here. The host/build owner must separately decide and configure the immutable artifact binding; **an environment label alone does not prove deployed bytes**. `sourceBaseline` identifies the reviewed starting point, never claims the dirty repairs are deployed at that commit.

Dependency `ready` deliberately retains **`launchApproved: false`**, `artifactVerified: false`, and explicit unverified backup/restore, deployed acceptance, actual email delivery, per-school merchant delivery and worker execution evidence. A healthy platform catalog does not certify student commerce for every school. The retained generic `ready`/publishable-key payment API remains distinct from this release gate.

## Supported SCORM callbacks — mounted, not scheduled

`POST /api/scheduled/scorm-extract` and `POST /api/scheduled/scorm-health-check` wrap the existing handlers. Authentication uses the existing `sdk.authenticateRequest(req)` verified managed cron identity (`isCron` plus trusted `taskUid`). Each must also match its exact operator-reviewed task binding:

- `COURSE360_SCORM_EXTRACT_TASK_UID`
- `COURSE360_SCORM_HEALTH_CHECK_TASK_UID`

These are proposed deployment binding contracts, **not environment changes performed here**. A valid job with no configured binding receives 503 and does no work; an ordinary user, missing job identity, foreign job or body-supplied task UID receives 403. No secret bearer bypass, in-process recurring timer, sandbox cron or startup schedule creation was added. The owner must identify the actual hosting/scheduler target, deploy through their separately approved process and bind each confirmed managed schedule before enablement. Do not substitute a sandbox process for application-native scheduling.

The wrappers retain existing direct-HTML/ZIP fallback and 202 acceptance behavior, but return safe counts/categories rather than raw stacks/slugs/storage URLs. `completionVerified: false` is intentional: the retained extractor returns 202 then detaches work. Its non-atomic select/claim and detached execution are **not certified for autoscale concurrency or request termination**. Existing inner-handler/background console logging remains outside this narrow ownership and needs redaction review. No deployed schedule, extraction success, worker last-success receipt, alert delivery or multi-process lock was established here. `startSharingMonitor` is not scheduled by this increment; use a separately reviewed durable/native worker, not its process-local timer.

## Operational reconciliation — diagnosis by default

The server-only `reconcileCourse360LaunchReadiness(req, input, options?)` hook derives its actor from the normal trusted request/session and rechecks persisted platform authority. It is deliberately **not exposed as a mutation HTTP route**. It refuses an active payment fulfillment transaction. `execute` defaults false, returning diagnosis without writes/sends.

For `kind: failed_event`, supply the exact `eventId`. The hook freshly retrieves the event through the retained provider-account/mode verifier and requires its JSON hash to match the exact saved platform Inbox row. It never reads a stored payload and blindly replays it. Completed rows and live processing leases cannot be forced. Explicit execution additionally requires `confirmation: replay_verified_event:EVENT_ID`, an audited platform actor and a parent-provided `dispatchVerifiedPlatformEvent(event)` that routes through the **same normal durable Inbox dispatcher/current-state checks**, including after-commit onboarding delivery. Without that shared dispatcher execution fails closed. The existing webhook switch is still local to `stripeWebhookRoutes.ts`; extracting/connecting its actual shared dispatcher is final-integrator scope. Hash mismatches/provider-window limits require owner review, never altered guards, fabricated events or replacement charges.

For `kind: pending_mail`, supply exact `reservationId` and `sessionId`. Diagnosis calls the retained immutable provider/reservation binding verifier. Execution requires `confirmation: retry_pending_mail:RESERVATION_ID`, rechecked authority and the retained audited `retryCourse360LaunchOnboardingRecovery` hook. It resends only already-committed matching provisioning. Existing identities do not receive automatic password resets; there is no school claim or ownership inferred from email. Delivery remains at-least-once: a crash after provider acceptance can cause a duplicate message. No recovery hook was executed against real records or providers. A support UI, explicit confirmation/CSRF protections, durable operator audit/retention, worker ownership and deployed acceptance are still required before public exposure or unattended use.

## Local dry-run manifest and destructive cron risk

Safe source-only command:

```sh
env -i PATH="$PATH" HOME=/home/ubuntu LANG=C.UTF-8 NODE_ENV=test \
  NODE_OPTIONS="--require=/home/ubuntu/scorm-host/scripts/course360-repair-deny-network.cjs" \
  node scripts/course360LaunchReadinessDryRun.mjs
```

This script has **no apply/execute mode**, imports no dotenv/database/provider module, never connects, executes SQL, invokes a subprocess, installs cron or writes a file. It returns each matching `drizzle/*.sql` filename/hash and fixed review categories, duplicate numbering prefixes, source hazard checks and explicitly unverified installation/apply-order/restore/deployment receipts. Do not treat the lexically sorted inventory as an authoritative migration execution plan. An optional `--cron-inventory OWNER_REDACTED_LOCAL_FILE` counts suspicious non-comment references **without printing cron contents or executing cron**. Actual installed scheduler/cron state remains unverified; do not export raw credentials into such an evidence file.

**Do not run `scripts/setup-cron.sh`, `scripts/migrate-to-railway.mjs`, `scripts/enable-replication.mjs`, `scripts/sync-r2-bucket.mjs`, the legacy failover monitor or old restore instructions as readiness probes.** Reviewed source confirms that `setup-cron.sh` installs the database copy every five minutes and replaces the user's crontab. The copy disables foreign-key checks and drops destination tables before row-by-row recreation, continuing past some errors. The storage copy has no demonstrated complete paginated/versioned restore. Existing files/instructions were preserved rather than overwritten; this additive launch runbook supersedes their use for revenue-bearing recovery. Owner must verify outside this task whether hazardous jobs exist anywhere and separately authorize isolation/disablement. A dry-run finding does not prove a job is installed or active.

## Migration release receipt: no SQL applied

The old `DEPLOYMENT.md` guidance stops at `0067`; `run-migration.mjs` runs only `0003` and can print completion after errors. They are not current fail-fast launch procedures. No tracked authoritative journal or separately approved complete restore/rollback manifest was found in this working tree. Source inventory is available, but production migration parity, backup receipt and installed constraints are not established.

| Required source contract | Launch purpose | Review/receipt required |
| --- | --- | --- |
| `0105_platform_trial_signup_fulfillment.sql` and `0106_org_subscription_trial_dates.sql` | Durable onboarding marker and trial dates | Installed columns/unique constraints; schema-shaped new/upgrade fixture. |
| `0107_course360_checkout_funnel_ledgers.sql` | Hosted purchases and checkout/funnel ledgers | Full existing schema baseline, unique purchase/session constraints, upgrade history; not blind reapplication. |
| `0108_course360_school_lifecycle_templates.sql` | Recurring bindings, independent sources/targets, protected merchant endpoints | InnoDB/identity/index parity; original merchant/key continuity. |
| `0109_course360_platform_payment_ledgers.sql` | Eight durable platform payment tables | All columns, InnoDB/binary identity collation, Inbox/Checkout/subscription uniqueness. |
| `0110_course360_launch_auth.sql` | Five auth/session/token/rate-limit/event tables, including session actor bindings | Review and separately apply auth-owner SQL before rollout. Missing tables intentionally fail auth/revocation closed. No bulk backfill, deletion, session/token invalidation or user-column mutation. |

A release receipt must identify exact migration hashes, prior installed state, reviewed apply order, operator, target identity, per-statement outcomes, independent schema verification and fixture results. Stop on **any** non-reviewed failure. `CREATE TABLE IF NOT EXISTS` is not proof that an existing table has the required columns/indexes. Never auto-generate/apply migrations during startup or use a broad wildcard SQL loop against production. Readiness covers these named critical tables, not every historical LMS/tool table or full schema/index/foreign-key equivalence. No new SQL was authored by operations.

## Backup, isolated restore and rollback gate

Backup presence is **unverified, not assumed absent**. Before paid release the actual hosting/storage owner must document approved RPO/RTO, encrypted off-host snapshots/PITR, object-version retention, access controls, periodic verification, protected key continuity and alert ownership. Capture a nonsecret receipt identifying a DB/media consistency point and storage version manifest. Do not copy customer records into this task or restore over the active writer.

Run a separately authorized isolated restore with synthetic acceptance data and measured loss/time. Validate Inbox dedupe/claims, subscription projections/paid-through dates, preserved account/session compatibility, school ownership/membership, independent/overlapping sources, merchant endpoint decryptability, certificates/progress and media launch keys/playback. Demonstrate failed-backup and stopped-worker alert delivery. Counts alone are not a consistency proof. Fence competing writers before any real failover; DNS change is not writer fencing.

Application rollback should retain additive auth/payment/school tables and committed events/grants rather than reverse migrations or drop tables. The pre-repair baseline lacks the new session revocation checks and therefore is **not certified as a safe auth rollback** after per-user revocation or new opaque sessions. Choose a reviewed previous artifact that understands the installed schema/new sessions/revocation barriers, or an owner-approved recovery/maintenance path that preserves accounts/tokens and supports login/billing recovery. Never bulk invalidate/backfill identities as a shortcut. Protect and version the existing school gateway encryption key; replacing it strands historical ciphertext. No rollback, restore, replication or provider/DNS change was run.

## Monitoring and acceptance still required

Operator must choose alert recipients, escalation/on-call owner, approved thresholds and safe log-retention policies. Suggested decisions to review: readiness failures/staleness; Inbox failed count/oldest age and stale leases; pending-mail age/attempts; exact worker last-success/backlog; backup receipt age/failure; provider acknowledgment latency; and storage/runtime availability. No alert transport or recurring scheduler was installed and no alert delivery was tested. Monitor both liveness and protected dependency readiness; the legacy failover monitor's HTTP 200-only health test does not certify payment availability.

On the exact deployed artifact, complete owner-approved synthetic (not customer) root/setup/assets/canonical-host checks, card-backed trial Checkout/SCA/signed webhook/after-commit email/exact-school claim, learner access, paid-through expiry without a webhook, renewal failure/cancellation/portal/reactivation, duplicate/out-of-order recovery and school/custom-domain trusted-ingress/mobile/desktop journeys. Student sales additionally require each original merchant/mode/signed endpoint/content delivery certificate. Certify actual FFmpeg/ffprobe/prlimit/fonts, memory/deadlines, storage ACL/signed-link lifetimes, email delivery and SPF/DKIM/DMARC. No local test or `ready` response substitutes for that evidence.
