#!/usr/bin/env node
/**
 * Copy every file Course360 still keeps in Manus storage into your own
 * S3-compatible bucket (Cloudflare R2, AWS S3, …), so the app no longer needs Manus.
 *
 * What it finds (in every text/JSON column of the database, plus this repo's code):
 *   1. /manus-storage/<key>                     → copied to the same <key>.
 *      These links keep working unchanged: the app serves /manus-storage/* from the new bucket.
 *   2. https://<id>.cloudfront.net/<user>/<project>/<file>  (Manus CDN)
 *                                               → copied to legacy-cdn/<user>/<project>/<file>.
 *      With --rewrite-db the database values are changed to <APP_URL>/storage/legacy-cdn/…
 *   3. https://…/v1/storage/…?path=<key>        (Manus storage API links)
 *                                               → copied to <key>; with --rewrite-db changed to <APP_URL>/storage/<key>.
 *
 * Usage (run from the repo root, with the production env vars loaded):
 *   node scripts/migrate-manus-storage.mjs                 # dry run: report only, changes nothing
 *   node scripts/migrate-manus-storage.mjs --copy          # copy files into the new bucket (skips ones already there)
 *   node scripts/migrate-manus-storage.mjs --copy --rewrite-db   # also rewrite CDN / storage-API URLs in the DB
 *
 * Environment:
 *   DATABASE_URL                       the live Course360 database
 *   MANUS_FORGE_API_URL / MANUS_FORGE_API_KEY   the old Manus storage credentials
 *                                      (BUILT_IN_FORGE_API_URL / BUILT_IN_FORGE_API_KEY also accepted)
 *   Target bucket: the same variables the app uses (AWS_* with optional AWS_S3_ENDPOINT, or CF_R2_*).
 *   APP_URL                            optional, default https://course360.app (used by --rewrite-db)
 *
 * No terminal? Set the Railway variable MANUS_STORAGE_MIGRATION to dry-run, copy or
 * copy-and-rewrite and redeploy: the app runs this script in the background on start
 * and prints its progress in the Railway deploy logs. Remove the variable afterwards.
 *
 * Take a database backup before using --rewrite-db.
 */
