import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import * as schema from "../drizzle/schema";

export const course360LaunchPaidToolsPredicates = {
  eq: (a: any, b: any) => ({ op: "eq", a, b }), and: (...args: any[]) => ({ op: "and", args }), or: (...args: any[]) => ({ op: "or", args }),
  isNull: (a: any) => ({ op: "null", a }), inArray: (a: any, b: any[]) => ({ op: "in", a, b }), asc: (a: any) => a, desc: (a: any) => a,
};
const columnKey = (column: any) => Object.keys(column.table).find(key => column.table[key] === column)!;
const value = (v: any, env: Map<any, any>): any => v?.table ? env.get(v.table)?.[columnKey(v)] : v;
function matches(c: any, env: Map<any, any>): boolean {
  if (!c) return true;
  if (c.op === "eq") return value(c.a, env) === value(c.b, env);
  if (c.op === "null") return value(c.a, env) == null;
  if (c.op === "and") return c.args.every((a: any) => matches(a, env));
  if (c.op === "or") return c.args.some((a: any) => matches(a, env));
  if (c.op === "in") return c.b.includes(value(c.a, env));
  throw new Error("Unvetted predicate");
}
function project(p: any, env: Map<any, any>): any {
  if (p?.table) return value(p, env);
  if (env.has(p)) return env.get(p);
  if (p && typeof p === "object") return Object.fromEntries(Object.entries(p).map(([k,v]) => [k,project(v,env)]));
  return p;
}
export function course360LaunchPaidToolsDatabase(rows: Map<any, any[]>, writes: any[] = []) {
  return {
    select(projection?: any) {
      let base: any, condition: any, count = Infinity; const joins: any[] = [];
      const q: any = { from(t: any) { base=t; return q; }, where(c: any) { condition=c; return q; }, limit(n: number) { count=n; return q; }, orderBy() { return q; }, innerJoin(t: any,c: any) { joins.push([t,c]);return q; }, then(resolve: any,reject: any) {
        try { let envs=(rows.get(base)??[]).map(row=>new Map([[base,row]])); for(const [t,c] of joins) envs=envs.flatMap(env=>(rows.get(t)??[]).map(row=>new Map([...env,[t,row]])).filter(e=>matches(c,e)));
          return Promise.resolve(envs.filter(e=>matches(condition,e)).slice(0,count).map(e=>structuredClone(projection?project(projection,e):e.get(base)))).then(resolve,reject);
        } catch(error) { return Promise.reject(error).then(resolve,reject); }
      }};return q;
    },
    update(table: any) { return { set(patch: any) { return { where(c: any) { const found=(rows.get(table)??[]).filter(row=>matches(c,new Map([[table,row]]))); writes.push({ table,patch,ids:found.map(r=>r.id) });found.forEach(row=>Object.assign(row,patch));return Promise.resolve([{affectedRows:found.length}]); } }; } }; },
    insert(table: any) { return { values(patch: any) { const q:any={ onDuplicateKeyUpdate() { return q; }, then(resolve:any,reject:any) { const existing=rows.get(table)??[];
      if(table===schema.emailWorkflowEvents && existing.some(r=>r.orgId===patch.orgId&&r.idempotencyKey===patch.idempotencyKey)) return Promise.reject(new Error("duplicate")).then(resolve,reject);
      const created={id:existing.length+1,...patch};rows.set(table,[...existing,created]);writes.push({table,patch});return Promise.resolve([{insertId:created.id}]).then(resolve,reject); }};return q; } }; },
    execute: async () => [[],{}],
  };
}
export function course360LaunchPaidToolsSource(file: string, globals: Record<string, any>, functionName?: string) {
  const raw=readFileSync(new URL(file,import.meta.url),"utf8"); const ast=ts.createSourceFile(file,raw,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
  let source = raw;
  if(functionName) { const fn=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===functionName);if(!fn) throw new Error("Missing production function");source=fn.getText(ast)+`\nexports.result=${functionName};`; }
  else source=ast.statements.filter(n=>!ts.isImportDeclaration(n)).map(n=>n.getText(ast)).join("\n");
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports:any={};vm.runInNewContext(code,{exports,Date,Promise,Map,Set,Buffer,URL,JSON,Number,console,TRPCError,z,...schema,...course360LaunchPaidToolsPredicates,...globals});return functionName?exports.result:exports;
}
export function course360LaunchPaidToolsProcedure(file: string, name: string, globals: Record<string, any>) {
  const raw=readFileSync(new URL(file,import.meta.url),"utf8"),ast=ts.createSourceFile(file,raw,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);let found:ts.PropertyAssignment|undefined;
  function visit(n:ts.Node) { if(ts.isPropertyAssignment(n)&&n.name.getText(ast)===name) found=n;ts.forEachChild(n,visit); }visit(ast);if(!found) throw new Error("Missing production procedure");
  const chain:any={input:()=>chain,query:(h:any)=>h,mutation:(h:any)=>h};const code=ts.transpileModule(`(${found.initializer.getText(ast)})`,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  return vm.runInNewContext(code,{protectedProcedure:chain,publicProcedure:chain,z,TRPCError,Date,Promise,...schema,...course360LaunchPaidToolsPredicates,...globals});
}
