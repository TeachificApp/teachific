import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import helmet from "helmet";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic } from "./staticServer";
// vite.ts is only imported dynamically in development to avoid bundling dev dependencies in production
import quizImportRouter from "../quizImportRoutes";
import scormUploadRouter from "../scormUploadRoutes";
import chunkedUploadRouter from "../chunkedUploadRoutes";
import contentRouter from "../contentRoutes";
import digitalDownloadRouter from "../digitalDownloadRoutes";
import mediaUploadRouter from "../mediaUploadRoutes";
import mediaDeliveryRouter from "../mediaDeliveryRoutes";
import widgetRouter from "../widgetRoutes";
import stripeWebhookRouter from "../stripeWebhookRoutes";
import { embeddedCheckoutWebhookRouter } from "../embeddedCheckoutWebhook";
import blueprintPurchaseWebhookRouter from "../blueprintPurchaseWebhook";
import { registerEmailTrackingRoutes } from "../routes/emailTrackingRoutes";
import { registerCheckoutGoRoute } from "../routes/checkoutGoRoute";
import processRichTextHtmlRouter from "../processRichTextHtmlRoute";
import reconstructMathRouter from "../reconstructMathRoute";
import rehostPastedImagesRouter from "../rehostPastedImagesRoute";
import uploadCourseImageRouter from "../uploadCourseImageRoute";
import uploadAiGenerationSourceRouter from "../routes/uploadAiGenerationSource";
import { handleScheduledEmailCampaignSend } from "../routers/emailCampaignRouter";
import { handleScheduledEmailWorkflowSend } from "../lib/emailWorkflowEngine";
import { getCanonicalCourse360Url } from "../lib/canonicalCourse360Domain";
import { bootstrapConfiguredCourse360PaymentLedger, getCourse360PaymentBootstrapStatus } from "../lib/course360PaymentBootstrap";
import course360SchoolStripeWebhookRouter from "../course360SchoolStripeWebhook";
import { bootstrapCourse360LaunchSchoolCommerce } from "../lib/course360LaunchSchoolCommerce";
import { course360LaunchLiveness } from "../lib/course360LaunchReadiness";
import { configuredCourse360LaunchReadinessHandler } from "../lib/course360LaunchReadinessRuntime";
import { course360LaunchReadinessRecoveryQueueHandler } from "../lib/course360LaunchReadinessRecovery";
import { course360LaunchReadinessScormExtract, course360LaunchReadinessScormHealth } from "../lib/course360LaunchReadinessJobs";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  // Only local protected-key setup; school merchant endpoints are never provisioned on startup.
  bootstrapCourse360LaunchSchoolCommerce();

  // Verify the existing platform account, endpoint and installed schema before
  // production billing/webhook traffic. Development must explicitly opt in;
  // watch-mode edits never initiate repeated live verification by default.
  if (process.env.NODE_ENV === "production" || process.env.COURSE360_VERIFY_PAYMENT_BOOTSTRAP === "1") {
    // Databases built from the generated schema lack the binary collation the
    // payment ledger checks for; fix those tables first.
    try {
      const { repairBinaryCollationTables } = await import("../lib/binaryCollationRepair");
      const changed = await repairBinaryCollationTables();
      if (changed.length) console.log(`[PaymentSchema] Set binary collation on ${changed.length} table(s): ${changed.join(", ")}`);
    } catch (err: any) {
      console.error("[PaymentSchema] Collation repair failed:", err?.message ?? err);
    }
    await bootstrapConfiguredCourse360PaymentLedger();
  }

  // Retired platform hostnames may only redirect to Course360. Preserve the
  // request path/query for web visitors while leaving APIs and webhooks alone.
  app.use((req, res, next) => {
    if ((req.method !== "GET" && req.method !== "HEAD") || req.path.startsWith("/api/")) return next();
    const target = getCanonicalCourse360Url(req.hostname, req.originalUrl);
    if (!target) return next();
    res.setHeader("Vary", "Host");
    return res.redirect(308, target);
  });

  // Increase timeout to 30 minutes for large file uploads (up to 3 GB)
  server.timeout = 30 * 60 * 1000;
  server.keepAliveTimeout = 30 * 60 * 1000;
  server.headersTimeout = 30 * 60 * 1000 + 5000;

  // ── Security headers (Helmet) ─────────────────────────────────────────────
  // Applied globally BEFORE all other middleware so every response gets headers.
  // Embed routes (/embed/*, /api/content/*) override X-Frame-Options below.
  app.use(helmet({
    // HSTS: instruct browsers to always use HTTPS for 1 year, include subdomains
    // Required for HSTS preload submission and enterprise firewall trust
    hsts: {
      maxAge: 31536000,        // 1 year in seconds
      includeSubDomains: true,
      preload: true,
    },
    // Content Security Policy — strict but compatible with SCORM packages
    contentSecurityPolicy: {
      directives: {
        defaultSrc:   ["'self'"],
        scriptSrc:    [
          "'self'",
          "'unsafe-inline'",  // Required for SCORM API injection into iframes
          "'unsafe-eval'",    // Required for some SCORM runtime packages
          "https://cdn.jsdelivr.net",
          "https://fonts.googleapis.com",
          "https://www.googletagmanager.com",
          "https://js.stripe.com",
        ],
        styleSrc:     ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://cdn.jsdelivr.net"],
        fontSrc:      ["'self'", "https://fonts.gstatic.com", "https://cdn.jsdelivr.net", "data:"],
        imgSrc:       ["'self'", "data:", "blob:", "https:"],
        mediaSrc:     ["'self'", "blob:", "https:"],
        connectSrc:   ["'self'", "https://api.stripe.com", "wss:", "https:"],
        frameSrc:     ["'self'", "https://js.stripe.com", "https:"],
        // Allow embedding from any HTTPS origin (required for LMS integration)
        frameAncestors: ["'self'", "https:"],
        objectSrc:    ["'none'"],
        baseUri:      ["'self'"],
        formAction:   ["'self'"],
        upgradeInsecureRequests: [],
      },
    },
    // Prevent MIME-type sniffing attacks
    noSniff: true,
    // Prevent IE from executing downloads in the site's security context
    ieNoOpen: true,
    // Referrer policy — send origin only on cross-origin requests
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    // Remove X-Powered-By: Express
    hidePoweredBy: true,
    // Default frameguard: sameorigin — overridden for embed routes below
    frameguard: { action: "sameorigin" },
    // XSS filter for older browsers
    xssFilter: true,
    // Disable DNS prefetching (reduces information leakage)
    dnsPrefetchControl: { allow: false },
    // Cross-origin opener policy — allow popups for OAuth flows
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    // Cross-origin resource policy — allow cross-origin reads (CDN assets)
    crossOriginResourcePolicy: { policy: "cross-origin" },
    // Disable COEP so SCORM iframes can load external resources without CORP headers
    crossOriginEmbedderPolicy: false,
    // Permissions policy — disable unused browser features
    permittedCrossDomainPolicies: false,
  }));

  // Permissions-Policy header (not yet in helmet 8 stable, set manually)
  app.use((_req, res, next) => {
    res.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=(), payment=(self), usb=(), magnetometer=(), accelerometer=(), gyroscope=()"
    );
    next();
  });

  // ── Embed route overrides ─────────────────────────────────────────────────
  // /embed/* and /api/content/* must be frameable by any external LMS/site.
  // Override helmet's frameguard and add CORS headers for these routes only.
  app.use((req, res, next) => {
    const path = req.path;
    if (path.startsWith("/embed/") || path.startsWith("/api/content/") || path.startsWith("/api/widget/")) {
      // Allow framing from any origin (required for LMS embedding)
      res.removeHeader("X-Frame-Options");
      res.setHeader("Content-Security-Policy",
        "frame-ancestors *; default-src 'self' 'unsafe-inline' 'unsafe-eval' https: data: blob:; img-src * data: blob:; media-src * blob:; connect-src *;"
      );
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type, Range");
    }
    next();
  });

  // Health check endpoint for Railway / load balancers (no auth required)
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString(), paymentBootstrap: getCourse360PaymentBootstrapStatus() });
  });

  // Existing /api/health remains the legacy liveness contract, not paid-launch approval.
  app.get("/api/live", (_req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json(course360LaunchLiveness());
  });
  app.get("/api/ready/course360-release", configuredCourse360LaunchReadinessHandler);
  app.get("/api/ready/course360-reconciliation", course360LaunchReadinessRecoveryQueueHandler);

  app.get("/api/platform-identity", (_req, res) => {
    res.json({
      title: process.env.VITE_APP_TITLE ?? "Course360™",
      logo: process.env.VITE_APP_LOGO ?? "/manus-storage/course360-logo_4b20a5ab.png",
    });
  });

  // Stripe webhooks MUST be before express.json() for raw body signature verification
  app.use("/api/stripe", stripeWebhookRouter);
  app.use("/api/webhooks/stripe", embeddedCheckoutWebhookRouter);
  app.use("/api/webhooks/stripe", blueprintPurchaseWebhookRouter);
  app.use(course360SchoolStripeWebhookRouter);

  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "3gb" }));
  app.use(express.urlencoded({ limit: "3gb", extended: true }));
  // Temporary Manus database import page; only on while MANUS_DB_IMPORT_SECRET is set.
  (await import("./manusImportRoute")).registerManusImportRoute(app);

  // Project-managed static assets use signed storage URLs.
  registerStorageProxy(app);

  // The old Manus OAuth callback is retired; everyone signs in with Course360 login.
  app.get("/api/oauth/callback", (_req, res) => { res.redirect(302, "/login"); });

  // Per-school integrations: public REST API (Course360 Zapier app), Claude connector (MCP + OAuth), Canva callback.
  app.use("/api/v1", (await import("../routes/publicApiRoutes")).default);
  (await import("../routes/claudeConnectorRoutes")).registerClaudeConnectorRoutes(app);
  app.get("/api/integrations/canva/callback", async (req, res) => {
    const { finishCanvaConnect } = await import("../lib/integrations/canva");
    const { getDb } = await import("../db");
    const db = await getDb();
    if (!db) return res.status(503).send("Database unavailable");
    res.redirect(302, await finishCanvaConnect(db, req.query as Record<string, unknown>));
  });

  // Quiz Excel import/export
  app.use("/api/quiz", quizImportRouter);

  // SCORM/HTML ZIP upload
  app.use("/api/upload", scormUploadRouter);

  // Chunked upload for large files — bypasses proxy body size limit
  app.use("/api/chunked", chunkedUploadRouter);

  // Content file proxy — serves extracted package files by redirecting to S3 CDN URLs
  // MUST be before tRPC and Vite so /api/content/* doesn't fall through to the SPA
  app.use("/api/content", contentRouter);

  // Secure digital download — validates token, checks access controls, redirects to S3
  app.use("/api/download", digitalDownloadRouter);

  // Media upload — server-side proxy for browser file uploads (digital downloads, forms, media library)
  app.use("/api/media-upload", mediaUploadRouter);
  // Media Repository current-version delivery. Embed and SCORM routes remain intentionally unavailable.
  app.use("/api/media", mediaDeliveryRouter);
  app.use("/api/upload-ai-generation-source", uploadAiGenerationSourceRouter);

  // Embeddable course widgets (card, curriculum) — served as JS for external sites
  app.use("/api/widget", widgetRouter);

  // Email open/click tracking + one-click unsubscribe (GET /api/email/open, /api/email/click, /api/unsubscribe)
  registerEmailTrackingRoutes(app);

  // Page buttons → the school's checkout for one item (paid → Stripe, free → free access)
  registerCheckoutGoRoute(app);

  // Scheduled email delivery runs in-process (./scheduler.ts). These routes are an optional
  // external trigger for a cron service, protected by COURSE360_CRON_SECRET.
  app.post("/api/scheduled/send-email-campaign", handleScheduledEmailCampaignSend);
  app.post("/api/scheduled/send-email-workflow", handleScheduledEmailWorkflowSend);

  // SCORM maintenance jobs, callable by an external cron with COURSE360_CRON_SECRET.
  // Mounting is not scheduling or proof of durable extraction completion.
  app.post("/api/scheduled/scorm-extract", course360LaunchReadinessScormExtract);
  app.post("/api/scheduled/scorm-health-check", course360LaunchReadinessScormHealth);

  // Rich-text HTML processing — uploads embedded base64 images to S3
  app.use("/api/process-rich-text-html", processRichTextHtmlRouter);

  // Pasted images (ChatGPT etc.) — copies remote and base64 images into our own storage
  app.use("/api/rehost-pasted-images", rehostPastedImagesRouter);

  // Math equation reconstruction — uses LLM to convert ChatGPT plain-text equations to LaTeX
  app.use("/api/reconstruct-math", reconstructMathRouter);

  // Course image upload — used by RichTextEditor for pasted/dropped images
  app.use("/api/upload-course-image", uploadCourseImageRouter);

  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );

  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    const { setupVite } = await import("./vite");
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000", 10);
  // Railway (and other hosts) probe process.env.PORT. Never pick a different
  // port in production — findAvailablePort is for local `pnpm dev` only.
  const port =
    process.env.NODE_ENV === "production"
      ? preferredPort
      : await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  const host = "0.0.0.0";
  server.listen(port, host, () => {
    console.log(`Server running on http://${host}:${port}/`);
  });

  // Keep the database schema in step with drizzle/schema.ts: create missing tables and
  // add missing columns (never drops or changes anything). Set COURSE360_SCHEMA_SYNC=off to skip.
  if (process.env.DATABASE_URL && process.env.COURSE360_SCHEMA_SYNC?.trim().toLowerCase() !== "off") {
    try {
      const { runSchemaSyncOnly } = await import("../lib/manusSqlImport");
      const { report } = await runSchemaSyncOnly({ databaseUrl: process.env.DATABASE_URL });
      for (const line of report.split("\n")) if (line.trim()) console.log(`[SchemaSync] ${line}`);
    } catch (err: any) {
      console.error("[SchemaSync] Failed:", err?.message ?? err);
    }
  }

  // Give school members without a saved school selection their own school.
  try {
    const { backfillActiveOrganizations } = await import("../lib/activeOrgBackfill");
    const added = await backfillActiveOrganizations();
    if (added) console.log(`[ActiveOrg] Saved a school selection for ${added} user(s)`);
  } catch (err: any) {
    console.error("[ActiveOrg] Backfill failed:", err?.message ?? err);
  }

  // Scheduled email campaigns and workflow steps (replaces the Manus heartbeat service).
  const { startScheduler } = await import("./scheduler");
  startScheduler();

  // One-time copy of files out of Manus storage, triggered from Railway with
  // MANUS_STORAGE_MIGRATION=dry-run | copy | copy-and-rewrite (see docs/LEAVING_MANUS.md).
  const migrationMode = process.env.MANUS_STORAGE_MIGRATION?.trim();
  if (migrationMode) {
    const modeArgs: Record<string, string[]> = { "dry-run": [], copy: ["--copy"], "copy-and-rewrite": ["--copy", "--rewrite-db"] };
    const migrationArgs = modeArgs[migrationMode];
    if (!migrationArgs) {
      console.warn(`[ManusStorageMigration] Unknown MANUS_STORAGE_MIGRATION="${migrationMode}". Use dry-run, copy or copy-and-rewrite.`);
    } else {
      const { spawn } = await import("node:child_process");
      console.log(`[ManusStorageMigration] Starting (${migrationMode}). Progress follows in these logs.`);
      const child = spawn(process.execPath, ["scripts/migrate-manus-storage.mjs", ...migrationArgs], { cwd: process.cwd(), env: process.env });
      const relay = (chunk: Buffer) => { for (const line of chunk.toString().split("\n")) if (line.trim()) console.log(`[ManusStorageMigration] ${line}`); };
      child.stdout.on("data", relay);
      child.stderr.on("data", relay);
      child.on("exit", code => console.log(`[ManusStorageMigration] Finished with exit code ${code}. ${code === 0 ? "Remove the MANUS_STORAGE_MIGRATION variable now." : "Check the lines above for the error."}`));
    }
  }

  // One-time copy of the live database out of Manus, triggered from Railway with
  // MANUS_DB_COPY=dry-run | copy and MANUS_DATABASE_URL (see docs/LEAVING_MANUS.md).
  const dbCopyMode = process.env.MANUS_DB_COPY?.trim();
  if (dbCopyMode) {
    const dbCopyArgs: Record<string, string[]> = { "dry-run": [], copy: ["--copy"] };
    const args = dbCopyArgs[dbCopyMode];
    if (!args) {
      console.warn(`[ManusDbCopy] Unknown MANUS_DB_COPY="${dbCopyMode}". Use dry-run or copy.`);
    } else {
      const { spawn } = await import("node:child_process");
      console.log(`[ManusDbCopy] Starting (${dbCopyMode}). Progress follows in these logs.`);
      const child = spawn(process.execPath, ["scripts/copy-manus-database.mjs", ...args], { cwd: process.cwd(), env: process.env });
      const relay = (chunk: Buffer) => { for (const line of chunk.toString().split("\n")) if (line.trim()) console.log(`[ManusDbCopy] ${line}`); };
      child.stdout.on("data", relay);
      child.stderr.on("data", relay);
      child.on("exit", code => console.log(`[ManusDbCopy] Finished with exit code ${code}. ${code === 0 ? "Remove the MANUS_DB_COPY variable now." : "Check the lines above for the error."}`));
    }
  }

  // Initialize Stripe products/prices (idempotent, non-blocking)
  setTimeout(async () => {
    try {
      const { ensureStripePlans } = await import("../stripePlans");
      await ensureStripePlans();
    } catch (e: any) {
      console.warn("[Stripe] Plan initialization skipped:", e.message);
    }
  }, 2000);

  // Seed desktop app download URLs (idempotent, non-blocking)
  setTimeout(async () => {
    try {
      const { ensureAppVersions } = await import("../appVersionsSeed");
      await ensureAppVersions();
    } catch (e: any) {
      console.warn("[AppVersions] Seed skipped:", e.message);
    }
  }, 3000);
}

startServer().catch(console.error);
