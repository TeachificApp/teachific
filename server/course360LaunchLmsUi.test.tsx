import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import ts from "typescript";
const state = vi.hoisted(() => ({ courses: [] as any[], error:null as any, query:vi.fn(), navigation:vi.fn(), retry:vi.fn() }));
vi.mock("wouter",()=>({useParams:()=>({orgSlug:"synthetic"}),useLocation:()=>["/my-courses",state.navigation]}));
vi.mock("../client/src/hooks/useSubdomain",()=>({getSubdomain:()=>"synthetic"}));
vi.mock("../client/src/_core/hooks/useAuth",()=>({useAuth:()=>({user:{id:5,role:"member"}})}));
vi.mock("../client/src/components/SchoolMemberLayout",()=>({default:({children}:any)=><main>{children}</main>}));
vi.mock("../client/src/lib/trpc",()=>({trpc:{lms:{dashboard:{schoolCourses:{useQuery:(input:any)=>{state.query(input);return {data:state.courses,isLoading:false,error:state.error,refetch:state.retry};}}}}}}));
import SchoolMyCoursesPage from "../client/src/pages/lms/SchoolMyCoursesPage";
beforeEach(()=>{vi.clearAllMocks();state.error=null;state.courses=[{enrollmentId:60,courseId:20,model:"current",title:"Current synthetic course",continueUrl:"/courses/current-slug/player",progressPct:50,completedAt:null,lastAccessedAt:new Date()},{enrollmentId:60,courseId:20,model:"legacy",title:"Legacy synthetic course",continueUrl:"/learn/20/lesson/31",progressPct:0,completedAt:null,lastAccessedAt:null}];});
describe("Course360 launch rendered school dashboard",()=>{
  it("retains both independent overlapping-ID courses in existing layout and invokes exact-school list",()=>{const html=renderToStaticMarkup(<SchoolMyCoursesPage/>);expect(html).toContain("Current synthetic course");expect(html).toContain("Legacy synthetic course");expect(html).toContain("50% complete");expect(html).toContain("My Courses");expect(state.query).toHaveBeenCalledWith({orgSlug:"synthetic"});});
  it("renders actionable retry instead of misreporting query errors as no courses",()=>{state.error={message:"Select this school"};const html=renderToStaticMarkup(<SchoolMyCoursesPage/>);expect(html).toContain('role="alert"');expect(html).toContain("Retry");expect(html).toContain("Select this school");expect(html).not.toContain("No courses yet");});
  it("actual mapped card handlers use server-provided explicit model URL without numeric-ID inference",()=>{
    const file="client/src/pages/lms/SchoolMyCoursesPage.tsx",source=readFileSync(file,"utf8"),ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
    let callback:ts.ArrowFunction|undefined;function visit(node:ts.Node){if(ts.isCallExpression(node)&&node.expression.getText(ast)==="filtered.map")callback=node.arguments[0] as ts.ArrowFunction;ts.forEachChild(node,visit);}visit(ast);expect(callback).toBeDefined();
    const output=ts.transpileModule(`const callback=${callback!.getText(ast)};`,{fileName:"actual-cards.tsx",compilerOptions:{target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.React}}).outputText;
    const stub=()=>null;const card=new Function("React","Card","CardContent","BookOpen","CheckCircle","Play","RotateCcw","Badge","Clock","Progress","Button","ArrowRight","setLocation",`${output}\nreturn callback;`)(React,stub,stub,stub,stub,stub,stub,stub,stub,stub,stub,stub,state.navigation);
    for(const enrollment of state.courses){const element=card(enrollment);element.props.onClick();expect(state.navigation).toHaveBeenLastCalledWith(enrollment.continueUrl);expect(element.key).toBe(`${enrollment.model}:60`);}
  });
});
