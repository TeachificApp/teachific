import { restoreCourse360LaunchRepairIntegrationSource } from "./course360LaunchRepairIntegrationPreservation";
import { createHash } from "node:crypto";

/** Exact launch-owner inverse only; independent baseline hashes stay mandatory.
 * The final integrator may run this BEFORE existing trademark/copy inverses.
 * Never accepts unrelated byte changes or removes legacy assertions.
 */
export const COURSE360_LAUNCH_OWNER_INVERSES = [
  {
    "path": "client/src/components/OrgSwitcher.tsx",
    "baselineSha256": "a77f38129cd9023d76822573fd686f7c6d26cbcc619feb6685eade62d9d39d23",
    "repairedSha256": "2ab5ca29832cbbe1c1f1043b1d11d68f63539e7394a4be093cf0c416e4c12735",
    "edits": [
      {
        "before": "import { useState } from \"react\";\nimport { useLocation } from \"wouter\";\nimport { useOrgScope } from \"@/hooks/useOrgScope\";\nimport { useAuth } from \"@/_core/hooks/useAuth\";\nimport { getOrgSubdomainUrl } from \"@/hooks/useSubdomain\";\nimport {\n  DropdownMenu,\n  DropdownMenuContent,\n",
        "after": "import { useRef, useState } from \"react\";\nimport { useLocation } from \"wouter\";\nimport { useOrgScope } from \"@/hooks/useOrgScope\";\nimport { useAuth } from \"@/_core/hooks/useAuth\";\nimport { getOrgSubdomainUrl } from \"@/hooks/useSubdomain\";\nimport { course360LaunchOwnerNavigate } from \"@/lib/course360LaunchOwnerNavigation\";\nimport {\n  DropdownMenu,\n  DropdownMenuContent,\n"
      },
      {
        "before": "export function OrgSwitcher({ isCollapsed }: OrgSwitcherProps) {\n  const [, setLocation] = useLocation();\n  const { user } = useAuth();\n  const { orgId, adminOrgs, isOrgAdmin, setSelectedOrgId } = useOrgScope();\n  const [open, setOpen] = useState(false);\n\n  const isPlatformAdmin = user?.role === \"site_owner\" || user?.role === \"site_admin\";\n  // Show the switcher for any user who can manage organizations.\n",
        "after": "export function OrgSwitcher({ isCollapsed }: OrgSwitcherProps) {\n  const [, setLocation] = useLocation();\n  const { user } = useAuth();\n  const { orgId, orgs, adminOrgs, isOrgAdmin, setSelectedOrgId } = useOrgScope();\n  const [open, setOpen] = useState(false);\n  const [switching, setSwitching] = useState(false);\n  const [switchError, setSwitchError] = useState(\"\");\n  const switchLock = useRef(false);\n\n  const isPlatformAdmin = user?.role === \"site_owner\" || user?.role === \"site_admin\";\n  // Show the switcher for any user who can manage organizations.\n"
      },
      {
        "before": "  const hasOrganizations = (adminOrgs?.length ?? 0) > 0;\n\n  const activeOrg = hasOrganizations\n    ? (adminOrgs.find((o: any) => o.id === orgId) ?? adminOrgs[0])\n    : null;\n\n  if (!canManageOrganizations) return null;\n\n  const handleSwitch = async (id: number) => {\n    if (!hasOrganizations || id === orgId) { setOpen(false); return; }\n    const org = adminOrgs.find((o: any) => o.id === id);\n    setOpen(false);\n    // Always navigate to the org's own subdomain so the subdomain context is set correctly.\n    // This handles both linked orgs and own orgs when switching from a subdomain.\n    if (org?.slug) {\n      window.location.href = getOrgSubdomainUrl(org.slug, \"/lms\");\n      return;\n    }\n    // Fallback for orgs without a slug (shouldn't happen in practice)\n    await setSelectedOrgId(id);\n    window.location.href = \"/lms\";\n  };\n\n  const initials = (name: string) =>\n",
        "after": "  const hasOrganizations = (adminOrgs?.length ?? 0) > 0;\n\n  const activeOrg = hasOrganizations\n    ? (adminOrgs.find((o: any) => o.id === orgId) ?? orgs?.find((o: any) => o.id === orgId) ?? null)\n    : null;\n\n  if (!canManageOrganizations) return null;\n\n  const handleSwitch = async (id: number) => {\n    if (switchLock.current || !hasOrganizations) return;\n    const org = adminOrgs.find((o: any) => o.id === id);\n    if (!org) return;\n    switchLock.current = true;\n    setSwitching(true);\n    setSwitchError(\"\");\n    try {\n      // Every path (including the displayed default) must save authorized scope\n      // before leaving this host. Claims and email never select a school for us.\n      await setSelectedOrgId(id);\n      setOpen(false);\n      course360LaunchOwnerNavigate(org.slug ? getOrgSubdomainUrl(org.slug, \"/lms\") : \"/lms\");\n    } catch {\n      setSwitchError(\"Unable to complete the organization switch. Retry, or ask the school owner to confirm your administrator access.\");\n    } finally {\n      switchLock.current = false;\n      setSwitching(false);\n    }\n  };\n\n  const initials = (name: string) =>\n"
      },
      {
        "before": "              isCollapsed && \"justify-center px-1\"\n            )}\n            title={isCollapsed ? (activeOrg?.name ?? \"Organizations\") : undefined}\n          >\n            <Avatar className=\"h-6 w-6 shrink-0 rounded-md border border-sidebar-border/40\">\n              {activeOrg?.logoUrl ? (\n",
        "after": "              isCollapsed && \"justify-center px-1\"\n            )}\n            title={isCollapsed ? (activeOrg?.name ?? \"Organizations\") : undefined}\n            disabled={switching}\n            aria-busy={switching}\n          >\n            <Avatar className=\"h-6 w-6 shrink-0 rounded-md border border-sidebar-border/40\">\n              {activeOrg?.logoUrl ? (\n"
      },
      {
        "before": "            <DropdownMenuItem\n              key={org.id}\n              onClick={() => handleSwitch(org.id)}\n              className=\"flex items-center gap-2.5 cursor-pointer\"\n            >\n              <Avatar className=\"h-6 w-6 shrink-0 rounded-md border border-border/40\">\n",
        "after": "            <DropdownMenuItem\n              key={org.id}\n              onClick={() => handleSwitch(org.id)}\n              disabled={switching}\n              className=\"flex items-center gap-2.5 cursor-pointer\"\n            >\n              <Avatar className=\"h-6 w-6 shrink-0 rounded-md border border-border/40\">\n"
      },
      {
        "before": "          <DropdownMenuSeparator />\n          <DropdownMenuItem\n            onClick={() => { setOpen(false); setLocation(\"/create-organization\"); }}\n            className=\"cursor-pointer text-primary focus:text-primary\"\n          >\n            <Plus className=\"mr-2 h-4 w-4\" />\n",
        "after": "          <DropdownMenuSeparator />\n          <DropdownMenuItem\n            onClick={() => { setOpen(false); setLocation(\"/create-organization\"); }}\n            disabled={switching}\n            className=\"cursor-pointer text-primary focus:text-primary\"\n          >\n            <Plus className=\"mr-2 h-4 w-4\" />\n"
      },
      {
        "before": "          </DropdownMenuItem>\n          <DropdownMenuItem\n            onClick={() => { setOpen(false); setLocation(\"/link-organization\"); }}\n            className=\"cursor-pointer\"\n          >\n            <Link2 className=\"mr-2 h-4 w-4\" />\n",
        "after": "          </DropdownMenuItem>\n          <DropdownMenuItem\n            onClick={() => { setOpen(false); setLocation(\"/link-organization\"); }}\n            disabled={switching}\n            className=\"cursor-pointer\"\n          >\n            <Link2 className=\"mr-2 h-4 w-4\" />\n"
      },
      {
        "before": "          </DropdownMenuItem>\n        </DropdownMenuContent>\n      </DropdownMenu>\n    </div>\n  );\n}\n",
        "after": "          </DropdownMenuItem>\n        </DropdownMenuContent>\n      </DropdownMenu>\n      {switching && <p role=\"status\" className=\"px-2 pt-1 text-xs text-sidebar-foreground\">Switching organization…</p>}\n      {switchError && <p role=\"alert\" className=\"px-2 pt-1 text-xs text-destructive\">{switchError}</p>}\n    </div>\n  );\n}\n"
      }
    ]
  },
  {
    "path": "client/src/components/DashboardLayout.tsx",
    "baselineSha256": "400c76fef40748fd7ea4c3f0e17132523768b3124100d27493408d5639ee3650",
    "repairedSha256": "7f0dafcad5b50a0104ddbd443708cf6413789efe72614a3de21e060b22c6b9e1",
    "edits": [
      {
        "before": "import { ProductSwitcher } from \"./ProductSwitcher\";\nimport { OrgSwitcher } from \"./OrgSwitcher\";\nimport { COURSE360_PLATFORM_LOGO_ALT, COURSE360_PLATFORM_LOGO_URL } from \"@/config/platformBrand\";\n\n// ─── Impersonation Banner ────────────────────────────────────────────────────\nfunction ImpersonationBanner({ userName }: { userName: string }) {\n",
        "after": "import { ProductSwitcher } from \"./ProductSwitcher\";\nimport { OrgSwitcher } from \"./OrgSwitcher\";\nimport { COURSE360_PLATFORM_LOGO_ALT, COURSE360_PLATFORM_LOGO_URL } from \"@/config/platformBrand\";\nimport { course360LaunchOwnerCanManageSchool } from \"@/lib/course360LaunchOwnerNavigation\";\n\n// ─── Impersonation Banner ────────────────────────────────────────────────────\nfunction ImpersonationBanner({ userName }: { userName: string }) {\n"
      },
      {
        "before": "  external?: boolean;\n  adminOnly?: boolean;\n  ownerOnly?: boolean;\n  subItems?: NavSubItem[];\n};\ntype NavGroup = {\n",
        "after": "  external?: boolean;\n  adminOnly?: boolean;\n  ownerOnly?: boolean;\n  schoolAdminOnly?: boolean;\n  subItems?: NavSubItem[];\n};\ntype NavGroup = {\n"
      },
      {
        "before": "        icon: LayoutTemplate,\n        label: \"Edit Home Page\",\n        path: \"/lms/school/landing-builder\",\n        adminOnly: true,\n      },\n      {\n        icon: Settings,\n        label: \"Settings\",\n        path: \"/lms/settings\",\n        adminOnly: true,\n      },\n    ],\n  },\n",
        "after": "        icon: LayoutTemplate,\n        label: \"Edit Home Page\",\n        path: \"/lms/school/landing-builder\",\n        schoolAdminOnly: true,\n      },\n      {\n        icon: Settings,\n        label: \"Settings\",\n        path: \"/lms/settings\",\n        schoolAdminOnly: true,\n      },\n    ],\n  },\n"
      },
      {
        "before": "  if (loading || (user && orgLoading)) return <DashboardLayoutSkeleton />;\n\n  // Regular members (role: member or user) get the student layout — no admin sidebar\n  const isAdminRole = (\n    user?.role === \"site_owner\" ||\n    user?.role === \"site_admin\" ||\n    user?.role === \"org_super_admin\" ||\n    orgCtx?.role === \"org_admin\"\n  );\n  if (user && !isAdminRole) {\n    return <StudentLayout>{children}</StudentLayout>;\n  }\n\n  if (!user) {\n",
        "after": "  if (loading || (user && orgLoading)) return <DashboardLayoutSkeleton />;\n\n  // Regular members (role: member or user) get the student layout — no admin sidebar\n  const isAdminRole = course360LaunchOwnerCanManageSchool(user?.role, orgCtx?.role);\n  if (user && !isAdminRole) {\n    // A learner may explicitly own a different, newly claimed school. Keep its\n    // switch control reachable, without exposing admin navigation for this one.\n    // OrgSwitcher independently renders nothing for users with no admin schools.\n    return <StudentLayout><OrgSwitcher />{children}</StudentLayout>;\n  }\n\n  if (!user) {\n"
      },
      {
        "before": "      } : undefined}\n    >\n      <SidebarProvider style={{ \"--sidebar-width\": `${sidebarWidth}px` } as CSSProperties}>\n        <DashboardLayoutContent setSidebarWidth={setSidebarWidth} cmeEnabled={Boolean(orgCtx?.cmeEnabled)}>\n          {children}\n        </DashboardLayoutContent>\n      </SidebarProvider>\n",
        "after": "      } : undefined}\n    >\n      <SidebarProvider style={{ \"--sidebar-width\": `${sidebarWidth}px` } as CSSProperties}>\n        <DashboardLayoutContent setSidebarWidth={setSidebarWidth} cmeEnabled={Boolean(orgCtx?.cmeEnabled)} schoolAdmin={isAdminRole}>\n          {children}\n        </DashboardLayoutContent>\n      </SidebarProvider>\n"
      },
      {
        "before": "  children,\n  setSidebarWidth,\n  cmeEnabled,\n}: {\n  children: React.ReactNode;\n  setSidebarWidth: (w: number) => void;\n  cmeEnabled: boolean;\n}) {\n  const { user, logout } = useAuth();\n  const [location, setLocation] = useLocation();\n",
        "after": "  children,\n  setSidebarWidth,\n  cmeEnabled,\n  schoolAdmin,\n}: {\n  children: React.ReactNode;\n  setSidebarWidth: (w: number) => void;\n  cmeEnabled: boolean;\n  schoolAdmin: boolean;\n}) {\n  const { user, logout } = useAuth();\n  const [location, setLocation] = useLocation();\n"
      },
      {
        "before": "                      .filter((item) => {\n                        if (item.ownerOnly && !isOwner) return false;\n                        if (item.adminOnly && !isAdmin) return false;\n                        return true;\n                      })\n                      .map((item) => {\n",
        "after": "                      .filter((item) => {\n                        if (item.ownerOnly && !isOwner) return false;\n                        if (item.adminOnly && !isAdmin) return false;\n                        if (item.schoolAdminOnly && !schoolAdmin) return false;\n                        return true;\n                      })\n                      .map((item) => {\n"
      },
      {
        "before": "                  <div className=\"hidden sm:flex flex-col items-start min-w-0 max-w-[140px]\">\n                    <div className=\"flex items-center gap-1.5\">\n                      <span className=\"text-xs font-medium truncate leading-none\">{user?.name || \"User\"}</span>\n                      {(isAdmin || user?.role === \"org_admin\") && (\n                        <Badge variant=\"secondary\" className=\"text-[9px] px-1 py-0 h-4 shrink-0\">\n                          {isOwner ? \"Owner\" : user?.role === \"site_admin\" ? \"Admin\" : \"Org Admin\"}\n                        </Badge>\n",
        "after": "                  <div className=\"hidden sm:flex flex-col items-start min-w-0 max-w-[140px]\">\n                    <div className=\"flex items-center gap-1.5\">\n                      <span className=\"text-xs font-medium truncate leading-none\">{user?.name || \"User\"}</span>\n                      {(isAdmin || schoolAdmin) && (\n                        <Badge variant=\"secondary\" className=\"text-[9px] px-1 py-0 h-4 shrink-0\">\n                          {isOwner ? \"Owner\" : user?.role === \"site_admin\" ? \"Admin\" : \"Org Admin\"}\n                        </Badge>\n"
      }
    ]
  },
  {
    "path": "client/src/hooks/useOrgScope.ts",
    "baselineSha256": "9f3a766bd8ea98870f3dd53bdafe9b191234fa7ce01f7503f2548c7675b3cd73",
    "repairedSha256": "983250e7b6d83ea5ccb3d6b2b4f57fbd376b296c59d7a10fed5b60676e14c662",
    "edits": [
      {
        "before": "import { useState, useEffect, useMemo } from \"react\";\nimport { trpc } from \"@/lib/trpc\";\nimport { useAuth } from \"@/_core/hooks/useAuth\";\nimport { getSubdomain } from \"@/hooks/useSubdomain\";\n",
        "after": "import { useState, useEffect, useMemo, useRef } from \"react\";\nimport { trpc } from \"@/lib/trpc\";\nimport { useAuth } from \"@/_core/hooks/useAuth\";\nimport { getSubdomain } from \"@/hooks/useSubdomain\";\n"
      },
      {
        "before": "  const { user } = useAuth();\n  const isPlatformAdmin = user?.role === \"site_owner\" || user?.role === \"site_admin\";\n  const [selectedOrgId, setSelectedOrgIdState] = useState<number | null>(null);\n  const setActiveOrg = trpc.orgs.setActiveOrg.useMutation();\n  const utils = trpc.useUtils();\n\n  // Detect subdomain slug (e.g. \"sona-medical-solutions\" from sona-medical-solutions.teachific.app)\n  const subdomainSlug = getSubdomain();\n",
        "after": "  const { user } = useAuth();\n  const isPlatformAdmin = user?.role === \"site_owner\" || user?.role === \"site_admin\";\n  const [selectedOrgId, setSelectedOrgIdState] = useState<number | null>(null);\n  const selectionLock = useRef(false);\n  const mounted = useRef(false);\n  const currentUserId = useRef(user?.id);\n  currentUserId.current = user?.id;\n  const setActiveOrg = trpc.orgs.setActiveOrg.useMutation();\n  const utils = trpc.useUtils();\n\n  useEffect(() => {\n    mounted.current = true;\n    return () => { mounted.current = false; };\n  }, []);\n\n  // Detect subdomain slug (e.g. \"sona-medical-solutions\" from sona-medical-solutions.teachific.app)\n  const subdomainSlug = getSubdomain();\n"
      },
      {
        "before": "  });\n\n  // Org admins: only orgs where user has admin-level role\n  const { data: myAdminOrgs } = trpc.orgs.myAdminOrgs.useQuery(undefined, {\n    enabled: !!user && !isPlatformAdmin,\n  });\n\n",
        "after": "  });\n\n  // Org admins: only orgs where user has admin-level role\n  const { data: myAdminOrgs, isLoading: adminOrgsLoading } = trpc.orgs.myAdminOrgs.useQuery(undefined, {\n    enabled: !!user && !isPlatformAdmin,\n  });\n\n"
      },
      {
        "before": "  });\n\n  // Active org preference from server (only used when NOT on a subdomain)\n  const { data: activeOrgPref } = trpc.orgs.getActiveOrg.useQuery(undefined, {\n    enabled: !!user && !subdomainSlug,\n  });\n\n",
        "after": "  });\n\n  // Active org preference from server (only used when NOT on a subdomain)\n  const { data: activeOrgPref, isLoading: activeOrgLoading } = trpc.orgs.getActiveOrg.useQuery(undefined, {\n    enabled: !!user && !subdomainSlug,\n  });\n\n"
      },
      {
        "before": "  const { data: linkedOrgsData } = trpc.orgs.link.list.useQuery(\n    { orgId: linkedOrgsQueryId! },\n    {\n      enabled: !!linkedOrgsQueryId && (isPlatformAdmin || !!(myAdminOrgs && myAdminOrgs.length > 0)),\n    }\n  );\n\n",
        "after": "  const { data: linkedOrgsData } = trpc.orgs.link.list.useQuery(\n    { orgId: linkedOrgsQueryId! },\n    {\n      enabled: !!user && !!linkedOrgsQueryId && (isPlatformAdmin || !!myAdminOrgs?.some((org: any) => org.id === linkedOrgsQueryId)),\n    }\n  );\n\n"
      },
      {
        "before": "    if (linkedOrgsData && linkedOrgsData.length > 0) {\n      const existingIds = new Set(baseAdminOrgs.map((o: any) => o.id));\n      linkedOrgsData\n        .map((l: any) => ({ ...l.linkedOrg, isLinked: true }))\n        .filter((o: any) => o && !existingIds.has(o.id))\n        .forEach((o: any) => extras.push(o));\n    }\n    // Also include subdomainOrg if it's not already in the list\n    if (subdomainOrg) {\n      const allIds = new Set([...baseAdminOrgs.map((o: any) => o.id), ...extras.map((o: any) => o.id)]);\n      if (!allIds.has(subdomainOrg.id)) {\n        extras.push({ ...subdomainOrg, isLinked: true });\n      }\n    }\n    return [...baseAdminOrgs, ...extras];\n  }, [baseAdminOrgs, linkedOrgsData, subdomainOrg]);\n\n  // ── Subdomain override (highest priority) ──\n  // When on an org subdomain, always force selectedOrgId to that org's ID.\n",
        "after": "    if (linkedOrgsData && linkedOrgsData.length > 0) {\n      const existingIds = new Set(baseAdminOrgs.map((o: any) => o.id));\n      linkedOrgsData\n        .filter((l: any) => !!l.linkedOrg)\n        .map((l: any) => ({ ...l.linkedOrg, isLinked: true }))\n        .filter((o: any) => o && !existingIds.has(o.id))\n        .forEach((o: any) => extras.push(o));\n    }\n    // A host lookup is branding/context, not membership or switch authority.\n    // Platform support may see it; regular users need the authorized admin list.\n    if (subdomainOrg && isPlatformAdmin) {\n      const allIds = new Set([...baseAdminOrgs.map((o: any) => o.id), ...extras.map((o: any) => o.id)]);\n      if (!allIds.has(subdomainOrg.id)) {\n        extras.push({ ...subdomainOrg, isLinked: true });\n      }\n    }\n    return [...baseAdminOrgs, ...extras];\n  }, [baseAdminOrgs, linkedOrgsData, subdomainOrg, isPlatformAdmin]);\n\n  // ── Subdomain override (highest priority) ──\n  // When on an org subdomain, always force selectedOrgId to that org's ID.\n"
      },
      {
        "before": "  // ── Auto-select for platform admins (no subdomain) ──\n  useEffect(() => {\n    if (subdomainSlug) return; // subdomain takes priority\n    if (!isPlatformAdmin || !allOrgs || allOrgs.length === 0) return;\n    if (selectedOrgId !== null) return;\n    if (activeOrgPref?.orgId) {\n",
        "after": "  // ── Auto-select for platform admins (no subdomain) ──\n  useEffect(() => {\n    if (subdomainSlug) return; // subdomain takes priority\n    if (activeOrgLoading) return; // Do not outrun the persisted server preference.\n    if (!isPlatformAdmin || !allOrgs || allOrgs.length === 0) return;\n    if (selectedOrgId !== null) return;\n    if (activeOrgPref?.orgId) {\n"
      },
      {
        "before": "    }\n    const primary = (allOrgs as any[]).find((o: any) => o.isPrimary);\n    setSelectedOrgIdState(primary ? primary.id : (allOrgs as any[])[0].id);\n  }, [isPlatformAdmin, allOrgs, selectedOrgId, activeOrgPref, adminOrgs, subdomainSlug]);\n\n  // ── Auto-select for org admins (no subdomain) ──\n  useEffect(() => {\n    if (subdomainSlug) return; // subdomain takes priority\n    if (isPlatformAdmin || !myAdminOrgs || myAdminOrgs.length === 0) return;\n    if (selectedOrgId !== null) return;\n    if (activeOrgPref?.orgId) {\n      const saved = adminOrgs.find((o: any) => o.id === activeOrgPref.orgId);\n      if (saved) { setSelectedOrgIdState(saved.id); return; }\n    }\n    setSelectedOrgIdState((myAdminOrgs as any[])[0].id);\n  }, [isPlatformAdmin, myAdminOrgs, selectedOrgId, activeOrgPref, adminOrgs, subdomainSlug]);\n\n  // ── Fallback for regular members (no subdomain) ──\n  useEffect(() => {\n    if (subdomainSlug) return; // subdomain takes priority\n    if (isPlatformAdmin) return;\n    if (myAdminOrgs && myAdminOrgs.length > 0) return;\n    if (!myOrgs || myOrgs.length === 0) return;\n    if (selectedOrgId !== null) return;\n    setSelectedOrgIdState((myOrgs as any[])[0].id);\n  }, [isPlatformAdmin, myAdminOrgs, myOrgs, selectedOrgId, subdomainSlug]);\n\n  const setSelectedOrgId = async (orgId: number) => {\n    setSelectedOrgIdState(orgId);\n    if (isOrgAdmin) {\n      try {\n        await setActiveOrg.mutateAsync({ orgId });\n        utils.orgs.getActiveOrg.invalidate();\n        utils.orgs.link.list.invalidate({ orgId });\n      } catch { /* non-critical */ }\n    }\n  };\n\n",
        "after": "    }\n    const primary = (allOrgs as any[]).find((o: any) => o.isPrimary);\n    setSelectedOrgIdState(primary ? primary.id : (allOrgs as any[])[0].id);\n  }, [isPlatformAdmin, allOrgs, selectedOrgId, activeOrgPref, adminOrgs, subdomainSlug, activeOrgLoading]);\n\n  // ── Auto-select for org admins (no subdomain) ──\n  useEffect(() => {\n    if (subdomainSlug) return; // subdomain takes priority\n    if (activeOrgLoading) return;\n    if (isPlatformAdmin || !myAdminOrgs || myAdminOrgs.length === 0) return;\n    if (selectedOrgId !== null) return;\n    if (activeOrgPref?.orgId) {\n      // Owning another school must not silently replace an existing learner's\n      // saved school. Only an explicit successful switch persists a new one.\n      const saved = adminOrgs.find((o: any) => o.id === activeOrgPref.orgId) ?? myOrgs?.find((o: any) => o.id === activeOrgPref.orgId);\n      if (saved) { setSelectedOrgIdState(saved.id); return; }\n      if (!myOrgs) return; // Wait for the exact saved membership lookup.\n    }\n    setSelectedOrgIdState((myAdminOrgs as any[])[0].id);\n  }, [isPlatformAdmin, myAdminOrgs, myOrgs, selectedOrgId, activeOrgPref, adminOrgs, subdomainSlug, activeOrgLoading]);\n\n  // ── Fallback for regular members (no subdomain) ──\n  useEffect(() => {\n    if (subdomainSlug) return; // subdomain takes priority\n    if (isPlatformAdmin) return;\n    if (adminOrgsLoading || activeOrgLoading) return;\n    if (myAdminOrgs && myAdminOrgs.length > 0) return;\n    if (!myOrgs || myOrgs.length === 0) return;\n    if (selectedOrgId !== null) return;\n    setSelectedOrgIdState((myOrgs as any[])[0].id);\n  }, [isPlatformAdmin, myAdminOrgs, myOrgs, selectedOrgId, subdomainSlug, adminOrgsLoading, activeOrgLoading]);\n\n  const setSelectedOrgId = async (orgId: number) => {\n    if (!user || !isOrgAdmin || !Number.isSafeInteger(orgId) || orgId <= 0 || !adminOrgs.some((org: any) => org.id === orgId)) {\n      throw new Error(\"Choose an organization you administer. Ask its owner to grant access if needed.\");\n    }\n    if (selectionLock.current) throw new Error(\"An organization switch is already in progress. Please wait.\");\n    selectionLock.current = true;\n    const requestedBy = user.id;\n    try {\n      // Persist even when this is the locally displayed default. Local/host\n      // context is not proof that the capability service has a saved selection.\n      const result = await setActiveOrg.mutateAsync({ orgId });\n      if (!result?.ok) throw new Error(\"The organization selection was not confirmed. Please retry.\");\n      if (!mounted.current || currentUserId.current !== requestedBy) throw new Error(\"Your sign-in changed. Sign in again before switching organizations.\");\n      setSelectedOrgIdState(orgId);\n      // A cache refresh failure must not disguise a successful persisted switch.\n      await Promise.allSettled([\n        utils.orgs.getActiveOrg.invalidate(),\n        utils.orgs.link.list.invalidate({ orgId }),\n      ]);\n      if (!mounted.current || currentUserId.current !== requestedBy) throw new Error(\"Your sign-in changed. Sign in again before switching organizations.\");\n    } finally {\n      selectionLock.current = false;\n    }\n  };\n\n"
      }
    ]
  },
  {
    "path": "client/src/pages/lms/LmsDashboardPage.tsx",
    "baselineSha256": "71107cb762dc3961dde24c626a1703edbbaf95c7bd5a84c408dfe4a3a44db7b0",
    "repairedSha256": "e0062fee5dc28eb84a34db1eed32355b30e77197cca189abb4bc02dbe4e7bc57",
    "edits": [
      {
        "before": "import { trpc } from \"@/lib/trpc\";\nimport { useAuth } from \"@/_core/hooks/useAuth\";\nimport { getSubdomain } from \"@/hooks/useSubdomain\";\nimport { Card, CardContent, CardHeader, CardTitle } from \"@/components/ui/card\";\nimport { Badge } from \"@/components/ui/badge\";\nimport { Button } from \"@/components/ui/button\";\n",
        "after": "import { trpc } from \"@/lib/trpc\";\nimport { useAuth } from \"@/_core/hooks/useAuth\";\nimport { getSubdomain } from \"@/hooks/useSubdomain\";\nimport { course360LaunchOwnerCanManageSchool } from \"@/lib/course360LaunchOwnerNavigation\";\nimport { Card, CardContent, CardHeader, CardTitle } from \"@/components/ui/card\";\nimport { Badge } from \"@/components/ui/badge\";\nimport { Button } from \"@/components/ui/button\";\n"
      },
      {
        "before": "  );\n\n  const orgId = orgCtx?.org?.id;\n\n  // Redirect regular members (non-admins) to their courses page\n  useEffect(() => {\n    if (!orgLoading && orgCtx) {\n      const isAdmin =\n        user?.role === \"site_owner\" ||\n        user?.role === \"site_admin\" ||\n        user?.role === \"org_super_admin\" ||\n        orgCtx.role === \"org_admin\";\n      if (!isAdmin) setLocation(\"/lms/my-courses\");\n    }\n  }, [orgCtx, orgLoading, user, setLocation]);\n\n  const { data: metrics, isLoading: metricsLoading } = trpc.lms.dashboard.metrics.useQuery(\n    { orgId: orgId!, days },\n    { enabled: !!orgId }\n  );\n\n  const { data: chartData, isLoading: chartLoading } = trpc.lms.dashboard.chartData.useQuery(\n    { orgId: orgId!, days, groupBy: \"day\" },\n    { enabled: !!orgId }\n  );\n\n  const { data: recentActivity, isLoading: activityLoading } = trpc.lms.dashboard.recentActivity.useQuery(\n    { orgId: orgId!, limit: 8 },\n    { enabled: !!orgId }\n  );\n\n  const { data: recentCourses, isLoading: coursesLoading } = trpc.lms.dashboard.recentCourses.useQuery(\n    { orgId: orgId!, limit: 6 },\n    { enabled: !!orgId }\n  );\n\n  const chartDataTyped = useMemo(\n",
        "after": "  );\n\n  const orgId = orgCtx?.org?.id;\n  const canManageSchool = !!user && course360LaunchOwnerCanManageSchool(user.role, orgCtx?.role);\n\n  // Redirect regular members (non-admins) to their courses page\n  useEffect(() => {\n    if (!orgLoading && orgCtx) {\n      if (!canManageSchool) setLocation(\"/lms/my-courses\");\n    }\n  }, [orgCtx, orgLoading, canManageSchool, setLocation]);\n\n  const { data: metrics, isLoading: metricsLoading } = trpc.lms.dashboard.metrics.useQuery(\n    { orgId: orgId!, days },\n    { enabled: !!orgId && !orgLoading && canManageSchool }\n  );\n\n  const { data: chartData, isLoading: chartLoading } = trpc.lms.dashboard.chartData.useQuery(\n    { orgId: orgId!, days, groupBy: \"day\" },\n    { enabled: !!orgId && !orgLoading && canManageSchool }\n  );\n\n  const { data: recentActivity, isLoading: activityLoading } = trpc.lms.dashboard.recentActivity.useQuery(\n    { orgId: orgId!, limit: 8 },\n    { enabled: !!orgId && !orgLoading && canManageSchool }\n  );\n\n  const { data: recentCourses, isLoading: coursesLoading } = trpc.lms.dashboard.recentCourses.useQuery(\n    { orgId: orgId!, limit: 6 },\n    { enabled: !!orgId && !orgLoading && canManageSchool }\n  );\n\n  const chartDataTyped = useMemo(\n"
      },
      {
        "before": "      </div>\n    );\n  }\n\n  const org = orgCtx?.org;\n\n",
        "after": "      </div>\n    );\n  }\n\n  // Never flash cached administrator metrics while a learner redirect resolves.\n  if (!canManageSchool) return null;\n\n  const org = orgCtx?.org;\n\n"
      }
    ]
  },
  {
    "path": "client/src/pages/auth/LoginPage.tsx",
    "baselineSha256": "53ce01686ec0211f1d009cf05f0e6022fd1b8c1c09464e6726734de3e69c3138",
    "repairedSha256": "bdb19887a324a2f0f8f83a4a8588eb77b9d21f6d69d0a9f28b0fa0f21bf1b21a",
    "edits": [
      {
        "before": "import { getOrgSubdomainUrl, getSubdomain } from \"@/hooks/useSubdomain\";\nimport { useOrgAuthBranding } from \"@/hooks/useOrgAuthBranding\";\nimport { getCourse360MainAppReturnUrl } from \"@/lib/course360AppLoginReturn\";\n\nconst NAVY = \"#0b1d35\";\nconst NAVY_MID = \"#0f2847\";\n",
        "after": "import { getOrgSubdomainUrl, getSubdomain } from \"@/hooks/useSubdomain\";\nimport { useOrgAuthBranding } from \"@/hooks/useOrgAuthBranding\";\nimport { getCourse360MainAppReturnUrl } from \"@/lib/course360AppLoginReturn\";\nimport { course360LaunchOwnerSafeReturnPath } from \"@/lib/course360LaunchOwnerNavigation\";\n\nconst NAVY = \"#0b1d35\";\nconst NAVY_MID = \"#0f2847\";\n"
      },
      {
        "before": "  const search = useSearch();\n  const params = new URLSearchParams(search);\n  // Support both \"returnTo\" and \"returnPath\" for backwards compat\n  const returnTo = params.get(\"returnTo\") ?? params.get(\"returnPath\") ?? \"\";\n\n  // Desktop app context: detect via context=desktop param OR returnTo pointing to app routes\n  const contextParam = params.get(\"context\") ?? \"\";\n",
        "after": "  const search = useSearch();\n  const params = new URLSearchParams(search);\n  // Support both \"returnTo\" and \"returnPath\" for backwards compat\n  const returnTo = course360LaunchOwnerSafeReturnPath(params.get(\"returnTo\") ?? params.get(\"returnPath\") ?? \"\");\n\n  // Desktop app context: detect via context=desktop param OR returnTo pointing to app routes\n  const contextParam = params.get(\"context\") ?? \"\";\n"
      },
      {
        "before": "        try { localStorage.setItem(CACHE_KEY, JSON.stringify(data.user)); } catch {}\n      }\n\n      // Studio/Creator/Quiz and the shared library live at the main account,\n      // not the owner's school portal. Preserve reviewed SKU/billing intent;\n      // the destination still checks saved school permissions and entitlement.\n      const appReturnUrl = getCourse360MainAppReturnUrl(returnTo, window.location.origin);\n      if (appReturnUrl) {\n",
        "after": "        try { localStorage.setItem(CACHE_KEY, JSON.stringify(data.user)); } catch {}\n      }\n\n      // Apps, the shared library and the approved school-claim return live at\n      // the main account, not the owner's old school. Preserve reviewed intent;\n      // the destination still checks saved school permissions and entitlement.\n      const appReturnUrl = getCourse360MainAppReturnUrl(returnTo, window.location.origin);\n      if (appReturnUrl) {\n"
      }
    ]
  },
  {
    "path": "client/src/lib/course360AppLoginReturn.ts",
    "baselineSha256": "7e6ca18abfda6873ad6dd5b5ff6092483711833010460df2bc6e9216f42724dd",
    "repairedSha256": "d904846c779c1e1470f0a2966fe70c1c6bb48b0839576a93a90c2d4eff539bf2",
    "edits": [
      {
        "before": "  if (!returnPath.startsWith(\"/\") || returnPath.startsWith(\"//\") || /\\\\|%5c|%2f|[\\u0000-\\u001f]/i.test(returnPath)) return null;\n  try {\n    const destination = new URL(returnPath, \"https://course360.app\");\n    if (destination.origin !== \"https://course360.app\" || !MAIN_APP_PATH.test(destination.pathname)) return null;\n    const current = new URL(currentOrigin);\n    const local = current.hostname === \"localhost\" || current.hostname === \"127.0.0.1\";\n    const preview = /\\.(?:manus\\.computer|manus\\.space)$/.test(current.hostname);\n",
        "after": "  if (!returnPath.startsWith(\"/\") || returnPath.startsWith(\"//\") || /\\\\|%5c|%2f|[\\u0000-\\u001f]/i.test(returnPath)) return null;\n  try {\n    const destination = new URL(returnPath, \"https://course360.app\");\n    // The paid-school claim page exists only on the platform, never a school host.\n    const approvedPlatformClaim = destination.pathname === \"/account-setup\";\n    if (destination.origin !== \"https://course360.app\" || (!MAIN_APP_PATH.test(destination.pathname) && !approvedPlatformClaim)) return null;\n    const current = new URL(currentOrigin);\n    const local = current.hostname === \"localhost\" || current.hostname === \"127.0.0.1\";\n    const preview = /\\.(?:manus\\.computer|manus\\.space)$/.test(current.hostname);\n"
      }
    ]
  }
] as const;
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
export function restoreCourse360LaunchOwnerSource(path: string, source: string): string {
  const entry = COURSE360_LAUNCH_OWNER_INVERSES.find(item => item.path === path);
  if (!entry) return source;
  if (sha256(source) === entry.baselineSha256) return source;
  try { source = restoreCourse360LaunchRepairIntegrationSource(path, source); } catch { throw new Error(`Unexpected owner-navigation source bytes: ${path}`); }
  if (sha256(source) !== entry.repairedSha256) throw new Error(`Unexpected owner-navigation source bytes: ${path}`);
  let restored = source;
  for (const edit of entry.edits) {
    if (restored.split(edit.after).length !== 2) throw new Error(`Ambiguous owner-navigation inverse: ${path}`);
    restored = restored.replace(edit.after, edit.before);
  }
  if (sha256(restored) !== entry.baselineSha256) throw new Error(`Owner-navigation baseline mismatch: ${path}`);
  return restored;
}
