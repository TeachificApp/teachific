import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";

export type CollectionScopeInput = { actorId: number; orgId: number };
export type Course360CollectionScope = {
  key: string;
  ready: boolean;
  input: CollectionScopeInput;
  isCurrent: () => boolean;
};

/** Collection authorization is fresh persisted identity/school, not a campaign tier. */
export function useCourse360CollectionScope() {
  const { user } = useAuth();
  const client = useQueryClient();
  const active = trpc.orgs.getActiveOrg.useQuery(undefined, { enabled: !!user, staleTime: 0 });
  const expectedOrgId = active.data?.orgId ?? null;
  const [epoch, setEpoch] = useState(0);
  const [switching, setSwitching] = useState(false);
  const [acceptedKey, setAcceptedKey] = useState<string | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const synchronousEpoch = useRef(0);
  const mounted = useRef(false);
  const key = `${user?.id ?? "guest"}:${expectedOrgId ?? "none"}:${epoch}`;
  const live = useRef({ key, valid: false });
  if (live.current.key !== key) live.current = { key, valid: false };

  const fresh = trpc.lmsAdmin.collectionScope.useQuery(undefined, {
    enabled: !!user && !!expectedOrgId && !switching,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
    retry: false,
  });

  useEffect(() => {
    mounted.current = true;
    const cache = client.getMutationCache();
    const isSwitch = (mutation: { options: { mutationKey?: readonly unknown[] } }) =>
      JSON.stringify(mutation.options.mutationKey ?? []).includes('"setActiveOrg"');
    const refresh = () => setSwitching(cache.getAll().some(m => isSwitch(m) && m.state.status === "pending"));
    const stop = cache.subscribe(event => {
      if (!event.mutation || !isSwitch(event.mutation)) return;
      // Invalidate before React renders, including a switch away and back.
      live.current.valid = false;
      synchronousEpoch.current += 1;
      setEpoch(synchronousEpoch.current);
      refresh();
    });
    refresh();
    return () => { mounted.current = false; live.current.valid = false; stop(); };
  }, [client]);

  useEffect(() => {
    let cancelled = false;
    live.current.valid = false;
    if (!user || !expectedOrgId || switching) return;
    // Do not accept a cached result from a previous actor or school lifecycle.
    void fresh.refetch().then(result => {
      if (cancelled || !mounted.current || live.current.key !== key) return;
      if (result.data?.actorId === user.id && result.data?.orgId === expectedOrgId && !result.error) {
        setAcceptedKey(key);
      } else {
        setFailedKey(key);
      }
    }).catch(() => { if (!cancelled && live.current.key === key) setFailedKey(key); });
    return () => { cancelled = true; live.current.valid = false; };
  }, [key, switching, user?.id, expectedOrgId, fresh.refetch]);

  // A same-identity/school background refetch keeps the accepted draft mounted.
  // Known denial/mismatch still revokes it; every write reauthorizes on the server.
  const ready = !!user && !!expectedOrgId && !switching && acceptedKey === key &&
    failedKey !== key && !fresh.isError && fresh.data?.actorId === user.id && fresh.data?.orgId === expectedOrgId;
  live.current.valid = ready;
  const input = useMemo(() => ({ actorId: user?.id ?? 0, orgId: expectedOrgId ?? 0 }), [user?.id, expectedOrgId]);
  const capturedEpoch = synchronousEpoch.current;
  return {
    key, ready, input,
    error: failedKey === key || fresh.isError,
    switching,
    isCurrent: () => mounted.current && live.current.valid && live.current.key === key && synchronousEpoch.current === capturedEpoch,
  };
}

/** An old file-reader or mutation completion cannot update a reopened draft. */
export function useCollectionDraftFence(scope: Course360CollectionScope) {
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  return () => mounted.current && scope.isCurrent();
}
