import { useState, useEffect, useMemo, useRef } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { getSubdomain } from "@/hooks/useSubdomain";

/**
 * useOrgScope — resolves the active org for the current user.
 *
 * Priority order:
 * 1. Subdomain override: if on an org subdomain (e.g. myorg.teachific.app),
 *    always use that org's ID regardless of saved preferences.
 * 2. Saved activeOrgPref: if the user has a saved active org preference.
 * 3. Default: first org in the list.
 */
export function useOrgScope() {
  const { user } = useAuth();
  const isPlatformAdmin = user?.role === "site_owner" || user?.role === "site_admin";
  const [selectedOrgId, setSelectedOrgIdState] = useState<number | null>(null);
  const selectionLock = useRef(false);
  const mounted = useRef(false);
  const currentUserId = useRef(user?.id);
  currentUserId.current = user?.id;
  const setActiveOrg = trpc.orgs.setActiveOrg.useMutation();
  const utils = trpc.useUtils();

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // Detect subdomain slug (e.g. "sona-medical-solutions" from sona-medical-solutions.teachific.app)
  const subdomainSlug = getSubdomain();

  // Look up org by subdomain slug (only when on a subdomain)
  const { data: subdomainOrg } = trpc.orgs.getBySlug.useQuery(
    { slug: subdomainSlug! },
    { enabled: !!user && !!subdomainSlug }
  );

  // Platform admins: use platformAdmin.listOrgs
  const { data: allOrgs } = trpc.platformAdmin.listOrgs.useQuery(undefined, {
    enabled: !!user && isPlatformAdmin,
    select: (orgs) => orgs.filter((org) => org.isActive),
  });

  // Org admins: only orgs where user has admin-level role
  const { data: myAdminOrgs, isLoading: adminOrgsLoading } = trpc.orgs.myAdminOrgs.useQuery(undefined, {
    enabled: !!user && !isPlatformAdmin,
  });

  // All orgs (for regular member fallback)
  const { data: myOrgs } = trpc.orgs.myOrgs.useQuery(undefined, {
    enabled: !!user && !isPlatformAdmin,
  });

  // Active org preference from server (only used when NOT on a subdomain)
  const { data: activeOrgPref, isLoading: activeOrgLoading } = trpc.orgs.getActiveOrg.useQuery(undefined, {
    enabled: !!user && !subdomainSlug,
  });

  // Determine the "primary" org ID for linked-orgs lookup.
  // On a subdomain: use the subdomain org's ID so we get its links.
  // Otherwise: use selectedOrgId.
  const linkedOrgsQueryId = selectedOrgId;

  // Linked orgs for the currently selected org (accepted links only)
  const { data: linkedOrgsData } = trpc.orgs.link.list.useQuery(
    { orgId: linkedOrgsQueryId! },
    {
      enabled: !!user && !!linkedOrgsQueryId && (isPlatformAdmin || !!myAdminOrgs?.some((org: any) => org.id === linkedOrgsQueryId)),
    }
  );

  const isOrgAdmin = isPlatformAdmin || (myAdminOrgs && myAdminOrgs.length > 0);

  // Base admin orgs (without linked)
  const baseAdminOrgs = useMemo(
    () => (isPlatformAdmin ? (allOrgs ?? []) : (myAdminOrgs ?? [])) as any[],
    [isPlatformAdmin, allOrgs, myAdminOrgs]
  );

  // Merge linked orgs into adminOrgs (deduplicated by id)
  const adminOrgs = useMemo(() => {
    const extras: any[] = [];
    if (linkedOrgsData && linkedOrgsData.length > 0) {
      const existingIds = new Set(baseAdminOrgs.map((o: any) => o.id));
      linkedOrgsData
        .filter((l: any) => !!l.linkedOrg)
        .map((l: any) => ({ ...l.linkedOrg, isLinked: true }))
        .filter((o: any) => o && !existingIds.has(o.id))
        .forEach((o: any) => extras.push(o));
    }
    // A host lookup is branding/context, not membership or switch authority.
    // Platform support may see it; regular users need the authorized admin list.
    if (subdomainOrg && isPlatformAdmin) {
      const allIds = new Set([...baseAdminOrgs.map((o: any) => o.id), ...extras.map((o: any) => o.id)]);
      if (!allIds.has(subdomainOrg.id)) {
        extras.push({ ...subdomainOrg, isLinked: true });
      }
    }
    return [...baseAdminOrgs, ...extras];
  }, [baseAdminOrgs, linkedOrgsData, subdomainOrg, isPlatformAdmin]);

  // ── Subdomain override (highest priority) ──
  // When on an org subdomain, always force selectedOrgId to that org's ID.
  useEffect(() => {
    if (!subdomainSlug || !subdomainOrg) return;
    if (selectedOrgId === subdomainOrg.id) return;
    setSelectedOrgIdState(subdomainOrg.id);
  }, [subdomainSlug, subdomainOrg, selectedOrgId]);

  // ── Auto-select for platform admins (no subdomain) ──
  useEffect(() => {
    if (subdomainSlug) return; // subdomain takes priority
    if (activeOrgLoading) return; // Do not outrun the persisted server preference.
    if (!isPlatformAdmin || !allOrgs || allOrgs.length === 0) return;
    if (selectedOrgId !== null) return;
    if (activeOrgPref?.orgId) {
      const saved = adminOrgs.find((o: any) => o.id === activeOrgPref.orgId);
      if (saved) { setSelectedOrgIdState(saved.id); return; }
    }
    const primary = (allOrgs as any[]).find((o: any) => o.isPrimary);
    setSelectedOrgIdState(primary ? primary.id : (allOrgs as any[])[0].id);
  }, [isPlatformAdmin, allOrgs, selectedOrgId, activeOrgPref, adminOrgs, subdomainSlug, activeOrgLoading]);

  // ── Auto-select for org admins (no subdomain) ──
  useEffect(() => {
    if (subdomainSlug) return; // subdomain takes priority
    if (activeOrgLoading) return;
    if (isPlatformAdmin || !myAdminOrgs || myAdminOrgs.length === 0) return;
    if (selectedOrgId !== null) return;
    if (activeOrgPref?.orgId) {
      // Owning another school must not silently replace an existing learner's
      // saved school. Only an explicit successful switch persists a new one.
      const saved = adminOrgs.find((o: any) => o.id === activeOrgPref.orgId) ?? myOrgs?.find((o: any) => o.id === activeOrgPref.orgId);
      if (saved) { setSelectedOrgIdState(saved.id); return; }
      if (!myOrgs) return; // Wait for the exact saved membership lookup.
    }
    setSelectedOrgIdState((myAdminOrgs as any[])[0].id);
  }, [isPlatformAdmin, myAdminOrgs, myOrgs, selectedOrgId, activeOrgPref, adminOrgs, subdomainSlug, activeOrgLoading]);

  // ── Fallback for regular members (no subdomain) ──
  useEffect(() => {
    if (subdomainSlug) return; // subdomain takes priority
    if (isPlatformAdmin) return;
    if (adminOrgsLoading || activeOrgLoading) return;
    if (myAdminOrgs && myAdminOrgs.length > 0) return;
    if (!myOrgs || myOrgs.length === 0) return;
    if (selectedOrgId !== null) return;
    setSelectedOrgIdState((myOrgs as any[])[0].id);
  }, [isPlatformAdmin, myAdminOrgs, myOrgs, selectedOrgId, subdomainSlug, adminOrgsLoading, activeOrgLoading]);

  const setSelectedOrgId = async (orgId: number) => {
    if (!user || !isOrgAdmin || !Number.isSafeInteger(orgId) || orgId <= 0 || !adminOrgs.some((org: any) => org.id === orgId)) {
      throw new Error("Choose an organization you administer. Ask its owner to grant access if needed.");
    }
    if (selectionLock.current) throw new Error("An organization switch is already in progress. Please wait.");
    selectionLock.current = true;
    const requestedBy = user.id;
    try {
      // Persist even when this is the locally displayed default. Local/host
      // context is not proof that the capability service has a saved selection.
      const result = await setActiveOrg.mutateAsync({ orgId });
      if (!result?.ok) throw new Error("The organization selection was not confirmed. Please retry.");
      if (!mounted.current || currentUserId.current !== requestedBy) throw new Error("Your sign-in changed. Sign in again before switching organizations.");
      setSelectedOrgIdState(orgId);
      // A cache refresh failure must not disguise a successful persisted switch.
      await Promise.allSettled([
        utils.orgs.getActiveOrg.invalidate(),
        utils.orgs.link.list.invalidate({ orgId }),
      ]);
      if (!mounted.current || currentUserId.current !== requestedBy) throw new Error("Your sign-in changed. Sign in again before switching organizations.");
    } finally {
      selectionLock.current = false;
    }
  };

  const orgId: number | null = selectedOrgId;

  return {
    showOrgSelector: false,
    orgId,
    orgs: isPlatformAdmin ? (allOrgs ?? []) : (myOrgs ?? []),
    adminOrgs,
    isOrgAdmin: !!isOrgAdmin,
    setSelectedOrgId,
    ready: orgId !== null,
  };
}
