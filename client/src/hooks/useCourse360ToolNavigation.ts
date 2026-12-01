import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/useAuth";

/** Discovery only: the server's effective Web DTO owns private-tool decisions.
 * Never infer a grant from payment, plan, legacy role, or another tool's access.
 * The query is shared with ProductSwitcher; unavailable/loading/error stays closed.
 */
export function useCourse360ToolNavigation() {
  const { user } = useAuth();
  const status = trpc.billing.getAllSubscriptions.useQuery(undefined, {
    enabled: !!user,
    retry: false,
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
  const confirmed = !!user && !status.isLoading && !status.error && !!status.data;
  const hasWeb = (app: "studio" | "creator") => {
    const access = status.data?.[app];
    return confirmed && access?.isActive === true && ["web", "bundle"].includes(access.tier);
  };
  return { hasStudio: hasWeb("studio"), hasCreator: hasWeb("creator"), status };
}
