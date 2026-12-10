#!/usr/bin/env node
/**
 * One-time copy of the live Course360 database from Manus into the Railway
 * database, so the Railway app can take over course360.app.
 *
 * Usage (from the repo root, with the production variables loaded):
 *   node scripts/copy-manus-database.mjs            # dry run: compare row counts, change nothing
 *   node scripts/copy-manus-database.mjs --copy     # replace Railway's copy of every Manus table
 *
 * Environment:
 *   MANUS_DATABASE_URL   mysql://user:pass@host:port/dbname of the Manus (TiDB) database
 *   MANUS_DATABASE_SSL   optional, "false" to connect without TLS (default: TLS on, as TiDB Cloud needs)
 *   DATABASE_URL         the Railway database (target)
 *
 * No terminal? Set the Railway variable MANUS_DB_COPY to dry-run or copy and redeploy:
 * the app runs this script in the background on start and prints progress in the
 * deploy logs (lines start with [ManusDbCopy]). Remove the variable afterwards.
 *
 * What --copy does, for each table that exists in Manus:
 *   drops the Railway table, recreates it from Manus's CREATE TABLE, and copies every row.
 * Tables that exist only in Railway are left alone. Stop writes on the Manus app
 * (or do it at a quiet time) and point the Cloudflare Worker at Railway right after.
 */
import "dotenv/config";
import mysql from "mysql2/promise";

const COPY = process.argv.includes("--copy");
const BATCH = 500;