import "dotenv/config";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import mysql from "mysql2/promise";
import { S3Client, HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";

const args = new Set(process.argv.slice(2));
const COPY = args.has("--copy");
const REWRITE = args.has("--rewrite-db");
const APP_URL = (process.env.APP_URL || "https://course360.app").replace(/\/+$/, "");
const FORGE_URL = (process.env.MANUS_FORGE_API_URL || process.env.BUILT_IN_FORGE_API_URL || "").replace(/\/+$/, "");
const FORGE_KEY = process.env.MANUS_FORGE_API_KEY || process.env.BUILT_IN_FORGE_API_KEY || "";
const REPO_ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

// ─── Target bucket (mirrors server/storage.ts) ────────────────────────────────
function resolveTarget(env = process.env) {
  const t = v => v?.trim() || undefined;
  env = { ...env, AWS_S3_BUCKET: t(env.AWS_S3_BUCKET) ?? t(env.AWS_S3_BUCKET_NAME), AWS_S3_ENDPOINT: t(env.AWS_S3_ENDPOINT) ?? t(env.AWS_ENDPOINT_URL), AWS_REGION: t(env.AWS_REGION) ?? t(env.AWS_DEFAULT_REGION) };
  if (t(env.AWS_ACCESS_KEY_ID) && t(env.AWS_SECRET_ACCESS_KEY) && t(env.AWS_S3_BUCKET) && (t(env.AWS_REGION) || t(env.AWS_S3_ENDPOINT))) {
    return { bucket: t(env.AWS_S3_BUCKET), region: t(env.AWS_REGION) || "auto", endpoint: t(env.AWS_S3_ENDPOINT), forcePathStyle: env.AWS_S3_FORCE_PATH_STYLE === "true", accessKeyId: t(env.AWS_ACCESS_KEY_ID), secretAccessKey: t(env.AWS_SECRET_ACCESS_KEY) };
  }
  if (t(env.CF_R2_ACCOUNT_ID) && t(env.CF_R2_ACCESS_KEY_ID) && t(env.CF_R2_SECRET_ACCESS_KEY) && t(env.CF_R2_BUCKET_NAME)) {
    return { bucket: t(env.CF_R2_BUCKET_NAME), region: "auto", endpoint: `https://${t(env.CF_R2_ACCOUNT_ID)}.r2.cloudflarestorage.com`, forcePathStyle: false, accessKeyId: t(env.CF_R2_ACCESS_KEY_ID), secretAccessKey: t(env.CF_R2_SECRET_ACCESS_KEY) };
  }
  return undefined;
}

// ─── Reference extraction ─────────────────────────────────────────────────────
const MANUS_PATH_RE = /\/manus-storage\/([^\s"'<>()\\`?#]+)/g;
const CDN_RE = /https?:\/\/[a-z0-9]+\.cloudfront\.net\/(\d{10,}\/[A-Za-z0-9]{16,}\/[^\s"'<>()\\`?#]+)/g;
const FORGE_API_RE = /https?:\/\/[^\s"'<>()\\`]*\/v1\/storage\/[^\s"'<>()\\`]*[?&]path=([^\s"'<>()\\`&#]+)[^\s"'<>()\\`]*/g;

function safeDecode(value) {
  try { return decodeURIComponent(value); } catch { return value; }
}
function cleanKey(key) {
  const k = safeDecode(key).replace(/^\/+/, "").replace(/[.,;:]+$/, "");
  return k && !k.split("/").some(p => p === ".." || p === ".") ? k : undefined;
}

/** refs: Map<targetKey, { source: "manus"|"cdn", sourceRef, rewrites: Set<originalUrl> }> */
const refs = new Map();
function addRef(targetKey, source, sourceRef, original, where) {
  if (!targetKey) return;
  let entry = refs.get(targetKey);
  if (!entry) refs.set(targetKey, entry = { source, sourceRef, rewrites: new Set(), where: new Set() });
  if (original) entry.rewrites.add(original);
  if (entry.where.size < 5) entry.where.add(where);
}
function scanText(text, where) {
  if (!text || typeof text !== "string") return;
  for (const m of text.matchAll(MANUS_PATH_RE)) { const k = cleanKey(m[1]); addRef(k, "manus", k, null, where); }
  for (const m of text.matchAll(CDN_RE)) { const p = cleanKey(m[1]); if (p) addRef(`legacy-cdn/${p}`, "cdn", m[0], m[0], where); }
  for (const m of text.matchAll(FORGE_API_RE)) { const k = cleanKey(m[1]); addRef(k, "manus", k, m[0], where); }
}

async function scanDatabase(conn) {
  const [cols] = await conn.query(
    `SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND DATA_TYPE IN ('char','varchar','tinytext','text','mediumtext','longtext','json')`
  );
  const hits = [];
  for (const { t, c } of cols) {
    const [rows] = await conn.query(
      `SELECT \`${c}\` AS v FROM \`${t}\` WHERE \`${c}\` LIKE '%manus-storage/%' OR \`${c}\` LIKE '%cloudfront.net/%' OR \`${c}\` LIKE '%/v1/storage/%'`
    );
    if (rows.length) hits.push({ table: t, column: c, rows: rows.length });
    for (const r of rows) scanText(typeof r.v === "string" ? r.v : JSON.stringify(r.v), `${t}.${c}`);
  }
  return hits;
}

function scanRepo() {
  const dirs = ["client/src", "client/index.html", "client/public", "server", "shared", "dist"].map(d => path.join(REPO_ROOT, d));
  const walk = p => {
    if (!fs.existsSync(p)) return;
    const st = fs.statSync(p);
    if (st.isDirectory()) { for (const f of fs.readdirSync(p)) if (f !== "node_modules") walk(path.join(p, f)); return; }
    if (!/\.(tsx?|mjs|js|html|css|json)$/.test(p) || /\.test\.|Preservation/.test(p) || st.size > 30_000_000) return;
    const text = fs.readFileSync(p, "utf8");
    scanText(text, path.relative(REPO_ROOT, p));
    // Code already pointing at /storage/legacy-cdn/<path> still needs the CDN file copied.
    for (const m of text.matchAll(/\/storage\/legacy-cdn\/(\d{10,}\/[A-Za-z0-9]{16,}\/[^\s"'<>()\\`?#]+)/g)) {
      addRef(`legacy-cdn/${m[1]}`, "cdn", `https://d2xsxph8kpxj0f.cloudfront.net/${m[1]}`, null, path.relative(REPO_ROOT, p));
    }
  };
  dirs.forEach(walk);
}

// ─── Copy ─────────────────────────────────────────────────────────────────────
async function manusDownloadUrl(key) {
  if (!FORGE_URL || !FORGE_KEY) throw new Error("MANUS_FORGE_API_URL / MANUS_FORGE_API_KEY are required to read Manus storage");
  const u = new URL("v1/storage/downloadUrl", `${FORGE_URL}/`);
  u.searchParams.set("path", key);
  const r = await fetch(u, { headers: { Authorization: `Bearer ${FORGE_KEY}` } });
  if (!r.ok) throw new Error(`Manus downloadUrl ${r.status}`);
  const { url } = await r.json();
  if (!url) throw new Error("Manus returned no download URL");
  return url;
}

async function exists(client, bucket, key) {
  try { await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key })); return true; }
  catch (e) { if (e?.$metadata?.httpStatusCode === 404 || e?.name === "NotFound") return false; throw e; }
}

async function copyOne(client, target, key, entry) {
  if (await exists(client, target.bucket, key)) return "exists";
  const sourceUrl = entry.source === "manus" ? await manusDownloadUrl(entry.sourceRef) : entry.sourceRef;
  const res = await fetch(sourceUrl);
  if (!res.ok || !res.body) throw new Error(`download ${res.status}`);
  const tmp = path.join(os.tmpdir(), `c360-migrate-${process.pid}-${Math.random().toString(36).slice(2)}`);
  try {
    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(tmp));
    const size = fs.statSync(tmp).size;
    await client.send(new PutObjectCommand({
      Bucket: target.bucket, Key: key, Body: fs.createReadStream(tmp), ContentLength: size,
      ContentType: res.headers.get("content-type") || "application/octet-stream",
    }));
    return "copied";
  } finally { fs.rmSync(tmp, { force: true }); }
}

// ─── Rewrite ──────────────────────────────────────────────────────────────────
async function rewriteDb(conn, hits) {
  const pairs = [];
  for (const [key, entry] of refs) for (const original of entry.rewrites) {
    pairs.push([original, `${APP_URL}/storage/${key.split("/").map(encodeURIComponent).join("/")}`]);
  }
  let changed = 0;
  for (const { table, column } of hits) {
    for (const [from, to] of pairs) {
      const [r] = await conn.query(
        `UPDATE \`${table}\` SET \`${column}\` = REPLACE(\`${column}\`, ?, ?) WHERE \`${column}\` LIKE CONCAT('%', ?, '%')`,
        [from, to, from]
      );
      changed += r.affectedRows || 0;
    }
  }
  return changed;
}

// ─── Main ─────────────────────────────────────────────────────────────────────
async function main() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
  const conn = await mysql.createConnection(process.env.DATABASE_URL);
  try {
    console.log("Scanning database…");
    const hits = await scanDatabase(conn);
    console.log("Scanning repository code…");
    scanRepo();

    const manus = [...refs.values()].filter(e => e.source === "manus").length;
    const cdn = refs.size - manus;
    console.log(`\nColumns with Manus links: ${hits.length}`);
    for (const h of hits) console.log(`  ${h.table}.${h.column}: ${h.rows} row(s)`);
    console.log(`Files referenced: ${refs.size} (${manus} in Manus storage, ${cdn} on the Manus CDN)`);

    const report = { generatedAt: new Date().toISOString(), hits, files: [...refs].map(([key, e]) => ({ key, source: e.source, where: [...e.where] })), results: {} };

    if (COPY) {
      const target = resolveTarget();
      if (!target) throw new Error("Target bucket is not configured (AWS_* or CF_R2_* variables)");
      const client = new S3Client({ region: target.region, ...(target.endpoint ? { endpoint: target.endpoint } : {}), ...(target.forcePathStyle ? { forcePathStyle: true } : {}), credentials: { accessKeyId: target.accessKeyId, secretAccessKey: target.secretAccessKey } });
      const counts = { copied: 0, exists: 0, failed: 0 };
      let i = 0;
      for (const [key, entry] of refs) {
        i++;
        try {
          const outcome = await copyOne(client, target, key, entry);
          counts[outcome]++;
          report.results[key] = outcome;
          if (outcome === "copied") console.log(`[${i}/${refs.size}] copied ${key}`);
        } catch (e) {
          counts.failed++;
          report.results[key] = `failed: ${e.message}`;
          console.warn(`[${i}/${refs.size}] FAILED ${key}: ${e.message}`);
        }
      }
      console.log(`\nCopy finished: ${counts.copied} copied, ${counts.exists} already there, ${counts.failed} failed.`);
      if (REWRITE) {
        if (counts.failed) console.warn("Some copies failed; rewriting anyway only touches URLs whose files are now in the bucket or were already there.");
        for (const [key, value] of Object.entries(report.results)) if (String(value).startsWith("failed")) refs.get(key).rewrites.clear();
        const changed = await rewriteDb(conn, hits);
        console.log(`Rewrote ${changed} database value(s) to ${APP_URL}/storage/…`);
      }
    } else {
      console.log("\nDry run: nothing copied or changed. Re-run with --copy (and optionally --rewrite-db).");
    }
    const out = path.join(process.cwd(), `manus-storage-migration-${Date.now()}.json`);
    fs.writeFileSync(out, JSON.stringify(report, null, 2));
    console.log(`Report written to ${out}`);
  } finally {
    await conn.end();
  }
}

main().catch(e => { console.error(e.message || e); process.exit(1); });
