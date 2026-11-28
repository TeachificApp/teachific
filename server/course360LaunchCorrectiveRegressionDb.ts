import { getTableColumns, getTableName } from "drizzle-orm";
import { getTableConfig, MySqlDialect } from "drizzle-orm/mysql-core";

/** Test-only, in-memory MySQL-shaped adapter. No driver, credentials or network.
 * Evaluates every supported predicate and join; unknown SQL fails closed.
 * Transactions serialize and roll back; schema unique indexes remain enforced. */
export function course360LaunchCorrectiveRegressionDb() {
  const dialect = new MySqlDialect();
  let data: Record<string, any[]> = {}, tail = Promise.resolve();
  const journal: any[] = [];
  const bucket = (t: any) => data[getTableName(t)] ??= [];
  const keyFor = (t: any, name: string) => Object.entries(getTableColumns(t)).find(([, c]: any) => c.name === name)?.[0];
  function expression(condition: any, env: Map<any, any>) {
    if (!condition) return true;
    const original = dialect.sqlToQuery(condition);
    const literals: unknown[] = [];
    const normalized = original.sql.replace(/'((?:''|[^'])*)'/g, (_match: string, literal: string) => { const index = literals.length; literals.push(literal.replace(/''/g, "'")); return `__literal_${index}__`; }).replace(/\b(AND|OR|IS|NOT|NULL|IN|TRUE|FALSE)\b/g, word => word.toLowerCase());
    const q = { ...original, sql: normalized };
    const tokens = q.sql.match(/`[^`]+`\.`[^`]+`|__literal_\d+__|\?|\(|\)|,|\b(?:and|or|is|not|null|in|true|false)\b|>=|<=|!=|<>|=|>|<|\b\d+\b/g) ?? [];
    const residue = q.sql.replace(/`[^`]+`\.`[^`]+`|__literal_\d+__|\?|\(|\)|,|\b(?:and|or|is|not|null|in|true|false)\b|>=|<=|!=|<>|=|>|<|\b\d+\b|\s+/g, "");
    if (residue) throw new Error(`Unsupported corrective predicate: ${q.sql}`);
    let i = 0, p = 0;
    function operand(): any {
      const token = tokens[i++];
      if (token === "?") return q.params[p++];
      if (/^__literal_\d+__$/.test(token ?? "")) return literals[Number(token.match(/\d+/)![0])];
      const col = token?.match(/^`([^`]+)`\.`([^`]+)`$/);
      if (col) {
        const table = [...env.keys()].find(t => getTableName(t) === col[1]);
        const key = table && keyFor(table, col[2]);
        if (!table || !key) throw new Error(`Unknown corrective column: ${token}`);
        return env.get(table)?.[key];
      }
      if (token === "true" || token === "false") return token === "true";
      if (/^\d+$/.test(token ?? "")) return Number(token);
      if (token === "null") return null;
      throw new Error(`Unsupported corrective operand: ${q.sql}`);
    }
    const comparable = (v: any) => v instanceof Date ? v.getTime() : typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? new Date(v.replace(" ", "T") + (v.includes("Z") ? "" : "Z")).getTime() : v;
    function atom(): boolean {
      if (tokens[i] === "(") { i++; const result = disjunction(); if (tokens[i++] !== ")") throw new Error("Malformed corrective SQL group"); return result; }
      const a = operand(), op = tokens[i++];
      if (op === "is") { const negate = tokens[i] === "not"; if (negate) i++; if (tokens[i++] !== "null") throw new Error("Unsupported corrective IS"); return negate ? a != null : a == null; }
      if (op === "in") { if (tokens[i++] !== "(") throw new Error("Malformed corrective IN"); const values = [operand()]; while (tokens[i] === ",") { i++; values.push(operand()); } if (tokens[i++] !== ")") throw new Error("Malformed corrective IN close"); return values.includes(a); }
      const b = operand();
      if (op === "=") return a != null && b != null && (a === b || (typeof a === "boolean" && Number(a) === b));
      if (op === "!=" || op === "<>") return a != null && b != null && a !== b;
      if (a == null || b == null) return false;
      if (op === ">") return comparable(a) > comparable(b);
      if (op === "<") return comparable(a) < comparable(b);
      if (op === ">=") return comparable(a) >= comparable(b);
      if (op === "<=") return comparable(a) <= comparable(b);
      throw new Error(`Unsupported corrective operator: ${op}`);
    }
    function conjunction(): boolean { let result = atom(); while (tokens[i] === "and") { i++; const next = atom(); result = result && next; } return result; }
    function disjunction(): boolean { let result = conjunction(); while (tokens[i] === "or") { i++; const next = conjunction(); result = result || next; } return result; }
    const result = disjunction();
    if (i !== tokens.length || p !== q.params.length) throw new Error(`Incomplete corrective predicate: ${q.sql}`);
    return result;
  }
  function defaults(t: any) {
    const result: any = {};
    for (const [key, c] of Object.entries(getTableColumns(t)) as any) {
      if (c.default !== undefined && !(c.default && typeof c.default === "object" && "queryChunks" in c.default)) result[key] = c.default;
      else if (c.default && typeof c.default === "object" && "queryChunks" in c.default) {
        const q = dialect.sqlToQuery(c.default);
        if (/^(?:\(now\(\)\)|CURRENT_TIMESTAMP(?:\(\))?)$/i.test(q.sql)) result[key] = new Date();
        else throw new Error(`Unsupported corrective schema default: ${q.sql}`);
      }
      else if (!c.notNull) result[key] = null;
    }
    return result;
  }
  function changes(t: any, row: any, values: any) {
    for (const [key, value] of Object.entries(values)) {
      if (!value || typeof value !== "object" || !("queryChunks" in value)) { row[key] = value; continue; }
      const q = dialect.sqlToQuery(value as any);
      const increment = q.sql.match(/^`([^`]+)`\.`([^`]+)` \+ (1|\?)$/);
      const coalesce = q.sql.match(/^COALESCE\(`([^`]+)`\.`([^`]+)`, (NOW\(\)|VALUES\(`([^`]+)`\.`([^`]+)`\))\)$/i);
      if (increment && increment[1] === getTableName(t) && keyFor(t, increment[2]) === key) row[key] = Number(row[key] ?? 0) + Number(increment[3] === "?" ? q.params[0] : 1);
      else if (coalesce && coalesce[1] === getTableName(t) && keyFor(t, coalesce[2]) === key && (!coalesce[4] || coalesce[4] === getTableName(t) && coalesce[5] === coalesce[2])) row[key] ??= new Date();
      else if (/^`[^`]+`\.`[^`]+`$/.test(q.sql)) { const match = q.sql.match(/\.`([^`]+)`$/)!; const source = keyFor(t, match[1]); if (!source) throw new Error("Unknown corrective update column"); row[key] = row[source]; }
      else if (q.sql === "?") row[key] = q.params[0];
      else throw new Error(`Unsupported corrective update expression: ${q.sql}`);
    }
  }
  const uniqueColumns = (t: any) => {
    const cfg = getTableConfig(t);
    return [cfg.columns.filter(c => c.primary), ...cfg.indexes.filter(i => i.config.unique).map(i => i.config.columns), ...cfg.uniqueConstraints.map(c => c.columns)].filter(cols => cols.length);
  };
  const db: any = {
    journal,
    rows: (t: any) => bucket(t),
    seed(t: any, rows: any[]) { data[getTableName(t)] = rows.map(r => ({ ...defaults(t), ...structuredClone(r) })); },
    transaction: async (work: any) => {
      const previous = tail; let release!: () => void; tail = new Promise(r => release = r); await previous;
      const saved = structuredClone(data), mark = journal.length;
      try { const result = await work(db); journal.push({ transaction: "commit" }); return result; }
      catch (error) { data = saved; journal.splice(mark); journal.push({ transaction: "rollback" }); throw error; }
      finally { release(); }
    },
    select(projection?: any) {
      let base: any, condition: any, limit = Infinity, offset = 0; const joins: any[] = [], orders: any[] = [];
      function value(column: any, env: Map<any, any>) { const key = Object.keys(getTableColumns(column.table)).find(k => column.table[k] === column)!; return env.get(column.table)?.[key]; }
      function run() {
        if (!base) throw new Error("Corrective select missing table");
        const contractEnv = new Map([[base, {}]]);
        for (const [table, predicate] of joins) { contractEnv.set(table, {}); expression(predicate, contractEnv); }
        expression(condition, contractEnv);
        let envs = bucket(base).map(row => new Map([[base, row]]));
        for (const [t, c, left] of joins) envs = envs.flatMap(env => { const found = bucket(t).map(row => new Map([...env, [t, row]])).filter(e => expression(c, e)); return found.length ? found : left ? [new Map([...env, [t, null]])] : []; });
        envs = envs.filter(env => expression(condition, env));
        for (const order of orders.reverse()) {
          const q = dialect.sqlToQuery(order), m = q.sql.match(/^`([^`]+)`\.`([^`]+)`(?: (asc|desc))?$/i);
          if (!m) throw new Error(`Unsupported corrective ordering: ${q.sql}`);
          const t = [...(envs[0]?.keys() ?? [])].find(t => getTableName(t) === m[1]), key = t && keyFor(t, m[2]);
          envs.sort((a, b) => { const x = a.get(t)?.[key!], y = b.get(t)?.[key!]; return (x < y ? -1 : x > y ? 1 : 0) * (m[3]?.toLowerCase() === "desc" ? -1 : 1); });
        }
        journal.push({ select: getTableName(base), count: envs.length });
        if (projection && Object.values(projection).some((v: any) => v?.queryChunks)) {
          const aggregated: any = {};
          for (const [key, v] of Object.entries(projection) as any) {
            const q = dialect.sqlToQuery(v);
            if (/^count\(\*\)$/i.test(q.sql)) aggregated[key] = envs.length;
            else if (/^count\(distinct `[^`]+`\.`[^`]+`\)$/i.test(q.sql)) {
              const col = q.sql.match(/`([^`]+)`\.`([^`]+)`/)!; const table = [...(envs[0]?.keys() ?? [])].find(t => getTableName(t) === col[1]);
              aggregated[key] = new Set(envs.map(e => e.get(table)?.[keyFor(table, col[2])!]).filter(v => v != null)).size;
            }
            else if (/^max\(/i.test(q.sql)) { const col = q.sql.match(/`([^`]+)`\.`([^`]+)`/)!; const t = [...(envs[0]?.keys() ?? [])].find(t => getTableName(t) === col[1]); aggregated[key] = envs.length ? Math.max(...envs.map(e => Number(e.get(t)?.[keyFor(t, col[2])!]))) : null; }
            else throw new Error(`Unsupported corrective projection: ${q.sql}`);
          }
          return [aggregated];
        }
        return envs.slice(offset, offset + limit).map(env => structuredClone(projection ? Object.fromEntries(Object.entries(projection).map(([key, col]: any) => [key, value(col, env)])) : env.get(base)));
      }
      const q: any = { from(t: any) { base = t; return q; }, where(c: any) { condition = c; return q; }, innerJoin(t: any, c: any) { joins.push([t, c, false]); return q; }, leftJoin(t: any, c: any) { joins.push([t, c, true]); return q; }, limit(n: number) { limit = n; return q; }, offset(n: number) { offset = n; return q; }, orderBy(...v: any[]) { orders.push(...v); return q; }, for(mode: string) { if (mode !== "update") throw new Error("Unsupported corrective lock"); return q; }, then(resolve: any, reject: any) { return Promise.resolve().then(run).then(resolve, reject); } };
      return q;
    },
    insert(t: any) { return { values(raw: any) {
      function run(duplicate?: any, returning = false) {
        const ids: any[] = [];
        for (const input of Array.isArray(raw) ? raw : [raw]) {
          const columns = getTableColumns(t), key = Object.keys(columns).find(k => columns[k].primary), rows = bucket(t);
          const values: any = { ...defaults(t), createdAt: new Date(), updatedAt: new Date(), ...input };
          if (key && columns[key].autoIncrement && values[key] == null) values[key] = Math.max(0, ...rows.map(r => Number(r[key]) || 0)) + 1;
          for (const [name, column] of Object.entries(columns) as any) {
            if (column.notNull && values[name] == null) throw new Error(`Corrective NOT NULL violation: ${getTableName(t)}.${column.name}`);
            if (values[name] != null && column.enumValues?.length && !column.enumValues.includes(values[name])) throw new Error(`Corrective enum violation: ${getTableName(t)}.${column.name}`);
            if (typeof values[name] === "string" && column.length && values[name].length > column.length) throw new Error(`Corrective length violation: ${getTableName(t)}.${column.name}`);
          }
          const existing = rows.find(r => uniqueColumns(t).some(cols => cols.every((c: any) => { const k = keyFor(t, c.name); return k && values[k] != null && r[k] === values[k]; })));
          if (existing) { if (!duplicate) throw new Error(`Duplicate corrective key: ${getTableName(t)}`); changes(t, existing, duplicate.set); ids.push({ id: existing[key!], insertId: existing[key!], affectedRows: 1 }); }
          else { rows.push(structuredClone(values)); ids.push({ id: values[key!], insertId: values[key!], affectedRows: 1 }); }
          journal.push({ insert: getTableName(t), values });
        }
        return returning ? ids.map(r => ({ id: r.id })) : [{ insertId: ids[0]?.insertId ?? 0, affectedRows: ids.length }, []];
      }
      return { then(resolve: any, reject: any) { return Promise.resolve().then(() => run()).then(resolve, reject); }, catch(reject: any) { return Promise.resolve().then(() => run()).catch(reject); }, onDuplicateKeyUpdate: async (options: any) => run(options), $returningId: async () => run(undefined, true) };
    } }; },
    update(t: any) { return { set(values: any) { return { where: async (condition: any) => { const found = bucket(t).filter(r => expression(condition, new Map([[t, r]]))); for (const r of found) changes(t, r, values); journal.push({ update: getTableName(t), values, affectedRows: found.length }); return [{ affectedRows: found.length }, []]; } }; } }; },
    delete(t: any) { return { where: async (condition: any) => { const found = bucket(t).filter(r => expression(condition, new Map([[t, r]]))); data[getTableName(t)] = bucket(t).filter(r => !found.includes(r)); return [{ affectedRows: found.length }, []]; } }; },
    execute: async () => { throw new Error("Unvetted raw SQL is forbidden in corrective synthetic DB"); },
  };
  return db;
}
