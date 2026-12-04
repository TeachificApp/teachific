import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";

/** A school switch invalidates staged AI work even if it switches away and back. */
export function useCourse360CatalogScope(expectedOrgId?: number | null) {
  const { user } = useAuth();
  const client = useQueryClient();
  const [switchEpoch, setSwitchEpoch] = useState(0);
  const [switching, setSwitching] = useState(false);
  const synchronousEpoch = useRef(0);
  const active = trpc.orgs.getActiveOrg.useQuery(undefined, { enabled: !!user, staleTime: 0 });
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    const cache = client.getMutationCache();
    const refresh = () => {
      const pending = cache.getAll().some(mutation => {
        const key = mutation.options.mutationKey;
        return Array.isArray(key) && JSON.stringify(key).includes('"setActiveOrg"') && mutation.state.status === "pending";
      });
      if (mounted.current) setSwitching(pending);
    };
    const stop = cache.subscribe(event => {
      const key = event.mutation?.options.mutationKey;
      if (!Array.isArray(key) || !JSON.stringify(key).includes('"setActiveOrg"')) return;
      synchronousEpoch.current += 1;
      if (mounted.current) setSwitchEpoch(value => value + 1);
      refresh();
    });
    refresh();
    return () => { mounted.current = false; stop(); };
  }, [client]);
  const orgId = active.data?.orgId ?? null;
  const ready = !!user && !!orgId && !switching && (!expectedOrgId || expectedOrgId === orgId);
  const capturedEpoch = synchronousEpoch.current;
  return { orgId, actorId: user?.id ?? null, ready, switching,
    isCurrent: () => mounted.current && synchronousEpoch.current === capturedEpoch && ready,
    key: `${user?.id ?? "guest"}:${orgId ?? "none"}:${switchEpoch}` };
}
