import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { trpc } from "@/lib/trpc";

/** Clear pending secrets as soon as a saved-school switch starts, not just when
 * a new org-context response eventually arrives. Does not grant marketing access. */
export function useCourse360EmailSettingsScope() {
  const client = useQueryClient();
  const utils = trpc.useUtils();
  const revision = useRef(0);
  const [epoch, setEpoch] = useState(0);
  const [switching, setSwitching] = useState(false);
  useEffect(() => {
    let mounted = true;
    const cache = client.getMutationCache();
    const isSwitch = (key: unknown) => Array.isArray(key) && JSON.stringify(key).includes('"setActiveOrg"');
    const transitions = new WeakMap<object, string>();
    const pending = () => cache.getAll().some(mutation => isSwitch(mutation.options.mutationKey) && mutation.state.status === "pending");
    setSwitching(pending());
    const stop = cache.subscribe(event => {
      if (!mounted || event.type !== "updated" || !isSwitch(event.mutation.options.mutationKey)) return;
      const phase = event.action.type;
      if (phase !== "pending" && phase !== "success" && phase !== "error") return;
      if (transitions.get(event.mutation) === phase) return;
      transitions.set(event.mutation, phase);
      // Ref changes synchronously so old callback closures fail closed before
      // React commits the remount that erases typed key/visibility state.
      revision.current += 1;
      setEpoch(revision.current);
      setSwitching(pending());
      if (!pending()) {
        void utils.orgs.myContext.invalidate().catch(() => { /* Fresh status query still fails closed. */ });
      }
    });
    return () => { mounted = false; stop(); };
  }, [client, utils]);
  const snapshot = epoch;
  return { epoch, switching, isCurrent: () => revision.current === snapshot && !switching };
}
