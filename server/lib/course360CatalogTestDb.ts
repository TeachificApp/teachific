import { getTableColumns, getTableName } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { createHash } from "node:crypto";
import * as schema from "../../drizzle/schema";
import * as extra from "./funnel360Tables";

/** Test-only SQL adapter: applies actual generated predicates/projections, joins,
 * transaction serialization and rollback. It has no network or real DB path. */
export function course360CatalogTestDb() {
  const dialect = new MySqlDialect();
  const tables = Object.values({ ...schema, ...extra }).filter(value => { try { getTableName(value as any); return true; } catch { return false; } });
  const name = (table: any) => getTableName(table);
  const col = (table: string, physical: string) => {
    const source = tables.find(value => name(value) === table);
    if (!source) throw new Error(`Unknown test table ${table}`);
    const entry = Object.entries(getTableColumns(source as any)).find(([, value]: any) => value.name === physical);
    if (!entry) throw new Error(`Unknown test column ${table}.${physical}`);
    return entry[0];
  };
  const get = (env: any, table: string, field: string) => env[table]?.[col(table, field)];
  function matches(condition: any, env: any) {
    if (!condition) throw new Error("Unscoped test query forbidden");
    const q = dialect.sqlToQuery(condition); let index = 0; const results: boolean[] = [];
    const pattern = /`([^`]+)`\.`([^`]+)`\s*(=\s*(\?|`[^`]+`\.`[^`]+`)|in\s*\(([^)]*)\)|like\s*\?|is null)/gi;
    const rest = q.sql.replace(pattern, (_, table, field, operator, rhs, inside) => {
      const left = get(env, table, field); let result: boolean;
      if (/^in/i.test(operator)) { const count = (inside.match(/\?/g) ?? []).length; result = q.params.slice(index, index += count).includes(left); }
      else if (/^like/i.test(operator)) { const raw = String(q.params[index++]); const search = raw.slice(1, -1).replace(/\\([\\%_])/g, "$1"); result = String(left).includes(search); }
      else if (/^is null/i.test(operator)) result = left == null;
      else if (rhs === "?") result = left === q.params[index++];
      else { const other = /`([^`]+)`\.`([^`]+)`/.exec(rhs)!; result = left === get(env, other[1], other[2]); }
      results.push(result); return "";
    }).replace(/\band\b|[()\s]/gi, "");
    if (rest || !results.length || index !== q.params.length) throw new Error(`Unsupported test SQL ${q.sql}`);
    return results.every(Boolean);
  }
  function project(value: any, env: any) {
    if (value?.table && value?.name) return get(env, name(value.table), value.name);
    const q = dialect.sqlToQuery(value);
    const column = /`([^`]+)`\.`([^`]+)`/.exec(q.sql);
    if (!column) throw new Error("Unknown test projection");
    const text = String(get(env, column[1], column[2]) ?? "");
    if (/SHA2/i.test(q.sql)) return createHash("sha256").update(text).digest("hex");
    if (/LEFT/i.test(q.sql)) return text.slice(0, Number(/,\s*(\d+)\s*\)/.exec(q.sql)?.[1]));
    throw new Error(`Unsupported test projection ${q.sql}`);
  }
  let queue = Promise.resolve(); let txId = 0; let nextId = 1000;
  const state = { rows: new Map<any, any[]>(), reads: [] as any[], writes: [] as any[], failOn: "", beforeTransaction: undefined as undefined | (() => void) };
  function make(transaction = 0): any {
    return {
      ...state, seed(table: any, entries: any[]) { state.rows.set(table, structuredClone(entries)); },
      select(projection: any) {
        let table: any, condition: any, limit = Infinity, locked = false; const joins: any[] = [];
        const query: any = {
          from(value: any) { table = value; return query; }, where(value: any) { condition = value; return query; },
          innerJoin(value: any, on: any) { joins.push({ table: value, on }); return query; },
          orderBy() { return query; }, limit(value: number) { limit = value; return query; },
          for(mode: string) { if (mode !== "update" || !transaction) throw new Error("Lock outside transaction"); locked = true; return query; },
          then(resolve: any, reject: any) { return Promise.resolve().then(() => {
            let envs = (state.rows.get(table) ?? []).map(row => ({ [name(table)]: row }));
            for (const join of joins) envs = envs.flatMap(env => (state.rows.get(join.table) ?? []).map(row => ({ ...env, [name(join.table)]: row })).filter(env => matches(join.on, env)));
            const filtered = envs.filter(env => matches(condition, env)).slice(0, limit);
            state.reads.push({ table: name(table), sql: dialect.sqlToQuery(condition), projection: projection && Object.keys(projection), locked, transaction, joins: joins.map(j => name(j.table)) });
            if (!projection && table !== extra.funnel360DraftRequests) throw new Error("Full-row content read forbidden");
            return filtered.map(env => projection ? Object.fromEntries(Object.entries(projection).map(([alias, value]) => [alias, project(value, env)])) : structuredClone(env[name(table)]));
          }).then(resolve, reject); },
        }; return query;
      },
      insert(table: any) { return { values: async (value: any) => {
        if (!transaction) throw new Error("Write outside transaction");
        if (state.failOn === name(table)) throw new Error("Injected insertion failure");
        const row = structuredClone(value); const insertId = ++nextId;
        if (getTableColumns(table).id) row.id = insertId;
        if (table === extra.funnel360DraftRequests) { if ((state.rows.get(table) ?? []).some(x => x.orgId === row.orgId && x.requestId === row.requestId)) throw new Error("Duplicate reservation"); row.funnelId = null; row.pageIdsJson = null; }
        state.rows.set(table, [...(state.rows.get(table) ?? []), row]); state.writes.push({ operation: "insert", table: name(table), value: row, transaction });
        return [{ insertId, affectedRows: 1 }];
      } }; },
      update(table: any) {
        if (table !== extra.funnel360DraftRequests || !transaction) throw new Error("Existing content update forbidden");
        return { set: (value: any) => ({ where: async (condition: any) => {
          let affectedRows = 0;
          for (const row of state.rows.get(table) ?? []) if (matches(condition, { [name(table)]: row })) { Object.assign(row, value); affectedRows++; }
          state.writes.push({ operation: "update", table: name(table), value, sql: dialect.sqlToQuery(condition), transaction });
          return [{ affectedRows }];
        } }) };
      },
      delete() { throw new Error("Delete forbidden"); }, execute() { throw new Error("Raw DB operations forbidden"); },
      async transaction(callback: any) {
        let release!: () => void; const turn = new Promise<void>(resolve => { release = resolve; }); const previous = queue; queue = previous.then(() => turn); await previous;
        state.beforeTransaction?.(); const snapshot = new Map([...state.rows].map(([table, rows]) => [table, structuredClone(rows)])); const writeLength = state.writes.length;
        try { return await callback(make(++txId)); }
        catch (error) { state.rows.clear(); for (const [table, rows] of snapshot) state.rows.set(table, rows); state.writes.splice(writeLength); throw error; }
        finally { release(); }
      },
    };
  }
  // Clone row data only: Drizzle table identities must remain original map keys.
  const db = make(); db.state = state;
  return db;
}
