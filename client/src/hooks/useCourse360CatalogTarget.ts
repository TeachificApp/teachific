import { useEffect, useRef } from "react";

const route = () => typeof window === "undefined" ? "" : `${window.location.pathname}${window.location.search}`;
/** Invalidate captured operations on target changes, including A→B→A, before effect cleanup. */
export function useCourse360CatalogTarget(target: readonly unknown[]) {
  const identity = JSON.stringify(target);
  const currentRoute = route();
  const state = useRef({ identity, route: currentRoute, epoch: 0 });
  const mounted = useRef(false);
  if (state.current.identity !== identity || state.current.route !== currentRoute)
    state.current = { identity, route: currentRoute, epoch: state.current.epoch + 1 };
  const captured = state.current;
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  return {
    key: `${identity}:${captured.epoch}`,
    isCurrent: () => mounted.current && state.current === captured && route() === captured.route,
  };
}
