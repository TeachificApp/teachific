import { getTableName, sql, type Table } from "drizzle-orm";
import type { MySqlTable } from "drizzle-orm/mysql-core";
import type { Course360PaymentDb } from "./course360PaymentLedger";

export type Course360LaunchSchemaContract = { tables: readonly MySqlTable[]; binaryIdentity?: boolean; indexes?: Record<string, readonly string[]>; indexColumns?: Record<string, Record<string, readonly string[]>> };
/** Caller supplies an existing connection; SELECT LIMIT 0 and information_schema only. Never executes migration SQL. */
export async function probeCourse360LaunchSchema(db: Course360PaymentDb | null, contract: Course360LaunchSchemaContract): Promise<boolean> {
  if (!db || contract.tables.length === 0) return false;
  const names = contract.tables.map(getTableName);
  for (const table of contract.tables) await db.select().from(table).limit(0);
  const result = await db.execute(sql`SELECT TABLE_NAME AS tableName, ENGINE AS engine, TABLE_COLLATION AS collationName FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (${sql.join(names.map(name => sql`${name}`), sql`,`)})`);
  const rows = result[0] as unknown as Array<{ tableName: string; engine: string; collationName: string }>;
  if (!Array.isArray(rows) || rows.length !== names.length || names.some(name => !rows.some(row => row.tableName === name && row.engine === "InnoDB" && (!contract.binaryIdentity || row.collationName?.endsWith("_bin"))))) return false;
  if (contract.indexes) {
    const indexes = await db.execute(sql`SELECT TABLE_NAME AS tableName, INDEX_NAME AS indexName, NON_UNIQUE AS nonUnique, COLUMN_NAME AS columnName, SEQ_IN_INDEX AS sequenceNumber, SUB_PART AS prefixLength FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (${sql.join(names.map(name => sql`${name}`), sql`,`)})`);
    const found = indexes[0] as unknown as Array<{ tableName: string; indexName: string; nonUnique: number; columnName: string; sequenceNumber: number; prefixLength: number | null }>;
    if (!Array.isArray(found) || Object.entries(contract.indexes).some(([name, expected]) => expected.some(indexName => !found.some(row => row.tableName === name && row.indexName === indexName && Number(row.nonUnique) === 0)))) return false;
    for (const [tableName, expectations] of Object.entries(contract.indexColumns ?? {})) {
      for (const [indexName, columns] of Object.entries(expectations)) {
        const index = found.filter(row => row.tableName === tableName && row.indexName === indexName).sort((a, b) => Number(a.sequenceNumber) - Number(b.sequenceNumber));
        if (index.length !== columns.length || index.some((row, position) => Number(row.nonUnique) !== 0 || row.prefixLength != null || row.columnName !== columns[position])) return false;
      }
    }
  }
  return true;
}
