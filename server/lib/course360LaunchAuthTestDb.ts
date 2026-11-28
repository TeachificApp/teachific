import { getTableName } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
/** Synthetic test-only adapter. Supports exactly the generated auth predicates;
 * unsupported SQL fails instead of silently ignoring security conditions. */
export function course360LaunchAuthTestDb() {
  const dialect = new MySqlDialect();
  let rows: Record<string, any[]> = {};
  const journal: Array<{ sql: string; params: unknown[] }> = [];
  let tail = Promise.resolve();
  function bucket(table: any) { return rows[getTableName(table)] ??= []; }
  function expression(table: any, row: any, condition: any): boolean {
    if (!condition) return true;
    const query = dialect.sqlToQuery(condition); journal.push(query);
    const tokens = query.sql.match(/`[^`]+`\.`[^`]+`|\?|\(|\)|\band\b|\bor\b|\bis\b|\bnull\b|=|>/g) ?? [];
    let cursor = 0, parameter = 0;
    function atom(): boolean {
      if (tokens[cursor] === "(") { cursor++; const result = disjunction(); if (tokens[cursor++] !== ")") throw new Error("Bad test SQL group"); return result; }
      const column = tokens[cursor++]?.match(/\.`([^`]+)`$/)?.[1];
      if (!column) throw new Error(`Unsupported test SQL: ${query.sql}`);
      const key = Object.keys(table).find(k => table[k]?.name === column);
      if (!key) throw new Error(`Unknown test column ${column}`);
      const value = row[key]; const operator = tokens[cursor++];
      if (operator === "is") { if (tokens[cursor++] !== "null") throw new Error("Unsupported null condition"); return value == null; }
      if (tokens[cursor++] !== "?") throw new Error("Unsupported test SQL operand");
      const target: any = query.params[parameter++];
      if (operator === "=") return value === target;
      if (operator === ">") return value != null && (value instanceof Date ? value.getTime() > new Date(String(target).replace(" ", "T") + (String(target).includes("Z") ? "" : "Z")).getTime() : value > target);
      throw new Error(`Unsupported test SQL operator ${operator}`);
    }
    function conjunction(): boolean { let result = atom(); while (tokens[cursor] === "and") { cursor++; const next = atom(); result = result && next; } return result; }
    function disjunction(): boolean { let result = conjunction(); while (tokens[cursor] === "or") { cursor++; const next = conjunction(); result = result || next; } return result; }
    const result = disjunction(); if (cursor !== tokens.length || parameter !== query.params.length) throw new Error(`Incomplete test SQL: ${query.sql}`);
    return result;
  }
  function changes(row: any, values: any) {
    for (const [key, value] of Object.entries(values)) row[key] = value && typeof value === "object" && "queryChunks" in value ? (row[key] ?? 0) + 1 : value;
  }
  const db: any = {
    rows: (table: any) => bucket(table), journal,
    seed: (table: any, values: any[]) => { rows[getTableName(table)] = structuredClone(values); },
    transaction: async (work: any) => {
      const previous = tail; let release!: () => void; tail = new Promise(r => { release = r; }); await previous;
      const backup = structuredClone(rows);
      try { return await work(db); } catch (error) { rows = backup; throw error; } finally { release(); }
    },
    select: (projection?: any) => {
      let table: any, condition: any, limit = Infinity, joined: any;
      const apply = () => bucket(table).filter(r => expression(table, r, condition)).slice(0, limit).map(r => {
        const related = joined ? bucket(joined).find(o => o.id === r.orgId) : null;
        if (joined && !related) return null;
        return projection ? Object.fromEntries(Object.entries(projection).map(([key, column]: any) => {
          const ownKey = Object.keys(table).find(k => table[k] === column);
          const relatedKey = joined ? Object.keys(joined).find(k => joined[k] === column) : undefined;
          return [key, ownKey ? r[ownKey] : relatedKey ? related?.[relatedKey] : undefined];
        })) : structuredClone(r);
      }).filter(Boolean);
      const chain: any = { from: (value: any) => { table = value; return chain; }, where: (value: any) => { condition = value; return chain; },
        innerJoin: (value: any) => { joined = value; return chain; },
        limit: (value: number) => { limit = value; return chain; }, for: () => chain,
        then: (resolve: any, reject: any) => Promise.resolve().then(apply).then(resolve, reject) };
      return chain;
    },
    insert: (table: any) => ({ values: (values: any) => {
      function apply(duplicate?: any) {
        const list = bucket(table); const key = Object.keys(table).find(k => table[k]?.primary)!;
        if (!(key in values) && table[key]?.autoIncrement) values = { ...values, [key]: Math.max(0, ...list.map(r => r[key] ?? 0)) + 1 };
        const existing = list.find(r => r[key] === values[key]);
        if (existing) { if (!duplicate) throw new Error("Duplicate fixture key"); changes(existing, duplicate.set); return [{ affectedRows: 1 }]; }
        const name = getTableName(table);
        const defaults = name === "course360_auth_state" ? { revision: 0, mailboxPending: false, revokedBefore: null } : name === "course360_auth_tokens" ? { usedAt: null, revokedAt: null } : { revokedAt: null };
        list.push({ ...defaults, ...structuredClone(values) }); return [{ affectedRows: 1 }];
      }
      return { then: (resolve: any, reject: any) => Promise.resolve().then(() => apply()).then(resolve, reject), onDuplicateKeyUpdate: async (options: any) => apply(options) };
    } }),
    update: (table: any) => ({ set: (values: any) => ({ where: async (condition: any) => {
      let count = 0; for (const row of bucket(table)) if (expression(table, row, condition)) { changes(row, values); count++; }
      return [{ affectedRows: count }];
    } }) }),
  };
  return db;
}
