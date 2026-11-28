import { eq, and } from "drizzle-orm";
import { organizations, orgMembers, userActiveOrg, users } from "../drizzle/schema";
import { course360PaymentManualGrants } from "./lib/course360PaymentTables";
import { TRPCError } from "@trpc/server";
export const course360LaunchCorrectiveAccount = "acct_correctiveSynthetic";
export function course360LaunchCorrectiveSeedAuthor(db: any, userId = 10, orgId = 5, app = "quiz_creator", tier = "web") {
  db.seed(users, [{ id: userId, role: "user", name: "Synthetic author", email: `author${userId}@example.test` }]);
  db.seed(organizations, [{ id: orgId, slug: orgId === 1 ? "northwind" : "synthetic-school", name: "Synthetic school", isActive: true }]);
  db.seed(userActiveOrg, [{ userId, orgId }]);
  db.seed(orgMembers, [{ id: 1, userId, orgId, role: "org_admin", memberSubRole: "basic_member" }]);
  db.seed(course360PaymentManualGrants, [{ id: "corrective-reviewed-manual", orgId, userId, product: app, tier, actorId: 200, source: "synthetic-reviewed-grant", reason: "Test-only explicit paid authority fixture", expiresAt: null, revokedAt: null }]);
}
export function course360LaunchCorrectiveDbExports(getDb: () => any) {
  const first = async (table: any, condition: any) => (await getDb().select().from(table).where(condition).limit(1))[0];
  return {
    getDb: async () => getDb(),
    getUserById: (id: number) => first(users, eq(users.id, id)),
    getOrgMember: (orgId: number, userId: number) => first(orgMembers, and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId))),
    getOrgIdForUserWithFallback: async (userId: number) => (await first(userActiveOrg, eq(userActiveOrg.userId, userId)))?.orgId ?? null,
    getOrgIdForUser: async (userId: number) => (await first(userActiveOrg, eq(userActiveOrg.userId, userId)))?.orgId ?? null,
    requireOrgAdmin: async (userId: number, _browserRole: string, requestedOrgId: number) => {
      const selected = await first(userActiveOrg, eq(userActiveOrg.userId, userId));
      const school = await first(organizations, and(eq(organizations.id, requestedOrgId), eq(organizations.isActive, true)));
      const member = await first(orgMembers, and(eq(orgMembers.orgId, requestedOrgId), eq(orgMembers.userId, userId)));
      if (!school || selected?.orgId !== requestedOrgId || !["org_super_admin", "org_admin", "sub_admin"].includes(member?.role)) throw new TRPCError({ code: "FORBIDDEN", message: "Persisted selected-school administrator authority is required." });
      return requestedOrgId;
    },
  };
}
