/**
 * One-time import of a Manus database export (a data-only mysqldump .sql file)
 * into the Railway database. Used through /__manus-import (see server/_core/manusImportRoute.ts).
 *
 * The export only has INSERT statements, so the Railway tables must already exist.
 * For each table in the file: if every column it inserts exists in Railway, the
 * table's Railway rows are replaced by the file's rows inside a transaction
 * (so a failure leaves that table as it was). Tables that can't be imported are
 * reported and left untouched. Tables not in the file are not touched.
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import mysql from "mysql2/promise";

type TableStatements = { table: string; columns: string[]; statements: string[]; approxRows: number };

const INSERT_RE = /^INSERT INTO `([^`]+)` \(([^)]*)\) VALUES /;

export function parseDump(sql: string): TableStatements[] {
  const byTable = new Map<string, TableStatements>();
  for (const rawLine of sql.split("\n")) {
    const line = rawLine.replace(/\r$/, "");
    const m = INSERT_RE.exec(line);
    if (!m || !line.endsWith(";")) continue;
    const table = m[1];
    const columns = m[2].split(",").map(c => c.trim().replace(/^`|`$/g, ""));
    let entry = byTable.get(table);
    if (!entry) {
      entry = { table, columns, statements: [], approxRows: 0 };
      byTable.set(table, entry);
    }
    for (const c of columns) if (!entry.columns.includes(c)) entry.columns.push(c);
    entry.statements.push(line);
    entry.approxRows += line.split("),(").length;
  }
  return [...byTable.values()];
}

async function targetColumns(conn: mysql.Connection, table: string): Promise<string[] | null> {
  const [rows] = await conn.query<any[]>(
    "SELECT COLUMN_NAME AS c FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?",
    [table],
  );
  return rows.length ? rows.map(r => r.c as string) : null;
}

async function count(conn: mysql.Connection, table: string): Promise<number> {
  const [[row]] = await conn.query<any[]>(`SELECT COUNT(*) AS n FROM \`${table}\``);
  return Number(row.n);
}


type SchemaTable = { table: string; create: string; columns: Map<string, string> };

/** Read the generated full schema: CREATE TABLE statements (with their column definitions) and CREATE INDEX statements. */
/** MySQL identifiers max out at 64 characters; drizzle can generate longer constraint names. */
function shortenLongIdentifiers(sql: string) {
  return sql.replace(/(CONSTRAINT|INDEX) `([^`]{65,})`/g, (_m, kind, name) =>
    `${kind} \`${name.slice(0, 54)}_${crypto.createHash("sha1").update(name).digest("hex").slice(0, 8)}\``);
}

/** MySQL only accepts a default on TEXT/BLOB/JSON columns as an expression: DEFAULT '[]' -> DEFAULT ('[]'). */
function textDefaultsAsExpressions(sql: string) {
  return sql.replace(/\b((?:tiny|medium|long)?text|(?:tiny|medium|long)?blob|json)((?: NOT NULL)?) DEFAULT ('(?:[^'\\]|\\.)*')/gi, "$1$2 DEFAULT ($3)");
}

export function loadSchema(file = path.resolve(process.cwd(), "server/lib/course360-full-schema.sql")) {
  const text = fs.readFileSync(file, "utf8").replace(/^--(?!>).*$/gm, "");
  const tables = new Map<string, SchemaTable>();
  const indexes: { table: string; sql: string }[] = [];
  for (const raw of text.split("--> statement-breakpoint")) {
    const stmt = shortenLongIdentifiers(raw.trim().replace(/;$/, ""));
    const create = /^CREATE TABLE `([^`]+)` \(/.exec(stmt);
    if (create) {
      const columns = new Map<string, string>();
      for (const line of stmt.split("\n")) {
        const col = /^\t`([^`]+)` (.+?),?$/.exec(line);
        if (col) columns.set(col[1], col[2]);
      }
      tables.set(create[1], { table: create[1], create: textDefaultsAsExpressions(stmt), columns: new Map([...columns].map(([c, d]) => [c, textDefaultsAsExpressions(d)])) });
      continue;
    }
    const index = /^CREATE (?:UNIQUE )?INDEX `[^`]+` ON `([^`]+)`/.exec(stmt);
    if (index) indexes.push({ table: index[1], sql: stmt });
  }
  return { tables, indexes };
}

/**
 * Bring the Railway database up to the app's schema without touching data:
 * create tables that don't exist, and add columns that existing tables lack.
 * Nothing is dropped or altered.
 */
