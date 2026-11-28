import { getTableName } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
/** Synthetic only. Unsupported SQL fails rather than dropping authorization predicates. */
export function course360LaunchOnboardingTestDb() {
  const dialect = new MySqlDialect();
  let data: Record<string, any[]> = {}, tail = Promise.resolve();
  const journal: any[] = [];
  let depth = 0;
  const bucket = (table: any) => data[getTableName(table)] ??= [];
  function matches(table: any, row: any, condition: any) {
    if (!condition) return true;
    const query = dialect.sqlToQuery(condition);
    const tokens = query.sql.match(/`[^`]+`\.`[^`]+`|\?|\(|\)|\band\b|\bor\b|\bis\b|\bnull\b|=|>/g) ?? [];
    let cursor = 0, parameter = 0;
    function atom(): boolean {
      if (tokens[cursor] === "(") { cursor++; const result = or(); if (tokens[cursor++] !== ")") throw new Error("Unsupported fixture SQL group"); return result; }
      const column = tokens[cursor++]?.match(/\.`([^`]+)`$/)?.[1];
      const key = Object.keys(table).find(k => table[k]?.name === column);
      if (!key) throw new Error(`Unsupported fixture SQL column: ${query.sql}`);
      const value = row[key], operator = tokens[cursor++];
      if (operator === "is") { if (tokens[cursor++] !== "null") throw new Error("Unsupported fixture null predicate"); return value == null; }
      if (tokens[cursor++] !== "?") throw new Error(`Unsupported fixture SQL operand: ${query.sql}`);
      const target: any = query.params[parameter++];
      if (operator === "=") return value === target;
      if (operator === ">") return value != null && (value instanceof Date ? value.getTime() > new Date(String(target).replace(" ", "T") + (String(target).includes("Z") ? "" : "Z")).getTime() : value > target);
      throw new Error("Unsupported fixture SQL comparison");
    }
    function and(): boolean { let result = atom(); while (tokens[cursor] === "and") { cursor++; const next = atom(); result = result && next; } return result; }
    function or(): boolean { let result = and(); while (tokens[cursor] === "or") { cursor++; const next = and(); result = result || next; } return result; }
    const result = or();
    if (cursor !== tokens.length || parameter !== query.params.length) throw new Error(`Incomplete fixture SQL: ${query.sql}`);
    return result;
  }
  const defaults: Record<string, any> = {
    course360_payment_slots: { revision: 0, reservationId: null }, course360_payment_locks: { revision: 0 },
    course360_payment_checkouts: { state: "reserved", sessionId: null, subscriptionId: null, customerId: null, completedAt: null, sessionUrl: null },
    course360_payment_inbox: { state: "pending", attempts: 0, claimToken: null, leaseUntil: null },
    course360_payment_owner_claims: { state: "pending" }, course360_auth_state: { revision: 0, mailboxPending: false, revokedBefore: null },
    course360_auth_tokens: { usedAt: null, revokedAt: null }, organizations: { isActive: true },
    users: { passwordHash: null, resetToken: null, resetTokenExpiry: null, role: "user" },
  };
  function apply(row: any, values: any) {
    for (const [key, value] of Object.entries(values)) row[key] = value && typeof value === "object" && "queryChunks" in value ? (row[key] ?? 0) + 1 : value;
  }
  const db: any = {
    journal, inTransaction: () => depth > 0,
    rows: (table: any) => bucket(table), seed: (table: any, values: any[]) => { data[getTableName(table)] = structuredClone(values); },
    failNextCommit: false, failNextAck: false,
    transaction: async (work: any) => {
      const prev = tail; let release!: () => void; tail = new Promise(r => release = r); await prev;
      const saved = structuredClone(data); depth++;
      try { const result = await work(db); if (db.failNextCommit) { db.failNextCommit = false; throw new Error("Synthetic commit crash"); } return result; }
      catch (error) { data = saved; throw error; } finally { depth--; release(); }
    },
    select: (projection?: any) => {
      let table: any, condition: any, limit = Infinity;
      const run = () => bucket(table).filter(r => matches(table, r, condition)).slice(0, limit).map(r => projection
        ? Object.fromEntries(Object.entries(projection).map(([key, column]) => [key, r[Object.keys(table).find(k => table[k] === column)!]])) : structuredClone(r));
      const chain: any = { from: (t: any) => { table = t; return chain; }, where: (c: any) => { condition = c; return chain; },
        limit: (n: number) => { limit = n; return chain; }, for: () => chain, then: (resolve: any, reject: any) => Promise.resolve().then(run).then(resolve, reject) };
      return chain;
    },
    insert: (table: any) => ({ values: (raw: any) => {
      function run(duplicate?: any) {
        const list = bucket(table), name = getTableName(table);
        const key = Object.keys(table).find(k => table[k]?.primary)!;
        const values = { ...raw };
        if (!(key in values) && table[key]?.autoIncrement) values[key] = Math.max(0, ...list.map(r => Number(r[key]) || 0)) + 1;
        const existing = list.find(r => r[key] === values[key]
          || name === "platform_trial_signup_fulfillments" && r.stripeCheckoutSessionId === values.stripeCheckoutSessionId
          || name === "organizations" && r.slug === values.slug
          || name === "users" && r.email === values.email);
        if (existing) { if (!duplicate) throw new Error(`Duplicate synthetic ${name}`); apply(existing, duplicate.set); return [{ affectedRows: 1 }]; }
        list.push({ ...defaults[name], createdAt: new Date(), ...structuredClone(values) }); journal.push({ insert: name, values }); return [{ affectedRows: 1 }];
      }
      return { then: (resolve: any, reject: any) => Promise.resolve().then(() => run()).then(resolve, reject), onDuplicateKeyUpdate: async (options: any) => run(options) };
    } }),
    update: (table: any) => ({ set: (values: any) => ({ where: async (condition: any) => {
      const name = getTableName(table);
      if (db.failNextAck && name === "platform_trial_signup_fulfillments" && values.errorMessage === null) { db.failNextAck = false; throw new Error("Synthetic acknowledgement crash"); }
      let count = 0;
      for (const row of bucket(table)) if (matches(table, row, condition)) { apply(row, values); count++; }
      journal.push({ update: name, values }); return [{ affectedRows: count }];
    } }) }),
  };
  return db;
}
