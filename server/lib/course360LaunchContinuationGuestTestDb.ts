import { getTableConfig } from "drizzle-orm/mysql-core";
import { getTableName } from "drizzle-orm";
import { course360LaunchCorrectiveSecurityTestDb } from "../course360LaunchCorrectiveSecurityTestDb";

/** Test-only; no SQL connection. Retains actual Drizzle predicate evaluation,
 * transaction rollback/current-read traces and strict schema/unique constraints. */
export function guestTestDb() {
  const db = course360LaunchCorrectiveSecurityTestDb(), original = db.insert;
  db.insert = (table: any) => ({ values: (input: any) => {
    const config = getTableConfig(table), values = { ...input };
    for (const column of config.columns) {
      const key = Object.keys(table).find(key => table[key] === column)!;
      if (values[key] === undefined && column.default !== undefined && (typeof column.default !== "object" || column.default instanceof Date)) values[key] = column.default;
      if (column.notNull && !(column as any).autoIncrement && column.default === undefined && values[key] == null) throw new Error(`Required fixture column ${getTableName(table)}.${key}`);
      const length = (column as any).length;
      if (typeof values[key] === "string" && length && values[key].length > length) throw new Error(`Fixture column length ${key}`);
      const enums = (column as any).enumValues;
      if (enums?.length && values[key] != null && !enums.includes(values[key])) throw new Error(`Fixture enum ${key}`);
    }
    const constraints = config.indexes.filter(index => index.config.unique).map(index => index.config.columns);
    constraints.push(...config.columns.filter(column => column.isUnique).map(column => [column]));
    const conflicts = () => constraints.some(columns => {
      const keys = columns.map(column => Object.keys(table).find(key => table[key] === column)!);
      if (keys.some(key => values[key] == null)) return false;
      return db.rows(table).some((row: any) => keys.every(key => row[key] === values[key]));
    });
    const underlying = original(table).values(values);
    return { then: (resolve: any, reject: any) => Promise.resolve().then(() => { if (conflicts()) throw new Error("Duplicate unique fixture identity"); return underlying; }).then(resolve, reject), onDuplicateKeyUpdate: (options: any) => underlying.onDuplicateKeyUpdate(options) };
  } });
  return db;
}