async function syncSchema(conn: mysql.Connection, apply: boolean, say: (l: string) => void) {
  const { tables, indexes } = loadSchema();
  const [existingRows] = await conn.query<any[]>(
    "SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE()",
  );
  const existing = new Map<string, Set<string>>();
  for (const r of existingRows) {
    if (!existing.has(r.t)) existing.set(r.t, new Set());
    existing.get(r.t)!.add(r.c);
  }
  const created: string[] = [];
  const added: string[] = [];
  const failed: string[] = [];
  for (const t of tables.values()) {
    const have = existing.get(t.table);
    if (!have) {
      if (apply) {
        try { await conn.query(t.create); } catch (err: any) { failed.push(`create ${t.table}: ${err?.sqlMessage ?? err?.message}`); continue; }
      }
      created.push(t.table);
      continue;
    }
    for (const [col, def] of t.columns) {
      if (have.has(col) || /AUTO_INCREMENT/i.test(def)) continue;
      if (apply) {
        try { await conn.query(`ALTER TABLE \`${t.table}\` ADD COLUMN \`${col}\` ${def}`); } catch (err: any) { failed.push(`add ${t.table}.${col}: ${err?.sqlMessage ?? err?.message}`); continue; }
      }
      added.push(`${t.table}.${col}`);
    }
  }
  if (apply) {
    for (const idx of indexes) {
      if (!created.includes(idx.table)) continue;
      try { await conn.query(idx.sql); } catch (err: any) { failed.push(`index on ${idx.table}: ${err?.sqlMessage ?? err?.message}`); }
    }
  }
  say(`Schema: ${apply ? "created" : "would create"} ${created.length} missing tables and ${apply ? "added" : "would add"} ${added.length} missing columns (nothing is dropped).`);
  if (failed.length) {
    say(`Schema problems (${failed.length}):`);
    for (const f of failed) say(`  ${f}`);
  }
  return { tables, created: new Set(created), failed };
}

/** Only create missing tables and columns; leaves every row as it is. */
export async function runSchemaSyncOnly(opts: { databaseUrl: string; log?: (line: string) => void }) {
  const out: string[] = [];
  const say = (line: string) => { out.push(line); opts.log?.(line); };
  const conn = await mysql.createConnection({ uri: opts.databaseUrl, multipleStatements: false });
  try {
    const { failed } = await syncSchema(conn, true, say);
    return { ok: failed.length === 0, report: out.join("\n") };
  } finally {
    await conn.end().catch(() => {});
  }
}

export async function runManusSqlImport(sql: string, opts: { apply: boolean; databaseUrl: string; log?: (line: string) => void }) {
  const out: string[] = [];
  const say = (line: string) => { out.push(line); opts.log?.(line); };
  const tables = parseDump(sql);
  if (!tables.length) {
    say("No INSERT statements found. Is this the Manus .sql export?");
    return { ok: false, report: out.join("\n") };
  }

  const conn = await mysql.createConnection({ uri: opts.databaseUrl, multipleStatements: false });
  let ok = true;
  try {
    await conn.query("SET NAMES utf8mb4");
    await conn.query("SET SESSION time_zone = '+00:00'");
    await conn.query("SET SESSION sql_mode = 'NO_AUTO_VALUE_ON_ZERO'");
    await conn.query("SET SESSION foreign_key_checks = 0");
    await conn.query("SET SESSION unique_checks = 0");

    say(`${opts.apply ? "IMPORT" : "DRY RUN"}: ${tables.length} tables with data in the file.`);
    const schema = await syncSchema(conn, opts.apply, say);
    const blocked: string[] = [];
    let imported = 0;
    for (const t of tables) {
      let cols = await targetColumns(conn, t.table);
      const willBeCreated = !opts.apply && schema.created.has(t.table);
      if (!cols && willBeCreated) cols = [...schema.tables.get(t.table)!.columns.keys()];
      if (!cols && !opts.apply) {
        // A table the app doesn't define (e.g. Manus's own migration log) is created with text columns.
        say(`  ${t.table}: not in the app's schema, will be created with text columns (~${t.approxRows} rows)`);
        continue;
      }
      if (!cols) {
        const defs = t.columns.map(c => `\`${c}\` longtext NULL`).join(", ");
        await conn.query(`CREATE TABLE \`${t.table}\` (${defs})`);
        cols = [...t.columns];
      }
      const schemaCols = schema.tables.get(t.table)?.columns;
      const missing = t.columns.filter(c => !cols!.includes(c) && !(!opts.apply && schemaCols?.has(c)));
      if (missing.length) {
        // Columns the file has but the app's schema doesn't: keep the data in text columns.
        if (!opts.apply) say(`  ${t.table}: extra column(s) ${missing.join(", ")} will be added as text`);
        else for (const c of missing) await conn.query(`ALTER TABLE \`${t.table}\` ADD COLUMN \`${c}\` longtext NULL`);
      }
      const before = willBeCreated ? 0 : await count(conn, t.table);
      if (!opts.apply) {
        say(`  ${t.table}: ~${t.approxRows} rows in file, ${before} in Railway now - ready`);
        continue;
      }
      try {
        await conn.beginTransaction();
        await conn.query(`DELETE FROM \`${t.table}\``);
        for (const stmt of t.statements) await conn.query(stmt);
        await conn.commit();
        const after = await count(conn, t.table);
        imported++;
        say(`  ${t.table}: ${after} rows (was ${before})`);
      } catch (err: any) {
        await conn.rollback().catch(() => {});
        ok = false;
        blocked.push(`${t.table}: import failed and was rolled back (${err?.sqlMessage ?? err?.message ?? err})`);
      }
    }
    if (blocked.length) {
      ok = false;
      say(`NOT IMPORTED (${blocked.length}):`);
      for (const b of blocked) say(`  ${b}`);
    }
    say(opts.apply
      ? `Done: ${imported} of ${tables.length} tables imported.`
      : `Dry run done: ${tables.length - blocked.length} of ${tables.length} tables can be imported. Nothing was changed.`);
    if (schema.failed.length) ok = false;
  } finally {
    await conn.end().catch(() => {});
  }
  return { ok, report: out.join("\n") };
}
