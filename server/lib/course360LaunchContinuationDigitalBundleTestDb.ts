import { getTableName, getTableColumns } from "drizzle-orm";
import { MySqlDialect, getTableConfig } from "drizzle-orm/mysql-core";
const dialect = new MySqlDialect();
/** Synthetic only. No connection. Schema defaults/required/enum/length/uniqueness, equality predicates, locks, serialization and rollback. */
export function digitalBundleTestDb(initial: Array<[any, any[]]>) {
  let store = new Map(initial.map(([table, rows]) => [getTableName(table), structuredClone(rows)]));
  let tail = Promise.resolve(); let active = false;
  const writes: any[] = [], locks: string[] = [];
  const db: any = {
    failTable: null, failUpdate: null, rows: (table: any) => store.get(getTableName(table)) ?? [], writes, locks,
    select: (selection?: any) => {
      let table: any, condition: any, limit = Infinity, locked = false;
      const run = () => {
        if (locked) { if (!active) throw new Error("Locking query outside synthetic transaction"); locks.push(getTableName(table)); }
        const rows = db.rows(table).filter((r: any) => matches(table, r, condition)).slice(0, limit);
        return selection ? rows.map((r: any) => Object.fromEntries(Object.entries(selection).map(([key, c]: any) => [key, r[property(table, c.name)]]))) : rows;
      };
      const chain: any = { from: (t: any) => (table = t, chain), where: (p: any) => (condition = p, chain), for: (mode: string) => { if (mode !== "update") throw new Error("Unsupported lock"); locked = true; return chain; }, limit: (n: number) => (limit = n, chain), orderBy: () => chain, then: (ok: any, bad: any) => Promise.resolve().then(run).then(ok, bad) };
      return chain;
    },
    insert: (table: any) => ({ values: (values: any) => {
      let duplicate = false, result: any;
      const run = () => {
        if (result) return result;
        if (db.failTable === table) throw new Error("Injected synthetic insert failure");
        const config = getTableConfig(table); const columns = getTableColumns(table); const rows = db.rows(table);
        const row: any = {};
        for (const [key, c] of Object.entries(columns) as Array<[string, any]>) {
          let value = values[key];
          if (value === undefined) value = c.autoIncrement ? Math.max(0, ...rows.map((r: any) => r[key] ?? 0)) + 1 : c.default !== undefined ? typeof c.default === "object" ? new Date() : c.default : null;
          if (c.notNull && value == null) throw new Error(`Required synthetic column ${getTableName(table)}.${key}`);
          if (c.enumValues && value != null && !c.enumValues.includes(value)) throw new Error("Synthetic enum mismatch");
          if (c.length && typeof value === "string" && value.length > c.length) throw new Error("Synthetic length mismatch");
          row[key] = value;
        }
        for (const key of Object.keys(values)) if (!(key in columns)) throw new Error(`Unknown synthetic column ${key}`);
        const identities: any[][] = [Object.values(columns).filter((c: any) => c.primary), ...config.indexes.filter((i: any) => i.config.unique).map((i: any) => i.config.columns)];
        const prior = rows.find((r: any) => identities.some(cols => cols.length && cols.every(c => row[property(table, c.name)] != null && row[property(table, c.name)] === r[property(table, c.name)])));
        if (prior) { if (!duplicate) throw new Error("Synthetic uniqueness conflict"); return result = [{ id: prior.id }]; }
        rows.push(row); store.set(getTableName(table), rows); writes.push({ kind: "insert", table: getTableName(table), values: structuredClone(row) });
        return result = [{ id: row.id }];
      };
      const chain: any = { onDuplicateKeyUpdate: (input: any) => { if (Object.keys(input.set).join() !== "id") throw new Error("Only immutable ID upsert supported"); duplicate = true; return chain; }, $returningId: () => Promise.resolve().then(run), then: (ok: any, bad: any) => Promise.resolve().then(run).then(ok, bad) };
      return chain;
    } }),
    update: (table: any) => ({ set: (values: any) => ({ where: async (condition: any) => {
      if (db.failUpdate === table) throw new Error("Injected synthetic update failure");
      const rows = db.rows(table).filter((r: any) => matches(table, r, condition));
      for (const row of rows) { for (const key of Object.keys(values)) if (!(key in getTableColumns(table))) throw new Error(`Unknown update column ${key}`); Object.assign(row, values); writes.push({ kind: "update", table: getTableName(table), values: structuredClone(values) }); }
      return [{ affectedRows: rows.length }];
    } }) }),
    transaction: async (fn: any) => {
      const wait = tail; let release!: () => void; tail = new Promise<void>(resolve => release = resolve); await wait;
      if (active) throw new Error("Nested synthetic transaction is unsupported"); active = true;
      const before = structuredClone(store), count = writes.length;
      try { return await fn(db); } catch (e) { store = before; writes.splice(count); throw e; } finally { active = false; release(); }
    },
  };
  function property(table: any, name: string): string { const key = Object.entries(getTableColumns(table)).find(([, c]: any) => c.name === name)?.[0]; if (!key) throw new Error(`Unknown predicate column ${name}`); return key; }
  function matches(table: any, row: any, predicate: any) {
    if (!predicate) return true;
    const q = dialect.sqlToQuery(predicate); const clauses = [...q.sql.matchAll(/`[^`]+`\.`([^`]+)` = \?/g)];
    if (clauses.length !== q.params.length || /\bor\b/i.test(q.sql)) throw new Error(`Unsupported synthetic predicate ${q.sql}`);
    return clauses.every((m, i) => row[property(table, m[1])] === q.params[i]);
  }
  return db;
}