function connectionOptions(url, { ssl }) {
  const u = new URL(url);
  return {
    host: u.hostname,
    port: Number(u.port || 3306),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.replace(/^\//, "")),
    ssl: ssl ? { minVersion: "TLSv1.2", rejectUnauthorized: true } : undefined,
    // Keep values exactly as stored: no timezone shifts, no lossy number parsing.
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
    multipleStatements: false,
    connectTimeout: 30000,
  };
}

function toSqlValue(value) {
  if (value === null || value === undefined) return null;
  if (Buffer.isBuffer(value)) return value;
  // mysql2 parses JSON columns into objects; send them back as JSON text.
  if (typeof value === "object") return JSON.stringify(value);
  return value;
}

/** TiDB adds clauses MySQL doesn't accept; strip them from CREATE TABLE. */
function mysqlCompatibleDdl(ddl) {
  return ddl
    .replace(/\/\*T!\[[^\]]*\][^*]*\*\//g, "")
    .replace(/\s+AUTO_RANDOM(\(\d+(,\s*\d+)?\))?/gi, "")
    .replace(/\s+AUTO_ID_CACHE\s*=?\s*\d+/gi, "")
    .replace(/\s+SHARD_ROW_ID_BITS\s*=?\s*\d+/gi, "")
    .replace(/\s+PRE_SPLIT_REGIONS\s*=?\s*\d+/gi, "");
}

async function tableNames(conn, database) {
  const [rows] = await conn.query(
    "SELECT TABLE_NAME AS name FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME",
    [database],
  );
  return rows.map(r => r.name);
}

async function rowCount(conn, table) {
  const [[row]] = await conn.query(`SELECT COUNT(*) AS n FROM \`${table}\``);
  return Number(row.n);
}

async function main() {
  const sourceUrl = process.env.MANUS_DATABASE_URL;
  const targetUrl = process.env.DATABASE_URL;
  if (!sourceUrl) throw new Error("MANUS_DATABASE_URL is not set (the Manus database connection string).");
  if (!targetUrl) throw new Error("DATABASE_URL is not set (the Railway database).");

  const sourceOpts = connectionOptions(sourceUrl, { ssl: process.env.MANUS_DATABASE_SSL?.toLowerCase() !== "false" });
  const targetOpts = connectionOptions(targetUrl, { ssl: false });
  if (sourceOpts.host === targetOpts.host && sourceOpts.database === targetOpts.database) {
    throw new Error("MANUS_DATABASE_URL and DATABASE_URL point at the same database. Nothing to copy.");
  }

  console.log(`${COPY ? "COPY" : "DRY RUN"}: ${sourceOpts.host}/${sourceOpts.database} (Manus) -> ${targetOpts.host}/${targetOpts.database} (Railway)`);
  const source = await mysql.createConnection(sourceOpts);
  const target = await mysql.createConnection(targetOpts);

  try {
    const sourceTables = await tableNames(source, sourceOpts.database);
    const targetTables = new Set(await tableNames(target, targetOpts.database));
    console.log(`Manus has ${sourceTables.length} tables; Railway has ${targetTables.size}.`);

    if (!COPY) {
      let total = 0;
      for (const table of sourceTables) {
        const n = await rowCount(source, table);
        total += n;
        const there = targetTables.has(table) ? `${await rowCount(target, table)} rows in Railway` : "missing in Railway";
        console.log(`  ${table}: ${n} rows in Manus, ${there}`);
      }
      const onlyRailway = [...targetTables].filter(t => !sourceTables.includes(t));
      if (onlyRailway.length) console.log(`Only in Railway (left untouched by --copy): ${onlyRailway.join(", ")}`);
      console.log(`Dry run done: ${total} rows in Manus would be copied. Set MANUS_DB_COPY=copy to do it.`);
      return;
    }

    await target.query("SET FOREIGN_KEY_CHECKS = 0");
    await target.query("SET SESSION sql_mode = 'NO_AUTO_VALUE_ON_ZERO'");
    let copied = 0;
    const problems = [];
    for (const table of sourceTables) {
      const [[createRow]] = await source.query(`SHOW CREATE TABLE \`${table}\``);
      const ddl = mysqlCompatibleDdl(createRow["Create Table"]);
      await target.query(`DROP TABLE IF EXISTS \`${table}\``);
      try {
        await target.query(ddl);
      } catch (err) {
        problems.push(`${table}: could not create (${err.message})`);
        console.log(`  ${table}: COULD NOT CREATE: ${err.message}`);
        continue;
      }

      const [cols] = await source.query(`SHOW COLUMNS FROM \`${table}\``);
      const columns = cols.filter(c => !/VIRTUAL|STORED/i.test(c.Extra ?? "")).map(c => c.Field);
      const columnList = columns.map(c => `\`${c}\``).join(",");
      const expected = await rowCount(source, table);
      // Page in primary-key order so no row is skipped or read twice (TiDB has no stable default order).
      const primaryKey = cols.filter(c => c.Key === "PRI").map(c => `\`${c.Field}\``);
      const insertRows = async rows => {
        const values = rows.map(row => columns.map(c => toSqlValue(row[c])));
        for (let i = 0; i < values.length; i += BATCH) {
          await target.query(`INSERT INTO \`${table}\` (${columnList}) VALUES ?`, [values.slice(i, i + BATCH)]);
        }
      };
      if (!primaryKey.length) {
        const [rows] = await source.query(`SELECT ${columnList} FROM \`${table}\``);
        if (rows.length) await insertRows(rows);
      } else {
        const orderBy = primaryKey.join(",");
        let offset = 0;
        while (offset < expected) {
          const [rows] = await source.query(`SELECT ${columnList} FROM \`${table}\` ORDER BY ${orderBy} LIMIT ? OFFSET ?`, [BATCH, offset]);
          if (!rows.length) break;
          await insertRows(rows);
          offset += rows.length;
        }
      }
      const landed = await rowCount(target, table);
      copied += landed;
      const ok = landed === expected;
      if (!ok) problems.push(`${table}: ${expected} rows in Manus but ${landed} in Railway`);
      console.log(`  ${table}: ${landed}/${expected} rows${ok ? "" : "  <-- MISMATCH"}`);
    }
    await target.query("SET FOREIGN_KEY_CHECKS = 1");

    console.log(`Copied ${copied} rows across ${sourceTables.length} tables.`);
    if (problems.length) {
      console.log(`PROBLEMS (${problems.length}):`);
      for (const p of problems) console.log(`  ${p}`);
      process.exitCode = 1;
    } else {
      console.log("All tables match. Point the Cloudflare Worker at Railway now, then remove MANUS_DB_COPY.");
    }
  } finally {
    await source.end().catch(() => {});
    await target.end().catch(() => {});
  }
}

main().catch(err => {
  console.error(`Failed: ${err.message}`);
  process.exit(1);
});
