/**
 * Temporary page for loading the Manus database export into Railway, at
 * /__manus-import. It only exists while the Railway variable
 * MANUS_DB_IMPORT_SECRET is set (at least 16 characters); every request must
 * send that secret. Remove the variable once the import is done.
 */
import type { Express } from "express";
import multer from "multer";
import crypto from "node:crypto";
import { runManusSqlImport, runSchemaSyncOnly } from "../lib/manusSqlImport";

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>Import Manus database</title>
<meta name="robots" content="noindex"><style>body{font:16px system-ui;max-width:640px;margin:40px auto;padding:0 16px}label{display:block;margin:16px 0 4px}button{margin-top:20px;padding:8px 16px}</style></head>
<body><h1>Import the Manus database</h1>
<p>Run a <b>dry run</b> first. It changes nothing and lists which tables can be imported.</p>
<form method="post" enctype="multipart/form-data">
<label>Import secret (the MANUS_DB_IMPORT_SECRET value)</label><input type="password" name="secret" required size="40">
<label>Manus .sql export</label><input type="file" name="file" accept=".sql">
<label><input type="radio" name="mode" value="dry-run" checked> Dry run</label>
<label><input type="radio" name="mode" value="import"> Import (replaces Railway's rows in each table in the file)</label>
<label><input type="radio" name="mode" value="schema"> Fix missing tables and columns only (no file needed, changes no rows)</label>
<button type="submit">Start</button></form></body></html>`;

function secretMatches(given: unknown, expected: string) {
  if (typeof given !== "string") return false;
  const a = crypto.createHash("sha256").update(given).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export function registerManusImportRoute(app: Express) {
  const secret = process.env.MANUS_DB_IMPORT_SECRET?.trim();
  if (!secret) return;
  if (secret.length < 16) {
    console.warn("[ManusImport] MANUS_DB_IMPORT_SECRET must be at least 16 characters; import page disabled.");
    return;
  }
  console.log("[ManusImport] Import page enabled at /__manus-import. Remove MANUS_DB_IMPORT_SECRET when done.");
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 200 * 1024 * 1024, files: 1 } });
  let running = false;

  app.get("/__manus-import", (_req, res) => {
    res.set("Cache-Control", "no-store").type("html").send(PAGE);
  });

  app.post("/__manus-import", upload.single("file"), async (req, res) => {
    res.set("Cache-Control", "no-store").type("text/plain; charset=utf-8");
    if (!secretMatches(req.body?.secret, secret)) return res.status(403).send("Wrong import secret.");
    if (!process.env.DATABASE_URL) return res.status(500).send("DATABASE_URL is not set.");
    if (req.body?.mode === "schema") {
      if (running) return res.status(409).send("An import is already running. Wait for it to finish.");
      running = true;
      try {
        const { ok, report } = await runSchemaSyncOnly({ databaseUrl: process.env.DATABASE_URL, log: line => console.log(`[ManusImport] ${line}`) });
        return res.status(ok ? 200 : 207).send(report);
      } catch (err: any) {
        return res.status(500).send(`Schema fix failed: ${err?.message ?? err}`);
      } finally {
        running = false;
      }
    }
    if (!req.file) return res.status(400).send("No file uploaded.");
    if (running) return res.status(409).send("An import is already running. Wait for it to finish.");
    running = true;
    const apply = req.body?.mode === "import";
    try {
      const { ok, report } = await runManusSqlImport(req.file.buffer.toString("utf8"), {
        apply,
        databaseUrl: process.env.DATABASE_URL,
        log: line => console.log(`[ManusImport] ${line}`),
      });
      res.status(ok ? 200 : 207).send(report);
    } catch (err: any) {
      console.error("[ManusImport] Failed:", err);
      res.status(500).send(`Import failed: ${err?.message ?? err}`);
    } finally {
      running = false;
    }
  });
}
