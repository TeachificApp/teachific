import { getTableName } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";

/** No connection, configuration or provider calls. Strict generated-predicate
 * adapter with queued commit/rollback and observable locking current reads.
 * This models interleavings, not InnoDB deadlock/isolation certification. */
export function course360LaunchCorrectiveSecurityTestDb() {
  const dialect = new MySqlDialect();
  let tables: Record<string, any[]> = {}, tail = Promise.resolve();
  const locks: Array<{ table: string; ids: number[] }> = [];
  let beforeTransaction: (() => void | Promise<void>) | undefined;
  let transactionCount = 0;
  let inside = false;
  let failure: ((operation: string, table: string) => void) | undefined;
  const bucket = (table: any) => tables[getTableName(table)] ??= [];
  function matches(table: any, row: any, condition: any): boolean {
    if (!condition) return true;
    const query = dialect.sqlToQuery(condition);
    const tokens = query.sql.match(/`[^`]+`\.`[^`]+`|\?|\(|\)|\band\b|\bor\b|\bis\b|\bnull\b|=|>/g) ?? [];
    let cursor = 0, parameter = 0;
    function atom(): boolean {
      if (tokens[cursor] === "(") { cursor++; const result = disjunction(); if (tokens[cursor++] !== ")") throw new Error("Bad fixture SQL group"); return result; }
      const column = tokens[cursor++]?.match(/\.`([^`]+)`$/)?.[1];
      const key = Object.keys(table).find(key => table[key]?.name === column);
      if (!key) throw new Error(`Unsupported fixture SQL ${query.sql}`);
      const value = row[key], operator = tokens[cursor++];
      if (operator === "is") { if (tokens[cursor++] !== "null") throw new Error("Unsupported null predicate"); return value == null; }
      if (tokens[cursor++] !== "?") throw new Error("Unsupported fixture operand");
      const target: any = query.params[parameter++];
      if (operator === "=") return value === target;
      if (operator === ">") return value != null && (value instanceof Date ? value.getTime() > new Date(String(target).replace(" ", "T") + (String(target).includes("Z") ? "" : "Z")).getTime() : value > target);
      throw new Error(`Unsupported fixture operator ${operator}`);
    }
    function conjunction(): boolean { let result = atom(); while (tokens[cursor] === "and") { cursor++; const next = atom(); result = result && next; } return result; }
    function disjunction(): boolean { let result = conjunction(); while (tokens[cursor] === "or") { cursor++; const next = conjunction(); result = result || next; } return result; }
    const result = disjunction();
    if (cursor !== tokens.length || parameter !== query.params.length) throw new Error(`Incomplete fixture SQL ${query.sql}`);
    return result;
  }
  function patch(row: any, values: any) { for (const [key, value] of Object.entries(values)) row[key] = value && typeof value === "object" && "queryChunks" in value ? (row[key] ?? 0) + 1 : value; }
  const db: any = {
    rows: bucket, locks,
    get transactionCount() { return transactionCount; },
    get insideTransaction() { return inside; },
    seed(table: any, rows: any[]) { tables[getTableName(table)] = structuredClone(rows); },
    beforeTransaction(work?: () => void | Promise<void>) { beforeTransaction = work; },
    fail(work?: typeof failure) { failure = work; },
    async transaction(work: any) {
      const previous = tail; let release!: () => void; tail = new Promise(resolve => { release = resolve; }); await previous;
      const hook = beforeTransaction; beforeTransaction = undefined; if (hook) await hook();
      const backup = structuredClone(tables); transactionCount++; inside = true;
      try { return await work(db); } catch (error) { tables = backup; throw error; } finally { inside = false; release(); }
    },
    select(projection?: any) {
      let table: any, condition: any, limit = Infinity, locking = false;
      const chain: any = {
        from(value: any) { table = value; return chain; }, where(value: any) { condition = value; return chain; },
        limit(value: number) { limit = value; return chain; }, orderBy() { return chain; },
        for() { locking = true; return chain; },
        then(resolve: any, reject: any) { return Promise.resolve().then(() => {
          failure?.("select", getTableName(table));
          const rows = bucket(table).filter(row => matches(table, row, condition)).sort((a, b) => (a.id ?? 0) - (b.id ?? 0)).slice(0, limit);
          if (locking) locks.push({ table: getTableName(table), ids: rows.map(row => row.id) });
          return rows.map(row => projection ? Object.fromEntries(Object.entries(projection).map(([key, column]) => [key, row[Object.keys(table).find(key => table[key] === column)!]])) : structuredClone(row));
        }).then(resolve, reject); },
      };
      return chain;
    },
    insert(table: any) { return { values(values: any) {
      const apply = (duplicate?: any) => {
        failure?.("insert", getTableName(table));
        const list = bucket(table), key = Object.keys(table).find(key => table[key]?.primary)!;
        const entry = { ...values };
        if (!(key in entry) && table[key]?.autoIncrement) entry[key] = Math.max(0, ...list.map(row => row[key] ?? 0)) + 1;
        const existing = list.find(row => row[key] === entry[key] || (getTableName(table) === "users" && entry.openId && row.openId === entry.openId));
        if (existing) { if (!duplicate) throw new Error("Duplicate fixture key"); patch(existing, duplicate.set); return [{ affectedRows: 1 }]; }
        const name = getTableName(table);
        const defaults = name === "course360_auth_state" ? { revision: 0, revokedBefore: null, mailboxPending: false } : name === "course360_auth_tokens" ? { usedAt: null, revokedAt: null } : { revokedAt: null };
        list.push({ ...defaults, ...structuredClone(entry) }); return [{ affectedRows: 1 }];
      };
      return { then: (resolve: any, reject: any) => Promise.resolve().then(() => apply()).then(resolve, reject), onDuplicateKeyUpdate: (options: any) => Promise.resolve().then(() => apply(options)) };
    } }; },
    update(table: any) { return { set(values: any) { return { where: async (condition: any) => {
      failure?.("update", getTableName(table)); let count = 0;
      for (const row of bucket(table)) if (matches(table, row, condition)) { patch(row, values); count++; }
      return [{ affectedRows: count }];
    } }; } }; },
    delete(table: any) { return { where: async (condition: any) => {
      failure?.("delete", getTableName(table)); const before = bucket(table); tables[getTableName(table)] = before.filter(row => !matches(table, row, condition));
      return [{ affectedRows: before.length - bucket(table).length }];
    } }; },
  };
  return db;
}
