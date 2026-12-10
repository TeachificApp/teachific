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
    const blocked: string[] = [];
    let imported = 0;
    for (const t of tables) {
      const cols = await targetColumns(conn, t.table);
      if (!cols) {
        blocked.push(`${t.table}: table does not exist in Railway (${t.approxRows} rows not imported)`);
        continue;
      }
      const missing = t.columns.filter(c => !cols.includes(c));
      if (missing.length) {
        blocked.push(`${t.table}: Railway is missing column(s) ${missing.join(", ")} (${t.approxRows} rows not imported)`);
        continue;
      }
      const before = await count(conn, t.table);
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
  } finally {
    await conn.end().catch(() => {});
  }
  return { ok, report: out.join("\n") };
}
