import type { ReactNode } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { getSubdomain } from "@/hooks/useSubdomain";
import { useOrgScope } from "@/hooks/useOrgScope";
import { course360LaunchOwnerCanManageSchool } from "@/lib/course360LaunchOwnerNavigation";

/** UI mount boundary only; existing tool RPCs remain the authorization authority. */
export function Course360OrganizationToolRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { orgId, ready } = useOrgScope();
  const context = trpc.orgs.myContext.useQuery(
    { subdomain: getSubdomain() ?? undefined },
    { enabled: !!user },
  );
  if (loading || (!!user && !context.error && (context.isLoading || (!!context.data?.org && !ready)))) {
    return <div role="status" className="p-6 text-sm text-muted-foreground">Checking organization access…</div>;
  }
  const ownActiveOrganization = !!orgId && context.data?.org?.id === orgId;
  if (!user || context.error || !ownActiveOrganization ||
      !course360LaunchOwnerCanManageSchool(user.role, context.data?.role)) {
    return <div role="alert" className="p-6 text-sm text-muted-foreground">Organization-admin access required for the selected organization.</div>;
  }
  return <>{children}</>;
}
