import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";

const marketingQuery = (query: { queryKey: readonly unknown[] }) => /"(?:emailCampaign|newsletter|emailWorkflow)"/.test(JSON.stringify(query.queryKey));

/** Saved server selection is context; only the fresh exact-school RPC grants access. */
export function useMarketingAccess() {
  const { user, loading, isAuthenticated } = useAuth();
  const client = useQueryClient();
  const utils = trpc.useUtils();
  const [switching, setSwitching] = useState(false);
  const [switchEpoch, setSwitchEpoch] = useState(0);
  const switchGeneration = useRef(0);
  useEffect(() => {
    let mounted = true;
    const cache = client.getMutationCache();
    const isSwitch = (key: unknown) => Array.isArray(key) && JSON.stringify(key).includes('"setActiveOrg"');
    const lifecycleByMutation = new WeakMap<object, "pending" | "settled">();
    const stop = cache.subscribe(event => {
      if (event.type !== "updated" || !isSwitch(event.mutation.options.mutationKey)) return;
      const transition = event.action.type === "pending"
        ? "pending"
        : event.action.type === "success" || event.action.type === "error"
          ? "settled"
          : null;
      if (!transition || lifecycleByMutation.get(event.mutation) === transition) return;
      lifecycleByMutation.set(event.mutation, transition);
      const generation = ++switchGeneration.current;
      const pending = cache.getAll().some(m => isSwitch(m.options.mutationKey) && m.state.status === "pending");
      setSwitchEpoch(value => value + 1);
      setSwitching(true);
      if (!pending) {
        void (async () => {
          await client.cancelQueries({ predicate: marketingQuery });
          await Promise.allSettled([
            client.resetQueries({ predicate: marketingQuery }),
            utils.orgs.getActiveOrg.invalidate(),
          ]);
          if (mounted && switchGeneration.current === generation && !cache.getAll().some(m => isSwitch(m.options.mutationKey) && m.state.status === "pending")) setSwitching(false);
        })().catch(() => { /* Fail closed until a fresh switch/selection can be verified. */ });
      }
    });
    setSwitching(cache.getAll().some(m => isSwitch(m.options.mutationKey) && m.state.status === "pending"));
    return () => { mounted = false; stop(); };
  }, [client, utils]);
  const selection = trpc.orgs.getActiveOrg.useQuery(undefined, {
    enabled: !!user && !loading && !switching, staleTime: 0, refetchOnMount: "always",
  });
  const selectedOrgId = selection.data?.orgId ?? undefined;
  const access = trpc.emailCampaign.getAccess.useQuery(selectedOrgId ? { orgId: selectedOrgId } : undefined, {
    enabled: !!user && !loading && !switching && !selection.isError && !selection.isLoading && !selection.isFetching,
    staleTime: 0, refetchOnMount: "always", retry: false,
  });
  // No saved row on first login: the server's existing resolver plus fresh
  // exact-school membership supplies context, never actor.orgId or a badge.
  const orgId = selectedOrgId ?? (access.data?.actorId === user?.id ? access.data?.orgId : undefined);
  const scope = `${user?.id ?? "anonymous"}:${selectedOrgId ?? "server-default"}:${switchEpoch}`;
  const previousScope = useRef(scope);
  useEffect(() => {
    if (previousScope.current === scope) return;
    previousScope.current = scope;
    // Cancel old responses before invalidating unkeyed nested marketing queries.
    void (async () => {
      await client.cancelQueries({ predicate: marketingQuery });
      await client.resetQueries({ predicate: marketingQuery });
      await Promise.allSettled([utils.emailCampaign.invalidate(), utils.newsletter.invalidate(), utils.emailWorkflow.invalidate()]);
    })().catch(() => { /* Query errors stay visible; stale data never grants access. */ });
  }, [scope, client, utils]);
  const pending = loading || switching || (!!user && (selection.isLoading || selection.isFetching || access.isLoading || access.isFetching));
  const allowed = !!user && isAuthenticated && !pending && !selection.isError && !access.isError && !!orgId && access.data?.orgId === orgId && access.data.actorId === user.id && access.data.canManage === true;
  return { user, isAuthenticated, orgId, scope, loading: pending, allowed,
    error: selection.error ?? access.error,
    automationAvailable: allowed && access.data?.automationAvailable === true,
  };
}
