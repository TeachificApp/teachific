import { getTableColumns } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { lmsCertificates, lmsLessonProgress } from "../drizzle/schema";
const dialect = new MySqlDialect();
export function course360LaunchLmsTestDb() {
  const rows = new Map<any, any[]>(), writes: any[] = [];
  const evaluated = (table: any, condition: any) => {
    const data = rows.get(table) ?? [];
    if (!condition) return data;
    const query = dialect.sqlToQuery(condition), columns = getTableColumns(table);
    const matches = (row: any) => {
      const equals = [...query.sql.matchAll(/`([^`]+)`\.`([^`]+)` = \?/g)];
      for (const match of equals) {
        const property = Object.entries(columns).find(([, c]: any) => c.name === match[2])?.[0];
        if (!property) continue;
        const index = (query.sql.slice(0, match.index).match(/\?/g) ?? []).length;
        if (row[property] !== query.params[index]) return false;
      }
      for (const match of query.sql.matchAll(/`([^`]+)`\.`([^`]+)` in \(([^)]+)\)/g)) {
        const property = Object.entries(columns).find(([, c]: any) => c.name === match[2])?.[0];
        if (!property) continue;
        const index = (query.sql.slice(0, match.index).match(/\?/g) ?? []).length;
        if (!query.params.slice(index, index + (match[3].match(/\?/g) ?? []).length).includes(row[property])) return false;
      }
      return true;
    };
    return data.filter(matches);
  };
  const materialize = (value: any, previous: any, key: string) => {
    if (!value || typeof value !== "object" || !("queryChunks" in value)) return value;
    const query = dialect.sqlToQuery(value);
    if (key === "attempts") return Number(previous?.attempts ?? 0) + 1;
    if (key === "completedAt") return previous?.completedAt ?? new Date();
    if (key === "quizPassed") return previous?.quizPassed ?? false;
    return query.params[0] ?? previous?.[key];
  };
  const db: any = {
    select: (selection: any) => ({ from: (table: any) => {
      let condition: any, limit = Infinity;
      const result = () => {
        const data = evaluated(table, condition).slice(0, limit);
        if (selection?.count) return [{ count: data.length }];
        if (selection?.anyProgress) return [{ anyProgress: data.length }];
        if (selection?.maxPos) return [{ maxPos: Math.max(-1, ...data.map(row => Number(row.position)))}];
        if (selection?.maxPosition) return [{ maxPosition: Math.max(-1, ...data.map(row => Number(row.position)))}];
        return data;
      };
      const chain: any = { where: (v: any) => { condition = v; return chain; }, orderBy: () => chain, limit: (v: number) => { limit = v; return chain; }, for: () => chain, innerJoin: () => chain, leftJoin: () => chain, then: (resolve: any, reject: any) => Promise.resolve(result()).then(resolve, reject) };
      return chain;
    } }),
    insert: (table: any) => ({ values: (values: any) => {
      const insert = (updates?: any) => {
        const data = rows.get(table) ?? []; let id = 0;
        for (const value of Array.isArray(values) ? values : [values]) {
          const previous = table === lmsLessonProgress ? data.find(row => row.enrollmentId === value.enrollmentId && row.lessonId === value.lessonId) : table === lmsCertificates ? data.find(row => row.certificateNumber === value.certificateNumber) : null;
          if (previous && updates) { for (const [key, val] of Object.entries(updates)) previous[key] = materialize(val, previous, key); id = previous.id; }
          else { id = 1000 + writes.length; data.push({ id, ...value }); }
          writes.push({ kind: previous ? "upsert" : "insert", table, values: value });
        }
        rows.set(table, data); return [{ id, insertId: id }];
      };
      const promise: any = { $returningId: async () => insert(), onDuplicateKeyUpdate: async (input: any) => insert(input.set), then: (resolve: any, reject: any) => Promise.resolve(insert()).then(resolve, reject), catch: (reject: any) => Promise.resolve(insert()).catch(reject) };
      return promise;
    } }),
    update: (table: any) => ({ set: (values: any) => ({ where: async (condition: any) => {
      writes.push({ kind: "update", table, values }); const data = evaluated(table, condition);
      for (const row of data) for (const [key, value] of Object.entries(values)) row[key] = materialize(value, row, key);
      return [{ affectedRows: data.length }];
    } }) }),
    delete: (table: any) => ({ where: async () => { throw new Error("Deletion is not authorized in launch LMS tests"); } }),
    transaction: async (callback: any) => { const copy = new Map([...rows].map(([key, value]) => [key, structuredClone(value)])); const length = writes.length; try { return await callback(db); } catch (error) { rows.clear(); for (const [key, value] of copy) rows.set(key, value); writes.splice(length); throw error; } },
  };
  return { rows, writes, db };
}
