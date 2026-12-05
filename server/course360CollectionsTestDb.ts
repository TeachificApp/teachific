import { getTableName } from "drizzle-orm";
import { getTableConfig, MySqlDialect } from "drizzle-orm/mysql-core";

/** Synthetic only. Strict actual Drizzle SQL predicates, schema writes, joins and rollback.
 * This does not emulate or certify production InnoDB isolation/deadlocks. */
export function collectionTestDb() {
  const dialect = new MySqlDialect();
  let tables: Record<string, any[]> = {};
  let inside = false;
  let failTable: string | undefined;
  let beforeRead: ((table: string, locked: boolean) => void) | undefined;
  let beforeTransaction: (() => void) | undefined;
  let beforeWrite: ((operation: string, table: string) => void) | undefined;
  const reads: Array<{ table: string; locked: boolean; inside: boolean; sql: string; params: unknown[] }> = [];
  const writes: Array<{ table: string; operation: string; values?: any; sql?: string }> = [];
  const rowKey = (table: any, column: string) => Object.keys(table).find(key => table[key]?.name === column)!;
  const rowBucket = (table: any) => tables[getTableName(table)] ??= [];
  function test(condition: any, env: Record<string, any>, tableObjects: Record<string, any>) {
    if (!condition) return true;
    const { sql, params } = dialect.sqlToQuery(condition);
    const tokens = sql.match(/`[^`]+`\.`[^`]+`|\?|\(|\)|\band\b|\bor\b|\bin\b|=|,/g) ?? [];
    let cursor = 0, parameter = 0;
    function value(): any {
      const token = tokens[cursor++];
      if (token === "?") return params[parameter++];
      const match = /^`([^`]+)`\.`([^`]+)`$/.exec(token);
      if (!match) throw new Error(`Unsupported fixture value: ${sql}`);
      return env[match[1]]?.[rowKey(tableObjects[match[1]], match[2])];
    }
    function equal(a: any, b: any) { return a === b || (typeof a === "boolean" && Number(a) === b) || (typeof b === "boolean" && a === Number(b)); }
    function atom(): boolean {
      if (tokens[cursor] === "(") { cursor++; const result = disjunction(); if (tokens[cursor++] !== ")") throw new Error("Fixture group mismatch"); return result; }
      const left = value(); const op = tokens[cursor++];
      if (op === "=") return equal(left, value());
      if (op === "in") {
        if (tokens[cursor++] !== "(") throw new Error("Fixture IN mismatch");
        const options = [value()]; while (tokens[cursor] === ",") { cursor++; options.push(value()); }
        if (tokens[cursor++] !== ")") throw new Error("Fixture IN mismatch");
        return options.some(option => equal(left, option));
      }
      throw new Error(`Unsupported fixture SQL: ${sql}`);
    }
    function conjunction(): boolean { let result = atom(); while (tokens[cursor] === "and") { cursor++; const next = atom(); result = result && next; } return result; }
    function disjunction(): boolean { let result = conjunction(); while (tokens[cursor] === "or") { cursor++; const next = conjunction(); result = result || next; } return result; }
    const result = disjunction();
    if (cursor !== tokens.length || parameter !== params.length) throw new Error(`Incomplete fixture SQL: ${sql}`);
    return result;
  }
  const db: any = {
    reads, writes,
    rows: rowBucket,
    seed(table: any, rows: any[]) { tables[getTableName(table)] = structuredClone(rows); },
    failTable(table?: string) { failTable = table; },
    beforeRead(hook?: typeof beforeRead) { beforeRead = hook; },
    beforeTransaction(hook?: typeof beforeTransaction) { beforeTransaction = hook; },
    beforeWrite(hook?: typeof beforeWrite) { beforeWrite = hook; },
    get insideTransaction() { return inside; },
    async transaction(work: any) {
      const hook = beforeTransaction; beforeTransaction = undefined; hook?.();
      if (inside) throw new Error("Nested fixture transaction unsupported");
      const saved = structuredClone(tables), prior = writes.length; inside = true;
      try { return await work(db); } catch (error) { tables = saved; writes.splice(prior); throw error; } finally { inside = false; }
    },
    select(projection?: any) {
      let table: any, condition: any, limit = Infinity, locked = false;
      const joins: Array<{ table: any; condition: any; left: boolean }> = [];
      let orders: any[] = [];
      const chain: any = {
        from(value: any) { table = value; return chain; },
        where(value: any) { condition = value; return chain; },
        leftJoin(value: any, on: any) { joins.push({ table: value, condition: on, left: true }); return chain; },
        innerJoin(value: any, on: any) { joins.push({ table: value, condition: on, left: false }); return chain; },
        limit(value: number) { limit = value; return chain; },
        orderBy(...values: any[]) { orders = values; return chain; },
        for(mode: string) { if (mode !== "update") throw new Error("Unexpected lock mode"); locked = true; return chain; },
        then(resolve: any, reject: any) { return Promise.resolve().then(() => {
          const name = getTableName(table); beforeRead?.(name, locked);
          const query = condition ? dialect.sqlToQuery(condition) : { sql: "", params: [] };
          reads.push({ table: name, locked, inside, ...query });
          if ([name, ...joins.map(join => getTableName(join.table))].includes(failTable!)) throw new Error("Synthetic table unavailable");
          const objects = Object.fromEntries([table, ...joins.map(join => join.table)].map(t => [getTableName(t), t]));
          let environments: Record<string, any>[] = rowBucket(table).map(row => ({ [name]: row }));
          for (const join of joins) environments = environments.flatMap(env => {
            const joined = rowBucket(join.table).map(row => ({ ...env, [getTableName(join.table)]: row })).filter(next => test(join.condition, next, objects));
            return joined.length ? joined : join.left ? [{ ...env, [getTableName(join.table)]: null }] : [];
          });
          environments = environments.filter(env => test(condition, env, objects));
          for (const order of [...orders].reverse()) {
            const { sql } = dialect.sqlToQuery(order), match = /`([^`]+)`\.`([^`]+)`/.exec(sql)!;
            if (!match) throw new Error("Unsupported fixture order");
            const key = rowKey(objects[match[1]], match[2]);
            environments.sort((a, b) => (a[match[1]]?.[key] ?? 0) - (b[match[1]]?.[key] ?? 0));
          }
          return environments.slice(0, limit).map(env => {
            if (!projection) return structuredClone(env[name]);
            return Object.fromEntries(Object.entries(projection).map(([key, column]: [string, any]) => {
              if (column?.table) return [key, env[getTableName(column.table)]?.[rowKey(column.table, column.name)]];
              return [key, structuredClone(env[getTableName(column)])];
            }));
          });
        }).then(resolve, reject); },
      };
      return chain;
    },
    insert(table: any) { return { values(input: any) {
      const apply = () => {
        const name = getTableName(table); if (name === failTable) throw new Error("Synthetic write failure");
        beforeWrite?.("insert", name);
        const config = getTableConfig(table), bucket = rowBucket(table);
        const ids: any[] = [];
        for (const value of Array.isArray(input) ? input : [input]) {
          const entry = { ...value };
          for (const key of Object.keys(entry)) if (!config.columns.some(column => table[key] === column)) throw new Error(`Unknown native fixture column: ${name}.${key}`);
          for (const column of config.columns) {
            const key = rowKey(table, column.name);
            if (entry[key] === undefined && (column as any).autoIncrement) entry[key] = Math.max(0, ...bucket.map(row => row[key] ?? 0)) + 1;
            if (entry[key] === undefined && column.default !== undefined) entry[key] = typeof column.default === "object" ? new Date("2026-01-01") : column.default;
            if (column.notNull && entry[key] == null) throw new Error(`Missing fixture column: ${name}.${key}`);
            if ((column as any).enumValues && entry[key] != null && !(column as any).enumValues.includes(entry[key])) throw new Error("Invalid fixture enum");
          }
          const pk = config.columns.find(column => column.primary)!;
          const pkKey = rowKey(table, pk.name);
          if (bucket.some(row => row[pkKey] === entry[pkKey])) throw new Error("Duplicate fixture primary key");
          bucket.push(structuredClone(entry)); ids.push({ [pkKey]: entry[pkKey] });
        }
        writes.push({ table: name, operation: "insert", values: structuredClone(input) });
        return ids;
      };
      return { $returningId: async () => apply(), then: (resolve: any, reject: any) => Promise.resolve().then(apply).then(resolve, reject) };
    } }; },
    update(table: any) { return { set(values: any) { return { where: async (condition: any) => {
      const name = getTableName(table); if (name === failTable) throw new Error("Synthetic write failure");
      beforeWrite?.("update", name);
      for (const key of Object.keys(values)) if (!table[key]?.name) throw new Error(`Unknown fixture update: ${name}.${key}`);
      rowBucket(table).filter(row => test(condition, { [name]: row }, { [name]: table })).forEach(row => Object.assign(row, values));
      writes.push({ table: name, operation: "update", values: structuredClone(values), sql: dialect.sqlToQuery(condition).sql });
    } }; } }; },
    delete(table: any) { return { where: async (condition: any) => {
      const name = getTableName(table); if (name === failTable) throw new Error("Synthetic delete failure");
      beforeWrite?.("delete", name);
      tables[name] = rowBucket(table).filter(row => !test(condition, { [name]: row }, { [name]: table }));
      writes.push({ table: name, operation: "delete", sql: dialect.sqlToQuery(condition).sql });
    } }; },
  };
  return db;
}
