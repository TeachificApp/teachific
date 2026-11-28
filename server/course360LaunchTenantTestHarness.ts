import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { z } from "zod";
import { TRPCError } from "@trpc/server";

export function course360LaunchTenantProcedure(name: string, ancestors: string[], globals: Record<string, any>, file = "./routers.ts") {
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  let found: ts.PropertyAssignment | undefined;
  function visit(node: ts.Node) {
    if (ts.isPropertyAssignment(node) && node.name.getText(ast) === name) {
      const names: string[] = []; let parent: ts.Node | undefined = node.parent;
      while (parent) { if (ts.isPropertyAssignment(parent)) names.push(parent.name.getText(ast)); parent = parent.parent; }
      if (ancestors.every(ancestor => names.includes(ancestor))) found = node;
    }
    ts.forEachChild(node, visit);
  }
  visit(ast); if (!found) throw new Error(`Missing actual production procedure ${ancestors.join(".")}.${name}`);
  const code = ts.transpileModule(`(${found.initializer.getText(ast)})`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  const chain: any = { input: () => chain, query: (handler: any) => handler, mutation: (handler: any) => handler };
  return vm.runInNewContext(code, { protectedProcedure: chain, publicProcedure: chain, adminProcedure: chain, orgAdminProcedure: chain, ownerProcedure: chain, z, TRPCError, Date, Promise, Buffer, ...globals });
}

export function course360LaunchTenantFunction(name: string, globals: Record<string, any>) {
  const source = readFileSync(new URL("./db.ts", import.meta.url), "utf8");
  const ast = ts.createSourceFile("db.ts", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const declaration = ast.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === name);
  if (!declaration) throw new Error(`Missing production DB function ${name}`);
  const code = ts.transpileModule(declaration.getText(ast).replace(/^export /, "").replaceAll('const { TRPCError } = await import("@trpc/server");', '').replace('import("./zapierRouter")', 'Promise.resolve({ dispatchZapierEvent: () => undefined })') + `\n${name}`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  return vm.runInNewContext(code, { Date, Promise, TRPCError, ...globals });
}

export const course360LaunchTenantPredicates = {
  eq: (a: any, b: any) => ({ op: "eq", a, b }),
  isNull: (a: any) => ({ op: "null", a }),
  ne: (a: any, b: any) => ({ op: "ne", a, b }),
  gt: (a: any, b: any) => ({ op: "gt", a, b }),
  and: (...args: any[]) => ({ op: "and", args }),
  or: (...args: any[]) => ({ op: "or", args }),
  inArray: (a: any, b: any[]) => ({ op: "in", a, b }),
  sql: Object.assign((strings: TemplateStringsArray, ...args: any[]) => ({ op: "sql", strings, args }), { raw: (value: any) => ({ raw: value }) }),
};
function columnKey(column: any) { return Object.keys(column.table).find(key => column.table[key] === column)!; }
function value(v: any, env: Map<any, any>): any { return v?.table ? env.get(v.table)?.[columnKey(v)] : v; }
export function course360LaunchTenantMatches(condition: any, env: Map<any, any>): boolean {
  if (!condition) return true;
  if (condition.queryChunks) { const chunk = condition.queryChunks; if (chunk.some((x: any) => x?.value?.join?.("").includes("is null"))) { const col = chunk.find((x: any) => x?.table); return value(col, env) == null; } throw new Error("Unvetted SQL predicate in tenant fixture"); }
  if (condition.op === "null") return value(condition.a, env) == null;
  if (condition.op === "eq") return value(condition.a, env) === value(condition.b, env);
  if (condition.op === "ne") return value(condition.a, env) !== value(condition.b, env);
  if (condition.op === "gt") return value(condition.a, env) > value(condition.b, env);
  if (condition.op === "and") return condition.args.every((arg: any) => course360LaunchTenantMatches(arg, env));
  if (condition.op === "or") return condition.args.some((arg: any) => course360LaunchTenantMatches(arg, env));
  if (condition.op === "in") return condition.b.includes(value(condition.a, env));
  if (condition.op === "sql" && condition.strings.join("").includes(" IN (")) return condition.args[1].raw.split(",").map(Number).includes(value(condition.args[0], env));
  throw new Error("Unvetted SQL predicate in tenant repair test");
}
function project(projection: any, env: Map<any, any>): any {
  if (projection?.table) return value(projection, env);
  if (env.has(projection)) return env.get(projection);
  if (projection && typeof projection === "object") return Object.fromEntries(Object.entries(projection).map(([key, v]) => [key, project(v, env)]));
  return projection;
}
export function course360LaunchTenantDatabase(rows: Map<any, any[]>, writes: any[]) {
  return {
    select(projection?: any) {
      let base: any; let condition: any; let limit = Infinity; const joins: any[] = [];
      const query: any = {
        from(table: any) { base = table; return query; }, where(predicate: any) { condition = predicate; return query; },
        innerJoin(table: any, predicate: any) { joins.push({ table, predicate, inner: true }); return query; },
        leftJoin(table: any, predicate: any) { joins.push({ table, predicate }); return query; },
        limit(count: number) { limit = count; return query; }, orderBy() { return query; }, offset() { return query; },
        for() { return query; },
        then(resolve: any, reject: any) {
          try {
            let envs = (rows.get(base) ?? []).map(row => new Map([[base, row]]));
            for (const join of joins) envs = envs.flatMap(env => {
              const joined = (rows.get(join.table) ?? []).map(row => new Map([...env, [join.table, row]])).filter(env => course360LaunchTenantMatches(join.predicate, env));
              return joined.length || join.inner ? joined : [env];
            });
            return Promise.resolve(envs.filter(env => course360LaunchTenantMatches(condition, env)).slice(0, limit).map(env => projection ? project(projection, env) : env.get(base))).then(resolve, reject);
          } catch (error) { return Promise.reject(error).then(resolve, reject); }
        },
      }; return query;
    },
    transaction<T>(work: (tx: any) => Promise<T>) {
      return work(course360LaunchTenantDatabase(rows, writes));
    },
    update(table: any) { return { set(patch: any) { return { where(predicate: any) {
      const matches = (rows.get(table) ?? []).filter(row => course360LaunchTenantMatches(predicate, new Map([[table, row]])));
      writes.push({ table, patch, ids: matches.map(row => row.id) }); matches.forEach(row => Object.assign(row, patch));
      return Promise.resolve([{ affectedRows: matches.length }]);
    } }; } }; },
    insert(table: any) { return { values(patch: any) { const query: any = {
      onDuplicateKeyUpdate() { return query; }, then(resolve: any, reject: any) {
        writes.push({ table, patch }); rows.set(table, [...(rows.get(table) ?? []), patch]);
        return Promise.resolve([{ insertId: patch.id ?? 100 }]).then(resolve, reject);
      },
    }; return query; } }; },
  };
}
