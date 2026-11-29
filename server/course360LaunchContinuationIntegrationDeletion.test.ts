import { beforeEach,describe,it,expect,vi } from "vitest";
import { eq } from "drizzle-orm";
import { organizations,users } from "../drizzle/schema";
import { course360LaunchCorrectiveSecurityTestDb } from "./course360LaunchCorrectiveSecurityTestDb";
import { course360LaunchTenantProcedure } from "./course360LaunchTenantTestHarness";
import { course360LaunchCorrectiveLockUsers } from "./lib/course360LaunchCorrectiveSecurity";
import { course360LaunchTenantOwnerGuard,course360LaunchTenantPlatform } from "./lib/course360LaunchTenantSecurity";
let db:ReturnType<typeof course360LaunchCorrectiveSecurityTestDb>,deleted:boolean,actorIncluded:number|undefined;
beforeEach(()=>{db=course360LaunchCorrectiveSecurityTestDb();deleted=false;actorIncluded=undefined;db.seed(users,[{id:1,role:"site_owner"},{id:8,role:"member"},{id:9,role:"site_owner"}]);db.seed(organizations,[{id:7,ownerId:9,isActive:true}]);});
const context={user:{id:1,role:"site_owner"}};
function handler(name:string,ancestor:string){
 const removeUser=async(id:number,authorize:any)=>db.transaction(async(tx:any)=>{await authorize(tx);deleted=true;await tx.delete(users).where(eq(users.id,id));});
 const removeSchool=async(id:number,authorize:any,actorId:number)=>db.transaction(async(tx:any)=>{actorIncluded=actorId;await authorize(tx);deleted=true;await tx.delete(organizations).where(eq(organizations.id,id));});
 return course360LaunchTenantProcedure(name,[ancestor],{users,organizations,eq,course360LaunchCorrectiveLockUsers,course360LaunchTenantOwnerGuard,course360LaunchTenantPlatform,deleteUser:removeUser,deleteOrg:removeSchool,deleteOrgCascade:removeSchool});
}
describe("actual main-router deletion hooks use current transaction authority",()=>{
 it.each([["delete","users"],["deleteUser","platformAdmin"]])("%s/%s stale owner session cannot delete after current demotion",async(name,ancestor)=>{db.rows(users)[0].role="site_admin";await expect(handler(name,ancestor)({ctx:context,input:{userId:8}})).rejects.toMatchObject({code:"FORBIDDEN"});expect(deleted).toBe(false);expect(db.rows(users)).toHaveLength(3);});
 it.each([["delete","users"],["deleteUser","platformAdmin"]])("%s/%s locks actor and target numerically before deletion",async(name,ancestor)=>{await handler(name,ancestor)({ctx:context,input:{userId:8}});expect(deleted).toBe(true);expect(db.rows(users).map((u:any)=>u.id)).toEqual([1,9]);expect(db.locks.filter(lock=>lock.table==="users").map(lock=>lock.ids)).toEqual([[1],[8]]);});
 it.each([["delete","orgs","id"],["deleteOrg","platformAdmin","orgId"]])("%s/%s current nonplatform actor cannot delete school",async(name,ancestor,key)=>{db.rows(users)[0].role="org_admin";await expect(handler(name,ancestor)({ctx:context,input:{[key]:7}})).rejects.toMatchObject({code:"FORBIDDEN"});expect(deleted).toBe(false);expect(db.rows(organizations)).toHaveLength(1);expect(actorIncluded).toBe(1);});
 it.each([["delete","orgs","id"],["deleteOrg","platformAdmin","orgId"]])("%s/%s site admin cannot destroy current owner-protected school",async(name,ancestor,key)=>{db.rows(users)[0].role="site_admin";await expect(handler(name,ancestor)({ctx:context,input:{[key]:7}})).rejects.toMatchObject({code:"FORBIDDEN"});expect(db.rows(organizations)).toHaveLength(1);expect(deleted).toBe(false);});
 it.each([["delete","orgs","id"],["deleteOrg","platformAdmin","orgId"]])("%s/%s current owner authorizes exact-school callback",async(name,ancestor,key)=>{await handler(name,ancestor)({ctx:context,input:{[key]:7}});expect(deleted).toBe(true);expect(db.rows(organizations)).toEqual([]);expect(actorIncluded).toBe(1);});
});
