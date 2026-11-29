import { restoreCourse360LaunchContinuationSource } from "./course360LaunchContinuationPreservation";
import { createHash } from "node:crypto";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
/** Exact added launch repair inverse, composed BEFORE existing trademark/mobile inverses. */
export const COURSE360_LAUNCH_REPAIR_INVERSES = [
  {
    "path": "client/src/components/DashboardLayout.tsx",
    "baselineSha256": "400c76fef40748fd7ea4c3f0e17132523768b3124100d27493408d5639ee3650",
    "approvedSha256": "d67542521a472827d29f6a01d257afe54835e68955c8a9b1c4d5a96914c2077e",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { Course360LaunchRepairInvitation } from \"./Course360LaunchRepairInvitation\";\n"
      },
      {
        "start": 86,
        "end": 87,
        "before": "",
        "after": "import { course360LaunchOwnerCanManageSchool } from \"@/lib/course360LaunchOwnerNavigation\";\n"
      },
      {
        "start": 125,
        "end": 126,
        "before": "",
        "after": "  schoolAdminOnly?: boolean;\n"
      },
      {
        "start": 309,
        "end": 310,
        "before": "        adminOnly: true,\n",
        "after": "        schoolAdminOnly: true,\n"
      },
      {
        "start": 315,
        "end": 316,
        "before": "        adminOnly: true,\n",
        "after": "        schoolAdminOnly: true,\n"
      },
      {
        "start": 395,
        "end": 396,
        "before": "  const isAdminRole = (\n    user?.role === \"site_owner\" ||\n    user?.role === \"site_admin\" ||\n    user?.role === \"org_super_admin\" ||\n    orgCtx?.role === \"org_admin\"\n  );\n",
        "after": "  const isAdminRole = course360LaunchOwnerCanManageSchool(user?.role, orgCtx?.role);\n"
      },
      {
        "start": 397,
        "end": 401,
        "before": "    return <StudentLayout>{children}</StudentLayout>;\n",
        "after": "    // A learner may explicitly own a different, newly claimed school. Keep its\n    // switch control reachable, without exposing admin navigation for this one.\n    // OrgSwitcher independently renders nothing for users with no admin schools.\n    return <StudentLayout><OrgSwitcher /><Course360LaunchRepairInvitation />{children}</StudentLayout>;\n"
      },
      {
        "start": 448,
        "end": 450,
        "before": "        <DashboardLayoutContent setSidebarWidth={setSidebarWidth} cmeEnabled={Boolean(orgCtx?.cmeEnabled)}>\n",
        "after": "        <DashboardLayoutContent setSidebarWidth={setSidebarWidth} cmeEnabled={Boolean(orgCtx?.cmeEnabled)} schoolAdmin={isAdminRole}>\n          <Course360LaunchRepairInvitation />\n"
      },
      {
        "start": 461,
        "end": 462,
        "before": "",
        "after": "  schoolAdmin,\n"
      },
      {
        "start": 466,
        "end": 467,
        "before": "",
        "after": "  schoolAdmin: boolean;\n"
      },
      {
        "start": 612,
        "end": 613,
        "before": "",
        "after": "                        if (item.schoolAdminOnly && !schoolAdmin) return false;\n"
      },
      {
        "start": 786,
        "end": 787,
        "before": "                      {(isAdmin || user?.role === \"org_admin\") && (\n",
        "after": "                      {(isAdmin || schoolAdmin) && (\n"
      }
    ]
  },
  {
    "path": "client/src/components/OrgSwitcher.tsx",
    "baselineSha256": "a77f38129cd9023d76822573fd686f7c6d26cbcc619feb6685eade62d9d39d23",
    "approvedSha256": "2ab5ca29832cbbe1c1f1043b1d11d68f63539e7394a4be093cf0c416e4c12735",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "import { useState } from \"react\";\n",
        "after": "import { useRef, useState } from \"react\";\n"
      },
      {
        "start": 5,
        "end": 6,
        "before": "",
        "after": "import { course360LaunchOwnerNavigate } from \"@/lib/course360LaunchOwnerNavigation\";\n"
      },
      {
        "start": 31,
        "end": 32,
        "before": "  const { orgId, adminOrgs, isOrgAdmin, setSelectedOrgId } = useOrgScope();\n",
        "after": "  const { orgId, orgs, adminOrgs, isOrgAdmin, setSelectedOrgId } = useOrgScope();\n"
      },
      {
        "start": 33,
        "end": 36,
        "before": "",
        "after": "  const [switching, setSwitching] = useState(false);\n  const [switchError, setSwitchError] = useState(\"\");\n  const switchLock = useRef(false);\n"
      },
      {
        "start": 45,
        "end": 46,
        "before": "    ? (adminOrgs.find((o: any) => o.id === orgId) ?? adminOrgs[0])\n",
        "after": "    ? (adminOrgs.find((o: any) => o.id === orgId) ?? orgs?.find((o: any) => o.id === orgId) ?? null)\n"
      },
      {
        "start": 51,
        "end": 52,
        "before": "    if (!hasOrganizations || id === orgId) { setOpen(false); return; }\n",
        "after": "    if (switchLock.current || !hasOrganizations) return;\n"
      },
      {
        "start": 53,
        "end": 68,
        "before": "    setOpen(false);\n    // Always navigate to the org's own subdomain so the subdomain context is set correctly.\n    // This handles both linked orgs and own orgs when switching from a subdomain.\n    if (org?.slug) {\n      window.location.href = getOrgSubdomainUrl(org.slug, \"/lms\");\n      return;\n",
        "after": "    if (!org) return;\n    switchLock.current = true;\n    setSwitching(true);\n    setSwitchError(\"\");\n    try {\n      // Every path (including the displayed default) must save authorized scope\n      // before leaving this host. Claims and email never select a school for us.\n      await setSelectedOrgId(id);\n      setOpen(false);\n      course360LaunchOwnerNavigate(org.slug ? getOrgSubdomainUrl(org.slug, \"/lms\") : \"/lms\");\n    } catch {\n      setSwitchError(\"Unable to complete the organization switch. Retry, or ask the school owner to confirm your administrator access.\");\n    } finally {\n      switchLock.current = false;\n      setSwitching(false);\n"
      },
      {
        "start": 69,
        "end": 69,
        "before": "    // Fallback for orgs without a slug (shouldn't happen in practice)\n    await setSelectedOrgId(id);\n    window.location.href = \"/lms\";\n",
        "after": ""
      },
      {
        "start": 89,
        "end": 91,
        "before": "",
        "after": "            disabled={switching}\n            aria-busy={switching}\n"
      },
      {
        "start": 124,
        "end": 125,
        "before": "",
        "after": "              disabled={switching}\n"
      },
      {
        "start": 152,
        "end": 153,
        "before": "",
        "after": "            disabled={switching}\n"
      },
      {
        "start": 160,
        "end": 161,
        "before": "",
        "after": "            disabled={switching}\n"
      },
      {
        "start": 168,
        "end": 170,
        "before": "",
        "after": "      {switching && <p role=\"status\" className=\"px-2 pt-1 text-xs text-sidebar-foreground\">Switching organization\u2026</p>}\n      {switchError && <p role=\"alert\" className=\"px-2 pt-1 text-xs text-destructive\">{switchError}</p>}\n"
      }
    ]
  },
  {
    "path": "client/src/hooks/useOrgScope.ts",
    "baselineSha256": "9f3a766bd8ea98870f3dd53bdafe9b191234fa7ce01f7503f2548c7675b3cd73",
    "approvedSha256": "983250e7b6d83ea5ccb3d6b2b4f57fbd376b296c59d7a10fed5b60676e14c662",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "import { useState, useEffect, useMemo } from \"react\";\n",
        "after": "import { useState, useEffect, useMemo, useRef } from \"react\";\n"
      },
      {
        "start": 18,
        "end": 22,
        "before": "",
        "after": "  const selectionLock = useRef(false);\n  const mounted = useRef(false);\n  const currentUserId = useRef(user?.id);\n  currentUserId.current = user?.id;\n"
      },
      {
        "start": 24,
        "end": 29,
        "before": "",
        "after": "\n  useEffect(() => {\n    mounted.current = true;\n    return () => { mounted.current = false; };\n  }, []);\n"
      },
      {
        "start": 45,
        "end": 46,
        "before": "  const { data: myAdminOrgs } = trpc.orgs.myAdminOrgs.useQuery(undefined, {\n",
        "after": "  const { data: myAdminOrgs, isLoading: adminOrgsLoading } = trpc.orgs.myAdminOrgs.useQuery(undefined, {\n"
      },
      {
        "start": 55,
        "end": 56,
        "before": "  const { data: activeOrgPref } = trpc.orgs.getActiveOrg.useQuery(undefined, {\n",
        "after": "  const { data: activeOrgPref, isLoading: activeOrgLoading } = trpc.orgs.getActiveOrg.useQuery(undefined, {\n"
      },
      {
        "start": 68,
        "end": 69,
        "before": "      enabled: !!linkedOrgsQueryId && (isPlatformAdmin || !!(myAdminOrgs && myAdminOrgs.length > 0)),\n",
        "after": "      enabled: !!user && !!linkedOrgsQueryId && (isPlatformAdmin || !!myAdminOrgs?.some((org: any) => org.id === linkedOrgsQueryId)),\n"
      },
      {
        "start": 86,
        "end": 87,
        "before": "",
        "after": "        .filter((l: any) => !!l.linkedOrg)\n"
      },
      {
        "start": 91,
        "end": 94,
        "before": "    // Also include subdomainOrg if it's not already in the list\n    if (subdomainOrg) {\n",
        "after": "    // A host lookup is branding/context, not membership or switch authority.\n    // Platform support may see it; regular users need the authorized admin list.\n    if (subdomainOrg && isPlatformAdmin) {\n"
      },
      {
        "start": 100,
        "end": 101,
        "before": "  }, [baseAdminOrgs, linkedOrgsData, subdomainOrg]);\n",
        "after": "  }, [baseAdminOrgs, linkedOrgsData, subdomainOrg, isPlatformAdmin]);\n"
      },
      {
        "start": 113,
        "end": 114,
        "before": "",
        "after": "    if (activeOrgLoading) return; // Do not outrun the persisted server preference.\n"
      },
      {
        "start": 122,
        "end": 123,
        "before": "  }, [isPlatformAdmin, allOrgs, selectedOrgId, activeOrgPref, adminOrgs, subdomainSlug]);\n",
        "after": "  }, [isPlatformAdmin, allOrgs, selectedOrgId, activeOrgPref, adminOrgs, subdomainSlug, activeOrgLoading]);\n"
      },
      {
        "start": 127,
        "end": 128,
        "before": "",
        "after": "    if (activeOrgLoading) return;\n"
      },
      {
        "start": 131,
        "end": 134,
        "before": "      const saved = adminOrgs.find((o: any) => o.id === activeOrgPref.orgId);\n",
        "after": "      // Owning another school must not silently replace an existing learner's\n      // saved school. Only an explicit successful switch persists a new one.\n      const saved = adminOrgs.find((o: any) => o.id === activeOrgPref.orgId) ?? myOrgs?.find((o: any) => o.id === activeOrgPref.orgId);\n"
      },
      {
        "start": 135,
        "end": 136,
        "before": "",
        "after": "      if (!myOrgs) return; // Wait for the exact saved membership lookup.\n"
      },
      {
        "start": 138,
        "end": 139,
        "before": "  }, [isPlatformAdmin, myAdminOrgs, selectedOrgId, activeOrgPref, adminOrgs, subdomainSlug]);\n",
        "after": "  }, [isPlatformAdmin, myAdminOrgs, myOrgs, selectedOrgId, activeOrgPref, adminOrgs, subdomainSlug, activeOrgLoading]);\n"
      },
      {
        "start": 144,
        "end": 145,
        "before": "",
        "after": "    if (adminOrgsLoading || activeOrgLoading) return;\n"
      },
      {
        "start": 149,
        "end": 150,
        "before": "  }, [isPlatformAdmin, myAdminOrgs, myOrgs, selectedOrgId, subdomainSlug]);\n",
        "after": "  }, [isPlatformAdmin, myAdminOrgs, myOrgs, selectedOrgId, subdomainSlug, adminOrgsLoading, activeOrgLoading]);\n"
      },
      {
        "start": 152,
        "end": 173,
        "before": "    setSelectedOrgIdState(orgId);\n    if (isOrgAdmin) {\n      try {\n        await setActiveOrg.mutateAsync({ orgId });\n        utils.orgs.getActiveOrg.invalidate();\n        utils.orgs.link.list.invalidate({ orgId });\n      } catch { /* non-critical */ }\n",
        "after": "    if (!user || !isOrgAdmin || !Number.isSafeInteger(orgId) || orgId <= 0 || !adminOrgs.some((org: any) => org.id === orgId)) {\n      throw new Error(\"Choose an organization you administer. Ask its owner to grant access if needed.\");\n    }\n    if (selectionLock.current) throw new Error(\"An organization switch is already in progress. Please wait.\");\n    selectionLock.current = true;\n    const requestedBy = user.id;\n    try {\n      // Persist even when this is the locally displayed default. Local/host\n      // context is not proof that the capability service has a saved selection.\n      const result = await setActiveOrg.mutateAsync({ orgId });\n      if (!result?.ok) throw new Error(\"The organization selection was not confirmed. Please retry.\");\n      if (!mounted.current || currentUserId.current !== requestedBy) throw new Error(\"Your sign-in changed. Sign in again before switching organizations.\");\n      setSelectedOrgIdState(orgId);\n      // A cache refresh failure must not disguise a successful persisted switch.\n      await Promise.allSettled([\n        utils.orgs.getActiveOrg.invalidate(),\n        utils.orgs.link.list.invalidate({ orgId }),\n      ]);\n      if (!mounted.current || currentUserId.current !== requestedBy) throw new Error(\"Your sign-in changed. Sign in again before switching organizations.\");\n    } finally {\n      selectionLock.current = false;\n"
      }
    ]
  },
  {
    "path": "client/src/lib/course360AppLoginReturn.ts",
    "baselineSha256": "7e6ca18abfda6873ad6dd5b5ff6092483711833010460df2bc6e9216f42724dd",
    "approvedSha256": "d904846c779c1e1470f0a2966fe70c1c6bb48b0839576a93a90c2d4eff539bf2",
    "edits": [
      {
        "start": 6,
        "end": 9,
        "before": "    if (destination.origin !== \"https://course360.app\" || !MAIN_APP_PATH.test(destination.pathname)) return null;\n",
        "after": "    // The paid-school claim page exists only on the platform, never a school host.\n    const approvedPlatformClaim = destination.pathname === \"/account-setup\";\n    if (destination.origin !== \"https://course360.app\" || (!MAIN_APP_PATH.test(destination.pathname) && !approvedPlatformClaim)) return null;\n"
      }
    ]
  },
  {
    "path": "client/src/pages/CreatorLandingPage.tsx",
    "baselineSha256": "483bf964c346f665020fb6999a658a06ba9ced0920452873694a78f610712fd5",
    "approvedSha256": "21a0761a02554a4961ce91e037412e2aff9e56cecbf5b5ab8176ce31a5952b0d",
    "edits": [
      {
        "start": 1,
        "end": 3,
        "before": "import { course360AppPurchaseLoginPath } from \"@shared/course360AppPurchaseIntent\";\nimport { Course360AppSkuSelector } from \"@/components/Course360AppSkuSelector\";\n",
        "after": "import { course360AppPurchaseLoginPath, readCourse360AppPurchaseIntent, type Course360PurchaseTier } from \"@shared/course360AppPurchaseIntent\";\nimport { Course360LaunchPaidToolsOfferSelection } from \"@/components/Course360LaunchPaidToolsOfferSelection\";\n"
      },
      {
        "start": 168,
        "end": 171,
        "before": "  const [billing, setBilling] = useState<\"monthly\" | \"annual\">(\"monthly\");\n",
        "after": "  const [initialSelection] = useState(() => readCourse360AppPurchaseIntent(\"creator\", window.location.search));\n  const [accessTier, setAccessTier] = useState<Course360PurchaseTier>(initialSelection?.tier ?? \"desktop\");\n  const [billing, setBilling] = useState<\"monthly\" | \"annual\">(initialSelection?.interval ?? \"monthly\");\n"
      },
      {
        "start": 190,
        "end": 191,
        "before": "      checkout.mutate({ interval: billing, accessTier: \"desktop\", origin: window.location.origin });\n",
        "after": "      checkout.mutate({ interval: billing, accessTier, origin: window.location.origin });\n"
      },
      {
        "start": 192,
        "end": 193,
        "before": "      navigate(course360AppPurchaseLoginPath({ app: \"creator\", tier: \"desktop\", interval: billing }));\n",
        "after": "      navigate(course360AppPurchaseLoginPath({ app: \"creator\", tier: accessTier, interval: billing }));\n"
      },
      {
        "start": 224,
        "end": 225,
        "before": "                  onClick={() => checkout.mutate({ interval: billing, accessTier: \"desktop\", origin: window.location.origin })}\n",
        "after": "                  onClick={() => checkout.mutate({ interval: billing, accessTier, origin: window.location.origin })}\n"
      },
      {
        "start": 235,
        "end": 236,
        "before": "                <Link href={course360AppPurchaseLoginPath({ app: \"creator\", tier: \"desktop\", interval: billing })}>\n",
        "after": "                <Link href={course360AppPurchaseLoginPath({ app: \"creator\", tier: accessTier, interval: billing })}>\n"
      },
      {
        "start": 274,
        "end": 275,
        "before": "",
        "after": "          <div className=\"mb-6\"><Course360LaunchPaidToolsOfferSelection app=\"creator\" tier={accessTier} onTier={setAccessTier} interval={billing} onInterval={setBilling} /></div>\n"
      },
      {
        "start": 276,
        "end": 277,
        "before": "            <Link href=\"/creator\">\n",
        "after": "            <Link href={course360AppPurchaseLoginPath({ app: \"creator\", tier: accessTier, interval: billing })}>\n"
      },
      {
        "start": 455,
        "end": 456,
        "before": "        <div className=\"max-w-6xl mx-auto mb-8\"><Course360AppSkuSelector app=\"creator\" /></div>\n",
        "after": "        <div className=\"max-w-6xl mx-auto mb-8\"><Course360LaunchPaidToolsOfferSelection app=\"creator\" tier={accessTier} onTier={setAccessTier} interval={billing} onInterval={setBilling} /></div>\n"
      },
      {
        "start": 510,
        "end": 511,
        "before": "",
        "after": "                  {tier.monthlyPrice !== null && <p className=\"text-xs text-teal-200\">Retained Desktop reference card. Purchase uses the selected mode and price above.</p>}\n"
      }
    ]
  },
  {
    "path": "client/src/pages/QuizCreatorLandingPage.tsx",
    "baselineSha256": "1b84554c6eb70d69b10472fbe73a4219bb661d2dd38ccd32ece903360eb0291a",
    "approvedSha256": "b32973f3698e2104674f02d49d5c13b540be068a2a0fb8eecb520e3793fcfddc",
    "edits": [
      {
        "start": 1,
        "end": 3,
        "before": "import { course360AppPurchaseLoginPath } from \"@shared/course360AppPurchaseIntent\";\nimport { Course360AppSkuSelector } from \"@/components/Course360AppSkuSelector\";\n",
        "after": "import { course360AppPurchaseLoginPath, readCourse360AppPurchaseIntent, type Course360PurchaseTier } from \"@shared/course360AppPurchaseIntent\";\nimport { Course360LaunchPaidToolsOfferSelection } from \"@/components/Course360LaunchPaidToolsOfferSelection\";\n"
      },
      {
        "start": 162,
        "end": 165,
        "before": "  const [billing, setBilling] = useState<\"monthly\" | \"annual\">(\"monthly\");\n",
        "after": "  const [initialSelection] = useState(() => readCourse360AppPurchaseIntent(\"quiz_creator\", window.location.search));\n  const [accessTier, setAccessTier] = useState<Course360PurchaseTier>(initialSelection?.tier ?? \"desktop\");\n  const [billing, setBilling] = useState<\"monthly\" | \"annual\">(initialSelection?.interval ?? \"monthly\");\n"
      },
      {
        "start": 191,
        "end": 192,
        "before": "            <Link href={course360AppPurchaseLoginPath({ app: \"quiz_creator\", tier: \"desktop\", interval: billing })}>\n",
        "after": "            <Link href={course360AppPurchaseLoginPath({ app: \"quiz_creator\", tier: accessTier, interval: billing })}>\n"
      },
      {
        "start": 224,
        "end": 225,
        "before": "",
        "after": "          <div className=\"mb-6\"><Course360LaunchPaidToolsOfferSelection app=\"quiz_creator\" tier={accessTier} onTier={setAccessTier} interval={billing} onInterval={setBilling} /></div>\n"
      },
      {
        "start": 226,
        "end": 227,
        "before": "            <Link href={course360AppPurchaseLoginPath({ app: \"quiz_creator\", tier: \"desktop\", interval: billing })}>\n",
        "after": "            <Link href={course360AppPurchaseLoginPath({ app: \"quiz_creator\", tier: accessTier, interval: billing })}>\n"
      },
      {
        "start": 349,
        "end": 350,
        "before": "              <Link href={course360AppPurchaseLoginPath({ app: \"quiz_creator\", tier: \"desktop\", interval: billing })}>\n",
        "after": "              <Link href={course360AppPurchaseLoginPath({ app: \"quiz_creator\", tier: accessTier, interval: billing })}>\n"
      },
      {
        "start": 385,
        "end": 386,
        "before": "        <div className=\"max-w-6xl mx-auto mb-8\"><Course360AppSkuSelector app=\"quiz_creator\" /></div>\n",
        "after": "        <div className=\"max-w-6xl mx-auto mb-8\"><Course360LaunchPaidToolsOfferSelection app=\"quiz_creator\" tier={accessTier} onTier={setAccessTier} interval={billing} onInterval={setBilling} /></div>\n"
      },
      {
        "start": 439,
        "end": 440,
        "before": "",
        "after": "                  {plan.monthlyPrice !== null && <p className=\"text-xs text-teal-200\">Retained Desktop reference card. Purchase uses the selected mode and price above.</p>}\n"
      },
      {
        "start": 461,
        "end": 462,
        "before": "                <Link href={plan.id === \"enterprise\" ? \"mailto:sales@course360.app\" : course360AppPurchaseLoginPath({ app: \"quiz_creator\", tier: \"desktop\", interval: billing })}>\n",
        "after": "                <Link href={plan.id === \"enterprise\" ? \"mailto:sales@course360.app\" : course360AppPurchaseLoginPath({ app: \"quiz_creator\", tier: accessTier, interval: billing })}>\n"
      },
      {
        "start": 551,
        "end": 552,
        "before": "                <Link href={course360AppPurchaseLoginPath({ app: \"quiz_creator\", tier: \"desktop\", interval: billing })}>\n",
        "after": "                <Link href={course360AppPurchaseLoginPath({ app: \"quiz_creator\", tier: accessTier, interval: billing })}>\n"
      }
    ]
  },
  {
    "path": "client/src/pages/StudioLandingPage.tsx",
    "baselineSha256": "f01c494420445254b36be672dfb140e6e5d3c632d70fc1a7a5bc1ba24bfc8476",
    "approvedSha256": "01361f9a4dfbcc58454ca08bc4da58702055bec71bc8f99daaa6e22878cb0ccb",
    "edits": [
      {
        "start": 1,
        "end": 3,
        "before": "import { course360AppPurchaseLoginPath } from \"@shared/course360AppPurchaseIntent\";\nimport { Course360AppSkuSelector } from \"@/components/Course360AppSkuSelector\";\n",
        "after": "import { course360AppPurchaseLoginPath, readCourse360AppPurchaseIntent, type Course360PurchaseTier } from \"@shared/course360AppPurchaseIntent\";\nimport { Course360LaunchPaidToolsOfferSelection } from \"@/components/Course360LaunchPaidToolsOfferSelection\";\n"
      },
      {
        "start": 131,
        "end": 134,
        "before": "  const [billing, setBilling] = useState<\"monthly\" | \"annual\">(\"monthly\");\n",
        "after": "  const [initialSelection] = useState(() => readCourse360AppPurchaseIntent(\"studio\", window.location.search));\n  const [accessTier, setAccessTier] = useState<Course360PurchaseTier>(initialSelection?.tier ?? \"desktop\");\n  const [billing, setBilling] = useState<\"monthly\" | \"annual\">(initialSelection?.interval ?? \"monthly\");\n"
      },
      {
        "start": 153,
        "end": 154,
        "before": "      checkout.mutate({ interval: billing, accessTier: \"desktop\", origin: window.location.origin });\n",
        "after": "      checkout.mutate({ interval: billing, accessTier, origin: window.location.origin });\n"
      },
      {
        "start": 155,
        "end": 156,
        "before": "      navigate(course360AppPurchaseLoginPath({ app: \"studio\", tier: \"desktop\", interval: billing }));\n",
        "after": "      navigate(course360AppPurchaseLoginPath({ app: \"studio\", tier: accessTier, interval: billing }));\n"
      },
      {
        "start": 187,
        "end": 188,
        "before": "                  onClick={() => checkout.mutate({ interval: billing, accessTier: \"desktop\", origin: window.location.origin })}\n",
        "after": "                  onClick={() => checkout.mutate({ interval: billing, accessTier, origin: window.location.origin })}\n"
      },
      {
        "start": 198,
        "end": 199,
        "before": "                <Link href={course360AppPurchaseLoginPath({ app: \"studio\", tier: \"desktop\", interval: billing })}>\n",
        "after": "                <Link href={course360AppPurchaseLoginPath({ app: \"studio\", tier: accessTier, interval: billing })}>\n"
      },
      {
        "start": 233,
        "end": 234,
        "before": "",
        "after": "          <div className=\"mb-6\"><Course360LaunchPaidToolsOfferSelection app=\"studio\" tier={accessTier} onTier={setAccessTier} interval={billing} onInterval={setBilling} /></div>\n"
      },
      {
        "start": 235,
        "end": 236,
        "before": "            <Link href={course360AppPurchaseLoginPath({ app: \"studio\", tier: \"desktop\", interval: billing })}>\n",
        "after": "            <Link href={course360AppPurchaseLoginPath({ app: \"studio\", tier: accessTier, interval: billing })}>\n"
      },
      {
        "start": 403,
        "end": 404,
        "before": "        <div className=\"max-w-6xl mx-auto mb-8\"><Course360AppSkuSelector app=\"studio\" /></div>\n",
        "after": "        <div className=\"max-w-6xl mx-auto mb-8\"><Course360LaunchPaidToolsOfferSelection app=\"studio\" tier={accessTier} onTier={setAccessTier} interval={billing} onInterval={setBilling} /></div>\n"
      },
      {
        "start": 458,
        "end": 459,
        "before": "",
        "after": "                  {plan.monthlyPrice !== null && <p className=\"text-xs text-teal-200\">Retained Desktop reference card. Purchase uses the selected mode and price above.</p>}\n"
      }
    ]
  },
  {
    "path": "client/src/pages/WebinarWatchPage.tsx",
    "baselineSha256": "3a16b325d684f2dece0208ca5850567130b14f88498ead40e289331626aa2a9c",
    "approvedSha256": "77dd56f1f41202b13e5b864dae0c23992f61f9947d527f42cf4a41ddb4c887bc",
    "edits": [
      {
        "start": 4,
        "end": 6,
        "before": "",
        "after": "import { useAuth } from \"@/_core/hooks/useAuth\";\nimport { useSubdomain } from \"@/hooks/useSubdomain\";\n"
      },
      {
        "start": 116,
        "end": 124,
        "before": "  const { data: webinar, isLoading } = trpc.lms.webinars.getBySlug.useQuery(\n    { slug },\n    { enabled: !!slug }\n  );\n",
        "after": "  const { user } = useAuth();\n  const orgSlug = useSubdomain();\n  const scope = { slug, ...(orgSlug ? { orgSlug } : {}) };\n  const { data: publicWebinar, isLoading: publicLoading } = trpc.lms.webinars.getBySlug.useQuery(scope, { enabled: !!slug });\n  const paid = !!publicWebinar && Number(publicWebinar.price ?? 0) > 0;\n  const { data: watchDetails, isLoading: watchLoading, error: watchError } = trpc.lms.webinars.getWatchDetails.useQuery(scope, { enabled: !!slug && paid && !!user });\n  const webinar = paid ? watchDetails : publicWebinar;\n  const isLoading = publicLoading || (paid && !!user && watchLoading);\n"
      },
      {
        "start": 211,
        "end": 214,
        "before": "",
        "after": "  if (paid && !webinar) {\n    return <div className=\"min-h-screen flex items-center justify-center bg-gray-950 text-white text-center px-6\"><div><h1 className=\"text-2xl font-bold mb-2\">Webinar access requires verification</h1><p>{watchError?.message || \"Sign in with the account that purchased this webinar, or ask the school owner to verify your purchase.\"}</p><Button asChild className=\"mt-4\"><a href={`/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`}>Sign in or recover access</a></Button></div></div>;\n  }\n"
      }
    ]
  },
  {
    "path": "client/src/pages/admin/AdminOrgsPage.tsx",
    "baselineSha256": "9387b3ab8333ba4e2242862a650876f987e6ce353f95c6d45b578cc28e85071b",
    "approvedSha256": "b799d862fe4625fee70e86e1a0ef24911f99d3f5df36d74f6625b890a3162b09",
    "edits": [
      {
        "start": 59,
        "end": 61,
        "before": "  const { data: allUsers } = trpc.users.list.useQuery(undefined, { enabled: !!membersOrgId });\n",
        "after": "  const { data: allUserRows } = trpc.users.list.useQuery(undefined, { enabled: !!membersOrgId });\n  const allUsers = allUserRows?.filter((user): user is NonNullable<typeof user> => user !== null);\n"
      }
    ]
  },
  {
    "path": "client/src/pages/admin/PlatformAdminPage.tsx",
    "baselineSha256": "b463d2e41b4bda10faf53c6afe00ca0cdeefccae858e0f1a3a13a45f075470f8",
    "approvedSha256": "60fe899c27107ec3ce51099967b230ae925c429a14cab21e9d9f17d344e7722e",
    "edits": [
      {
        "start": 1392,
        "end": 1392,
        "before": "\n",
        "after": ""
      },
      {
        "start": 1394,
        "end": 1396,
        "before": "  const { data: users = [], refetch } = trpc.platformAdmin.listUsers.useQuery();\n",
        "after": "  const { data: userRows = [], refetch } = trpc.platformAdmin.listUsers.useQuery();\n  const users = userRows.filter((user): user is NonNullable<typeof user> => user !== null);\n"
      }
    ]
  },
  {
    "path": "client/src/pages/auth/LoginPage.tsx",
    "baselineSha256": "53ce01686ec0211f1d009cf05f0e6022fd1b8c1c09464e6726734de3e69c3138",
    "approvedSha256": "bdb19887a324a2f0f8f83a4a8588eb77b9d21f6d69d0a9f28b0fa0f21bf1b21a",
    "edits": [
      {
        "start": 12,
        "end": 13,
        "before": "",
        "after": "import { course360LaunchOwnerSafeReturnPath } from \"@/lib/course360LaunchOwnerNavigation\";\n"
      },
      {
        "start": 40,
        "end": 41,
        "before": "  const returnTo = params.get(\"returnTo\") ?? params.get(\"returnPath\") ?? \"\";\n",
        "after": "  const returnTo = course360LaunchOwnerSafeReturnPath(params.get(\"returnTo\") ?? params.get(\"returnPath\") ?? \"\");\n"
      },
      {
        "start": 79,
        "end": 81,
        "before": "      // Studio/Creator/Quiz and the shared library live at the main account,\n      // not the owner's school portal. Preserve reviewed SKU/billing intent;\n",
        "after": "      // Apps, the shared library and the approved school-claim return live at\n      // the main account, not the owner's old school. Preserve reviewed intent;\n"
      }
    ]
  },
  {
    "path": "client/src/pages/auth/MagicLinkVerifyPage.tsx",
    "baselineSha256": "74364923e97a9551bdc3a560b8004d93e507530f0391e77f3837afe74a50b3d9",
    "approvedSha256": "f40bbfa1501e086b7561f7e7aac44745e37d9910cc7a23375062deddebf1e529",
    "edits": [
      {
        "start": 10,
        "end": 11,
        "before": "",
        "after": "import { getCourse360MainAppReturnUrl } from \"@/lib/course360AppLoginReturn\";\n"
      },
      {
        "start": 50,
        "end": 52,
        "before": "",
        "after": "        const platformReturn = redirectTo ? getCourse360MainAppReturnUrl(redirectTo, window.location.origin) : null;\n        if (platformReturn) { window.location.href = platformReturn; return; }\n"
      }
    ]
  },
  {
    "path": "client/src/pages/lms/CourseLanding.tsx",
    "baselineSha256": "1963eeaa788c2f526f3d189615ba04a2107b6c0a1158a51a5ad75a8aee2089c0",
    "approvedSha256": "6a3449f75a84f322a9b5018e629f1740f5c35f17d6ae391d8e2ed87e0b29bc54",
    "edits": [
      {
        "start": 1034,
        "end": 1035,
        "before": "  const enrollment = myCourses?.find((e: any) => e.courseId === course?.id);\n",
        "after": "  const enrollment = myCourses?.find((e: any) => e.courseId === course?.id && e.enrollmentType !== \"free_preview\" && [\"active\", \"completed\"].includes(e.status) && [e.accessExpiresAt, e.expiresAt].every(value => !value || Number.isFinite(new Date(value).getTime()) && new Date(value).getTime() > Date.now()));\n"
      },
      {
        "start": 1051,
        "end": 1052,
        "before": "  const createCheckout = trpc.lmsLearner.createCheckout.useMutation({\n",
        "after": "  const createCheckout = trpc.lmsCheckoutLearner.createHostedCheckoutSession.useMutation({\n"
      },
      {
        "start": 1053,
        "end": 1054,
        "before": "      if (data.alreadyEnrolled) {\n",
        "after": "      if (data.type === \"free\") {\n"
      },
      {
        "start": 1059,
        "end": 1060,
        "before": "      if (data.checkoutUrl) window.open(data.checkoutUrl, \"_blank\");\n",
        "after": "      if (data.checkoutUrl) window.location.assign(data.checkoutUrl);\n"
      },
      {
        "start": 1072,
        "end": 1073,
        "before": "  const guestCheckoutRegister = trpc.lmsLearner.guestCheckoutRegister.useMutation({\n    onSuccess: async (data) => {\n      // Invalidate auth state so useAuth() picks up the new session cookie immediately\n      await utils.auth.me.invalidate();\n      setGuestModalOpen(false);\n      if (data.enrolled) {\n        toast.success(\"Enrolled! You now have access to this course.\");\n        navigate(`/courses/${slug}/player`);\n      } else if (data.checkoutUrl) {\n        window.open(data.checkoutUrl, \"_blank\");\n      }\n    },\n",
        "after": "  const guestCheckoutRegister = trpc.lmsCheckoutLearner.course360LaunchSchoolCommerceGuestCheckout.useMutation({\n"
      },
      {
        "start": 1161,
        "end": 1161,
        "before": "        referrer: document.referrer || undefined,\n",
        "after": ""
      },
      {
        "start": 1191,
        "end": 1192,
        "before": "      if (resolvedPricingType === \"free\") await enrollFree.mutateAsync({ courseSlug: slug! });\n      else await createCheckout.mutateAsync({ courseSlug: slug!, seats: 1, origin: window.location.origin, orderBumpId: selectedOrderBumpId, pricingOptionId: selectedPricingOptionId, promoCode: promoCode ?? undefined, affiliateCode: getStoredAffiliateCode() ?? undefined });\n",
        "after": "      await createCheckout.mutateAsync({ contentType: \"course\", slug: slug!, seatCount: 1, origin: window.location.origin, selectedBumpIds: selectedOrderBumpId ? [selectedOrderBumpId] : undefined, pricingOptionId: selectedPricingOptionId, promoCode: promoCode ?? undefined, affiliateCode: getStoredAffiliateCode() ?? undefined });\n"
      },
      {
        "start": 1219,
        "end": 1220,
        "before": "      if (resolvedPricingType === \"free\") await enrollFree.mutateAsync({ courseSlug: slug! });\n      else await createCheckout.mutateAsync({ courseSlug: slug!, seats: 1, origin: window.location.origin, orderBumpId: selectedOrderBumpId, pricingOptionId, promoCode: promoCode ?? undefined, affiliateCode: getStoredAffiliateCode() ?? undefined });\n",
        "after": "      await createCheckout.mutateAsync({ contentType: \"course\", slug: slug!, seatCount: 1, origin: window.location.origin, selectedBumpIds: selectedOrderBumpId ? [selectedOrderBumpId] : undefined, pricingOptionId, promoCode: promoCode ?? undefined, affiliateCode: getStoredAffiliateCode() ?? undefined });\n"
      },
      {
        "start": 1420,
        "end": 1423,
        "before": "",
        "after": "          </p>\n          <p role=\"status\" className=\"text-xs text-teal-700\">\n            Your email alone never signs you in or changes an existing account. Guest purchase needs a secure payment-to-email-proof link; if checkout is not ready, contact the school owner. Already have an account? <Link href={getLoginUrl(`/courses/${slug}?checkout=1${guestPricingOptionId ? `&pricingOptionId=${guestPricingOptionId}` : \"\"}`)} className=\"underline\">Sign in to continue</Link>.\n"
      }
    ]
  },
  {
    "path": "client/src/pages/lms/CoursePlayer.tsx",
    "baselineSha256": "23e8b4092900fe23c433f089c8eea4c6497ea364760815187b51f3479696c084",
    "approvedSha256": "be317714fccf12f49a7f777e538dece15544c03f8cd3d736a94ea4e66ed8109c",
    "edits": [
      {
        "start": 56,
        "end": 57,
        "before": "",
        "after": "        if (data.completionRequired) toast.info(data.completionRequired);\n"
      },
      {
        "start": 81,
        "end": 82,
        "before": "          {!result.passed && quiz.allowRetakes && (\n",
        "after": "          {!result.passed && quiz.allowRetakes && (result.attemptsRemaining == null || result.attemptsRemaining > 0) && (\n"
      },
      {
        "start": 219,
        "end": 223,
        "before": "    if (savedAttempt) setSubmitted(true);\n",
        "after": "    if (savedAttempt) {\n      setResult({ score: Number(savedAttempt.attempt.score), passed: savedAttempt.attempt.passed, requiresSurveyCompletion: !!data.requireSurveyCompletion, surveyCompleted: savedAttempt.attempt.passed, nonScoringSurvey: !!data.isSurvey, passingScore: data.passingScore ?? 70, feedback: (savedAttempt as any).feedback } as any);\n      setSubmitted(true);\n    }\n"
      },
      {
        "start": 361,
        "end": 365,
        "before": "                const isCorrect = !isSurvey && submitted && j === q.correctAnswer;\n                const isWrong = !isSurvey && submitted && isSelected && j !== q.correctAnswer;\n",
        "after": "                const released = (result as any)?.feedback?.find((item: any) => item.questionKey === questionKey);\n                const key = isAdminPreview ? q.correctAnswer : released?.correctAnswer;\n                const isCorrect = !isSurvey && submitted && key !== undefined && j === key;\n                const isWrong = !isSurvey && submitted && key !== undefined && isSelected && j !== key;\n"
      },
      {
        "start": 384,
        "end": 386,
        "before": "            {submitted && !isSurvey && data.showExplanations && q.explanation && (\n              <p className=\"text-xs text-gray-500 bg-gray-50 rounded p-2 border border-gray-100 italic\">{q.explanation}</p>\n",
        "after": "            {submitted && !isSurvey && data.showExplanations && (isAdminPreview ? q.explanation : (result as any)?.feedback?.find((item: any) => item.questionKey === questionKey)?.explanation) && (\n              <p className=\"text-xs text-gray-500 bg-gray-50 rounded p-2 border border-gray-100 italic\">{isAdminPreview ? q.explanation : (result as any)?.feedback?.find((item: any) => item.questionKey === questionKey)?.explanation}</p>\n"
      },
      {
        "start": 1035,
        "end": 1036,
        "before": "    { lessonId: selectedLessonId! },\n",
        "after": "    { lessonId: selectedLessonId!, isAdminPreview: data?.isAdminPreview === true },\n"
      },
      {
        "start": 1163,
        "end": 1165,
        "before": "      const first = topLevel[0] ?? data.sections[0]?.lessons[0];\n",
        "after": "      const latest = [...(data.progress ?? [])].filter(p => allL.some((l: any) => l.id === p.lessonId)).sort((a, b) => new Date(b.lastAccessedAt ?? 0).getTime() - new Date(a.lastAccessedAt ?? 0).getTime())[0];\n      const first = allL.find((l: any) => l.id === latest?.lessonId) ?? topLevel[0] ?? data.sections[0]?.lessons[0];\n"
      }
    ]
  },
  {
    "path": "client/src/pages/lms/CoursePlayerPage.tsx",
    "baselineSha256": "4438b37db91b3800aa632ce70868defa01a78a3ca77514ab2d8ca6642658f871",
    "approvedSha256": "ee73c558432374ca389fae7d59d619b3f24fa4764613c87e2ff98dd6fe893f11",
    "edits": [
      {
        "start": 775,
        "end": 776,
        "before": "        status: \"completed\",\n",
        "after": "        completed: true,\n"
      }
    ]
  },
  {
    "path": "client/src/pages/lms/LmsDashboardPage.tsx",
    "baselineSha256": "71107cb762dc3961dde24c626a1703edbbaf95c7bd5a84c408dfe4a3a44db7b0",
    "approvedSha256": "e0062fee5dc28eb84a34db1eed32355b30e77197cca189abb4bc02dbe4e7bc57",
    "edits": [
      {
        "start": 4,
        "end": 5,
        "before": "",
        "after": "import { course360LaunchOwnerCanManageSchool } from \"@/lib/course360LaunchOwnerNavigation\";\n"
      },
      {
        "start": 88,
        "end": 89,
        "before": "",
        "after": "  const canManageSchool = !!user && course360LaunchOwnerCanManageSchool(user.role, orgCtx?.role);\n"
      },
      {
        "start": 93,
        "end": 94,
        "before": "      const isAdmin =\n        user?.role === \"site_owner\" ||\n        user?.role === \"site_admin\" ||\n        user?.role === \"org_super_admin\" ||\n        orgCtx.role === \"org_admin\";\n      if (!isAdmin) setLocation(\"/lms/my-courses\");\n",
        "after": "      if (!canManageSchool) setLocation(\"/lms/my-courses\");\n"
      },
      {
        "start": 95,
        "end": 96,
        "before": "  }, [orgCtx, orgLoading, user, setLocation]);\n",
        "after": "  }, [orgCtx, orgLoading, canManageSchool, setLocation]);\n"
      },
      {
        "start": 99,
        "end": 100,
        "before": "    { enabled: !!orgId }\n",
        "after": "    { enabled: !!orgId && !orgLoading && canManageSchool }\n"
      },
      {
        "start": 104,
        "end": 105,
        "before": "    { enabled: !!orgId }\n",
        "after": "    { enabled: !!orgId && !orgLoading && canManageSchool }\n"
      },
      {
        "start": 109,
        "end": 110,
        "before": "    { enabled: !!orgId }\n",
        "after": "    { enabled: !!orgId && !orgLoading && canManageSchool }\n"
      },
      {
        "start": 114,
        "end": 115,
        "before": "    { enabled: !!orgId }\n",
        "after": "    { enabled: !!orgId && !orgLoading && canManageSchool }\n"
      },
      {
        "start": 140,
        "end": 143,
        "before": "",
        "after": "\n  // Never flash cached administrator metrics while a learner redirect resolves.\n  if (!canManageSchool) return null;\n"
      }
    ]
  },
  {
    "path": "client/src/pages/lms/SchoolMyCoursesPage.tsx",
    "baselineSha256": "2d16329ae56d9c64ccd736065b33cf08fca7e5bd851400769544a181be2f6090",
    "approvedSha256": "59f56bcf1491eae73fd99a4d40212f34f6d00bd01a0a83499062a920e3bb7bc0",
    "edits": [
      {
        "start": 31,
        "end": 32,
        "before": "  const { data: enrollments, isLoading } = trpc.lms.dashboard.enrolledCourses.useQuery(enrollmentQueryInput, {\n",
        "after": "  const { data: enrollments, isLoading, error, refetch } = trpc.lms.dashboard.schoolCourses.useQuery(enrollmentQueryInput, {\n"
      },
      {
        "start": 117,
        "end": 123,
        "before": "        {isLoading ? (\n",
        "after": "        {error ? (\n          <div role=\"alert\" className=\"rounded-xl border border-border p-6 space-y-3\">\n            <p className=\"text-sm\">Your courses could not be loaded. {error.message}</p>\n            <Button variant=\"outline\" size=\"sm\" onClick={() => { void refetch(); }}>Retry</Button>\n          </div>\n        ) : isLoading ? (\n"
      },
      {
        "start": 160,
        "end": 161,
        "before": "              const continueUrl = enrollment.lastLessonId\n                ? `/learn/${enrollment.courseId}/lesson/${enrollment.lastLessonId}`\n                : `/learn/${enrollment.courseId}`;\n",
        "after": "              const continueUrl = enrollment.continueUrl;\n"
      },
      {
        "start": 163,
        "end": 164,
        "before": "                  key={enrollment.enrollmentId}\n",
        "after": "                  key={`${enrollment.model}:${enrollment.enrollmentId}`}\n"
      }
    ]
  },
  {
    "path": "client/src/pages/lms/StudentLogReportsPage.tsx",
    "baselineSha256": "66f505b997dce3ecfb2f025de655510617124b51db613e8ebdce44b09bc459bd",
    "approvedSha256": "7afe4217b16db23665346d0b3f0fba99ed7ffe87fe9ea1142ebc93342b113c52",
    "edits": [
      {
        "start": 227,
        "end": 231,
        "before": "            if (id) void setSelectedOrgId(id);\n",
        "after": "            if (id) void setSelectedOrgId(id).catch(() => {\n              setAllOrganizations(false);\n              toast.error(\"Unable to save this organization selection. Retry or ask its owner to confirm your access.\");\n            });\n"
      }
    ]
  },
  {
    "path": "client/src/quiz-creator/components/EditorToolbar.tsx",
    "baselineSha256": "11f0c4cfcb612ab9c58cd815332f63be9c210bd78d93caa12caa786a522668a4",
    "approvedSha256": "57873eb97b9b35d2e1b72e5d66d9f2252ccfe59c7e7cb234ea2318f480b30c5b",
    "edits": [
      {
        "start": 0,
        "end": 2,
        "before": "import { useState } from \"react\";\n",
        "after": "import { useEffect, useState } from \"react\";\nimport { course360LaunchPaidToolsQuizAuthorityFromRole } from \"../lib/course360LaunchPaidToolsLicense\";\n"
      },
      {
        "start": 26,
        "end": 27,
        "before": "  const { quiz, isDirty, markSaved, loadQuiz, newQuiz, license } = useQuizStore();\n",
        "after": "  const { quiz, isDirty, markSaved, loadQuiz, newQuiz, license, course360LaunchPaidToolsAuthority } = useQuizStore();\n"
      },
      {
        "start": 39,
        "end": 48,
        "before": "",
        "after": "  const roleQuery = trpc.quizCreator.getMyRole.useQuery(undefined, { enabled: !!user, retry: false, staleTime: 0, refetchInterval: 30_000, refetchOnWindowFocus: true });\n  useEffect(() => {\n    const authority = !roleQuery.error && !roleQuery.isFetching ? course360LaunchPaidToolsQuizAuthorityFromRole(roleQuery.data, orgId, user?.id) : null;\n    useQuizStore.getState().setCourse360LaunchPaidToolsAuthority(authority);\n    return () => useQuizStore.getState().setCourse360LaunchPaidToolsAuthority(null);\n  }, [roleQuery.data, roleQuery.error, roleQuery.isFetching, orgId, user?.id]);\n  // New procedures are mounted by the main-router integrator; no unsafe local fallback.\n  const paidLicense = (trpc.quizCreator as any).course360LaunchPaidToolsLicense.useMutation();\n  const recoverFileKey = (trpc.quizCreator as any).course360LaunchPaidToolsRecoverFileKey.useQuery(undefined, { enabled: false, retry: false });\n"
      },
      {
        "start": 78,
        "end": 88,
        "before": "      const filename = await downloadQuiz(quiz, license.licenseKey);\n",
        "after": "      let fileKey = license.licenseKey;\n      const currentAuthority = useQuizStore.getState().course360LaunchPaidToolsAuthority;\n      if (currentAuthority && user && orgId) {\n        const issued = await paidLicense.mutateAsync();\n        if (issued.orgId !== orgId) throw new Error(\"School changed while preparing the file key. Retry in the selected school.\");\n        // Use the existing original file key when present; switching encryption keys would strand old exports.\n        fileKey = fileKey || issued.licenseKey;\n        // Keep server-issued keys separate from historical local file keys. Recovery is server-backed.\n      }\n      const filename = await downloadQuiz(quiz, fileKey);\n"
      },
      {
        "start": 105,
        "end": 114,
        "before": "        const loaded = await openQuizFile(file, license.licenseKey);\n",
        "after": "        let loaded: QuizFile;\n        try { loaded = await openQuizFile(file, license.licenseKey); }\n        catch (originalError) {\n          if (!user || !orgId) throw originalError;\n          const recovered = await recoverFileKey.refetch();\n          if (!recovered.data || recovered.data.orgId !== orgId) throw originalError;\n          loaded = await openQuizFile(file, recovered.data.licenseKey);\n          // Do not silently overwrite the original local decryption key.\n        }\n"
      },
      {
        "start": 177,
        "end": 178,
        "before": "",
        "after": "      {roleQuery.error && <p role=\"status\" className=\"px-4 py-2 text-sm bg-amber-50 text-amber-900\">Paid Web access could not be refreshed. Existing files remain available; retry access or check the selected school. Local file keys do not activate subscriptions.</p>}\n"
      },
      {
        "start": 321,
        "end": 322,
        "before": "            title=\"License\"\n",
        "after": "            title=\"License \u2014 file keys and current Web authority are separate\"\n"
      },
      {
        "start": 325,
        "end": 326,
        "before": "              {tierBadge.label}\n",
        "after": "              {course360LaunchPaidToolsAuthority ? (course360LaunchPaidToolsAuthority.role === \"web\" ? \"Web \u00b7 20 questions\" : \"Bundle Web\") : `${tierBadge.label} file-key profile`}\n"
      }
    ]
  },
  {
    "path": "client/src/quiz-creator/components/LicenseManager.tsx",
    "baselineSha256": "6b8fd2a6e18f99f7d8ecca2751a3dd106127e3f18c88ce716d2f6e34dc362c0c",
    "approvedSha256": "bee1516dee817db877090462ac0bf5962f2048f078e7cb9e75470d3d8780edc8",
    "edits": [
      {
        "start": 8,
        "end": 10,
        "before": "// Simple HMAC-style validation: Pro keys start with \"TPQ-PRO-\", Enterprise with \"TPQ-ENT-\"\nfunction validateLicenseKey(key: string): \"free\" | \"pro\" | \"enterprise\" | null {\n  const k = key.trim().toUpperCase();\n  if (k.startsWith(\"TPQ-ENT-\") && k.length >= 20) return \"enterprise\";\n  if (k.startsWith(\"TPQ-PRO-\") && k.length >= 20) return \"pro\";\n  if (k === \"\") return \"free\";\n  return null; // invalid\n}\n\n",
        "after": "// A legacy key remains a file-decryption credential only. Payment authority comes\n// from the exact-school server capability, never a prefix, length, or localStorage.\n"
      },
      {
        "start": 11,
        "end": 12,
        "before": "  const { license, setLicense, clearLicense } = useQuizStore();\n",
        "after": "  const { license, setLicense, clearLicense, course360LaunchPaidToolsAuthority } = useQuizStore();\n"
      },
      {
        "start": 19,
        "end": 21,
        "before": "    const tier = validateLicenseKey(keyInput);\n    if (tier === null) {\n      setError(\"Invalid license key. Keys must start with TPQ-PRO- or TPQ-ENT-.\");\n",
        "after": "    if (keyInput.trim().length > 512) {\n      setError(\"This file key is too long. Use your original key or contact the school owner for recovery.\");\n"
      },
      {
        "start": 23,
        "end": 24,
        "before": "    setLicense({\n      tier,\n      licenseKey: keyInput.trim() || null,\n      validatedAt: new Date().toISOString(),\n    });\n",
        "after": "    setLicense({ licenseKey: keyInput.trim() || null });\n"
      },
      {
        "start": 28,
        "end": 29,
        "before": "",
        "after": "    if (license.licenseKey && !confirm(\"Keep a copy of your original file key before removal. Older encrypted .quiz files may require it; clearing does not cancel or activate a subscription.\")) return;\n"
      },
      {
        "start": 74,
        "end": 75,
        "before": "              <p className={`text-sm font-bold ${tierInfo.color}`}>{tierInfo.label} Plan Active</p>\n",
        "after": "              <p className={`text-sm font-bold ${tierInfo.color}`}>{course360LaunchPaidToolsAuthority ? (course360LaunchPaidToolsAuthority.role === \"web\" ? \"Web access verified \u00b7 20 questions\" : \"Bundle Web access verified\") : `${tierInfo.label} local file-key profile \u00b7 not paid authority`}</p>\n"
      },
      {
        "start": 79,
        "end": 80,
        "before": "",
        "after": "          <p role=\"status\" className=\"text-xs text-teal-800 rounded-lg bg-teal-50 p-3\">Launch licensing clarification: this dialog retains your original file key for decrypting older .quiz files. A prefix key does not activate paid access. Active Web access permits 20 questions per quiz; Bundle authoring retains its existing local question scope. Native enrolled delivery is bounded to 500 questions and does not currently support branching/draw. The comparison below is retained offer copy, not proof of entitlement.</p>\n"
      },
      {
        "start": 101,
        "end": 102,
        "before": "                License activated successfully!\n",
        "after": "                Local file key saved. Paid access is verified separately for the selected school.\n"
      }
    ]
  },
  {
    "path": "client/src/quiz-creator/store/quizStore.ts",
    "baselineSha256": "6e59978308bc93d99b26d97973b9298b54f2a2ae43a2d7b682001fbc6215d7d3",
    "approvedSha256": "5f0a60d4b48a9fa9ae260a70223b280bdbd68895181b2eb03e2f5971d2283850",
    "edits": [
      {
        "start": 2,
        "end": 3,
        "before": "",
        "after": "import { course360LaunchPaidToolsQuizQuestionLimit, type Course360LaunchPaidToolsQuizAuthority } from \"../lib/course360LaunchPaidToolsLicense\";\n"
      },
      {
        "start": 175,
        "end": 177,
        "before": "",
        "after": "  course360LaunchPaidToolsAuthority: Course360LaunchPaidToolsQuizAuthority | null;\n  setCourse360LaunchPaidToolsAuthority: (authority: Course360LaunchPaidToolsQuizAuthority | null) => void;\n"
      },
      {
        "start": 212,
        "end": 214,
        "before": "",
        "after": "  course360LaunchPaidToolsAuthority: null,\n  setCourse360LaunchPaidToolsAuthority: (authority) => set({ course360LaunchPaidToolsAuthority: authority }),\n"
      },
      {
        "start": 257,
        "end": 261,
        "before": "    const { quiz, license } = get();\n    const FREE_LIMIT = 10;\n    if (license.tier === \"free\" && quiz.questions.length >= FREE_LIMIT) {\n      alert(`Free tier is limited to ${FREE_LIMIT} questions per quiz. Upgrade to Pro for unlimited questions.`);\n",
        "after": "    const { quiz, course360LaunchPaidToolsAuthority } = get();\n    const FREE_LIMIT = course360LaunchPaidToolsQuizQuestionLimit(course360LaunchPaidToolsAuthority);\n    if (quiz.questions.length >= FREE_LIMIT) {\n      alert(`This current Web access permits ${FREE_LIMIT} questions per quiz. Refresh paid access or review the selected school and app mode. Existing questions and files are retained.`);\n"
      },
      {
        "start": 273,
        "end": 278,
        "before": "",
        "after": "    const current = get();\n    if (current.quiz.questions.length + questions.length > course360LaunchPaidToolsQuizQuestionLimit(current.course360LaunchPaidToolsAuthority)) {\n      alert(\"These questions exceed the current Web question limit. Existing questions are retained; refresh access or review app billing.\");\n      return;\n    }\n"
      },
      {
        "start": 293,
        "end": 298,
        "before": "    const { quiz } = get();\n",
        "after": "    const { quiz, course360LaunchPaidToolsAuthority } = get();\n    if (quiz.questions.length >= course360LaunchPaidToolsQuizQuestionLimit(course360LaunchPaidToolsAuthority)) {\n      alert(\"The current Web question limit has been reached. Existing questions are retained.\");\n      return;\n    }\n"
      }
    ]
  },
  {
    "path": "drizzle/schema.ts",
    "baselineSha256": "cffbd5f604fd5c3c469c9fd94fed118540feb731c978e3b5c70c92f5589de56f",
    "approvedSha256": "070d11e01b7026711a72875fef11c7a9d9d1c56c335031122ec633973dddeef8",
    "edits": [
      {
        "start": 6679,
        "end": 6685,
        "before": "",
        "after": "// Additive revocable authentication infrastructure (0110; no existing-account backfill).\nexport * from \"../server/lib/course360LaunchAuthTables\";\n\n// Additive launch tables; SQL is authored only and requires reviewed installation.\nexport { course360LaunchPaidToolsQuizKeys } from \"../server/lib/course360LaunchRepairTables\";\nexport { course360LaunchPaidToolsDeliveries } from \"../server/lib/course360LaunchRepairTables\";\n"
      }
    ]
  },
  {
    "path": "server/_core/context.ts",
    "baselineSha256": "164860f46d02ac99c8e6016280e361a30c0924f9db6c31e9066e757fafe3217e",
    "approvedSha256": "38406259bc9e6fe4d67f1ee6977d64aa3d3d59bc080a65b3a230de045a332eb6",
    "edits": [
      {
        "start": 3,
        "end": 3,
        "before": "import { getUserById } from \"../db\";\n",
        "after": ""
      },
      {
        "start": 4,
        "end": 5,
        "before": "",
        "after": "import { validateCourse360Session } from \"../lib/course360LaunchAuth\";\n"
      },
      {
        "start": 11,
        "end": 18,
        "before": "\n/** Parse a single named cookie from the Cookie header */\nfunction parseCookie(cookieHeader: string | undefined, name: string): string | null {\n  if (!cookieHeader) return null;\n  const match = cookieHeader.match(new RegExp(`(?:^|;\\\\s*)${name}=([^;]+)`));\n  return match ? decodeURIComponent(match[1]) : null;\n",
        "after": "const SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;\n/** Compatibility signer only; new mounted direct auth uses createCourse360Session. */\nexport function signSessionToken(payload: { userId: number; ts: number }): string {\n  const secret = process.env.JWT_SECRET;\n  if (!secret) throw new Error(\"Authentication signing configuration unavailable\");\n  const data = Buffer.from(JSON.stringify(payload)).toString(\"base64url\");\n  return `${data}.${createHmac(\"sha256\", secret).update(data).digest(\"base64url\")}`;\n"
      },
      {
        "start": 19,
        "end": 19,
        "before": "\nconst SESSION_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days\n\nfunction getSessionSecret(): string {\n  return process.env.JWT_SECRET || \"\";\n}\n\n/** Sign a session payload and return the token (payload.signature) */\nexport function signSessionToken(payload: { userId: number; ts: number }): string {\n  const data = Buffer.from(JSON.stringify(payload)).toString(\"base64url\");\n  const sig = createHmac(\"sha256\", getSessionSecret()).update(data).digest(\"base64url\");\n  return `${data}.${sig}`;\n}\n\n/** Verify and parse a signed session token. Returns null if invalid/expired/tampered. */\n",
        "after": ""
      },
      {
        "start": 20,
        "end": 25,
        "before": "  const secret = getSessionSecret();\n  if (!secret) return null;\n  const dotIdx = token.indexOf(\".\");\n  if (dotIdx < 0) return null;\n  const data = token.substring(0, dotIdx);\n  const sig = token.substring(dotIdx + 1);\n",
        "after": "  const secret = process.env.JWT_SECRET;\n  if (!secret || token.length > 4096) return null;\n  const parts = token.split(\".\");\n  if (parts.length !== 2) return null;\n  const [data, sig] = parts;\n"
      },
      {
        "start": 29,
        "end": 43,
        "before": "  } catch {\n    return null;\n",
        "after": "    const payload = JSON.parse(Buffer.from(data, \"base64url\").toString(\"utf8\"));\n    if (!Number.isSafeInteger(payload?.userId) || payload.userId <= 0 || !Number.isSafeInteger(payload.ts)) return null;\n    if (payload.ts > Date.now() + 60000 || payload.ts <= Date.now() - SESSION_MAX_AGE_MS) return null;\n    return { userId: payload.userId, ts: payload.ts };\n  } catch { return null; }\n}\nexport function course360SessionCookieValues(cookieHeader: string | undefined): string[] {\n  if (!cookieHeader) return [];\n  const names = new Set([\"teachific_session\", \"teachific_session_lax\", \"teachific_session_host\"]);\n  const values: string[] = [];\n  for (const part of cookieHeader.split(\";\")) {\n    const index = part.indexOf(\"=\");\n    if (index < 0 || !names.has(part.slice(0, index).trim())) continue;\n    try { values.push(decodeURIComponent(part.slice(index + 1).trim())); } catch { /* malformed cookie is not an auth error */ }\n"
      },
      {
        "start": 44,
        "end": 54,
        "before": "  try {\n    const payload = JSON.parse(Buffer.from(data, \"base64url\").toString(\"utf8\"));\n    if (!payload?.userId || typeof payload.userId !== \"number\") return null;\n    if (typeof payload.ts === \"number\" && Date.now() - payload.ts > SESSION_MAX_AGE_MS) return null;\n    return payload;\n  } catch {\n    return null;\n",
        "after": "  return [...new Set(values)];\n}\nexport async function resolveTeachificSession(cookieHeader: string | undefined): Promise<User | null> {\n  for (const raw of course360SessionCookieValues(cookieHeader)) {\n    try {\n      const legacy = raw.startsWith(\"c360s1.\") ? undefined : verifySessionToken(raw) ?? undefined;\n      if (!raw.startsWith(\"c360s1.\") && !legacy) continue;\n      const user = await validateCourse360Session(raw, legacy);\n      if (user) return user;\n    } catch { /* unavailable revocation store fails closed */ }\n"
      },
      {
        "start": 55,
        "end": 56,
        "before": "",
        "after": "  return null;\n"
      },
      {
        "start": 57,
        "end": 63,
        "before": "\n/**\n * Resolve a user from the custom Teachific email/password session cookie.\n * Checks all three cookie variants in priority order:\n *   1. teachific_session       (SameSite=None, cross-subdomain)\n *   2. teachific_session_lax   (SameSite=Lax, cross-subdomain fallback)\n *   3. teachific_session_host  (host-only, magic-link email client fallback)\n */\nasync function resolveTeachificSession(cookieHeader: string | undefined): Promise<User | null> {\n  try {\n    const VARIANTS = [\"teachific_session\", \"teachific_session_lax\", \"teachific_session_host\"];\n    for (const name of VARIANTS) {\n      const raw = parseCookie(cookieHeader, name);\n      if (!raw) continue;\n      const payload = verifySessionToken(raw);\n      if (!payload) continue;\n      const user = await getUserById(payload.userId);\n      if (user) return user;\n    }\n    return null;\n  } catch {\n    return null;\n",
        "after": "export async function createContext(opts: CreateExpressContextOptions): Promise<TrpcContext> {\n  // Custom customer authentication first. SDK retains known legacy/impersonation\n  // cookies for compatibility and cryptographically verified operational cron auth.\n  let user: TrpcContext[\"user\"] = await resolveTeachificSession(opts.req.headers.cookie);\n  if (!user) {\n    try { user = await sdk.authenticateRequest(opts.req); } catch { /* unauthenticated */ }\n"
      },
      {
        "start": 64,
        "end": 65,
        "before": "",
        "after": "  return { req: opts.req, res: opts.res, user };\n"
      },
      {
        "start": 66,
        "end": 66,
        "before": "\nexport async function createContext(\n  opts: CreateExpressContextOptions\n): Promise<TrpcContext> {\n  let user: (User & { impersonatedBy?: string }) | null = null;\n\n  try {\n    // Primary: Manus OAuth / app_session_id cookie\n    user = await sdk.authenticateRequest(opts.req);\n  } catch {\n    // SDK threw \u2014 fall through to Teachific session below\n  }\n  // Fallback: custom Teachific email/password session cookie.\n  // Runs when Manus SDK returns null (no Manus session) OR when it throws.\n  if (!user) {\n    user = await resolveTeachificSession(opts.req.headers.cookie);\n  }\n\n  return {\n    req: opts.req,\n    res: opts.res,\n    user,\n  };\n}\n",
        "after": ""
      }
    ]
  },
  {
    "path": "server/_core/cookies.ts",
    "baselineSha256": "bd60780beccefe7cbd6c451b47cd8688677de24c88d1ef88e35acd9130d9b882",
    "approvedSha256": "1a051cfcd80c0959fcceac31035e3be80d3611d6ac61307f1fe9eb5c47d728b5",
    "edits": [
      {
        "start": 62,
        "end": 95,
        "before": "",
        "after": "\n/** Main auth.logout must await this helper; cookie clearing alone is not revocation. */\nexport async function clearCourse360SessionCookies(req: Request, res: import(\"express\").Response): Promise<void> {\n  const names = [\"teachific_session\", \"teachific_session_lax\", \"teachific_session_host\", \"app_session_id\", \"app_original_session_id\"];\n  try {\n    const { course360SessionCookieValues, verifySessionToken } = await import(\"./context\");\n    const { revokeCourse360SessionToken } = await import(\"../lib/course360LaunchAuth\");\n    for (const token of course360SessionCookieValues(req.headers.cookie)) {\n      const legacy = token.startsWith(\"c360s1.\") ? undefined : verifySessionToken(token) ?? undefined;\n      if (token.startsWith(\"c360s1.\") || legacy) await revokeCourse360SessionToken(token, legacy);\n    }\n    // SDK-issued local/legacy sessions and the stored impersonation original are\n    // revoked as well. This does not invoke OAuth or operational provider APIs.\n    const { sdk } = await import(\"./sdk\");\n    const { getUserByOpenId } = await import(\"../db\");\n    for (const part of (req.headers.cookie ?? \"\").split(\";\")) {\n      const index = part.indexOf(\"=\");\n      if (![\"app_session_id\", \"app_original_session_id\"].includes(part.slice(0, index).trim())) continue;\n      let token: string;\n      try { token = decodeURIComponent(part.slice(index + 1).trim()); } catch { continue; }\n      const session = await sdk.verifySession(token);\n      if (!session || session.openId.startsWith(\"cron_\")) continue;\n      const user = await getUserByOpenId(session.openId);\n      if (user) await revokeCourse360SessionToken(token, { userId: user.id, ts: session.issuedAt, expiresAt: session.expiresAt });\n    }\n  } finally {\n    const { domain, ...hostOptions } = getSessionCookieOptions(req);\n    for (const name of names) {\n      res.clearCookie(name, { ...hostOptions, maxAge: -1 });\n      if (domain) res.clearCookie(name, { ...hostOptions, domain, maxAge: -1 });\n    }\n  }\n}\n"
      }
    ]
  },
  {
    "path": "server/_core/index.ts",
    "baselineSha256": "1d4056fd77aaf9b8974141e75e7d924bbafcf5ab10356f1c0fba4a8de5d15237",
    "approvedSha256": "7e1ecc268e5991983c3fc4cfdb85272dfe1ed17b3e77616d7bf6f065b219a16a",
    "edits": [
      {
        "start": 32,
        "end": 38,
        "before": "",
        "after": "import course360SchoolStripeWebhookRouter from \"../course360SchoolStripeWebhook\";\nimport { bootstrapCourse360LaunchSchoolCommerce } from \"../lib/course360LaunchSchoolCommerce\";\nimport { course360LaunchLiveness } from \"../lib/course360LaunchReadiness\";\nimport { configuredCourse360LaunchReadinessHandler } from \"../lib/course360LaunchReadinessRuntime\";\nimport { course360LaunchReadinessRecoveryQueueHandler } from \"../lib/course360LaunchReadinessRecovery\";\nimport { course360LaunchReadinessScormExtract, course360LaunchReadinessScormHealth } from \"../lib/course360LaunchReadinessJobs\";\n"
      },
      {
        "start": 61,
        "end": 63,
        "before": "",
        "after": "  // Only local protected-key setup; school merchant endpoints are never provisioned on startup.\n  bootstrapCourse360LaunchSchoolCommerce();\n"
      },
      {
        "start": 180,
        "end": 188,
        "before": "",
        "after": "  // Existing /api/health remains the legacy liveness contract, not paid-launch approval.\n  app.get(\"/api/live\", (_req, res) => {\n    res.setHeader(\"Cache-Control\", \"no-store\");\n    res.json(course360LaunchLiveness());\n  });\n  app.get(\"/api/ready/course360-release\", configuredCourse360LaunchReadinessHandler);\n  app.get(\"/api/ready/course360-reconciliation\", course360LaunchReadinessRecoveryQueueHandler);\n\n"
      },
      {
        "start": 199,
        "end": 200,
        "before": "",
        "after": "  app.use(course360SchoolStripeWebhookRouter);\n"
      },
      {
        "start": 242,
        "end": 247,
        "before": "",
        "after": "\n  // Existing handlers behind supported managed-job authentication and exact reviewed task binding.\n  // Mounting is not scheduling or proof of durable extraction completion.\n  app.post(\"/api/scheduled/scorm-extract\", course360LaunchReadinessScormExtract);\n  app.post(\"/api/scheduled/scorm-health-check\", course360LaunchReadinessScormHealth);\n"
      }
    ]
  },
  {
    "path": "server/_core/oauth.ts",
    "baselineSha256": "34b81c59ccb1bf7a6ea19dd103720870971d7f7b61498fe6e03b3b2b117b1339",
    "approvedSha256": "6830f4e4db22b6c46747dd5c50350de302b40abf819a02bb2b4ca2f4863617c1",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "import { COOKIE_NAME, ONE_YEAR_MS } from \"@shared/const\";\n",
        "after": "import { COOKIE_NAME } from \"@shared/const\";\n"
      },
      {
        "start": 11,
        "end": 15,
        "before": "\n/** Auto-provision a default personal workspace for new users who have no org. */\nasync function ensureDefaultOrg(openId: string, displayName: string | null, email: string | null) {\n  try {\n    const user = await db.getUserByOpenId(openId);\n    if (!user) return;\n\n    const existingOrgs = await db.getOrgsByUserId(user.id);\n    if (existingOrgs.length > 0) return; // already has at least one org\n\n    const base = (displayName || email || \"personal\")\n      .toLowerCase()\n      .replace(/[^a-z0-9]+/g, \"-\")\n      .replace(/^-+|-+$/g, \"\")\n      .slice(0, 40);\n    const slug = `${base}-workspace`;\n\n    // Avoid slug collision\n    const existing = await db.getOrgBySlug(slug);\n    const finalSlug = existing ? `${slug}-${user.id}` : slug;\n    const orgName = displayName ? `${displayName}'s Workspace` : \"My Workspace\";\n\n    await db.createOrg({\n      name: orgName,\n      slug: finalSlug,\n      description: \"Default personal workspace\",\n      ownerId: user.id,\n    });\n\n    const newOrg = await db.getOrgBySlug(finalSlug);\n    if (newOrg) {\n      await db.addOrgMember(newOrg.id, user.id, \"org_admin\");\n      console.log(`[OAuth] Created default org \"${orgName}\" (id=${newOrg.id}) for user ${user.id}`);\n    }\n  } catch (err) {\n    console.warn(\"[OAuth] Could not auto-create default org:\", err);\n  }\n}\n\n",
        "after": "/** Customer identities use Course360 direct authentication. Retain only the\n * explicitly configured EXISTING platform owner's operational callback.\n * Scheduled JWT verification remains in sdk.authenticateRequest, unchanged.\n */\n"
      },
      {
        "start": 19,
        "end": 20,
        "before": "\n    if (!code || !state) {\n      res.status(400).json({ error: \"code and state are required\" });\n      return;\n    }\n\n",
        "after": "    if (!code || !state) { res.status(400).json({ error: \"code and state are required\" }); return; }\n"
      },
      {
        "start": 21,
        "end": 28,
        "before": "",
        "after": "      // State redirect must refer to this callback, not an attacker-controlled URL.\n      let redirect: URL;\n      try { redirect = new URL(Buffer.from(state, \"base64\").toString(\"utf8\")); }\n      catch { res.status(400).json({ error: \"Invalid callback state\" }); return; }\n      if (redirect.pathname !== \"/api/oauth/callback\" || redirect.hostname.toLowerCase() !== req.hostname.toLowerCase() || (redirect.protocol !== \"https:\" && process.env.NODE_ENV === \"production\")) {\n        res.status(400).json({ error: \"Invalid callback state\" }); return;\n      }\n"
      },
      {
        "start": 30,
        "end": 32,
        "before": "\n      if (!userInfo.openId) {\n        res.status(400).json({ error: \"openId missing from user info\" });\n        return;\n",
        "after": "      if (!ENV.ownerOpenId || userInfo.openId !== ENV.ownerOpenId) {\n        res.redirect(302, \"/login?error=use_course360_signin\"); return;\n"
      },
      {
        "start": 33,
        "end": 36,
        "before": "\n      // \u2500\u2500 Registration gate \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n      // Check if this is a new user (not yet in our DB)\n      const existingUser = await db.getUserByOpenId(userInfo.openId);\n      const isNewUser = !existingUser;\n      const isSiteOwner = userInfo.openId === ENV.ownerOpenId;\n\n      if (isNewUser && !isSiteOwner) {\n        // Check platform settings \u2014 block registration if public registration is off\n        const settings = await db.getPlatformSettings();\n        const registrationOpen = settings?.allowPublicRegistration ?? false;\n        if (!registrationOpen) {\n          console.log(`[OAuth] Registration blocked for new user: ${userInfo.email} (public registration is disabled)`);\n          // Redirect to a friendly error page\n          res.redirect(302, \"/?error=registration_closed\");\n          return;\n        }\n",
        "after": "      const existing = await db.getUserByOpenId(userInfo.openId);\n      if (!existing || existing.role !== \"site_owner\") {\n        res.status(403).json({ error: \"Operational identity not authorized\" }); return;\n"
      },
      {
        "start": 37,
        "end": 42,
        "before": "      // \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n\n      await db.upsertUser({\n        openId: userInfo.openId,\n        name: userInfo.name || null,\n        email: userInfo.email ?? null,\n        loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,\n        lastSignedIn: new Date(),\n      });\n\n      // Auto-provision default workspace for users who have none\n      await ensureDefaultOrg(userInfo.openId, userInfo.name || null, userInfo.email ?? null);\n\n      const sessionToken = await sdk.createSessionToken(userInfo.openId, {\n        name: userInfo.name || \"\",\n        expiresInMs: ONE_YEAR_MS,\n      });\n\n      const cookieOptions = getSessionCookieOptions(req);\n      res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });\n\n",
        "after": "      // Never create users/workspaces, infer privilege, claim a school, or alter\n      // an identity's email/password through the scaffold callback.\n      const expiresInMs = 30 * 86400000;\n      const sessionToken = await sdk.createSessionToken(existing.openId, { name: existing.name || \"Platform owner\", expiresInMs });\n      res.cookie(COOKIE_NAME, sessionToken, { ...getSessionCookieOptions(req), maxAge: expiresInMs });\n"
      },
      {
        "start": 43,
        "end": 45,
        "before": "    } catch (error) {\n      console.error(\"[OAuth] Callback failed\", error);\n",
        "after": "    } catch {\n      // Do not print provider errors, tokens, or identity information.\n"
      }
    ]
  },
  {
    "path": "server/_core/sdk.ts",
    "baselineSha256": "7cc7537220ff15f1bcdd66e07b1c933059120319f64fa66e9bc94a1d134b729f",
    "approvedSha256": "b1703ca6230259f539385bdf999a59ac311d29533f933c2c97334abd848f19c1",
    "edits": [
      {
        "start": 8,
        "end": 11,
        "before": "",
        "after": "import { randomUUID } from \"node:crypto\";\nimport { validateCourse360Session, validateCourse360LegacyActor } from \"../lib/course360LaunchAuth\";\nimport { registerCourse360SignedSession } from \"../lib/course360LaunchAuthSigned\";\n"
      },
      {
        "start": 63,
        "end": 63,
        "before": "    console.log(\"[OAuth] Initialized with baseURL:\", ENV.oAuthServerUrl);\n",
        "after": ""
      },
      {
        "start": 188,
        "end": 189,
        "before": "",
        "after": "    if (!secret) throw ForbiddenError(\"Authentication signing configuration unavailable\");\n"
      },
      {
        "start": 226,
        "end": 227,
        "before": "    return new SignJWT({\n",
        "after": "    const token = await new SignJWT({\n"
      },
      {
        "start": 233,
        "end": 235,
        "before": "",
        "after": "      .setIssuedAt(Math.floor(issuedAt / 1000))\n      .setJti(randomUUID())\n"
      },
      {
        "start": 237,
        "end": 239,
        "before": "",
        "after": "    await registerCourse360SignedSession(targetOpenId, token, expirationSeconds * 1000, adminOpenId);\n    return token;\n"
      },
      {
        "start": 250,
        "end": 251,
        "before": "    return new SignJWT({\n",
        "after": "    const token = await new SignJWT({\n"
      },
      {
        "start": 257,
        "end": 259,
        "before": "",
        "after": "      .setIssuedAt(Math.floor(issuedAt / 1000))\n      .setJti(randomUUID())\n"
      },
      {
        "start": 261,
        "end": 263,
        "before": "",
        "after": "    await registerCourse360SignedSession(payload.openId, token, expirationSeconds * 1000);\n    return token;\n"
      },
      {
        "start": 267,
        "end": 268,
        "before": "  ): Promise<{ openId: string; appId: string; name: string; impersonatedBy?: string } | null> {\n",
        "after": "  ): Promise<{ openId: string; appId: string; name: string; impersonatedBy?: string; issuedAt?: number; expiresAt?: number } | null> {\n"
      },
      {
        "start": 283,
        "end": 284,
        "before": "",
        "after": "        appId !== ENV.appId ||\n"
      },
      {
        "start": 294,
        "end": 296,
        "before": "",
        "after": "        issuedAt: typeof payload.iat === \"number\" ? payload.iat * 1000 : undefined,\n        expiresAt: typeof payload.exp === \"number\" ? payload.exp * 1000 : undefined,\n"
      },
      {
        "start": 299,
        "end": 300,
        "before": "      console.warn(\"[Auth] Session verification failed\", String(error));\n",
        "after": "      console.warn(\"[Auth] Session verification failed\");\n"
      },
      {
        "start": 339,
        "end": 340,
        "before": "      if (!userInfo.taskUid) {\n",
        "after": "      if (!userInfo.taskUid || userInfo.openId !== session.openId) {\n"
      },
      {
        "start": 346,
        "end": 346,
        "before": "    const signedInAt = new Date();\n",
        "after": ""
      },
      {
        "start": 347,
        "end": 347,
        "before": "\n    // If user not in DB, sync from OAuth server automatically (only for non-impersonation sessions)\n    if (!user && !session.impersonatedBy) {\n      try {\n        const userInfo = await this.getUserInfoWithJwt(sessionCookie ?? \"\");\n        await db.upsertUser({\n          openId: userInfo.openId,\n          name: userInfo.name || null,\n          email: userInfo.email ?? null,\n          loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,\n          lastSignedIn: signedInAt,\n        });\n        user = await db.getUserByOpenId(userInfo.openId);\n      } catch (error) {\n        console.error(\"[Auth] Failed to sync user from OAuth:\", error);\n        throw ForbiddenError(\"Failed to sync user info\");\n      }\n    }\n",
        "after": ""
      },
      {
        "start": 351,
        "end": 360,
        "before": "\n    // Only update lastSignedIn for non-impersonation sessions to avoid polluting audit trail\n    if (!session.impersonatedBy) {\n      await db.upsertUser({\n        openId: user.openId,\n        lastSignedIn: signedInAt,\n      });\n",
        "after": "    // Existing signed cookies remain supported; no customer provisioning via scaffold.\n    const validated = await validateCourse360Session(sessionCookie ?? \"\", {\n      userId: user.id, ts: session.issuedAt, expiresAt: session.expiresAt,\n    });\n    if (!validated) throw ForbiddenError(\"Session revoked\");\n    user = validated;\n    if (session.impersonatedBy) {\n      const actor = await db.getUserByOpenId(session.impersonatedBy);\n      if (!actor || ![\"site_owner\", \"site_admin\"].includes(actor.role) || !await validateCourse360LegacyActor(actor.id, session.issuedAt, sessionCookie)) throw ForbiddenError(\"Impersonation authority revoked\");\n"
      }
    ]
  },
  {
    "path": "server/auth.logout.test.ts",
    "baselineSha256": "253f4a050743093300aa70fc0072f5fbd46cfba96ecfd1d52d434fbe7dcfb54a",
    "approvedSha256": "6d145e105ea0ff3bb0f4a3ad20978e44fde46396b56cdd54799597485d66491c",
    "edits": [
      {
        "start": 51,
        "end": 54,
        "before": "    expect(clearedCookies).toHaveLength(1);\n    expect(clearedCookies[0]?.name).toBe(COOKIE_NAME);\n    expect(clearedCookies[0]?.options).toMatchObject({\n",
        "after": "    expect(clearedCookies).toHaveLength(5);\n    expect(clearedCookies.find(cookie => cookie.name === COOKIE_NAME)?.name).toBe(COOKIE_NAME);\n    expect(clearedCookies.find(cookie => cookie.name === COOKIE_NAME)?.options).toMatchObject({\n"
      }
    ]
  },
  {
    "path": "server/certificateIssuanceOrgScope.test.ts",
    "baselineSha256": "71f57760be8718135113d6ff668e9be1baa017fea63f0668dacb9da511e36c10",
    "approvedSha256": "546a767e71cd5e716db05122e9ff7f2412a0393b06fa509f1d270c692b0100a4",
    "edits": [
      {
        "start": 3,
        "end": 6,
        "before": "const templateRows: unknown[][] = [];\n",
        "after": "import { lmsCourses, lmsEnrollments, lmsCertificateTemplates, organizations, users } from \"../drizzle/schema\";\nimport { course360LaunchCorrectiveRegressionDb } from \"./course360LaunchCorrectiveRegressionDb\";\nlet mockDb: ReturnType<typeof course360LaunchCorrectiveRegressionDb>;\n"
      },
      {
        "start": 9,
        "end": 10,
        "before": "const mockDb = {\n  select: () => ({\n    from: () => ({\n      where: () => ({\n        limit: async () => templateRows.shift() ?? [],\n      }),\n    }),\n  }),\n  insert: () => ({ values: insertedCertificate }),\n};\n\nvi.mock(\"./db\", () => ({\n  getDb: async () => mockDb,\n}));\n",
        "after": "vi.mock(\"./db\", () => ({ getDb: async () => mockDb }));\n"
      },
      {
        "start": 25,
        "end": 28,
        "before": "    templateRows.length = 0;\n",
        "after": "    mockDb = course360LaunchCorrectiveRegressionDb();\n    const insert = mockDb.insert;\n    mockDb.insert = (table: any) => ({ values: (values: any) => { insertedCertificate(values); return insert(table).values(values); } });\n"
      },
      {
        "start": 33,
        "end": 38,
        "before": "    templateRows.push(\n      [{ orgId: organizationId, hasCertificate: true, title: \"Org-owned course\", certificateTemplateId: 999, creditHours: \"1.5\", certificateTitleOverride: null }],\n      [],\n      [{ name: \"Taylor Learner\", email: \"taylor@example.test\", displayName: null, credentials: null }],\n      [{ name: \"Northstar Learning\", logoUrl: \"https://assets.example.test/northstar.png\", customSenderEmail: \"learning@northstar.example\", customSenderName: \"Northstar Learning\", senderDomainVerified: true }],\n      [],\n      [{ id: 123, orgId: organizationId, isDefault: true, titleText: \"Certificate of Completion\", showPlatformAttribution: true }],\n    );\n",
        "after": "    mockDb.seed(lmsCourses, [{ id: 14, orgId: organizationId, hasCertificate: true, title: \"Org-owned course\", certificateTemplateId: 999, creditHours: \"1.5\", certificateTitleOverride: null }]);\n    mockDb.seed(lmsEnrollments, [{ id: 31, orgId: organizationId, userId: 22, courseId: 14, status: \"active\", enrollmentType: \"full\", completedAt: new Date(), progressPercent: \"100\" }]);\n    mockDb.seed(users, [{ id: 22, name: \"Taylor Learner\", email: \"taylor@example.test\", displayName: null, credentials: null }]);\n    mockDb.seed(organizations, [{ id: organizationId, name: \"Northstar Learning\", logoUrl: \"https://assets.example.test/northstar.png\", customSenderEmail: \"learning@northstar.example\", customSenderName: \"Northstar Learning\", senderDomainVerified: true }]);\n    mockDb.seed(lmsCertificateTemplates, [{ id: 123, orgId: organizationId, isDefault: true, titleText: \"Certificate of Completion\", showPlatformAttribution: true }]);\n"
      }
    ]
  },
  {
    "path": "server/contentRoutes.ts",
    "baselineSha256": "cd61f57c1968361e18dbab9bfe56c111495db4cd87dec367878dff894efd5a49",
    "approvedSha256": "ee09f0a3cd1e70e2ed1fbeafdc39ba30a5df147ca0131e15f2bd8fc0988fba3e",
    "edits": [
      {
        "start": 22,
        "end": 24,
        "before": "",
        "after": "import { createContext } from \"./_core/context\";\nimport { assertCourse360LaunchSchoolCommercePackage } from \"./lib/course360LaunchSchoolCommerce\";\n"
      },
      {
        "start": 26,
        "end": 45,
        "before": "",
        "after": "// Shared middleware runs before entry AND every nested asset, including empty-path redirects.\nrouter.use(\"/:packageId\", async (req, res, next) => {\n  try {\n    if (!/^[1-9][0-9]*$/.test(req.params.packageId)) return res.status(400).json({ error: \"Invalid packageId\" });\n    const packageId = Number(req.params.packageId);\n    if (!Number.isSafeInteger(packageId)) return res.status(400).json({ error: \"Invalid packageId\" });\n    const connection = await getDb();\n    if (!connection) return res.status(503).json({ error: \"Content access is temporarily unavailable.\" });\n    const [pkg] = await connection.select().from(contentPackages).where(eq(contentPackages.id, packageId)).limit(1);\n    if (!pkg) return res.status(404).json({ error: \"Package not found\" });\n    const ctx = await createContext({ req, res, info: undefined as any });\n    await assertCourse360LaunchSchoolCommercePackage(connection, ctx, pkg);\n    res.locals.course360LaunchSchoolCommercePrivatePackage = pkg.isPublic !== true;\n    next();\n  } catch (error: any) {\n    const status = error?.code === \"UNAUTHORIZED\" ? 401 : error?.code === \"NOT_FOUND\" ? 404 : error?.code === \"FORBIDDEN\" ? 403 : 503;\n    res.status(status).json({ error: status === 503 ? \"Content access is temporarily unavailable. Please retry.\" : \"Current access in the owning school is required. Sign in or contact the school owner for recovery.\" });\n  }\n});\n"
      },
      {
        "start": 178,
        "end": 179,
        "before": "    if (PROXY_MIME_TYPES.has(mime)) {\n",
        "after": "    if (PROXY_MIME_TYPES.has(mime) || res.locals.course360LaunchSchoolCommercePrivatePackage) {\n"
      }
    ]
  },
  {
    "path": "server/course360BillingAccessRepairs.test.ts",
    "baselineSha256": "00249f47c7ccec145a3d658242f8b40617ebc5b3ee25b93ceba4e401b3b77586",
    "approvedSha256": "7f0a9e0f76ce5bbc0f9bda54d4fc00c63beacf3a50051e35d8acfcb6fd5cfc12",
    "edits": [
      {
        "start": 5,
        "end": 17,
        "before": "vi.mock(\"./db\", () => ({\n  getDb: async () => ({\n    select: () => ({\n      from: () => ({\n        where: () => ({\n          limit: async () => [\n            {\n              creatorAccess: state.access,\n              studioAccess: state.access,\n              quizCreatorAccess: state.access,\n            },\n          ],\n        }),\n      }),\n    }),\n  }),\n  getOrgIdForUserWithFallback: async () => 42,\n}));\n",
        "after": "import { course360LaunchCorrectiveRegressionDb } from \"./course360LaunchCorrectiveRegressionDb\";\nimport { course360LaunchCorrectiveSeedAuthor } from \"./course360LaunchCorrectiveRegressionFixtures\";\nimport { configureCourse360AppCapabilityLedger } from \"./lib/course360AppCapabilities\";\nimport { course360PaymentManualGrants } from \"./lib/course360PaymentTables\";\nimport { users } from \"../drizzle/schema\";\nlet syntheticDb: ReturnType<typeof course360LaunchCorrectiveRegressionDb>;\nfunction currentDb() {\n  syntheticDb.rows(users)[0].role = state.userRole;\n  syntheticDb.seed(course360PaymentManualGrants, [\"creator\", \"studio\", \"quiz_creator\"].filter(() => state.access !== \"none\").map(product => ({ id: `corrective-${product}`, orgId: 42, userId: 7, product, tier: state.access, actorId: 200, source: \"synthetic-reviewed\", reason: \"Explicit test-only manual entitlement\", expiresAt: null, revokedAt: null })));\n  return syntheticDb;\n}\nvi.mock(\"./db\", async () => { const { course360LaunchCorrectiveDbExports } = await import(\"./course360LaunchCorrectiveRegressionFixtures\"); return course360LaunchCorrectiveDbExports(currentDb); });\n"
      },
      {
        "start": 37,
        "end": 40,
        "before": "",
        "after": "  syntheticDb = course360LaunchCorrectiveRegressionDb();\n  course360LaunchCorrectiveSeedAuthor(syntheticDb, 7, 42);\n  configureCourse360AppCapabilityLedger({ getDb: async () => currentDb(), accountId: \"acct_correctiveSynthetic\", livemode: false });\n"
      },
      {
        "start": 69,
        "end": 70,
        "before": "",
        "after": "    state.userRole = \"site_owner\";\n"
      }
    ]
  },
  {
    "path": "server/course360BillingRepairs.test.ts",
    "baselineSha256": "4cfb2024496b301ecae99473e315709e1168fd0ed2b0ea0c6c371137ebd1896c",
    "approvedSha256": "4dbb3f6ca4ef2eecc28913723748d8d9d55725b5bc86ffdeb79aeb8e805138cf",
    "edits": [
      {
        "start": 1,
        "end": 4,
        "before": "",
        "after": "import { COURSE360_PRICES, course360StripeCents } from \"../shared/course360Pricing\";\nimport * as paymentTables from \"./lib/course360PaymentTables\";\nimport { verifyCourse360PaymentBootstrap, COURSE360_VERIFIED_PAYMENT_IDENTITY } from \"./lib/course360PaymentBootstrap\";\n"
      },
      {
        "start": 7,
        "end": 8,
        "before": "",
        "after": "  bootstrapState: \"not_started\",\n"
      },
      {
        "start": 19,
        "end": 20,
        "before": "",
        "after": "  checkoutRetrieve: vi.fn(),\n"
      },
      {
        "start": 28,
        "end": 33,
        "before": "",
        "after": "vi.mock(\"./lib/course360CrossToolOnboardingReadiness\", async original => {\n  const module = await original<typeof import(\"./lib/course360CrossToolOnboardingReadiness\")>();\n  return { ...module, isCourse360LaunchOnboardingConfigured: () => module.isCourse360LaunchOnboardingConfigured({ SENDGRID_API_KEY: \"synthetic-transport-not-a-credential\", SENDGRID_FROM_EMAIL: \"noreply@course360.app\" }) };\n});\nvi.mock(\"./lib/course360PaymentBootstrap\", async original => ({ ...await original<typeof import(\"./lib/course360PaymentBootstrap\")>(), getCourse360PaymentBootstrapStatus: () => ({ state: state.bootstrapState, verifiedAt: state.bootstrapState === \"ready\" ? \"synthetic-verified\" : null, reason: null }) }));\n"
      },
      {
        "start": 36,
        "end": 61,
        "before": "vi.mock(\"./db\", () => ({\n  getOrgIdForUserWithFallback: vi.fn(async () => state.activeOrgId),\n  getDb: vi.fn(async () => ({\n    select: () => ({\n      from: () => ({\n        innerJoin: () => ({\n          where: (condition: any) => ({\n            limit: async () => {\n              const query = new MySqlDialect().sqlToQuery(condition);\n              state.queries.push(query);\n              return state.orgActive\n                ? state.rows\n                    .filter(\n                      row =>\n                        query.params.includes(row.orgId) &&\n                        row.orgId === state.activeOrgId\n                    )\n                    .map(row => ({ ...row, role: state.role }))\n                : [];\n            },\n          }),\n        }),\n      }),\n    }),\n  })),\n}));\n",
        "after": "import { course360LaunchCorrectiveRegressionDb } from \"./course360LaunchCorrectiveRegressionDb\";\nimport { configureCourse360AppCapabilityLedger } from \"./lib/course360AppCapabilities\";\nimport { organizations, orgMembers, userActiveOrg, users } from \"../drizzle/schema\";\nlet syntheticDb: ReturnType<typeof course360LaunchCorrectiveRegressionDb>;\nconst checkoutSessions = new Map<string, any>();\nfunction currentDb() {\n  syntheticDb.seed(organizations, state.rows.map(row => ({ id: row.orgId, name: row.orgName, slug: row.orgSlug, customDomain: row.customDomain, domainVerificationStatus: row.domainVerificationStatus, isActive: state.orgActive })));\n  syntheticDb.seed(orgMembers, state.rows.map((row, i) => ({ id: i + 1, orgId: row.orgId, userId: 7, role: row.orgId === state.activeOrgId ? state.role : row.role })));\n  syntheticDb.seed(userActiveOrg, [{ userId: 7, orgId: state.activeOrgId }]);\n  syntheticDb.seed(users, [{ id: 7, role: \"user\", email: \"owner@example.test\", creatorAccess: \"none\", studioAccess: \"none\", quizCreatorAccess: \"none\" }]);\n  return syntheticDb;\n}\nvi.mock(\"./db\", async () => {\n  const { course360LaunchCorrectiveDbExports } = await import(\"./course360LaunchCorrectiveRegressionFixtures\");\n  return { ...course360LaunchCorrectiveDbExports(currentDb), getDb: async () => {\n    const db = currentDb();\n    return { ...db, select: (projection?: any) => {\n      const chain = db.select(projection); let joined = false;\n      const join = chain.innerJoin, where = chain.where;\n      chain.innerJoin = (table: any, condition: any) => { joined = table === organizations; return join(table, condition); };\n      chain.where = (condition: any) => { if (joined) state.queries.push(new MySqlDialect().sqlToQuery(condition)); return where(condition); };\n      return chain;\n    } };\n  } };\n});\n"
      },
      {
        "start": 68,
        "end": 69,
        "before": "  getPlatformPaymentReadiness: () => ({ ready: false, secretMode: \"missing\" }),\n",
        "after": "  getPlatformPaymentReadiness: () => ({ ready: true, secretMode: \"live\", publishableMode: \"live\", webhookConfigured: true }),\n"
      },
      {
        "start": 92,
        "end": 99,
        "before": "    checkout: { sessions: { create: state.checkout } },\n",
        "after": "    checkout: { sessions: { create: state.checkout, retrieve: state.checkoutRetrieve } },\n    prices: { retrieve: async (id: string) => {\n      const match = /^price_(starter|builder|pro)_(monthly|annual)$/.exec(id);\n      if (!match) throw new Error(\"Unapproved synthetic catalog price\");\n      const plan = match[1] as \"starter\" | \"builder\" | \"pro\", interval = match[2] as \"monthly\" | \"annual\";\n      return { id, active: true, livemode: false, currency: \"usd\", type: \"recurring\", unit_amount: course360StripeCents(COURSE360_PRICES[plan][interval]), billing_scheme: \"per_unit\", recurring: { interval: interval === \"annual\" ? \"year\" : \"month\", interval_count: 1, usage_type: \"licensed\" }, metadata: { course360_tier: plan }, product: { id: \"prod_synthetic_school\", active: true } };\n    } },\n"
      },
      {
        "start": 158,
        "end": 159,
        "before": "beforeEach(() => {\n",
        "after": "beforeEach(async () => {\n"
      },
      {
        "start": 160,
        "end": 170,
        "before": "",
        "after": "  syntheticDb = course360LaunchCorrectiveRegressionDb();\n  checkoutSessions.clear();\n  state.bootstrapState = \"not_started\";\n  await verifyCourse360PaymentBootstrap({ readiness: { ready: true, secretMode: \"live\", publishableMode: \"live\", webhookConfigured: true },\n    retrieveOwnAccount: async () => ({ id: COURSE360_VERIFIED_PAYMENT_IDENTITY.accountId, charges_enabled: true }),\n    retrieveEndpoint: async id => { if (id !== COURSE360_VERIFIED_PAYMENT_IDENTITY.endpointId) throw new Error(\"Unknown synthetic endpoint\"); return { id, url: COURSE360_VERIFIED_PAYMENT_IDENTITY.endpointUrl, status: \"enabled\", livemode: true, enabled_events: [\"*\"] }; },\n    probeSchema: async () => { for (const table of Object.values(paymentTables)) await syntheticDb.select().from(table).limit(0); },\n    configure: identity => { if (identity !== COURSE360_VERIFIED_PAYMENT_IDENTITY) throw new Error(\"Unexpected synthetic bootstrap identity\"); state.bootstrapState = \"ready\"; },\n  });\n  configureCourse360AppCapabilityLedger({ getDb: async () => currentDb(), accountId: \"acct_correctiveSynthetic\", livemode: false });\n"
      },
      {
        "start": 204,
        "end": 207,
        "before": "  state.checkout.mockResolvedValue({\n    url: \"https://checkout.example.test/session\",\n",
        "after": "  state.checkout.mockImplementation(async (params: any) => {\n    const session = { id: `cs_corrective_${checkoutSessions.size + 1}`, livemode: false, status: \"open\", url: \"https://checkout.example.test/session\", metadata: params.metadata };\n    checkoutSessions.set(session.id, session); return session;\n"
      },
      {
        "start": 208,
        "end": 209,
        "before": "",
        "after": "  state.checkoutRetrieve.mockImplementation(async (id: string) => { const session = checkoutSessions.get(id); if (!session) throw new Error(\"Unknown synthetic checkout session\"); return session; });\n"
      }
    ]
  },
  {
    "path": "server/course360CreatorSchoolPublish.test.ts",
    "baselineSha256": "5e91186cded24bb69de832ba8014aa011c953c5739003fdc14e3014da46b82fc",
    "approvedSha256": "2e7288c34d3c574b7cb22c970d53b87ba16ba95a46012fb5f946ebc2f6f95f51",
    "edits": [
      {
        "start": 36,
        "end": 37,
        "before": "  db.seed(tables.organizations, [{ id: 7, isActive: true }]); db.seed(tables.userActiveOrg, [{ userId: 3, orgId: 7 }]); db.seed(tables.orgMembers, [{ userId: 3, orgId: 7, role: \"org_admin\" }]); db.seed(tables.orgSubscriptions, [{ orgId: 7, plan: \"pro\", status: \"active\" }]);\n",
        "after": "  db.seed(tables.organizations, [{ id: 7, isActive: true }]); db.seed(tables.userActiveOrg, [{ userId: 3, orgId: 7 }]); db.seed(tables.orgMembers, [{ userId: 3, orgId: 7, role: \"org_admin\" }]); db.seed(tables.orgSubscriptions, [{ orgId: 7, plan: \"pro\", status: \"active\", assignedByUserId: 99 }]);\n"
      }
    ]
  },
  {
    "path": "server/course360CreatorSchoolPublishProcedures.ts",
    "baselineSha256": "1057aa9f7736abc8e723af88ec6d87066ac0ab901c4b966c271e278ab241f19f",
    "approvedSha256": "8d269e8e7bef156359acc50dbdadc527a4cb45d75ac84b9304f4eae32574129e",
    "edits": [
      {
        "start": 1,
        "end": 2,
        "before": "",
        "after": "import { hasUsableSchoolSubscription } from \"../shared/subscriptionEntitlement\";\n"
      },
      {
        "start": 35,
        "end": 36,
        "before": "",
        "after": "  if (!hasUsableSchoolSubscription(sub)) forbidden(\"The school subscription is expired or lacks verified provenance; billing and owner recovery remain available.\");\n"
      },
      {
        "start": 55,
        "end": 56,
        "before": "  if ([\"hidden\", \"private\"].includes(course.status) && !canUseHiddenPrivateCourseVisibility(tier.plan, tier.rawStripeStatus || tier.status)) forbidden(\"This restricted course requires an active Pro or Enterprise school plan.\");\n",
        "after": "  if ([\"hidden\", \"private\"].includes(course.status) && !canUseHiddenPrivateCourseVisibility(tier.plan, tier.rawStripeStatus || tier.status, tier)) forbidden(\"This restricted course requires an active Pro or Enterprise school plan.\");\n"
      },
      {
        "start": 94,
        "end": 95,
        "before": "      if (![\"course\", \"cohort\"].includes(course.type) || ![\"public\", \"hidden\", \"private\"].includes(course.status) || ([\"hidden\", \"private\"].includes(course.status) && !canUseHiddenPrivateCourseVisibility(tier.plan, tier.rawStripeStatus || tier.status))) continue;\n",
        "after": "      if (![\"course\", \"cohort\"].includes(course.type) || ![\"public\", \"hidden\", \"private\"].includes(course.status) || ([\"hidden\", \"private\"].includes(course.status) && !canUseHiddenPrivateCourseVisibility(tier.plan, tier.rawStripeStatus || tier.status, tier))) continue;\n"
      }
    ]
  },
  {
    "path": "server/course360CrossToolMobilePreservation.test.ts",
    "baselineSha256": "0b02a6165bae2ecdab3577f69424cc6026b94da7d5abeca27d1ce4b2c64bf962",
    "approvedSha256": "d6b50797dd94c78740f451d20935fdab263a9b8b6155e11f83d2f7d929123663",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { restoreCourse360LaunchRepairSource } from \"./course360LaunchRepairPreservation\";\n"
      },
      {
        "start": 18,
        "end": 19,
        "before": "const source = (path: string): string => restoreCourse360MobileSyncSource(path, readFileSync(resolve(process.cwd(), path), \"utf8\"));\n",
        "after": "const source = (path: string): string => restoreCourse360MobileSyncSource(path, restoreCourse360LaunchRepairSource(path, readFileSync(resolve(process.cwd(), path), \"utf8\")));\n"
      }
    ]
  },
  {
    "path": "server/course360CrossToolOffers.test.ts",
    "baselineSha256": "b0c1e84aefebdd4a96385791b39dc9b5003cccbef8ebfa504adbfb3334c0b76c",
    "approvedSha256": "5fb4365e6de84417ecc732e7aaef3624532530eaecec0f3b772ab72d70987512",
    "edits": [
      {
        "start": 531,
        "end": 533,
        "before": "    expect(db.rows().platform_trial_signup_fulfillments[0].errorMessage).toBe(\n      \"cross_tool_email_pending:existing\"\n",
        "after": "    expect(JSON.parse(db.rows().platform_trial_signup_fulfillments[0].errorMessage).kind).toBe(\n      \"course360_onboarding\"\n"
      },
      {
        "start": 534,
        "end": 535,
        "before": "",
        "after": "    expect(JSON.parse(db.rows().platform_trial_signup_fulfillments[0].errorMessage).account).toBe(\"existing\");\n"
      }
    ]
  },
  {
    "path": "server/course360CrossToolProcedures.ts",
    "baselineSha256": "936a054973ffb8e6c45daae93207a477a9a41f290a5b9d26c6d137420e499cc5",
    "approvedSha256": "22850f00a6f8ac7eeb0b29e3b07f9960a13ae8a9d83a8f2313b9878e00483a33",
    "edits": [
      {
        "start": 181,
        "end": 182,
        "before": "          return { url: session.url! };\n",
        "after": "          return { url: session.url!, billingDisclosure: session.course360BillingDisclosure };\n"
      }
    ]
  },
  {
    "path": "server/course360CrossToolTrademarkConsistency.test.ts",
    "baselineSha256": "833bbd82176496df48fb67abf9dc55bef02300a2003035dad66c8fa51a7ab900",
    "approvedSha256": "c208b7665d114e7d35db7456b79ce05759d9040e0aae3c05e6597f01744121c3",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { restoreCourse360LaunchRepairSource } from \"./course360LaunchRepairPreservation\";\n"
      },
      {
        "start": 16,
        "end": 17,
        "before": "const source = (path: string): string => readFileSync(resolve(process.cwd(), path), \"utf8\");\n",
        "after": "const source = (path: string): string => restoreCourse360LaunchRepairSource(path, readFileSync(resolve(process.cwd(), path), \"utf8\"));\n"
      },
      {
        "start": 262,
        "end": 263,
        "before": "    expect(sha256(readFileSync(resolve(process.cwd(), file)))).toBe(baselineHash);\n",
        "after": "    expect(sha256(restoreCourse360LaunchRepairSource(file, readFileSync(resolve(process.cwd(), file), \"utf8\")))).toBe(baselineHash);\n"
      }
    ]
  },
  {
    "path": "server/course360LandingRendering.test.ts",
    "baselineSha256": "30a6d36b7059c9cabd8b5d657a1e76ecf56caff3dbc6edcf315a6e88c09d4718",
    "approvedSha256": "9139ec794891432d5f9039416d8f7fefce6d6e65dec0742d3addcb4d0b805833",
    "edits": [
      {
        "start": 236,
        "end": 237,
        "before": "    expect(mutation).toHaveBeenCalledWith(expect.objectContaining({ courseSlug: \"synthetic-course\", pricingOptionId: 123, seats: 1 }));\n",
        "after": "    expect(mutation).toHaveBeenCalledWith(expect.objectContaining({ contentType: \"course\", slug: \"synthetic-course\", pricingOptionId: 123, seatCount: 1 }));\n"
      }
    ]
  },
  {
    "path": "server/course360NativeCompletionGate.test.ts",
    "baselineSha256": "8487575b3b327e6ef0d5f39098e086cbf04abd93e4a9385f03620c1b80818f7b",
    "approvedSha256": "b48a849c718f52d5e0a604c0a6ebeba9e305bad08a270b8becab05a0065e899d",
    "edits": [
      {
        "start": 30,
        "end": 31,
        "before": "      const chain: any = { where: (value: any) => { condition = value; return chain; }, orderBy: () => chain, limit: async (count: number) => result().slice(0, count), then: (resolve: any, reject: any) => Promise.resolve(result()).then(resolve, reject) };\n",
        "after": "      const chain: any = { innerJoin: () => chain, for: () => chain, where: (value: any) => { condition = value; return chain; }, orderBy: () => chain, limit: async (count: number) => result().slice(0, count), then: (resolve: any, reject: any) => Promise.resolve(result()).then(resolve, reject) };\n"
      },
      {
        "start": 38,
        "end": 39,
        "before": "    update: (table: any) => ({ set: (values: any) => ({ where: async (condition: any) => { state.writes.push({ kind: \"update\", table, values }); for (const row of rowsFor(table, condition)) Object.assign(row, values); return [{ affectedRows: rowsFor(table, condition).length }]; } }) }),\n",
        "after": "    update: (table: any) => ({ set: (values: any) => ({ where: async (condition: any) => { state.writes.push({ kind: \"update\", table, values }); for (const row of rowsFor(table, condition)) Object.assign(row, Object.fromEntries(Object.entries(values).map(([key, value]: any) => [key, key === \"completedAt\" && value?.queryChunks ? row.completedAt ?? new Date() : value]))); return [{ affectedRows: rowsFor(table, condition).length }]; } }) }),\n"
      },
      {
        "start": 57,
        "end": 58,
        "before": "  state.rows.set(schema.lmsEnrollments, [{ id: 60, orgId: 9, courseId: 20, userId: 5, status: \"active\", enrollmentType: \"full\", accessExpiresAt: new Date(Date.now() + 3600000), progressPct: 0, completedAt: null }]);\n",
        "after": "  state.rows.set(schema.lmsEnrollments, [{ id: 60, orgId: 9, courseId: 20, userId: 5, status: \"active\", enrollmentType: \"full\", accessExpiresAt: new Date(Date.now() + 3600000), progressPercent: 0, courseOrgId: 9, completedAt: null }]);\n"
      },
      {
        "start": 81,
        "end": 82,
        "before": "    expect(row(schema.lmsEnrollments).progressPct).toBe(100); expect(row(schema.lmsEnrollments).completedAt).toBeInstanceOf(Date);\n",
        "after": "    expect(Number(row(schema.lmsEnrollments).progressPercent)).toBe(100); expect(row(schema.lmsEnrollments).completedAt).toBeInstanceOf(Date);\n"
      },
      {
        "start": 85,
        "end": 86,
        "before": "  it(\"preserves non-native lesson completion without introducing Quiz author entitlement\", async () => { row(schema.lmsLessons).standaloneQuizId = null; await expect(complete()).resolves.toEqual({ success: true }); expect(row(schema.lmsEnrollments).progressPct).toBe(100); });\n",
        "after": "  it(\"preserves non-native lesson completion without introducing Quiz author entitlement\", async () => { row(schema.lmsLessons).standaloneQuizId = null; await expect(complete()).resolves.toEqual({ success: true }); expect(Number(row(schema.lmsEnrollments).progressPercent)).toBe(100); });\n"
      },
      {
        "start": 90,
        "end": 91,
        "before": "  it(\"preserves an already issued certificate without deleting, invalidating, or regenerating it\", async () => { row(schema.lmsCourses).hasCertificate = true; state.rows.set(schema.lmsCertificates, [{ id: 95, userId: 5, courseId: 20, enrollmentId: 60, certificateUrl: \"https://retained.example.test/certificate.pdf\" }]); const original = structuredClone(state.rows.get(schema.lmsCertificates)); await expect(issueCertificateIfEnabled(state.db, 60, 5, 20, \"full\")).resolves.toBeUndefined(); expect(state.rows.get(schema.lmsCertificates)).toEqual(original); expectNoEffects(); });\n",
        "after": "  it(\"preserves an already issued certificate without deleting, invalidating, or regenerating it\", async () => { row(schema.lmsCourses).hasCertificate = true; state.rows.set(schema.lmsCertificates, [{ id: 95, orgId: 9, userId: 5, courseId: 20, enrollmentId: 60, certificateUrl: \"https://retained.example.test/certificate.pdf\" }]); const original = structuredClone(state.rows.get(schema.lmsCertificates)); await expect(issueCertificateIfEnabled(state.db, 60, 5, 20, \"full\")).resolves.toMatchObject({ alreadyExisted: true }); expect(state.rows.get(schema.lmsCertificates)).toEqual(original); expectNoEffects(); });\n"
      },
      {
        "start": 92,
        "end": 93,
        "before": "  it.each([\"free_preview\", \"admin_preview\", \"suspended\", \"expired\"])(\"does not grant course completion to %s enrollment\", async kind => { state.rows.set(schema.quizAttempts, [nativeAttempt()]); state.rows.set(schema.lmsLessonProgress, [{ id: 90, enrollmentId: 60, lessonId: 31, completedAt: new Date() }]); if (kind === \"suspended\") row(schema.lmsEnrollments).status = kind; else if (kind === \"expired\") row(schema.lmsEnrollments).accessExpiresAt = new Date(Date.now() - 1); else row(schema.lmsEnrollments).enrollmentType = kind; await expect(recalcProgress(state.db, 60)).rejects.toMatchObject({ code: \"PRECONDITION_FAILED\" }); expectNoEffects(); });\n",
        "after": "  it.each([\"free_preview\", \"admin_preview\", \"suspended\", \"expired\"])(\"does not grant course completion to %s enrollment\", async kind => { state.rows.set(schema.quizAttempts, [nativeAttempt()]); state.rows.set(schema.lmsLessonProgress, [{ id: 90, enrollmentId: 60, lessonId: 31, completedAt: new Date() }]); if (kind === \"suspended\") row(schema.lmsEnrollments).status = kind; else if (kind === \"expired\") row(schema.lmsEnrollments).accessExpiresAt = new Date(Date.now() - 1); else row(schema.lmsEnrollments).enrollmentType = kind; await expect(recalcProgress(state.db, 60)).rejects.toMatchObject({ code: [\"suspended\", \"expired\"].includes(kind) ? \"FORBIDDEN\" : \"PRECONDITION_FAILED\" }); expectNoEffects(); });\n"
      }
    ]
  },
  {
    "path": "server/course360SchoolStripeWebhook.ts",
    "baselineSha256": "da490a4216f724098a82ac8e93934cbd9b429ea5bca1e25a01a4fdce35e380f2",
    "approvedSha256": "ba7535aa6ccbc20d5ac407c3888b94aca9aa2404d0c61a46940f3174b42eee47",
    "edits": [
      {
        "start": 9,
        "end": 10,
        "before": "",
        "after": "import { course360LaunchSchoolCommerceFinancialPolicy } from \"./lib/course360LaunchSchoolCommerce\";\n"
      },
      {
        "start": 16,
        "end": 17,
        "before": "",
        "after": "  \"charge.refunded\", \"refund.created\", \"refund.updated\", \"charge.dispute.created\", \"charge.dispute.updated\", \"charge.dispute.closed\",\n"
      },
      {
        "start": 39,
        "end": 44,
        "before": "",
        "after": "    if ([\"charge.refunded\", \"refund.created\", \"refund.updated\", \"charge.dispute.created\", \"charge.dispute.updated\", \"charge.dispute.closed\"].includes(event.type)) {\n      // Signature/account verified, but refund/dispute entitlement policy is not\n      // authorized. No mutation, subscription cancellation or inferred purchase adoption.\n      return res.status(200).json({ received: true, policy: course360LaunchSchoolCommerceFinancialPolicy(event.type) });\n    }\n"
      }
    ]
  },
  {
    "path": "server/course360WebhookLifecycleRepair.test.ts",
    "baselineSha256": "0fcc8ffcbcb3bfce9d102ee28113375b75690d2657c3c4a4b06cba479995831b",
    "approvedSha256": "9e0582010acc3eed33603d1b12b4fb5bac91e45824d1b2a53cf75d39f7b4d173",
    "edits": [
      {
        "start": 2,
        "end": 3,
        "before": "import { digitalBundleItems, digitalBundlePurchases, digitalBundles, digitalProducts, digitalPurchases, lmsEnrollments, organizations, orgMembers, orgSubscriptions, platformTrialSignupFulfillments, userActiveOrg, users } from \"../drizzle/schema\";\n",
        "after": "import { digitalBundleItems, digitalBundlePurchases, digitalBundles, digitalProducts, digitalPurchases, lmsEnrollments, organizations, orgMembers, orgSubscriptions, platformTrialSignupFulfillments, teachificPayCharges, userActiveOrg, users } from \"../drizzle/schema\";\n"
      },
      {
        "start": 11,
        "end": 12,
        "before": "  retrieveCharge: vi.fn(), retrieveDispute: vi.fn(),\n",
        "after": "  retrieveCharge: vi.fn(), retrieveDispute: vi.fn(), retrieveCheckout: vi.fn(),\n"
      },
      {
        "start": 21,
        "end": 22,
        "before": "  charges: { retrieve: mocks.retrieveCharge }, disputes: { retrieve: mocks.retrieveDispute },\n",
        "after": "  charges: { retrieve: mocks.retrieveCharge }, disputes: { retrieve: mocks.retrieveDispute }, checkout: { sessions: { retrieve: mocks.retrieveCheckout } },\n"
      },
      {
        "start": 33,
        "end": 40,
        "before": "",
        "after": "import { course360LaunchCorrectiveRegressionDb } from \"./course360LaunchCorrectiveRegressionDb\";\nimport { configureCourse360PaymentLedger, claimCourse360PaymentSchoolOwner, reserveCourse360PaymentCheckout } from \"./lib/course360PaymentLedger\";\nimport { deliverCourse360LaunchOnboardingSession } from \"./lib/course360LaunchOnboarding\";\nimport { course360PaymentOwnerClaims, course360PaymentCheckouts } from \"./lib/course360PaymentTables\";\nlet syntheticLedger: ReturnType<typeof course360LaunchCorrectiveRegressionDb>;\nlet eventNumber = 0;\nconst currentCheckouts = new Map<string, any>();\n"
      },
      {
        "start": 46,
        "end": 47,
        "before": "  return { id: \"sub_school\", customer: \"cus_school\", status: \"active\", cancel_at_period_end: false,\n",
        "after": "  return { id: \"sub_school\", customer: \"cus_school\", livemode: false, status: \"active\", cancel_at_period_end: false,\n"
      },
      {
        "start": 51,
        "end": 52,
        "before": "  return { id: \"evt_course360_fixture\", type, created: nowSeconds, livemode: false, data: { object }, ...extra };\n",
        "after": "  return { id: `evt_course360_fixture_${++eventNumber}`, type, created: nowSeconds, livemode: false, data: { object }, ...extra };\n"
      },
      {
        "start": 54,
        "end": 56,
        "before": "",
        "after": "  const envelope = payload as any;\n  if (envelope.type?.startsWith(\"checkout.session.\") && envelope.data?.object?.id) currentCheckouts.set(envelope.data.object.id, structuredClone(envelope.data.object));\n"
      },
      {
        "start": 66,
        "end": 73,
        "before": "  return { updates, select: vi.fn(() => { const chain: any = { from: () => chain, where: () => chain, limit: async () => [{ stripeSubscriptionId: \"sub_school\", orgId: 7 }] }; return chain; }),\n    update: vi.fn(table => ({ set: (values: unknown) => ({ where: async () => { updates.push({ table, values }); } }) })) };\n",
        "after": "  syntheticLedger.seed(orgSubscriptions, [{ id: 1, stripeSubscriptionId: \"sub_school\", orgId: 7, plan: \"pro\", status: \"active\" }]);\n  const update = syntheticLedger.update;\n  return { ...syntheticLedger, updates, update: vi.fn(table => ({ set: (values: any) => ({ where: async (condition: any) => {\n    if (table === orgSubscriptions) await mocks.upsert(7, values);\n    else if (table === lmsEnrollments) updates.push({ table, values });\n    return update(table).set(values).where(condition);\n  } }) })) };\n"
      },
      {
        "start": 77,
        "end": 85,
        "before": "",
        "after": "  syntheticLedger = course360LaunchCorrectiveRegressionDb();\n  syntheticLedger.seed(organizations, [{ id: 7, slug: \"synthetic-school\", isActive: true }]);\n  syntheticLedger.seed(orgMembers, [{ id: 1, orgId: 7, userId: 101, role: \"org_admin\" }]);\n  syntheticLedger.seed(users, [{ id: 101, email: \"buyer@example.test\", role: \"user\" }]);\n  currentCheckouts.clear(); eventNumber = 0;\n  configureCourse360PaymentLedger({ getDb: async () => syntheticLedger, accountId: \"acct_correctiveSynthetic\", livemode: false });\n  configureCourse360AppSubscriptionProjector(async () => { throw new Error(\"Synthetic durable ledger projector unavailable; retry required\"); });\n  mocks.retrieveCheckout.mockImplementation(async (id: string) => { const session = currentCheckouts.get(id); if (!session) throw new Error(\"Unknown synthetic Checkout identity\"); return structuredClone(session); });\n"
      },
      {
        "start": 99,
        "end": 103,
        "before": "  mocks.getDb.mockResolvedValue(schoolDb());\n",
        "after": "  const school = schoolDb();\n  const update = school.update;\n  syntheticLedger.update = update;\n  mocks.getDb.mockResolvedValue(school);\n"
      },
      {
        "start": 141,
        "end": 142,
        "before": "",
        "after": "    configureCourse360PaymentLedger({ getDb: async () => syntheticLedger, accountId: \"acct_correctiveSynthetic\", livemode: true });\n"
      },
      {
        "start": 188,
        "end": 190,
        "before": "    const db = schoolDb(); mocks.getDb.mockResolvedValue(db);\n",
        "after": "    const db = schoolDb(); syntheticLedger.update = db.update; mocks.getDb.mockResolvedValue(db);\n    syntheticLedger.seed(lmsEnrollments, [{ id: 1, orgId: 7, courseId: 31, userId: 101, stripeSubscriptionId: \"sub_school\", status: \"active\" }]);\n"
      },
      {
        "start": 284,
        "end": 291,
        "before": "    const db: any = { select: () => { const chain: any = { from: () => chain, where: () => chain, limit: async () => [{ id: 7 }] }; return chain; },\n      insert: () => ({ values: (values: any) => { persisted = values; return { onDuplicateKeyUpdate: async (options: any) => { duplicate = options.set; } }; } }) };\n    mocks.getDb.mockResolvedValue(db);\n",
        "after": "    syntheticLedger.rows(organizations)[0].stripeConnectAccountId = \"acct_school\";\n    const insert = syntheticLedger.insert;\n    syntheticLedger.insert = (table: any) => ({ values: (values: any) => {\n      if (table !== teachificPayCharges) return insert(table).values(values);\n      persisted = values;\n      return { onDuplicateKeyUpdate: async (options: any) => { duplicate = options.set; return insert(table).values(values).onDuplicateKeyUpdate(options); } };\n    } });\n"
      },
      {
        "start": 302,
        "end": 303,
        "before": "",
        "after": "    configureCourse360PaymentLedger({ getDb: async () => null, accountId: \"acct_correctiveSynthetic\", livemode: false });\n"
      },
      {
        "start": 308,
        "end": 317,
        "before": "    const granted = new Set<number>(); let marked = false; let failSecond = true;\n    const writes: string[] = [];\n    function sqlParameters(value: any): unknown[] {\n      if (!value || typeof value !== \"object\") return [];\n      if (\"value\" in value) return [value.value];\n      return (value.queryChunks ?? []).flatMap(sqlParameters);\n    }\n    const db: any = { select: () => {\n      let table: unknown; let selectedProduct: number | undefined;\n      const rows = () => table === digitalBundles || table === digitalProducts ? [{ id: 31 }]\n        : table === digitalBundlePurchases ? (marked ? [{ id: 1 }] : [])\n        : table === digitalBundleItems ? [{ productId: 51 }, { productId: 52 }]\n        : table === digitalPurchases ? (selectedProduct && granted.has(selectedProduct) ? [{ id: selectedProduct }] : []) : [];\n      const chain: any = { from(next: unknown) { table = next; return chain; }, where(condition: unknown) { selectedProduct = sqlParameters(condition).find(value => value === 51 || value === 52) as number | undefined; return chain; }, limit: async () => rows(), then(resolve: any, reject: any) { return Promise.resolve(rows()).then(resolve, reject); } };\n      return chain;\n    }, insert: (table: unknown) => ({ values: async (values: any) => {\n",
        "after": "    // A previously committed child grant must survive a later bundle delivery failure.\n    const granted = new Set<number>([51]); let marked = false; let failSecond = true;\n    const writes: string[] = [\"child:51\"];\n    syntheticLedger.seed(digitalPurchases, [{ id: 1, userId: 101, productId: 51, stripeCheckoutSessionId: \"cs_previous_committed\" }]);\n    syntheticLedger.seed(digitalBundles, [{ id: 31, orgId: 7, title: \"Synthetic bundle\" }]);\n    syntheticLedger.seed(digitalProducts, [{ id: 51, orgId: 7 }, { id: 52, orgId: 7 }]);\n    syntheticLedger.seed(digitalBundleItems, [{ id: 1, bundleId: 31, productId: 51 }, { id: 2, bundleId: 31, productId: 52 }]);\n    const insert = syntheticLedger.insert;\n    syntheticLedger.insert = (table: any) => ({ values: (values: any) => {\n"
      },
      {
        "start": 322,
        "end": 326,
        "before": "      return [{ insertId: 1 }];\n    } }), update: () => ({ set: () => ({ where: () => Promise.resolve() }) }) };\n    mocks.getDb.mockResolvedValue(db);\n",
        "after": "      return insert(table).values(values);\n    } });\n    // The first grant was already committed before this delivery. The second transient\n    // write rolls back; retry resumes only the missing child and then its marker.\n"
      },
      {
        "start": 337,
        "end": 361,
        "before": "    const existingUser = { id: 101, role: \"user\", name: \"Existing\", email: \"buyer@example.test\" };\n    let orgInserted = false;\n    const db: any = { transaction: async (work: any) => work(db),\n      select: () => { let table: unknown; const chain: any = { from(next: unknown) { table = next; return chain; }, where() { return chain; }, limit: async () => table === users ? [existingUser] : table === organizations && orgInserted ? [{ id: 7, slug: \"existing-school\" }] : [] }; return chain; },\n      insert: (table: unknown) => ({ values: (values: any) => { inserts.push({ table, values }); if (table === organizations) orgInserted = true; const promise: any = Promise.resolve([{ insertId: 1 }]); promise.onDuplicateKeyUpdate = () => Promise.resolve(); return promise; } }),\n      update: (table: unknown) => ({ set: (values: any) => ({ where: async () => { updates.push({ table, values }); } }) }),\n    };\n    mocks.getDb.mockResolvedValue(db);\n    mocks.retrieveSubscription.mockResolvedValue(subscription({ status: \"trialing\", metadata: {}, trial_end: nowSeconds + 1000 }));\n    await fulfillPlatformTrialSignup({ id: \"cs_existing\", mode: \"subscription\", customer: \"cus_school\", subscription: \"sub_school\", customer_details: { email: \"buyer@example.test\" }, metadata: { type: \"platform_trial_signup\", plan: \"pro\" } } as any);\n",
        "after": "    const existingUser = { id: 101, role: \"user\", name: \"Existing\", email: \"buyer@example.test\", emailVerified: true, passwordHash: \"synthetic-existing-password\" };\n    syntheticLedger.seed(users, [existingUser]);\n    syntheticLedger.seed(organizations, [{ id: 6, slug: \"existing-school\", isActive: true }]);\n    syntheticLedger.seed(orgMembers, [{ id: 1, orgId: 6, userId: 101, role: \"member\" }]);\n    syntheticLedger.seed(userActiveOrg, [{ userId: 101, orgId: 6 }]);\n    const insert = syntheticLedger.insert, update = syntheticLedger.update;\n    syntheticLedger.insert = (table: any) => ({ values: (values: any) => { inserts.push({ table, values }); return insert(table).values(values); } });\n    syntheticLedger.update = (table: any) => ({ set: (values: any) => ({ where: async (condition: any) => { updates.push({ table, values }); return update(table).set(values).where(condition); } }) });\n    const metadata = { type: \"platform_trial_signup\", plan: \"pro\", interval: \"monthly\", signup_email: \"buyer@example.test\" };\n    const record = await reserveCourse360PaymentCheckout({ orgId: null, userId: null, product: \"signup\", selection: \"pro\", interval: \"monthly\", email: \"buyer@example.test\", trialEligible: true, params: { mode: \"subscription\", metadata, subscription_data: { metadata }, line_items: [{ price: \"price_school\", quantity: 1 }] } });\n    const bound = { ...metadata, payment_reservation_id: record.id };\n    const sub = subscription({ status: \"trialing\", metadata: bound, trial_end: nowSeconds + 1000, items: { data: [{ id: \"si_school\", price: { id: \"price_school\" }, quantity: 1, current_period_end: nowSeconds + 3600 }] } });\n    mocks.retrieveSubscription.mockResolvedValue(sub);\n    mocks.sendEmail.mockImplementation(async () => { if (!syntheticLedger.rows(course360PaymentCheckouts).every((row: any) => row.state === \"completed\")) throw new Error(\"Delivery before commit\"); return true; });\n    await fulfillPlatformTrialSignup({ id: \"cs_existing\", livemode: false, status: \"complete\", mode: \"subscription\", customer: \"cus_school\", subscription: \"sub_school\", customer_details: { email: \"buyer@example.test\" }, metadata: bound } as any);\n    const claim = syntheticLedger.rows(course360PaymentOwnerClaims)[0];\n    expect(claim).toMatchObject({ userId: 101, state: \"pending\" });\n    expect(syntheticLedger.rows(orgMembers).some((row: any) => row.orgId === claim.orgId && row.userId === 101)).toBe(false);\n    // Original successful school binding occurs only after explicit authenticated mailbox-proof consent.\n    await claimCourse360PaymentSchoolOwner({ claimId: claim.id, authenticatedUserId: 101 });\n    await deliverCourse360LaunchOnboardingSession(\"cs_existing\");\n    // Baseline expected the new synthetic school id 7; here it is explicitly reserved\n    // with old active school 6, preserving the same exact-school/global-role semantics.\n\n"
      }
    ]
  },
  {
    "path": "server/courseVisibilityEntitlement.test.ts",
    "baselineSha256": "03f6235b93caba7332253bb26c27e5c1aa57420c57b8ec2eccf5b52a1f428a55",
    "approvedSha256": "e87836f68dfbf25b499462d86d52fb6ddcd25d084698d17a6ad6c502c2c8388f",
    "edits": [
      {
        "start": 24,
        "end": 25,
        "before": "    expect(courseBuilder).toContain(\"canUseHiddenPrivateCourseVisibility(subscription?.plan, subscription?.status)\");\n",
        "after": "    expect(courseBuilder).toContain(\"canUseHiddenPrivateCourseVisibility(subscription?.plan, subscription?.status, subscription ?? null)\");\n"
      },
      {
        "start": 27,
        "end": 28,
        "before": "    expect(legacyLms).toContain(\"canUseHiddenPrivateCourseVisibility(subscription?.plan, subscription?.status)\");\n",
        "after": "    expect(legacyLms).toContain(\"canUseHiddenPrivateCourseVisibility(subscription?.plan, subscription?.status, subscription ?? null)\");\n"
      }
    ]
  },
  {
    "path": "server/customAuthRouter.ts",
    "baselineSha256": "0e5f21bc71da70a619c7ded051782115a942d1171d47eb1c4349e307398ef1f3",
    "approvedSha256": "bc01265c175924a612421ff6faa63a8625874c6c8f1e755a3d8909bb48b02a15",
    "edits": [
      {
        "start": 11,
        "end": 13,
        "before": "import { users, orgMembers, organizations, magicLinkTokens } from \"../drizzle/schema\";\nimport { eq, and, lt } from \"drizzle-orm\";\n",
        "after": "import { users, orgMembers, organizations } from \"../drizzle/schema\";\nimport { eq } from \"drizzle-orm\";\n"
      },
      {
        "start": 16,
        "end": 18,
        "before": "import { signSessionToken } from \"./_core/context\";\n",
        "after": "import { completeCourse360MailboxProof, consumeCourse360AuthToken, createCourse360Session, createCourse360SessionInTransaction, course360CredentialTag, Course360InvalidAuthToken, isCourse360MailboxPending, issueCourse360AuthToken, issueCourse360AuthTokenInTransaction, lockCourse360AuthUser, markCourse360MailboxPending, revokeCourse360UserSessions, revokeCourse360UserSessionsInTransaction, type Course360AuthDb } from \"./lib/course360LaunchAuth\";\nimport { enforceCourse360AuthLimit, observeCourse360AuthDelivery, recordCourse360AuthEvent } from \"./lib/course360LaunchAuthSecurity\";\n"
      },
      {
        "start": 19,
        "end": 20,
        "before": "import { getSessionCookieOptions } from \"./_core/cookies\";\n",
        "after": "import { clearCourse360SessionCookies, getSessionCookieOptions } from \"./_core/cookies\";\n"
      },
      {
        "start": 33,
        "end": 33,
        "before": "}\n\nfunction generateToken(bytes = 32): string {\n  return crypto.randomBytes(bytes).toString(\"hex\");\n",
        "after": ""
      },
      {
        "start": 85,
        "end": 93,
        "before": "",
        "after": "}\n\n/** Rotate the presented browser session while retaining required cookie variants. */\nasync function installCourse360Session(ctx: { req: Parameters<typeof getSessionCookieOptions>[0]; res: import(\"express\").Response }, token: string): Promise<void> {\n  await clearCourse360SessionCookies(ctx.req, ctx.res);\n  const existing = ctx.res.getHeader?.(\"Set-Cookie\");\n  const clears = Array.isArray(existing) ? existing.map(String) : typeof existing === \"string\" ? [existing] : [];\n  ctx.res.setHeader(\"Set-Cookie\", [...clears, ...serializeAuthSessionCookies(token, ctx.req)]);\n"
      },
      {
        "start": 171,
        "end": 172,
        "before": "",
        "after": "      await enforceCourse360AuthLimit(ctx.req, \"register\", input.email);\n"
      },
      {
        "start": 197,
        "end": 199,
        "before": "        throw new TRPCError({ code: \"CONFLICT\", message: \"An account with this email already exists.\" });\n",
        "after": "        return { success: true, autoSignedIn: false, orgSlug: publicOrgScope.slug, user: null,\n          message: \"If this address can be registered, your account is ready. Otherwise, sign in or use password recovery.\" };\n"
      },
      {
        "start": 202,
        "end": 202,
        "before": "      const verificationToken = generateToken();\n      const verificationExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);\n",
        "after": ""
      },
      {
        "start": 204,
        "end": 208,
        "before": "      await db.insert(users).values({\n",
        "after": "      let verificationToken = \"\";\n      await db.transaction(async transaction => {\n      const tx = transaction as Course360AuthDb;\n      await tx.insert(users).values({\n"
      },
      {
        "start": 214,
        "end": 216,
        "before": "        // Mark as verified immediately so the user can sign in right away.\n        // The verification email is still sent for security, but it is not required to use the app.\n        emailVerified: true,\n        emailVerificationToken: verificationToken,\n        emailVerificationExpiry: verificationExpiry,\n",
        "after": "        // Preserve provisional learner access, never equate it with mailbox proof.\n        emailVerified: false,\n"
      },
      {
        "start": 217,
        "end": 222,
        "before": "",
        "after": "      });\n      const [identity] = await tx.select().from(users).where(eq(users.openId, openId)).limit(1);\n      if (!identity) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n      await markCourse360MailboxPending(tx, identity.id);\n      verificationToken = await issueCourse360AuthTokenInTransaction(tx, { userId: identity.id, purpose: \"verify_email\" });\n"
      },
      {
        "start": 237,
        "end": 238,
        "before": "        sendEmail({\n",
        "after": "        await observeCourse360AuthDelivery(ctx.req, \"verification_delivery\", newUser.id, () => sendEmail({\n"
      },
      {
        "start": 241,
        "end": 242,
        "before": "        }).catch(() => {});\n",
        "after": "        }));\n"
      },
      {
        "start": 244,
        "end": 247,
        "before": "        const sessionToken = signSessionToken({ userId: newUser.id, ts: Date.now() });\n        ctx.res.setHeader(\"Set-Cookie\", serializeAuthSessionCookies(sessionToken, ctx.req));\n",
        "after": "        const sessionToken = await createCourse360Session(newUser.id);\n        await installCourse360Session(ctx, sessionToken);\n        await recordCourse360AuthEvent(ctx.req, { method: \"register\", outcome: \"success\", reason: \"provisional_learner\", userId: newUser.id });\n"
      },
      {
        "start": 254,
        "end": 255,
        "before": "        message: \"Account created! Welcome to Course360\u2122.\",\n",
        "after": "        message: \"If this address can be registered, your account is ready. Otherwise, sign in or use password recovery.\",\n"
      },
      {
        "start": 267,
        "end": 268,
        "before": "",
        "after": "      await enforceCourse360AuthLimit(ctx.req, \"login\", input.email);\n"
      },
      {
        "start": 274,
        "end": 275,
        "before": "",
        "after": "        await recordCourse360AuthEvent(ctx.req, { method: \"password\", outcome: \"failure\", reason: \"invalid_credentials\", email: input.email });\n"
      },
      {
        "start": 280,
        "end": 281,
        "before": "",
        "after": "        await recordCourse360AuthEvent(ctx.req, { method: \"password\", outcome: \"failure\", reason: \"invalid_credentials\", email: input.email, userId: user.id });\n"
      },
      {
        "start": 285,
        "end": 290,
        "before": "        // Only block login if this is a self-registered account with a pending verification token.\n        // Admin-created accounts (no emailVerificationToken) are auto-verified on first login.\n        if (user.emailVerificationToken) {\n          throw new TRPCError({ code: \"FORBIDDEN\", message: \"Please verify your email address before logging in. Check your inbox for the verification link.\" });\n",
        "after": "        // Retain admin-created/legacy exemption. Self-learners keep provisional\n        // access but cannot become verified through password possession alone.\n        if (!user.emailVerificationToken && !await isCourse360MailboxPending(user.id)) {\n          await db.update(users).set({ emailVerified: true }).where(eq(users.id, user.id));\n          user.emailVerified = true;\n"
      },
      {
        "start": 291,
        "end": 291,
        "before": "        // Auto-verify admin-created or legacy accounts\n        await db.update(users).set({ emailVerified: true, lastSignedIn: new Date() }).where(eq(users.id, user.id));\n      } else {\n        await db.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, user.id));\n",
        "after": ""
      },
      {
        "start": 292,
        "end": 293,
        "before": "",
        "after": "      await db.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, user.id));\n"
      },
      {
        "start": 294,
        "end": 297,
        "before": "      const sessionToken = signSessionToken({ userId: user.id, ts: Date.now() });\n      ctx.res.setHeader(\"Set-Cookie\", serializeAuthSessionCookies(sessionToken, ctx.req));\n",
        "after": "      const sessionToken = await createCourse360Session(user.id, course360CredentialTag(user));\n      await installCourse360Session(ctx, sessionToken);\n      await recordCourse360AuthEvent(ctx.req, { method: \"password\", outcome: \"success\", reason: \"authenticated\", userId: user.id });\n"
      },
      {
        "start": 322,
        "end": 331,
        "before": "    ctx.res.setHeader(\"Set-Cookie\", serializeAuthSessionCookieClears(ctx.req));\n",
        "after": "    await clearCourse360SessionCookies(ctx.req, ctx.res);\n    return { success: true };\n  }),\n\n  /** Explicit, authenticated all-device logout; never revoke other identities. */\n  logoutAll: protectedProcedure.mutation(async ({ ctx }) => {\n    await revokeCourse360UserSessions(ctx.user.id);\n    await clearCourse360SessionCookies(ctx.req, ctx.res);\n    await recordCourse360AuthEvent(ctx.req, { method: \"logout_all\", outcome: \"success\", reason: \"user_requested\", userId: ctx.user.id });\n"
      },
      {
        "start": 352,
        "end": 362,
        "before": "    .mutation(async ({ input }) => {\n      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n\n      const [user] = await db.select().from(users)\n        .where(eq(users.emailVerificationToken, input.token))\n        .limit(1);\n\n      if (!user) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Invalid or expired verification link.\" });\n      if (user.emailVerificationExpiry && user.emailVerificationExpiry < new Date()) {\n        throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Verification link has expired. Please request a new one.\" });\n",
        "after": "    .mutation(async ({ input, ctx }) => {\n      await enforceCourse360AuthLimit(ctx.req, \"verify_email\");\n      try {\n        await consumeCourse360AuthToken(input.token, \"verify_email\", async (tx, user) => {\n          await completeCourse360MailboxProof(tx, user.id);\n        });\n      } catch (error) {\n        if (!(error instanceof Course360InvalidAuthToken)) throw error;\n        await recordCourse360AuthEvent(ctx.req, { method: \"verify_email\", outcome: \"failure\", reason: \"invalid_link\" });\n        throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Invalid or expired verification link. Please request a new one.\" });\n"
      },
      {
        "start": 363,
        "end": 364,
        "before": "\n      await db.update(users).set({ emailVerified: true, emailVerificationToken: null, emailVerificationExpiry: null }).where(eq(users.id, user.id));\n",
        "after": "      await recordCourse360AuthEvent(ctx.req, { method: \"verify_email\", outcome: \"success\", reason: \"mailbox_proved\" });\n"
      },
      {
        "start": 373,
        "end": 374,
        "before": "",
        "after": "      await enforceCourse360AuthLimit(ctx.req, \"resend_verification\", input.email);\n"
      },
      {
        "start": 378,
        "end": 379,
        "before": "      const verificationToken = generateToken();\n      const verificationExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000);\n\n      await db.update(users).set({ emailVerificationToken: verificationToken, emailVerificationExpiry: verificationExpiry }).where(eq(users.id, user.id));\n",
        "after": "      const verificationToken = await issueCourse360AuthToken({ userId: user.id, purpose: \"verify_email\" });\n"
      },
      {
        "start": 386,
        "end": 387,
        "before": "      await sendEmail({ to: input.email, subject: \"Verify your Course360\u2122 email address\", html: verifyEmailHtml(user.name || \"\", verifyUrl) });\n",
        "after": "      await observeCourse360AuthDelivery(ctx.req, \"verification_delivery\", user.id, () => sendEmail({ to: input.email, subject: \"Verify your Course360\u2122 email address\", html: verifyEmailHtml(user.name || \"\", verifyUrl) }));\n"
      },
      {
        "start": 396,
        "end": 397,
        "before": "",
        "after": "      await enforceCourse360AuthLimit(ctx.req, \"forgot_password\", input.email);\n"
      },
      {
        "start": 403,
        "end": 404,
        "before": "      const resetToken = generateToken();\n      const resetExpiry = new Date(Date.now() + 60 * 60 * 1000);\n\n      await db.update(users).set({ resetToken, resetTokenExpiry: resetExpiry }).where(eq(users.id, user.id));\n",
        "after": "      const resetToken = await issueCourse360AuthToken({ userId: user.id, purpose: \"reset_password\" });\n"
      },
      {
        "start": 411,
        "end": 412,
        "before": "      await sendEmail({ to: input.email, subject: \"Reset your Course360\u2122 password\", html: resetPasswordHtml(user.name || \"\", resetUrl) });\n",
        "after": "      await observeCourse360AuthDelivery(ctx.req, \"reset_delivery\", user.id, () => sendEmail({ to: input.email, subject: \"Reset your Course360\u2122 password\", html: resetPasswordHtml(user.name || \"\", resetUrl) }));\n"
      },
      {
        "start": 418,
        "end": 431,
        "before": "    .mutation(async ({ input }) => {\n      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n\n      const [user] = await db.select().from(users).where(eq(users.resetToken, input.token)).limit(1);\n      if (!user) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Invalid or expired reset link.\" });\n      if (user.resetTokenExpiry && user.resetTokenExpiry < new Date()) {\n        throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Reset link has expired. Please request a new one.\" });\n",
        "after": "    .mutation(async ({ input, ctx }) => {\n      await enforceCourse360AuthLimit(ctx.req, \"reset_password\");\n      const passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);\n      try {\n        await consumeCourse360AuthToken(input.token, \"password\", async (tx, user) => {\n          await tx.update(users).set({ passwordHash }).where(eq(users.id, user.id));\n          await revokeCourse360UserSessionsInTransaction(tx, user.id);\n          await completeCourse360MailboxProof(tx, user.id);\n        });\n      } catch (error) {\n        if (!(error instanceof Course360InvalidAuthToken)) throw error;\n        await recordCourse360AuthEvent(ctx.req, { method: \"reset_password\", outcome: \"failure\", reason: \"invalid_link\" });\n        throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Invalid or expired reset link. Please request a new one.\" });\n"
      },
      {
        "start": 432,
        "end": 434,
        "before": "\n      const passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_ROUNDS);\n      await db.update(users).set({ passwordHash, resetToken: null, resetTokenExpiry: null, emailVerified: true }).where(eq(users.id, user.id));\n",
        "after": "      await clearCourse360SessionCookies(ctx.req, ctx.res);\n      await recordCourse360AuthEvent(ctx.req, { method: \"reset_password\", outcome: \"success\", reason: \"credentials_changed\" });\n"
      },
      {
        "start": 443,
        "end": 444,
        "before": "      // Clean up expired tokens for this email\n      await db.delete(magicLinkTokens)\n        .where(and(eq(magicLinkTokens.email, input.email.toLowerCase()), lt(magicLinkTokens.expiresAt, new Date())));\n",
        "after": "      await enforceCourse360AuthLimit(ctx.req, \"request_magic\", input.email);\n"
      },
      {
        "start": 451,
        "end": 452,
        "before": "      const token = generateToken(48);\n      const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes\n      await db.insert(magicLinkTokens).values({\n        token,\n        email: input.email.toLowerCase(),\n        userId: user.id,\n        redirectTo: input.redirectTo ?? null,\n        expiresAt,\n      });\n",
        "after": "      const token = await issueCourse360AuthToken({ userId: user.id, purpose: \"magic_login\", redirectTo: input.redirectTo });\n"
      },
      {
        "start": 456,
        "end": 457,
        "before": "      await sendEmail({\n",
        "after": "      await observeCourse360AuthDelivery(ctx.req, \"magic_delivery\", user.id, () => sendEmail({\n"
      },
      {
        "start": 460,
        "end": 462,
        "before": "      });\n      return { success: true, message: \"Check your email for a sign-in link.\" };\n",
        "after": "      }));\n      return { success: true, message: \"If an account exists for this address, a sign-in link has been sent.\" };\n"
      },
      {
        "start": 470,
        "end": 483,
        "before": "      const [record] = await db.select().from(magicLinkTokens)\n        .where(eq(magicLinkTokens.token, input.token)).limit(1);\n      if (!record) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Invalid or expired sign-in link.\" });\n      if (record.usedAt) throw new TRPCError({ code: \"BAD_REQUEST\", message: \"This sign-in link has already been used.\" });\n      if (record.expiresAt < new Date()) throw new TRPCError({ code: \"BAD_REQUEST\", message: \"This sign-in link has expired. Please request a new one.\" });\n      // Mark token as used immediately (prevent replay)\n      await db.update(magicLinkTokens).set({ usedAt: new Date() }).where(eq(magicLinkTokens.id, record.id));\n      let user: typeof users.$inferSelect | undefined;\n      if (record.userId) {\n        const [u] = await db.select().from(users).where(eq(users.id, record.userId)).limit(1);\n        user = u;\n",
        "after": "      await enforceCourse360AuthLimit(ctx.req, \"verify_magic\");\n      let result: { user: typeof users.$inferSelect; record: { redirectTo: string | null }; sessionToken: string };\n      try {\n        result = await consumeCourse360AuthToken(input.token, \"magic_login\", async (tx, user, record) => {\n          await completeCourse360MailboxProof(tx, user.id);\n          await tx.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, user.id));\n          const sessionToken = await createCourse360SessionInTransaction(tx, user.id);\n          return { user, record, sessionToken };\n        });\n      } catch (error) {\n        if (!(error instanceof Course360InvalidAuthToken)) throw error;\n        await recordCourse360AuthEvent(ctx.req, { method: \"magic_link\", outcome: \"failure\", reason: \"invalid_link\" });\n        throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Invalid or expired sign-in link. Please request a new one.\" });\n"
      },
      {
        "start": 484,
        "end": 487,
        "before": "      if (!user) {\n        // Find by email only for legacy tokens that predate the sign-in-only\n        // contract. New magic-link requests always carry a userId.\n        const [u] = await db.select().from(users).where(eq(users.email, record.email)).limit(1);\n        if (u) {\n          user = u;\n        } else {\n          throw new TRPCError({ code: \"NOT_FOUND\", message: \"This sign-in link is no longer valid. Please create an account or request a new link.\" });\n        }\n      }\n      if (!user) throw new TRPCError({ code: \"NOT_FOUND\", message: \"User account not found.\" });\n      if (!user.emailVerified) {\n        await db.update(users).set({ emailVerified: true, lastSignedIn: new Date() }).where(eq(users.id, user.id));\n      } else {\n        await db.update(users).set({ lastSignedIn: new Date() }).where(eq(users.id, user.id));\n      }\n      const sessionToken = signSessionToken({ userId: user.id, ts: Date.now() });\n      ctx.res.setHeader(\"Set-Cookie\", serializeAuthSessionCookies(sessionToken, ctx.req));\n",
        "after": "      const { user, record, sessionToken } = result;\n      await installCourse360Session(ctx, sessionToken);\n      await recordCourse360AuthEvent(ctx.req, { method: \"magic_link\", outcome: \"success\", reason: \"authenticated\", userId: user.id });\n"
      },
      {
        "start": 514,
        "end": 515,
        "before": "",
        "after": "      await enforceCourse360AuthLimit(ctx.req, \"change_password\", String(ctx.user.id));\n"
      },
      {
        "start": 520,
        "end": 524,
        "before": "      if (!valid) throw new TRPCError({ code: \"UNAUTHORIZED\", message: \"Current password is incorrect.\" });\n",
        "after": "      if (!valid) {\n        await recordCourse360AuthEvent(ctx.req, { method: \"change_password\", outcome: \"failure\", reason: \"invalid_credentials\", userId: user.id });\n        throw new TRPCError({ code: \"UNAUTHORIZED\", message: \"Current password is incorrect.\" });\n      }\n"
      },
      {
        "start": 526,
        "end": 535,
        "before": "      await db.update(users).set({ passwordHash }).where(eq(users.id, user.id));\n",
        "after": "      await db.transaction(async transaction => {\n        const tx = transaction as Course360AuthDb;\n        const current = await lockCourse360AuthUser(tx, user.id);\n        if (current.passwordHash !== user.passwordHash) throw new TRPCError({ code: \"UNAUTHORIZED\", message: \"Credentials changed. Please sign in again.\" });\n        await tx.update(users).set({ passwordHash }).where(eq(users.id, user.id));\n        await revokeCourse360UserSessionsInTransaction(tx, user.id);\n      });\n      await clearCourse360SessionCookies(ctx.req, ctx.res);\n      await recordCourse360AuthEvent(ctx.req, { method: \"change_password\", outcome: \"success\", reason: \"credentials_changed\", userId: user.id });\n"
      }
    ]
  },
  {
    "path": "server/db.ts",
    "baselineSha256": "65b9837171bbbe7dfd4d95d876faf3fb272f5fcb110e4a44c075863d43177d5a",
    "approvedSha256": "7f659d460a5c3de3312c074eefb78ab394f1b3377e40e73eec6bba6c4397deed",
    "edits": [
      {
        "start": 38,
        "end": 39,
        "before": "",
        "after": "import { revokeCourse360UserSessionsInTransaction, lockCourse360AuthUser } from \"./lib/course360LaunchAuth\";\n"
      },
      {
        "start": 89,
        "end": 100,
        "before": "  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });\n",
        "after": "  await db.transaction(async tx => {\n    const [current] = await tx.select().from(users).where(eq(users.openId, user.openId)).limit(1).for(\"update\");\n    if (current && ((updateSet.role !== undefined && updateSet.role !== current.role) || (updateSet.email !== undefined && String(updateSet.email ?? \"\").trim().toLowerCase() !== (current.email ?? \"\").trim().toLowerCase()))) {\n      await revokeCourse360UserSessionsInTransaction(tx, current.id);\n    }\n    if (current) await tx.update(users).set(updateSet).where(eq(users.id, current.id));\n    // A concurrent first insert must not turn into an unlocked credential\n    // overwrite under READ COMMITTED. Its duplicate-key error is retryable;\n    // retrying performs the current locked read above.\n    else await tx.insert(users).values(values);\n  });\n"
      },
      {
        "start": 156,
        "end": 157,
        "before": "export async function updateUserRole(userId: number, role: \"site_owner\" | \"site_admin\" | \"org_super_admin\" | \"org_admin\" | \"member\" | \"user\") {\n",
        "after": "export async function updateUserRole(userId: number, role: \"site_owner\" | \"site_admin\" | \"org_super_admin\" | \"org_admin\" | \"member\" | \"user\", authorize?: (tx: Parameters<typeof lockCourse360AuthUser>[0]) => Promise<void>) {\n"
      },
      {
        "start": 159,
        "end": 165,
        "before": "  await db.update(users).set({ role }).where(eq(users.id, userId));\n",
        "after": "  await db.transaction(async tx => {\n    if (authorize) await authorize(tx);\n    const current = await lockCourse360AuthUser(tx, userId);\n    if (current.role !== role) await revokeCourse360UserSessionsInTransaction(tx, userId);\n    await tx.update(users).set({ role }).where(eq(users.id, userId));\n  });\n"
      },
      {
        "start": 166,
        "end": 167,
        "before": "export async function updateUser(userId: number, data: { name?: string; email?: string; role?: \"site_owner\" | \"site_admin\" | \"org_super_admin\" | \"org_admin\" | \"member\" | \"user\"; quizCreatorAccess?: \"none\" | \"web\" | \"desktop\" | \"bundle\" }) {\n",
        "after": "export async function updateUser(userId: number, data: { name?: string; email?: string; role?: \"site_owner\" | \"site_admin\" | \"org_super_admin\" | \"org_admin\" | \"member\" | \"user\"; quizCreatorAccess?: \"none\" | \"web\" | \"desktop\" | \"bundle\" }, authorize?: (tx: Parameters<typeof lockCourse360AuthUser>[0]) => Promise<void>) {\n"
      },
      {
        "start": 169,
        "end": 177,
        "before": "  await db.update(users).set(data).where(eq(users.id, userId));\n",
        "after": "  await db.transaction(async tx => {\n    if (authorize) await authorize(tx);\n    const current = await lockCourse360AuthUser(tx, userId);\n    const emailChanged = data.email !== undefined && data.email.trim().toLowerCase() !== current.email?.trim().toLowerCase();\n    const roleChanged = data.role !== undefined && data.role !== current.role;\n    if (emailChanged || roleChanged) await revokeCourse360UserSessionsInTransaction(tx, userId);\n    await tx.update(users).set({ ...data, ...(emailChanged ? { email: data.email!.trim().toLowerCase(), emailVerified: false, emailVerificationToken: null, emailVerificationExpiry: null } : {}) }).where(eq(users.id, userId));\n  });\n"
      },
      {
        "start": 205,
        "end": 210,
        "before": "  const result = await db.insert(organizations).values(data);\n  return result[0];\n",
        "after": "  return db.transaction(async tx => {\n    await tx.select({ id: users.id }).from(users).where(eq(users.id, data.ownerId)).limit(1).for(\"update\");\n    const result = await tx.insert(organizations).values(data);\n    return result[0];\n  });\n"
      },
      {
        "start": 259,
        "end": 264,
        "before": "  await db.update(organizations).set(data).where(eq(organizations.id, id));\n",
        "after": "  await db.transaction(async tx => {\n    // Ownership acquisition participates in the same identity boundary as reset.\n    if (data.ownerId !== undefined) await tx.select({ id: users.id }).from(users).where(eq(users.id, data.ownerId)).limit(1).for(\"update\");\n    await tx.update(organizations).set(data).where(eq(organizations.id, id));\n  });\n"
      },
      {
        "start": 432,
        "end": 434,
        "before": "      .where(and(eq(orgMembers.userId, userId), eq(orgMembers.orgId, orgIdHint)))\n",
        "after": "      .innerJoin(organizations, eq(orgMembers.orgId, organizations.id))\n      .where(and(eq(orgMembers.userId, userId), eq(orgMembers.orgId, orgIdHint), eq(organizations.isActive, true)))\n"
      },
      {
        "start": 449,
        "end": 451,
        "before": "    .where(eq(orgMembers.userId, userId));\n",
        "after": "    .innerJoin(organizations, eq(orgMembers.orgId, organizations.id))\n    .where(and(eq(orgMembers.userId, userId), eq(organizations.isActive, true)));\n"
      },
      {
        "start": 470,
        "end": 479,
        "before": "  await db.insert(orgMembers).values({ orgId, userId, role, invitedBy, memberSubRole: memberSubRole ?? \"basic_member\" }).onDuplicateKeyUpdate({ set: { role, memberSubRole: memberSubRole ?? \"basic_member\" } });\n  // Sync users.role so ctx.user.role reflects the org role for middleware checks.\n  const [currentUser] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId)).limit(1);\n  const currentUserRole = currentUser?.role ?? \"user\";\n  const isPlatformLevel = [\"site_owner\", \"site_admin\"].includes(currentUserRole);\n  if (!isPlatformLevel) {\n    const newUserRole = role === \"org_super_admin\" ? \"org_super_admin\" : role === \"org_admin\" ? \"org_admin\" : \"user\";\n    await db.update(users).set({ role: newUserRole }).where(eq(users.id, userId));\n  }\n",
        "after": "  await db.transaction(async tx => {\n    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1).for(\"update\");\n    await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, orgId)).limit(1).for(\"update\");\n    const existing = await tx.select({ id: orgMembers.id }).from(orgMembers).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId))).for(\"update\");\n    if (existing.length) await tx.update(orgMembers).set({ role, memberSubRole: memberSubRole ?? \"basic_member\" }).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId)));\n    else await tx.insert(orgMembers).values({ orgId, userId, role, invitedBy, memberSubRole: memberSubRole ?? \"basic_member\" });\n  });\n  // School authority remains in this exact membership. Preserve the existing\n  // global identity role; neither promote nor downgrade it as a side effect.\n"
      },
      {
        "start": 511,
        "end": 516,
        "before": "  await db.delete(orgMembers).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId)));\n",
        "after": "  await db.transaction(async tx => {\n    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1).for(\"update\");\n    await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, orgId)).limit(1).for(\"update\");\n    await tx.delete(orgMembers).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId)));\n  });\n"
      },
      {
        "start": 523,
        "end": 529,
        "before": "  await db.update(orgMembers).set(updateData as any).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId)));\n  // Sync users.role so ctx.user.role reflects the org role for middleware checks.\n  // Only elevate if the current users.role is a plain member/user (don't downgrade site admins).\n  const [currentUser] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId)).limit(1);\n  const currentUserRole = currentUser?.role ?? \"user\";\n  const isPlatformLevel = [\"site_owner\", \"site_admin\"].includes(currentUserRole);\n  if (!isPlatformLevel) {\n    // Map org_members role \u2192 users.role\n    let newUserRole: typeof currentUserRole;\n    if (role === \"org_super_admin\") newUserRole = \"org_super_admin\";\n    else if (role === \"org_admin\") newUserRole = \"org_admin\";\n    else newUserRole = \"user\";\n    await db.update(users).set({ role: newUserRole }).where(eq(users.id, userId));\n  }\n",
        "after": "  await db.transaction(async tx => {\n    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1).for(\"update\");\n    await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, orgId)).limit(1).for(\"update\");\n    await tx.update(orgMembers).set(updateData as any).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId)));\n  });\n  // Do not rewrite users.role: school membership is not global authority.\n"
      }
    ]
  },
  {
    "path": "server/digitalDownloadRoutes.ts",
    "baselineSha256": "c503bb84ba931e55ecd1cb4a84e4808498b8797b395e034bff74f9648a418268",
    "approvedSha256": "c56c77a1fd32480c4bd89cfe89063682052b7bf5aeb41dafb76d50c5af264cd6",
    "edits": [
      {
        "start": 3,
        "end": 10,
        "before": "",
        "after": "import { getDb, requireOrgAdmin } from \"./db\";\nimport { course360LaunchSchoolCommerceTokenAccess } from \"./lib/course360LaunchSchoolCommerceDownload\";\nimport { createContext } from \"./_core/context\";\nimport { requireCourse360LaunchSchoolCommerceLearner } from \"./lib/course360LaunchSchoolCommerce\";\nimport { hasCourse360SourceEntitlement } from \"./lib/course360HostedCheckoutEntitlements\";\nimport { digitalProductFiles, digitalProducts } from \"../drizzle/schema\";\nimport { eq } from \"drizzle-orm\";\n"
      },
      {
        "start": 12,
        "end": 37,
        "before": "",
        "after": "router.get(\"/file/:fileId\", async (req: Request, res: Response) => {\n  try {\n    if (!/^[1-9][0-9]*$/.test(req.params.fileId)) return res.status(400).json({ error: \"Invalid file\" });\n    const connection = await getDb();\n    if (!connection) return res.status(503).json({ error: \"Download access is temporarily unavailable.\" });\n    const [file] = await connection.select().from(digitalProductFiles).where(eq(digitalProductFiles.id, Number(req.params.fileId))).limit(1);\n    if (!file) return res.status(404).json({ error: \"File not found.\" });\n    const [product] = await connection.select().from(digitalProducts).where(eq(digitalProducts.id, file.productId)).limit(1);\n    if (!product) return res.status(404).json({ error: \"Product not found.\" });\n    const ctx = await createContext({ req, res, info: undefined as any });\n    await requireCourse360LaunchSchoolCommerceLearner(connection, ctx, product.orgId);\n    let allowed = (product as any).isFree === true || await hasCourse360SourceEntitlement(connection, { orgId: product.orgId, userId: ctx.user!.id, family: \"download\", resourceId: product.id });\n    if (!allowed && req.query.preview === \"1\") {\n      await requireOrgAdmin(ctx.user!.id, ctx.user!.role, product.orgId);\n      allowed = true;\n    }\n    if (!allowed) return res.status(403).json({ error: \"Current download access is required. Contact the school owner for recovery.\" });\n    const { url } = await storageGet(file.fileKey);\n    res.setHeader(\"Cache-Control\", \"private, no-store\");\n    return res.redirect(302, url);\n  } catch (error: any) {\n    const status = error?.code === \"UNAUTHORIZED\" ? 401 : [\"FORBIDDEN\", \"NOT_FOUND\"].includes(error?.code) ? 403 : 503;\n    return res.status(status).json({ error: \"Download access is unavailable. Sign in to the owning school or contact its owner.\" });\n  }\n});\n"
      },
      {
        "start": 57,
        "end": 57,
        "before": "    // Check expiry\n    if (order.accessExpiresAt && new Date(order.accessExpiresAt) < new Date()) {\n      return res.status(403).json({\n        error: \"This download link has expired.\",\n        expired: true,\n      });\n    }\n\n",
        "after": ""
      },
      {
        "start": 72,
        "end": 78,
        "before": "",
        "after": "    }\n    const connection = await getDb();\n    if (!connection) return res.status(503).json({ error: \"Download access is temporarily unavailable. Please retry or contact the school owner.\" });\n    if (!await course360LaunchSchoolCommerceTokenAccess(connection, req, order, product)) {\n      const expired = !!order.accessExpiresAt && new Date(order.accessExpiresAt).getTime() <= Date.now();\n      return res.status(403).json({ error: expired ? \"This download link has expired.\" : \"Current download access is required. Contact the school owner for purchase recovery.\", ...(expired ? { expired: true } : {}) });\n"
      },
      {
        "start": 97,
        "end": 99,
        "before": "    console.error(\"[DigitalDownload] Error:\", err?.message ?? err);\n",
        "after": "    if (err?.code === \"NOT_FOUND\" || err?.code === \"FORBIDDEN\") return res.status(403).json({ error: \"Download is not available in this school.\" });\n    console.error(\"[DigitalDownload] Access or storage unavailable\");\n"
      }
    ]
  },
  {
    "path": "server/emailCampaignsRouter.ts",
    "baselineSha256": "1699ab14bd358dfd3dbcb7a6049418bb06722594f413321fce7b7f44b7093714",
    "approvedSha256": "eefb7b1223a868f60a701279975a5abd332abf50bafe85db42ccd98725e904ea",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { claimCourse360LaunchPaidToolsRecipient, completeCourse360LaunchPaidToolsRecipient } from \"./lib/course360LaunchPaidToolsDelivery\";\n"
      },
      {
        "start": 24,
        "end": 25,
        "before": "import { eq, and, desc, lte, isNull, isNotNull, inArray, sql } from \"drizzle-orm\";\n",
        "after": "import { eq, and, or, desc, lte, isNull, isNotNull, inArray, sql } from \"drizzle-orm\";\n"
      },
      {
        "start": 37,
        "end": 38,
        "before": "",
        "after": "  emailLists,\n"
      },
      {
        "start": 46,
        "end": 50,
        "before": "",
        "after": "import { parse as parseCookie } from \"cookie\";\nimport { COOKIE_NAME } from \"../shared/const\";\nimport { assertCourse360LaunchPaidToolsMarketing, course360LaunchPaidToolsClaimOwned, course360LaunchPaidToolsRecipientSuppressed, requireCourse360LaunchPaidToolsMarketingOrg } from \"./lib/course360LaunchPaidToolsMarketing\";\nimport { createHeartbeatJob, deleteHeartbeatJob } from \"./_core/heartbeat\";\n"
      },
      {
        "start": 83,
        "end": 91,
        "before": "",
        "after": "  // Requested resource IDs must all belong to this exact school before resolving recipients.\n  for (const [ids, table] of [[filter.listIds ?? [], emailLists], [filter.courseIds ?? [], lmsCourses]] as const) {\n    const uniqueIds = [...new Set(ids)];\n    if (uniqueIds.length) {\n      const owned = await db.select({ id: table.id }).from(table).where(and(inArray(table.id, uniqueIds), eq(table.orgId, orgId)));\n      if (owned.length !== uniqueIds.length) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Every selected campaign resource must belong to this exact school.\" });\n    }\n  }\n"
      },
      {
        "start": 115,
        "end": 116,
        "before": "",
        "after": "      .innerJoin(emailLists, eq(emailListSubscribers.listId, emailLists.id))\n"
      },
      {
        "start": 139,
        "end": 140,
        "before": "",
        "after": "          eq(lmsEnrollments.orgId, orgId),\n"
      },
      {
        "start": 169,
        "end": 175,
        "before": "",
        "after": "async function course360LaunchPaidToolsLegacyCampaign(db: any, campaignId: number, orgId: number) {\n  const [campaign] = await db.select().from(emailCampaigns).where(and(eq(emailCampaigns.id, campaignId), eq(emailCampaigns.orgId, orgId))).limit(1);\n  if (!campaign) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Campaign not found for this school.\" });\n  return campaign;\n}\n\n"
      },
      {
        "start": 184,
        "end": 185,
        "before": "        await requireOrgAdmin(ctx.user.id, ctx.user.role, input.orgId);\n",
        "after": "        await requireCourse360LaunchPaidToolsMarketingOrg(ctx.user, input.orgId);\n"
      },
      {
        "start": 204,
        "end": 205,
        "before": "        await requireOrgAdmin(ctx.user.id, ctx.user.role, input.orgId);\n",
        "after": "        await requireCourse360LaunchPaidToolsMarketingOrg(ctx.user, input.orgId);\n"
      },
      {
        "start": 242,
        "end": 244,
        "before": "        await requireOrgAdmin(ctx.user.id, ctx.user.role, tmpl.orgId ?? undefined);\n",
        "after": "        if (!tmpl.orgId) throw new TRPCError({ code: \"NOT_FOUND\", message: \"School-owned template not found.\" });\n        await requireCourse360LaunchPaidToolsMarketingOrg(ctx.user, tmpl.orgId);\n"
      },
      {
        "start": 248,
        "end": 249,
        "before": "          .where(eq(emailTemplates.id, id));\n",
        "after": "          .where(and(eq(emailTemplates.id, id), eq(emailTemplates.orgId, tmpl.orgId)));\n"
      },
      {
        "start": 260,
        "end": 263,
        "before": "        await requireOrgAdmin(ctx.user.id, ctx.user.role, tmpl.orgId ?? undefined);\n        await db.delete(emailTemplates).where(eq(emailTemplates.id, input.id));\n",
        "after": "        if (!tmpl.orgId) throw new TRPCError({ code: \"NOT_FOUND\", message: \"School-owned template not found.\" });\n        await requireCourse360LaunchPaidToolsMarketingOrg(ctx.user, tmpl.orgId);\n        await db.delete(emailTemplates).where(and(eq(emailTemplates.id, input.id), eq(emailTemplates.orgId, tmpl.orgId)));\n"
      },
      {
        "start": 273,
        "end": 274,
        "before": "        await requireOrgAdmin(ctx.user.id, ctx.user.role, input.orgId);\n",
        "after": "        await requireCourse360LaunchPaidToolsMarketingOrg(ctx.user, input.orgId);\n"
      },
      {
        "start": 293,
        "end": 294,
        "before": "        await requireOrgAdmin(ctx.user.id, ctx.user.role, input.orgId);\n",
        "after": "        await requireCourse360LaunchPaidToolsMarketingOrg(ctx.user, input.orgId);\n"
      },
      {
        "start": 296,
        "end": 297,
        "before": "",
        "after": "        await assertCourse360LaunchPaidToolsMarketing(input.orgId, db);\n"
      },
      {
        "start": 298,
        "end": 300,
        "before": "",
        "after": "        const [template] = await db.select({ id: emailTemplates.id }).from(emailTemplates).where(and(eq(emailTemplates.id, input.templateId), eq(emailTemplates.orgId, input.orgId))).limit(1);\n        if (!template) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Template not found for this school.\" });\n"
      },
      {
        "start": 336,
        "end": 337,
        "before": "        await requireOrgAdmin(ctx.user.id, ctx.user.role, input.orgId);\n",
        "after": "        await requireCourse360LaunchPaidToolsMarketingOrg(ctx.user, input.orgId);\n"
      },
      {
        "start": 354,
        "end": 355,
        "before": "        await requireOrgAdmin(ctx.user.id, ctx.user.role, input.orgId);\n",
        "after": "        await requireCourse360LaunchPaidToolsMarketingOrg(ctx.user, input.orgId);\n"
      },
      {
        "start": 357,
        "end": 358,
        "before": "",
        "after": "        await assertCourse360LaunchPaidToolsMarketing(input.orgId, db);\n"
      },
      {
        "start": 362,
        "end": 363,
        "before": "          .where(eq(emailCampaigns.id, input.campaignId))\n",
        "after": "          .where(and(eq(emailCampaigns.id, input.campaignId), eq(emailCampaigns.orgId, input.orgId)))\n"
      },
      {
        "start": 394,
        "end": 395,
        "before": "            sql`(${emailUnsubscribes.orgId} = ${input.orgId} OR ${emailUnsubscribes.orgId} IS NULL)`\n",
        "after": "            or(eq(emailUnsubscribes.orgId, input.orgId), isNull(emailUnsubscribes.orgId))\n"
      },
      {
        "start": 398,
        "end": 401,
        "before": "        // Clear previous recipient rows (idempotent re-send)\n        await db.delete(emailCampaignRecipients).where(eq(emailCampaignRecipients.campaignId, input.campaignId));\n",
        "after": "        if (campaign[0].status !== \"draft\") throw new TRPCError({ code: \"CONFLICT\", message: \"This campaign has already been dispatched or scheduled. Duplicate it for a new send; review uncertain deliveries with the school owner.\" });\n        const claim = await db.update(emailCampaigns).set({ status: \"sending\", updatedAt: new Date() }).where(and(eq(emailCampaigns.id, input.campaignId), eq(emailCampaigns.orgId, input.orgId), eq(emailCampaigns.status, \"draft\")));\n        if (!course360LaunchPaidToolsClaimOwned(claim)) throw new TRPCError({ code: \"CONFLICT\", message: \"Another request already claimed this campaign.\" });\n"
      },
      {
        "start": 402,
        "end": 403,
        "before": "        // Mark as sending\n        await db.update(emailCampaigns)\n          .set({ status: \"sending\", updatedAt: new Date() })\n          .where(eq(emailCampaigns.id, input.campaignId));\n\n",
        "after": "        try {\n"
      },
      {
        "start": 407,
        "end": 410,
        "before": "          if (unsubEmails.has(recipient.email.toLowerCase())) continue;\n",
        "after": "          await assertCourse360LaunchPaidToolsMarketing(input.orgId, db);\n          if (unsubEmails.has(recipient.email.toLowerCase()) || await course360LaunchPaidToolsRecipientSuppressed(db, input.orgId, recipient.email)) continue;\n          if (!await claimCourse360LaunchPaidToolsRecipient(db, input.orgId, input.campaignId, recipient.email)) continue;\n"
      },
      {
        "start": 432,
        "end": 433,
        "before": "            await sendOrgEmail(\n",
        "after": "            const accepted = await sendOrgEmail(\n"
      },
      {
        "start": 445,
        "end": 447,
        "before": "",
        "after": "            if (!accepted) throw new Error(\"Provider did not accept the send.\");\n            await completeCourse360LaunchPaidToolsRecipient(db, input.orgId, input.campaignId, recipient.email, \"accepted\");\n"
      },
      {
        "start": 454,
        "end": 456,
        "before": "            errorMsg = err?.message ?? \"Send failed\";\n",
        "after": "            await completeCourse360LaunchPaidToolsRecipient(db, input.orgId, input.campaignId, recipient.email, \"uncertain\");\n            errorMsg = \"Delivery failed or acceptance is uncertain. Review provider receipts before retrying.\";\n"
      },
      {
        "start": 457,
        "end": 458,
        "before": "            console.error(`Failed to send email to ${recipient.email}:`, err);\n",
        "after": "            console.warn(\"[EmailCampaign] School campaign recipient delivery failed; provider details withheld.\");\n"
      },
      {
        "start": 483,
        "end": 484,
        "before": "            status: \"sent\",\n",
        "after": "            status: failedCount > 0 && sentCount === 0 ? \"failed\" : \"sent\",\n"
      },
      {
        "start": 490,
        "end": 491,
        "before": "          .where(eq(emailCampaigns.id, input.campaignId));\n",
        "after": "          .where(and(eq(emailCampaigns.id, input.campaignId), eq(emailCampaigns.orgId, input.orgId), eq(emailCampaigns.status, \"sending\")));\n"
      },
      {
        "start": 493,
        "end": 497,
        "before": "",
        "after": "        } catch {\n          await db.update(emailCampaigns).set({ status: \"failed\", errorMessage: \"Delivery stopped or acceptance is uncertain. Saved recipient claims are retained; ask the owner to review provider receipts before retrying.\" }).where(and(eq(emailCampaigns.id, input.campaignId), eq(emailCampaigns.orgId, input.orgId), eq(emailCampaigns.status, \"sending\")));\n          throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Campaign delivery stopped. Saved content and delivery claims remain; ask the owner to review receipts before retrying.\" });\n        }\n"
      },
      {
        "start": 506,
        "end": 507,
        "before": "        await requireOrgAdmin(ctx.user.id, ctx.user.role, input.orgId);\n",
        "after": "        await requireCourse360LaunchPaidToolsMarketingOrg(ctx.user, input.orgId);\n"
      },
      {
        "start": 509,
        "end": 510,
        "before": "",
        "after": "        await assertCourse360LaunchPaidToolsMarketing(input.orgId, db);\n"
      },
      {
        "start": 511,
        "end": 514,
        "before": "",
        "after": "        const campaign = await course360LaunchPaidToolsLegacyCampaign(db, input.campaignId, input.orgId);\n        if (campaign.status !== \"draft\") throw new TRPCError({ code: \"CONFLICT\", message: \"Only a draft campaign can be scheduled.\" });\n        if (input.scheduledFor <= new Date()) throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Choose a future scheduled time.\" });\n"
      },
      {
        "start": 527,
        "end": 533,
        "before": "        await db\n",
        "after": "        const cookie = ctx.req.headers.cookie;\n        const sessionToken = parseCookie(Array.isArray(cookie) ? cookie.join(\"; \") : cookie ?? \"\")[COOKIE_NAME] ?? \"\";\n        const date = input.scheduledFor;\n        const job = await createHeartbeatJob({ name: `email-campaign-${campaign.id}`, cron: `0 ${date.getUTCMinutes()} ${date.getUTCHours()} ${date.getUTCDate()} ${date.getUTCMonth() + 1} *`, path: \"/api/scheduled/send-email-campaign\", payload: { campaignId: campaign.id } }, sessionToken);\n        try {\n        const saved = await db\n"
      },
      {
        "start": 537,
        "end": 539,
        "before": "",
        "after": "            scheduleCronTaskUid: job.taskUid,\n            audienceFilter: campaign.audienceFilter || JSON.stringify({}),\n"
      },
      {
        "start": 541,
        "end": 542,
        "before": "          .where(eq(emailCampaigns.id, input.campaignId));\n",
        "after": "          .where(and(eq(emailCampaigns.id, input.campaignId), eq(emailCampaigns.orgId, input.orgId), eq(emailCampaigns.status, \"draft\")));\n"
      },
      {
        "start": 543,
        "end": 547,
        "before": "",
        "after": "        if (!course360LaunchPaidToolsClaimOwned(saved)) {\n          try { await deleteHeartbeatJob(job.taskUid, sessionToken); } catch { /* task is orphaned and callback fails closed */ }\n          throw new TRPCError({ code: \"CONFLICT\", message: \"Campaign changed before scheduling. Reload and retry.\" });\n        }\n"
      },
      {
        "start": 548,
        "end": 552,
        "before": "",
        "after": "        } catch (error) {\n          try { await deleteHeartbeatJob(job.taskUid, sessionToken); } catch { /* callback remains orphaned and fails closed */ }\n          throw error;\n        }\n"
      },
      {
        "start": 557,
        "end": 558,
        "before": "        await requireOrgAdmin(ctx.user.id, ctx.user.role, input.orgId);\n",
        "after": "        await requireCourse360LaunchPaidToolsMarketingOrg(ctx.user, input.orgId);\n"
      },
      {
        "start": 561,
        "end": 567,
        "before": "",
        "after": "        const campaign = await course360LaunchPaidToolsLegacyCampaign(db, input.campaignId, input.orgId);\n        if (campaign.status !== \"scheduled\") throw new TRPCError({ code: \"CONFLICT\", message: \"Only a scheduled campaign can be cancelled. Review any sending campaign with the owner.\" });\n        if (campaign.scheduleCronTaskUid) {\n          const cookie = ctx.req.headers.cookie;\n          await deleteHeartbeatJob(campaign.scheduleCronTaskUid, parseCookie(Array.isArray(cookie) ? cookie.join(\"; \") : cookie ?? \"\")[COOKIE_NAME] ?? \"\");\n        }\n"
      },
      {
        "start": 569,
        "end": 571,
        "before": "          .set({ status: \"draft\", updatedAt: new Date() })\n          .where(eq(emailCampaigns.id, input.campaignId));\n",
        "after": "          .set({ status: \"draft\", scheduleCronTaskUid: null, scheduledAt: null, updatedAt: new Date() })\n          .where(and(eq(emailCampaigns.id, input.campaignId), eq(emailCampaigns.orgId, input.orgId), eq(emailCampaigns.status, \"scheduled\")));\n"
      },
      {
        "start": 579,
        "end": 580,
        "before": "        await requireOrgAdmin(ctx.user.id, ctx.user.role, input.orgId);\n",
        "after": "        await requireCourse360LaunchPaidToolsMarketingOrg(ctx.user, input.orgId);\n"
      },
      {
        "start": 626,
        "end": 627,
        "before": "      .query(async ({ input }) => {\n",
        "after": "      .query(async ({ input, ctx }) => {\n"
      },
      {
        "start": 629,
        "end": 632,
        "before": "",
        "after": "        const [scope] = await db.select({ orgId: emailCampaigns.orgId }).from(emailCampaigns).where(eq(emailCampaigns.id, input.campaignId)).limit(1);\n        if (!scope?.orgId) throw new TRPCError({ code: \"NOT_FOUND\" });\n        await requireCourse360LaunchPaidToolsMarketingOrg(ctx.user, scope.orgId);\n"
      },
      {
        "start": 725,
        "end": 726,
        "before": "        await requireOrgAdmin(ctx.user.id, ctx.user.role, input.orgId);\n",
        "after": "        await requireCourse360LaunchPaidToolsMarketingOrg(ctx.user, input.orgId);\n"
      },
      {
        "start": 758,
        "end": 759,
        "before": "        await requireOrgAdmin(ctx.user.id, ctx.user.role, input.orgId);\n",
        "after": "        await requireCourse360LaunchPaidToolsMarketingOrg(ctx.user, input.orgId);\n"
      }
    ]
  },
  {
    "path": "server/emailTemplates.ts",
    "baselineSha256": "e7dd5b7cc72c9e724a867dd23f40dc8bd70a0beedcdf85051b625a62d87f771c",
    "approvedSha256": "ba075bc22d27457243acff1b5150e598e79b877d538ac1f96ab133b851b77d68",
    "edits": [
      {
        "start": 157,
        "end": 158,
        "before": "export function accountSetupHtml(name: string, setupUrl: string, plan: string): string {\n",
        "after": "export function accountSetupHtml(name: string, setupUrl: string, plan: string, options: { hasTrial?: boolean } = {}): string {\n"
      },
      {
        "start": 160,
        "end": 161,
        "before": "    <h2 style=\"margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;\">Your Course360\u2122 trial is ready</h2>\n",
        "after": "    <h2 style=\"margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;\">${options.hasTrial === false ? \"Your Course360\u2122 school is ready\" : \"Your Course360\u2122 trial is ready\"}</h2>\n"
      },
      {
        "start": 162,
        "end": 163,
        "before": "    <p style=\"margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;\">Your 14-day ${planName} plan trial is active. Set a password to finish creating your Course360\u2122 account and start building your school.</p>\n",
        "after": "    <p style=\"margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;\">${options.hasTrial === false ? `Your ${planName} plan checkout is complete.` : `Your 14-day ${planName} plan trial is active.`} Set a password to finish creating your Course360\u2122 account and start building your school.</p>\n"
      },
      {
        "start": 164,
        "end": 165,
        "before": "    ${infoBox(\"A payment method was securely collected at checkout. Your selected plan will automatically continue after 14 days unless you cancel before the trial ends. This setup link expires in <strong>7 days</strong>.\")}\n",
        "after": "    ${infoBox(options.hasTrial === false ? \"Your billing schedule is shown in your Stripe checkout and billing page. This setup link expires in <strong>7 days</strong>.\" : \"A payment method was securely collected at checkout. Your selected plan will automatically continue after 14 days unless you cancel before the trial ends. This setup link expires in <strong>7 days</strong>.\")}\n"
      },
      {
        "start": 169,
        "end": 170,
        "before": "    preheader: \"Set a password to access your Course360\u2122 trial.\",\n",
        "after": "    preheader: options.hasTrial === false ? \"Set a password to access your Course360\u2122 school.\" : \"Set a password to access your Course360\u2122 trial.\",\n"
      },
      {
        "start": 178,
        "end": 179,
        "before": "export function trialActivatedHtml(name: string, signInUrl: string, plan: string): string {\n",
        "after": "export function trialActivatedHtml(name: string, signInUrl: string, plan: string, options: { hasTrial?: boolean; requiresClaim?: boolean } = {}): string {\n"
      },
      {
        "start": 183,
        "end": 184,
        "before": "    <p style=\"margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;\">Your 14-day ${planName} plan trial is active. We connected the new school to your existing Course360\u2122 account\u2014sign in to begin setting it up.</p>\n",
        "after": "    <p style=\"margin:0 0 4px;font-size:15px;color:#475569;line-height:1.7;\">${options.hasTrial === false ? `Your ${planName} plan checkout is complete.` : `Your 14-day ${planName} plan trial is active.`} ${options.requiresClaim ? \"Sign in to your existing Course360\u2122 account, verify your email if needed, and explicitly accept the pending paid-school claim on the account setup page. Your existing password and selected school are unchanged.\" : \"We connected the new school to your existing Course360\u2122 account\u2014sign in to begin setting it up.\"}</p>\n"
      },
      {
        "start": 185,
        "end": 186,
        "before": "    ${infoBox(\"A payment method was securely collected at checkout. Your selected plan will automatically continue after 14 days unless you cancel before the trial ends.\")}\n",
        "after": "    ${infoBox(options.hasTrial === false ? \"Your billing schedule is shown in your Stripe checkout and billing page.\" : \"A payment method was securely collected at checkout. Your selected plan will automatically continue after 14 days unless you cancel before the trial ends.\")}\n"
      }
    ]
  },
  {
    "path": "server/inlineLessonRequiredQuizCompletion.test.ts",
    "baselineSha256": "bdbbe8c050ab1397f60af2e2b58c2f4fd4c67b022d56269ca93770b39161a803",
    "approvedSha256": "83f5bc0c5d813556dc3157b6e61e199525ae8668e28fec6514055cc14539a5bb",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { course360LaunchCorrectiveCalledHelper } from \"./course360LaunchCorrectiveRegressionSource\";\n"
      },
      {
        "start": 27,
        "end": 28,
        "before": "    const completionStart = routerSource.indexOf(\"markLessonComplete: protectedProcedure\");\n    const completionEnd = routerSource.indexOf(\"/** Submit quiz answers */\", completionStart);\n    const completionSource = routerSource.slice(completionStart, completionEnd);\n",
        "after": "    const completionSource = course360LaunchCorrectiveCalledHelper(routerSource, \"markLessonComplete\", \"course360LaunchLmsCompleteLesson\");\n"
      }
    ]
  },
  {
    "path": "server/lessonProgressConcurrency.test.ts",
    "baselineSha256": "870650ae1570028558c113dbdb56617982b768b9f93884c49a3283745c3efd57",
    "approvedSha256": "4465f82dfd56446ac1d550200284d8fc07543f8aa5135c9be7895cbe4480f3c0",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { course360LaunchCorrectiveCalledHelper } from \"./course360LaunchCorrectiveRegressionSource\";\n"
      },
      {
        "start": 31,
        "end": 32,
        "before": "    const completionSlice = routerSource.slice(\n      routerSource.indexOf(\"markLessonComplete: protectedProcedure\"),\n      routerSource.indexOf(\"/** Submit quiz answers */\"),\n    );\n",
        "after": "    const completionSlice = course360LaunchCorrectiveCalledHelper(routerSource, \"markLessonComplete\", \"course360LaunchLmsCompleteLesson\");\n"
      }
    ]
  },
  {
    "path": "server/lib/aiCourseGeneratorEntitlement.ts",
    "baselineSha256": "3ce0d5bd072e64dbc9dada477f1ca83f2cd49d8c7260f637b2325292e4440cce",
    "approvedSha256": "8ac6b05c85a6a06f2085d53a0e3b2353f63359e724e93bbab336fc5a680a3554",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "import { hasUsableSubscriptionStatus } from \"../../shared/subscriptionEntitlement\";\n",
        "after": "import { hasUsableSubscriptionStatus, hasUsableSchoolSubscription, type Course360SchoolSubscription } from \"../../shared/subscriptionEntitlement\";\n"
      },
      {
        "start": 8,
        "end": 9,
        "before": "",
        "after": "  subscription?: Course360SchoolSubscription | null,\n"
      },
      {
        "start": 12,
        "end": 13,
        "before": "    && hasUsableSubscriptionStatus(status)\n",
        "after": "    && (subscription === undefined ? hasUsableSubscriptionStatus(status) : hasUsableSchoolSubscription(subscription))\n"
      }
    ]
  },
  {
    "path": "server/lib/course360CrossToolCatalog.ts",
    "baselineSha256": "d1b7784f392e398fe54d975b2855dcb343bdbab9abaa6532f5bda3602eb5cb21",
    "approvedSha256": "3b0af2d34ab8ba4996596055438cdbc28e673da11165fa0ee86af34a6534e188",
    "edits": [
      {
        "start": 8,
        "end": 9,
        "before": "import { course360PaymentLedgerReady } from \"./course360PaymentLedger\";\n",
        "after": "import { course360PaymentLedgerReady, getCourse360PaymentVerifiedIdentity } from \"./course360PaymentLedger\";\n"
      },
      {
        "start": 83,
        "end": 84,
        "before": "  const fingerprint = JSON.stringify(ids);\n",
        "after": "  const fingerprint = JSON.stringify({ ids, identity: getCourse360PaymentVerifiedIdentity() });\n"
      }
    ]
  },
  {
    "path": "server/lib/course360CrossToolFulfillment.ts",
    "baselineSha256": "4f4463afff392aef7ed9a475548ad2077b264f1820f8ffc4333e57df07be92e5",
    "approvedSha256": "0e7d86ed9e664e1668f771af554d1bc7e8b15fbe75dd1ea83e246f02dd6afa16",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "import { randomBytes, randomUUID } from \"node:crypto\";\n",
        "after": "import { randomUUID } from \"node:crypto\";\n"
      },
      {
        "start": 39,
        "end": 40,
        "before": "import { sendEmail } from \"../sendgrid\";\nimport { accountSetupHtml, trialActivatedHtml } from \"../emailTemplates\";\nimport { getCourse360PlatformAppUrl } from \"../../shared/brands\";\n",
        "after": "import { course360LaunchOnboardingPending, deliverCourse360LaunchOnboarding } from \"./course360LaunchOnboarding\";\n"
      },
      {
        "start": 188,
        "end": 188,
        "before": "  let setupToken: string | null = null;\n",
        "after": ""
      },
      {
        "start": 189,
        "end": 189,
        "before": "    setupToken = randomBytes(32).toString(\"hex\");\n",
        "after": ""
      },
      {
        "start": 198,
        "end": 198,
        "before": "        resetToken: setupToken,\n        resetTokenExpiry: new Date(Date.now() + 7 * 86400000),\n",
        "after": ""
      },
      {
        "start": 261,
        "end": 262,
        "before": "      errorMessage: existing\n        ? \"cross_tool_email_pending:existing\"\n        : \"cross_tool_email_pending:new\",\n",
        "after": "      errorMessage: course360LaunchOnboardingPending(existing),\n"
      },
      {
        "start": 266,
        "end": 267,
        "before": "    notify: { email, name: user.name || spec.metadata.signup_name, setupToken },\n",
        "after": "    notify: { email, name: user.name || spec.metadata.signup_name, setupToken: null },\n"
      },
      {
        "start": 353,
        "end": 355,
        "before": "  stripe: Stripe\n",
        "after": "  stripe: Stripe,\n  currentReads?: Map<string, Stripe.Subscription>\n"
      },
      {
        "start": 445,
        "end": 447,
        "before": "",
        "after": "        if (current.id !== subscriptionId || current.livemode !== event.livemode) throw new Error(\"Current invoice subscription identity/mode mismatch\");\n        currentReads?.set(subscriptionId!, current);\n"
      },
      {
        "start": 626,
        "end": 628,
        "before": "  const object: any = event.data.object;\n  if (\n    !event.type.startsWith(\"checkout.session.\") ||\n    object.metadata?.type !== COURSE360_CROSS_TOOL_FAMILY\n  )\n    return;\n  const db = await getCourse360PaymentDb();\n  const [marker] = await db\n    .select()\n    .from(platformTrialSignupFulfillments)\n    .where(\n      eq(platformTrialSignupFulfillments.stripeCheckoutSessionId, object.id)\n    )\n    .limit(1);\n  if (\n    !marker?.errorMessage?.startsWith(\"cross_tool_email_pending:\") ||\n    marker.status !== \"completed\"\n  )\n    return;\n  const [record] = await db\n    .select()\n    .from(checkouts)\n    .where(eq(checkouts.sessionId, object.id))\n    .limit(1);\n  const [user] = await db\n    .select()\n    .from(users)\n    .where(eq(users.id, marker.userId!))\n    .limit(1);\n  if (!record || record.state !== \"completed\" || !user?.email)\n    throw new Error(\"Package onboarding committed identity unavailable\");\n  const spec = packageSpec(record);\n  if (\n    user.email.trim().toLowerCase() !== spec.spec.metadata.signup_email ||\n    marker.stripeSubscriptionId !== record.subscriptionId\n  )\n    throw new Error(\"Package onboarding identity mismatch\");\n  // Existing accounts only get login/claim instructions; their reset/password state is never exposed or changed.\n  const setupToken =\n    marker.errorMessage === \"cross_tool_email_pending:new\"\n      ? user.resetToken\n      : null;\n  const url = setupToken\n    ? `${getCourse360PlatformAppUrl()}/reset-password?token=${setupToken}`\n    : `${getCourse360PlatformAppUrl()}/login`;\n  const sent = await sendEmail({\n    to: user.email,\n    subject: setupToken\n      ? \"Set up your Course360\u2122 account\"\n      : \"Your Course360\u2122 school is ready\",\n    html: setupToken\n      ? accountSetupHtml(user.name ?? \"\", url, record.selection)\n      : trialActivatedHtml(user.name ?? \"\", url, record.selection),\n  });\n  if (!sent)\n    throw new Error(\n      \"Package onboarding delivery must retry; paid grant is safely committed\"\n    );\n  await db\n    .update(platformTrialSignupFulfillments)\n    .set({ errorMessage: null })\n    .where(eq(platformTrialSignupFulfillments.id, marker.id));\n",
        "after": "  if ((event.data.object as Stripe.Checkout.Session).metadata?.type !== COURSE360_CROSS_TOOL_FAMILY) return;\n  await deliverCourse360LaunchOnboarding(event);\n"
      }
    ]
  },
  {
    "path": "server/lib/course360CrossToolOnboardingReadiness.ts",
    "baselineSha256": "1ba4fa67601b26dce72139bb2d99b4d377051da249f8400c885ea74120da7ca8",
    "approvedSha256": "e284c61d2222341c67d6261300503d7389d22c04cdf06b62bfbcad37e9812d8e",
    "edits": [
      {
        "start": 3,
        "end": 4,
        "before": "export function isCourse360CrossToolOnboardingConfigured(env: NodeJS.ProcessEnv = process.env): boolean {\n",
        "after": "export function isCourse360LaunchOnboardingConfigured(env: NodeJS.ProcessEnv = process.env): boolean {\n"
      },
      {
        "start": 7,
        "end": 10,
        "before": "",
        "after": "\n/** Retained package API, shared with standalone signup; configuration is not delivery certification. */\nexport const isCourse360CrossToolOnboardingConfigured = isCourse360LaunchOnboardingConfigured;\n"
      }
    ]
  },
  {
    "path": "server/lib/course360HostedCheckout.ts",
    "baselineSha256": "dacc86da308453bee71d3ebe44d939a1747de57495d067d6f2195fca7aa020de",
    "approvedSha256": "6c7f6130a0f8dbaee12ce824a56264205b491b1703c0966e0deba04705a650b2",
    "edits": [
      {
        "start": 7,
        "end": 8,
        "before": "",
        "after": "import { openCourse360LaunchSchoolCommerceSetting } from \"./course360LaunchSchoolCommerceGateway\";\n"
      },
      {
        "start": 51,
        "end": 58,
        "before": "",
        "after": "  // A raw legacy key is not evidence of a signed lifecycle endpoint. Never create\n  // a new charge until the exact school's protected registry is ready.\n  throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"School payments need a verified protected merchant and signed endpoint. Ask the school owner to complete payment recovery.\" });\n}\n\n/** Explicit compatibility resolver only; new charges and historical reconciliation must use protected registry. */\nexport async function resolveCourse360LaunchSchoolCommerceLegacyGateway(org: any, platformSecretKey: string): Promise<HostedGateway> {\n"
      },
      {
        "start": 61,
        "end": 62,
        "before": "    const key = org.ownStripeSecretKeyEncrypted;\n",
        "after": "    const key = openCourse360LaunchSchoolCommerceSetting(org.id, org.ownStripeSecretKeyEncrypted ?? \"\");\n"
      }
    ]
  },
  {
    "path": "server/lib/course360HostedCheckoutReconciliation.ts",
    "baselineSha256": "c220b55eb2508ace825ee62de6502896c5d3a848f67500e1d0e627be584f8e5c",
    "approvedSha256": "81c24b6c914d7ebc5fe68a3b2907ef9be31071e044cbd4eeb2766c983e7cd1b4",
    "edits": [
      {
        "start": 146,
        "end": 147,
        "before": "      await db.insert(digitalOrders).values({ productId: purchase.contentId, priceId: purchase.pricingOptionId ?? content.primaryPriceId ?? 0, orgId: purchase.orgId, buyerEmail: user.email, buyerName: user.name, amount, currency: purchase.currency, status: \"paid\", paymentRef: purchase.stripePaymentIntentId ?? purchase.stripeSessionId ?? purchase.id, downloadToken: randomBytes(24).toString(\"hex\"), paidAt: new Date() });\n",
        "after": "      await db.insert(digitalOrders).values({ productId: purchase.contentId, priceId: purchase.pricingOptionId ?? content.primaryPriceId ?? 0, orgId: purchase.orgId, buyerEmail: user.email, buyerName: user.name, amount, currency: purchase.currency, status: \"paid\", paymentRef: purchase.stripePaymentIntentId ?? purchase.stripeSessionId ?? purchase.id, downloadToken: randomBytes(24).toString(\"hex\"), paidAt: new Date(), accessExpiresAt: periodEnd, maxDownloads: content.defaultMaxDownloads ?? null });\n"
      },
      {
        "start": 194,
        "end": 196,
        "before": "  const gateway = input.gateway ?? await resolveProtectedCourse360PurchaseGateway(db, purchase) ?? await resolveCourse360HostedGateway(org, ENV.stripeSecretKey, db);\n",
        "after": "  const gateway = input.gateway ?? await resolveProtectedCourse360PurchaseGateway(db, purchase);\n  if (!gateway) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Original school payment account needs owner-mediated recovery; no merchant inference or replacement charge.\" });\n"
      },
      {
        "start": 237,
        "end": 240,
        "before": "",
        "after": "    if (!recurring && [\"course\", \"download\"].includes(purchase.contentType)) {\n      periodEnd = course360LaunchSchoolCommerceOneTimeCutoff(currentContent, purchase.contentType, locked.createdAt);\n    }\n"
      },
      {
        "start": 261,
        "end": 272,
        "before": "",
        "after": "\n/** Reservation timestamp anchors configured duration; replay never extends access. */\nexport function course360LaunchSchoolCommerceOneTimeCutoff(content: any, family: string, reservedAt: any): Date | null {\n  const days = family === \"download\" ? content.defaultAccessDays : content.accessDurationDays;\n  if (days == null || days === 0) return null;\n  const anchor = new Date(reservedAt).getTime();\n  if (!Number.isSafeInteger(days) || days < 0 || !Number.isFinite(anchor)) throw new Error(\"Configured purchase duration requires a finite reservation timestamp\");\n  const end = anchor + days * 86400000;\n  if (!Number.isSafeInteger(end) || end > Date.UTC(2038, 0, 19, 3, 14, 7)) throw new Error(\"Configured purchase duration exceeds supported finite boundary\");\n  return new Date(end);\n}\n"
      }
    ]
  },
  {
    "path": "server/lib/course360PaymentBootstrap.ts",
    "baselineSha256": "37f26ba2dc56053e3ba44bfef8face69c36bd7868bc819cbb2b82e0585fd0987",
    "approvedSha256": "8dac40e73b5dce9b66cdbd39ea14261a9c7059575cc0d9fb3cf8a037fbe09574",
    "edits": [
      {
        "start": 61,
        "end": 74,
        "before": "  status = { state: \"verifying\", verifiedAt: null, reason: null };\n  startup = (async () => {\n",
        "after": "  startup = refreshCourse360LaunchReadinessPaymentBootstrap();\n  return startup;\n}\nlet verification: Promise<void> | undefined;\n/** Explicit protected readiness operation only. Re-check current account/endpoint/schema;\n * never creates provider objects, changes keys, applies DDL or invalidates identities. */\nexport function refreshCourse360LaunchReadinessPaymentBootstrap(): Promise<void> {\n  if (verification) return verification;\n  // Do not transiently deny already verified customer traffic merely because an\n  // operator requests a probe. The probe still awaits current verification and\n  // replaces status with blocked if it fails; startup remains fail-closed.\n  if (status.state !== \"ready\") status = { state: \"verifying\", verifiedAt: null, reason: null };\n  verification = (async () => {\n"
      },
      {
        "start": 100,
        "end": 102,
        "before": "  });\n  return startup;\n",
        "after": "  }).finally(() => { verification = undefined; });\n  return verification;\n"
      }
    ]
  },
  {
    "path": "server/lib/course360PaymentIngress.test.ts",
    "baselineSha256": "67422eae92adbc0c7bc516c484c061d4416439aecdb09350637c54ffe71362a0",
    "approvedSha256": "2d2198c9ab3a398902f15f40c487c07a81538e5a001d81368c3cab439d4b6b70",
    "edits": [
      {
        "start": 25,
        "end": 27,
        "before": "",
        "after": "vi.mock(\"./course360LaunchOnboarding\", () => ({ deliverCourse360LaunchOnboarding: vi.fn(async () => undefined) }));\nvi.mock(\"./course360CrossToolFulfillment\", () => ({ dispatchCourse360CrossToolVerifiedEvent: vi.fn(async () => false), deliverCourse360CrossToolOnboarding: vi.fn(async () => undefined) }));\n"
      }
    ]
  },
  {
    "path": "server/lib/course360PaymentLedger.ts",
    "baselineSha256": "7a8969f7a8f23b63061be52810f5a52a6e079a81e383a1bbf79ee12fcb261c56",
    "approvedSha256": "5ce285b50442b6297323083a935268ec5268c1cb97749fa2e79843836f2afdb0",
    "edits": [
      {
        "start": 11,
        "end": 12,
        "before": "",
        "after": "import { course360LaunchCheckoutBillingDisclosure, type Course360LaunchBillingDisclosure } from \"./course360LaunchOnboardingDisclosure\";\n"
      },
      {
        "start": 114,
        "end": 115,
        "before": "export async function createCourse360PaymentCheckout(input: Course360PaymentCheckoutInput, stripe: Stripe): Promise<Stripe.Checkout.Session> {\n",
        "after": "export async function createCourse360PaymentCheckout(input: Course360PaymentCheckoutInput, stripe: Stripe): Promise<Stripe.Checkout.Session & { course360BillingDisclosure: Course360LaunchBillingDisclosure }> {\n"
      },
      {
        "start": 131,
        "end": 132,
        "before": "  return session;\n",
        "after": "  return Object.assign(session, { course360BillingDisclosure: course360LaunchCheckoutBillingDisclosure(record, session) });\n"
      },
      {
        "start": 175,
        "end": 176,
        "before": "",
        "after": "      rawStripeStatus: subscription.status,\n"
      },
      {
        "start": 279,
        "end": 280,
        "before": "    await db.update(orgSubscriptions).set({ ...(plan ? { plan } : {}), status, ...getOrgSubscriptionPeriodDates(subscription), ...getOrgSubscriptionTrialDates(subscription), cancelAtPeriodEnd: subscription.cancel_at_period_end }).where(and(eq(orgSubscriptions.id, stored.id), eq(orgSubscriptions.orgId, orgId), eq(orgSubscriptions.stripeSubscriptionId, subscription.id)));\n",
        "after": "    await db.update(orgSubscriptions).set({ ...(plan ? { plan } : {}), status, rawStripeStatus: subscription.status, ...getOrgSubscriptionPeriodDates(subscription), ...getOrgSubscriptionTrialDates(subscription), cancelAtPeriodEnd: subscription.cancel_at_period_end }).where(and(eq(orgSubscriptions.id, stored.id), eq(orgSubscriptions.orgId, orgId), eq(orgSubscriptions.stripeSubscriptionId, subscription.id)));\n"
      }
    ]
  },
  {
    "path": "server/lib/course360SchoolStripeGateway.ts",
    "baselineSha256": "66ebcba35e4c8546c5f35b083e25b461bd2ce9bb93bc04ed7b928f60d93383a5",
    "approvedSha256": "ba34fb318734e8a2db8a407472094960267a8bf340e0cb29d22a74f8b46dfd9e",
    "edits": [
      {
        "start": 5,
        "end": 6,
        "before": "",
        "after": "import { openCourse360LaunchSchoolCommerceSetting } from \"./course360LaunchSchoolCommerceGateway\";\n"
      },
      {
        "start": 36,
        "end": 42,
        "before": "",
        "after": "  const prior = await db.select().from(endpoints).where(and(eq(endpoints.orgId, input.orgId), eq(endpoints.gateway, input.gateway), eq(endpoints.accountId, input.accountId), eq(endpoints.livemode, Number(input.livemode)), eq(endpoints.active, 1)));\n  if (prior.length > 1) throw new Error(\"Ambiguous school endpoint requires owner-mediated recovery\");\n  if (prior.length === 1) {\n    if (open(prior[0].signingSecretCiphertext, prior[0], \"webhook\") !== input.signingSecret || input.gateway === \"own_gateway\" && open(prior[0].merchantKeyCiphertext, prior[0], \"merchant\") !== key) throw new Error(\"Endpoint or merchant rotation requires reviewed continuity; existing bindings were preserved\");\n    return { endpointId: prior[0].id };\n  }\n"
      },
      {
        "start": 66,
        "end": 67,
        "before": " * Missing registry is returned to the existing legacy resolver; ambiguous configuration never falls back.\n",
        "after": " * Missing registry fails new charges closed in the hosted caller; ambiguous configuration never falls back.\n"
      },
      {
        "start": 76,
        "end": 80,
        "before": "",
        "after": "  if (gateway === \"own_gateway\" && org.ownStripeSecretKeyEncrypted) {\n    const saved = openCourse360LaunchSchoolCommerceSetting(org.id, org.ownStripeSecretKeyEncrypted);\n    if (saved !== open(rows[0].merchantKeyCiphertext, rows[0], \"merchant\")) throw new Error(\"Selected own gateway changed; verify and register the selected merchant before new checkout\");\n  }\n"
      }
    ]
  },
  {
    "path": "server/lib/courseVisibilityEntitlement.ts",
    "baselineSha256": "05ba5a713d2e2defb82184d46305d4a2741f60c8693e87f578e815a63856e464",
    "approvedSha256": "a8a5908453e9e9cf74b0cea419253ad234a28fbcaa689b2a3f5a27ffbdb86115",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "import { getEffectiveSubscriptionPlan, hasUsableSubscriptionStatus } from \"../../shared/subscriptionEntitlement\";\n",
        "after": "import { getEffectiveSubscriptionPlan, hasUsableSubscriptionStatus, type Course360SchoolSubscription } from \"../../shared/subscriptionEntitlement\";\n"
      },
      {
        "start": 11,
        "end": 13,
        "before": "",
        "after": "  subscription?: Course360SchoolSubscription | null,\n  now = new Date(),\n"
      },
      {
        "start": 15,
        "end": 16,
        "before": "  return getLimits(getEffectiveSubscriptionPlan(plan, status)).hiddenPrivateCourses;\n",
        "after": "  return getLimits(getEffectiveSubscriptionPlan(plan, status, subscription, now)).hiddenPrivateCourses;\n"
      }
    ]
  },
  {
    "path": "server/lib/emailCampaignAbTestEntitlement.ts",
    "baselineSha256": "035272897320ce3445ab7989bf89e9384d89e238cae7b7b43a2b2ae54a94fcd4",
    "approvedSha256": "ca7ab447e31ac37ae95e7b426fd7303cb4a05a937e4b5069bb37ee31efb9ad37",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "import { hasUsableSubscriptionStatus } from \"../../shared/subscriptionEntitlement\";\n",
        "after": "import { hasUsableSubscriptionStatus, hasUsableSchoolSubscription, type Course360SchoolSubscription } from \"../../shared/subscriptionEntitlement\";\n"
      },
      {
        "start": 8,
        "end": 9,
        "before": "",
        "after": "  subscription?: Course360SchoolSubscription | null,\n"
      },
      {
        "start": 12,
        "end": 13,
        "before": "    && hasUsableSubscriptionStatus(status)\n",
        "after": "    && (subscription === undefined ? hasUsableSubscriptionStatus(status) : hasUsableSchoolSubscription(subscription))\n"
      }
    ]
  },
  {
    "path": "server/lib/emailWorkflowEngine.ts",
    "baselineSha256": "1486b2d41742decd0d087261e569d7404579226ce28181fa1b81eb7c4fb6ac76",
    "approvedSha256": "96edcaf1ebcfd47d64d660566de273ce84d42728160a40061effb5f9cb574b2a",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "import { and, asc, eq, or } from \"drizzle-orm\";\n",
        "after": "import { and, asc, eq, or, isNull } from \"drizzle-orm\";\n"
      },
      {
        "start": 19,
        "end": 20,
        "before": "import { getEffectiveSubscriptionPlan } from \"../../shared/subscriptionEntitlement\";\n",
        "after": "import { getEffectiveSubscriptionPlan, type Course360SchoolSubscription } from \"../../shared/subscriptionEntitlement\";\n"
      },
      {
        "start": 24,
        "end": 25,
        "before": "",
        "after": "import { assertCourse360LaunchPaidToolsMarketing, course360LaunchPaidToolsClaimOwned, course360LaunchPaidToolsRecipientSuppressed } from \"./course360LaunchPaidToolsMarketing\";\n"
      },
      {
        "start": 29,
        "end": 31,
        "before": "export function canUseEmailAutomations(plan?: string | null, status?: string | null) {\n  const effective = getEffectiveSubscriptionPlan(plan, status);\n",
        "after": "export function canUseEmailAutomations(plan?: string | null, status?: string | null, subscription?: Course360SchoolSubscription | null) {\n  const effective = getEffectiveSubscriptionPlan(plan, status, subscription);\n"
      },
      {
        "start": 66,
        "end": 67,
        "before": "  const db = await getDb();\n  if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\", message: \"Database unavailable.\" });\n  const [subscription] = await db.select({ plan: orgSubscriptions.plan, status: orgSubscriptions.status }).from(orgSubscriptions).where(eq(orgSubscriptions.orgId, orgId)).limit(1);\n  if (!canUseEmailAutomations(subscription?.plan, subscription?.status)) {\n    throw new TRPCError({ code: \"FORBIDDEN\", message: \"Email automations are available on active Pro and Enterprise plans.\" });\n  }\n  return db;\n",
        "after": "  return assertCourse360LaunchPaidToolsMarketing(orgId);\n"
      },
      {
        "start": 86,
        "end": 87,
        "before": "    db.select({ plan: orgSubscriptions.plan, status: orgSubscriptions.status }).from(orgSubscriptions).where(eq(orgSubscriptions.orgId, input.orgId)).limit(1),\n",
        "after": "    db.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, input.orgId)).limit(1),\n"
      },
      {
        "start": 99,
        "end": 100,
        "before": "    if (!workflow.managedByPlatform && !canUseEmailAutomations(subscription[0]?.plan, subscription[0]?.status)) continue;\n",
        "after": "    if (!workflow.managedByPlatform && !canUseEmailAutomations(subscription[0]?.plan, subscription[0]?.status, subscription[0] ?? null)) continue;\n"
      },
      {
        "start": 117,
        "end": 118,
        "before": "          await db.update(emailWorkflowExecutions).set({ status: \"failed\", errorMessage: error instanceof Error ? error.message.slice(0, 2000) : \"Unable to schedule workflow email\", completedAt: new Date() }).where(eq(emailWorkflowExecutions.id, executionId));\n",
        "after": "          await db.update(emailWorkflowExecutions).set({ status: \"failed\", errorMessage: \"Unable to schedule workflow email. Retry scheduling from the owning school.\", completedAt: new Date() }).where(and(eq(emailWorkflowExecutions.id, executionId), eq(emailWorkflowExecutions.orgId, input.orgId), eq(emailWorkflowExecutions.status, \"scheduled\")));\n"
      },
      {
        "start": 131,
        "end": 133,
        "before": "",
        "after": "  if (!Number.isFinite(new Date(execution.dueAt).getTime()) || new Date(execution.dueAt).getTime() > Date.now()) return { ok: true, skipped: true };\n  const pendingScope = and(eq(emailWorkflowExecutions.id, executionId), eq(emailWorkflowExecutions.orgId, execution.orgId), eq(emailWorkflowExecutions.status, execution.status));\n"
      },
      {
        "start": 137,
        "end": 138,
        "before": "    db.select({ plan: orgSubscriptions.plan, status: orgSubscriptions.status }).from(orgSubscriptions).where(eq(orgSubscriptions.orgId, execution.orgId)).limit(1),\n",
        "after": "    db.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, execution.orgId)).limit(1),\n"
      },
      {
        "start": 139,
        "end": 142,
        "before": "  if (!workflow[0]?.isActive || !step[0]?.isActive || !org[0]?.isActive || (!workflow[0]?.managedByPlatform && !canUseEmailAutomations(subscription[0]?.plan, subscription[0]?.status))) {\n    await db.update(emailWorkflowExecutions).set({ status: \"cancelled\", completedAt: new Date(), errorMessage: \"Workflow, organization, or subscription is inactive.\" }).where(eq(emailWorkflowExecutions.id, executionId));\n",
        "after": "  const resourceOrgId = workflow[0]?.isPlatformWide && workflow[0]?.managedByPlatform ? 0 : execution.orgId;\n  if (workflow[0]?.orgId !== resourceOrgId || step[0]?.orgId !== resourceOrgId || step[0]?.workflowId !== execution.workflowId || !workflow[0]?.isActive || !step[0]?.isActive || !org[0]?.isActive || (!workflow[0]?.managedByPlatform && !canUseEmailAutomations(subscription[0]?.plan, subscription[0]?.status, subscription[0] ?? null))) {\n    await db.update(emailWorkflowExecutions).set({ status: \"cancelled\", completedAt: new Date(), errorMessage: \"Workflow, organization, or subscription is inactive.\" }).where(pendingScope);\n"
      },
      {
        "start": 145,
        "end": 146,
        "before": "    db.select({ id: emailUnsubscribes.id }).from(emailUnsubscribes).where(and(eq(emailUnsubscribes.orgId, execution.orgId), eq(emailUnsubscribes.email, execution.recipientEmail))).limit(1),\n",
        "after": "    db.select({ id: emailUnsubscribes.id }).from(emailUnsubscribes).where(and(or(eq(emailUnsubscribes.orgId, execution.orgId), isNull(emailUnsubscribes.orgId)), eq(emailUnsubscribes.email, execution.recipientEmail))).limit(1),\n"
      },
      {
        "start": 148,
        "end": 150,
        "before": "  if (unsubscribed || contact[0]?.deletedAt) {\n    await db.update(emailWorkflowExecutions).set({ status: \"skipped\", completedAt: new Date(), errorMessage: \"Recipient is suppressed or deleted.\" }).where(eq(emailWorkflowExecutions.id, executionId));\n",
        "after": "  if (unsubscribed.length > 0 || contact[0]?.deletedAt) {\n    await db.update(emailWorkflowExecutions).set({ status: \"skipped\", completedAt: new Date(), errorMessage: \"Recipient is suppressed or deleted.\" }).where(pendingScope);\n"
      },
      {
        "start": 155,
        "end": 156,
        "before": "      await db.update(emailWorkflowExecutions).set({ status: \"skipped\", completedAt: new Date(), errorMessage: \"Marketing consent was withdrawn.\" }).where(eq(emailWorkflowExecutions.id, executionId));\n",
        "after": "      await db.update(emailWorkflowExecutions).set({ status: \"skipped\", completedAt: new Date(), errorMessage: \"Marketing consent was withdrawn.\" }).where(pendingScope);\n"
      },
      {
        "start": 159,
        "end": 162,
        "before": "  await db.update(emailWorkflowExecutions).set({ status: \"sending\", attempts: (execution.attempts ?? 0) + 1 }).where(and(eq(emailWorkflowExecutions.id, executionId), eq(emailWorkflowExecutions.status, execution.status)));\n",
        "after": "  const claim = await db.update(emailWorkflowExecutions).set({ status: \"sending\", attempts: (execution.attempts ?? 0) + 1 }).where(pendingScope);\n  if (!course360LaunchPaidToolsClaimOwned(claim)) return { ok: true, skipped: true };\n  try {\n"
      },
      {
        "start": 173,
        "end": 178,
        "before": "",
        "after": "  if (!workflow[0].managedByPlatform) await assertCourse360LaunchPaidToolsMarketing(execution.orgId, db);\n  if (await course360LaunchPaidToolsRecipientSuppressed(db, execution.orgId, execution.recipientEmail)) {\n    await db.update(emailWorkflowExecutions).set({ status: \"skipped\", completedAt: new Date(), errorMessage: \"Recipient was suppressed before provider dispatch.\" }).where(and(eq(emailWorkflowExecutions.id, executionId), eq(emailWorkflowExecutions.orgId, execution.orgId), eq(emailWorkflowExecutions.status, \"sending\")));\n    return { ok: true, skipped: true };\n  }\n"
      },
      {
        "start": 179,
        "end": 180,
        "before": "  await db.update(emailWorkflowExecutions).set({ status: sent ? \"sent\" : \"failed\", sentAt: sent ? new Date() : null, completedAt: new Date(), errorMessage: sent ? null : \"Email provider did not accept the send.\" }).where(eq(emailWorkflowExecutions.id, executionId));\n",
        "after": "  await db.update(emailWorkflowExecutions).set({ status: sent ? \"sent\" : \"failed\", sentAt: sent ? new Date() : null, completedAt: new Date(), errorMessage: sent ? null : \"Email provider did not accept the send.\" }).where(and(eq(emailWorkflowExecutions.id, executionId), eq(emailWorkflowExecutions.orgId, execution.orgId), eq(emailWorkflowExecutions.status, \"sending\")));\n"
      },
      {
        "start": 181,
        "end": 186,
        "before": "",
        "after": "  } catch {\n    // Ambiguous provider acceptance is not automatically resent; owner can review safely.\n    await db.update(emailWorkflowExecutions).set({ status: \"failed\", completedAt: new Date(), errorMessage: \"Delivery failed or acceptance is uncertain. Review the provider receipt before retrying.\" }).where(and(eq(emailWorkflowExecutions.id, executionId), eq(emailWorkflowExecutions.orgId, execution.orgId), eq(emailWorkflowExecutions.status, \"sending\")));\n    return { ok: false };\n  }\n"
      },
      {
        "start": 198,
        "end": 199,
        "before": "  } catch (error) { return res.status(500).json({ error: error instanceof Error ? error.message : \"Workflow delivery failed\" }); }\n",
        "after": "  } catch (error) { return res.status(500).json({ error: \"Workflow delivery failed. Contact the owning school administrator.\" }); }\n"
      }
    ]
  },
  {
    "path": "server/lib/enrollmentAccess.ts",
    "baselineSha256": "6f1b33028f74f9a361869eff925cfc36d6723ac7b3fb616da9561d3d153ced2b",
    "approvedSha256": "e690a1b9a6499dad5c18af7e54f2eb572b8693bc31eab9f0133bb81b43c1014d",
    "edits": [
      {
        "start": 0,
        "end": 2,
        "before": "/**\n * Enrollment access helpers \u2014 expiry-aware active enrollment checks.\n */\n\nimport { and, eq, or, isNull, gt, inArray } from \"drizzle-orm\";\n",
        "after": "/** Enrollment access helpers \u2014 expiry-aware active enrollment checks. */\nimport { and, eq, or, isNull, gt, inArray, getTableColumns } from \"drizzle-orm\";\n"
      },
      {
        "start": 4,
        "end": 5,
        "before": "import {\n  lmsEnrollments,\n  membershipSubscriptions,\n  membershipPlanAccess,\n} from \"../../drizzle/schema\";\n",
        "after": "import { lmsEnrollments, lmsCourses, membershipSubscriptions, membershipPlanAccess } from \"../../drizzle/schema\";\n"
      },
      {
        "start": 6,
        "end": 8,
        "before": "export type EnrollmentRow = {\n  id: number;\n  userId: number;\n  courseId: number;\n  enrollmentType: string;\n  accessExpiresAt?: Date | null;\n  enrolledAt?: Date;\n};\n\n/** True when enrollment grants access right now */\n",
        "after": "export type EnrollmentRow = typeof lmsEnrollments.$inferSelect;\n/** Preview is a limited content entitlement, never an expiry or completion bypass. */\n"
      },
      {
        "start": 10,
        "end": 11,
        "before": "",
        "after": "  status?: string;\n"
      },
      {
        "start": 12,
        "end": 13,
        "before": "",
        "after": "  expiresAt?: Date | null;\n"
      },
      {
        "start": 14,
        "end": 16,
        "before": "  if (enrollment.enrollmentType === \"free_preview\") return true;\n  if (!enrollment.accessExpiresAt) return true;\n  return enrollment.accessExpiresAt.getTime() > Date.now();\n",
        "after": "  if (enrollment.status != null && ![\"active\", \"completed\"].includes(enrollment.status)) return false;\n  return [enrollment.accessExpiresAt, enrollment.expiresAt].every(value => value == null || Number.isFinite(new Date(value).getTime()) && new Date(value).getTime() > Date.now());\n"
      },
      {
        "start": 17,
        "end": 17,
        "before": "\n",
        "after": ""
      },
      {
        "start": 19,
        "end": 23,
        "before": "  return or(isNull(lmsEnrollments.accessExpiresAt), gt(lmsEnrollments.accessExpiresAt, now));\n",
        "after": "  return and(\n    or(isNull(lmsEnrollments.accessExpiresAt), gt(lmsEnrollments.accessExpiresAt, now)),\n    or(isNull(lmsEnrollments.expiresAt), gt(lmsEnrollments.expiresAt, now)),\n  );\n"
      },
      {
        "start": 24,
        "end": 32,
        "before": "\nexport async function getActiveEnrollment(\n  db: MySql2Database<typeof schema>,\n  userId: number,\n  courseId: number,\n): Promise<EnrollmentRow | null> {\n  const [row] = await db\n    .select({\n      id: lmsEnrollments.id,\n      userId: lmsEnrollments.userId,\n      courseId: lmsEnrollments.courseId,\n      enrollmentType: lmsEnrollments.enrollmentType,\n      accessExpiresAt: lmsEnrollments.accessExpiresAt,\n      enrolledAt: lmsEnrollments.enrolledAt,\n    })\n    .from(lmsEnrollments)\n    .where(\n      and(\n        eq(lmsEnrollments.userId, userId),\n        eq(lmsEnrollments.courseId, courseId),\n        // Exclude suspended/cancelled enrollments \u2014 payment failed or subscription ended\n        inArray(lmsEnrollments.status, [\"active\", \"completed\"]),\n        activeEnrollmentCondition(),\n      ),\n    )\n    .limit(1);\n  return row ?? null;\n",
        "after": "export async function getActiveEnrollment(db: MySql2Database<typeof schema>, userId: number, courseId: number): Promise<EnrollmentRow | null> {\n  // Return the authoritative schema row: player, assessment and dashboard consumers\n  // need the same orgId/progressPercent/completedAt/status, not a partial projection.\n  const [row] = await db.select(getTableColumns(lmsEnrollments)).from(lmsEnrollments).innerJoin(lmsCourses, and(eq(lmsCourses.id, lmsEnrollments.courseId), eq(lmsCourses.orgId, lmsEnrollments.orgId))).where(and(\n    eq(lmsEnrollments.userId, userId), eq(lmsEnrollments.courseId, courseId),\n    inArray(lmsEnrollments.status, [\"active\", \"completed\"]), activeEnrollmentCondition(),\n  )).limit(1);\n  return row && isEnrollmentAccessActive(row) ? row : null;\n"
      },
      {
        "start": 33,
        "end": 38,
        "before": "\nexport async function userHasActiveMembershipPlan(\n  db: MySql2Database<typeof schema>,\n  userId: number,\n  planId: number,\n): Promise<boolean> {\n  const now = Date.now();\n  const [sub] = await db\n    .select()\n    .from(membershipSubscriptions)\n    .where(\n      and(\n        eq(membershipSubscriptions.userId, userId),\n        eq(membershipSubscriptions.planId, planId),\n        inArray(membershipSubscriptions.status, [\"active\", \"trialing\"]),\n      ),\n    )\n    .limit(1);\n",
        "after": "export async function userHasActiveMembershipPlan(db: MySql2Database<typeof schema>, userId: number, planId: number): Promise<boolean> {\n  const [sub] = await db.select().from(membershipSubscriptions).where(and(\n    eq(membershipSubscriptions.userId, userId), eq(membershipSubscriptions.planId, planId),\n    inArray(membershipSubscriptions.status, [\"active\", \"trialing\"]),\n  )).limit(1);\n"
      },
      {
        "start": 39,
        "end": 40,
        "before": "  if (sub.currentPeriodEnd != null && sub.currentPeriodEnd < now) return false;\n",
        "after": "  if (sub.currentPeriodEnd != null && sub.currentPeriodEnd < Date.now()) return false;\n"
      },
      {
        "start": 42,
        "end": 46,
        "before": "\n/** Block checkout when user already has active membership or non-expired enrollment for plan content */\nexport async function userHasActivePlanAccess(\n  db: MySql2Database<typeof schema>,\n  userId: number,\n  planId: number,\n): Promise<{ hasAccess: boolean; reason: string | null }> {\n  if (await userHasActiveMembershipPlan(db, userId, planId)) {\n    return { hasAccess: true, reason: \"active_membership_subscription\" };\n  }\n\n  const items = await db\n    .select()\n    .from(membershipPlanAccess)\n    .where(eq(membershipPlanAccess.planId, planId));\n\n",
        "after": "/** Block checkout when user already has active membership or non-expired enrollment for plan content. */\nexport async function userHasActivePlanAccess(db: MySql2Database<typeof schema>, userId: number, planId: number): Promise<{ hasAccess: boolean; reason: string | null }> {\n  if (await userHasActiveMembershipPlan(db, userId, planId)) return { hasAccess: true, reason: \"active_membership_subscription\" };\n  const items = await db.select().from(membershipPlanAccess).where(eq(membershipPlanAccess.planId, planId));\n"
      },
      {
        "start": 49,
        "end": 50,
        "before": "      if (active && active.enrollmentType === \"full\") {\n        return { hasAccess: true, reason: `active_enrollment_course_${item.itemId}` };\n      }\n",
        "after": "      if (active && active.enrollmentType === \"full\") return { hasAccess: true, reason: `active_enrollment_course_${item.itemId}` };\n"
      },
      {
        "start": 52,
        "end": 52,
        "before": "\n",
        "after": ""
      }
    ]
  },
  {
    "path": "server/lib/fulfillBookvaultOrder.ts",
    "baselineSha256": "34b79009b6868a51e404b76a7d5d25d8c359d869d45e89a2af59033dc9f2fb04",
    "approvedSha256": "b2b7cfe3090363307146e584a649ce1597a16c81803049b4dd15c3c99df8d8f2",
    "edits": [
      {
        "start": 17,
        "end": 18,
        "before": "type Db = NonNullable<Awaited<ReturnType<typeof import(\"../db\").getDb>>>;\n",
        "after": "type Db = import(\"drizzle-orm/mysql2\").MySql2Database<any>;\n"
      }
    ]
  },
  {
    "path": "server/lib/fulfillPrintfulOrder.ts",
    "baselineSha256": "7d4e3de39719cedcc34ce061bdb8806e3d6ca8213544d5f9c3fb943a13f92c62",
    "approvedSha256": "96819da4afb787f84e8d7885672bcbc8c5c99eb4aab416dc7425470c341267ec",
    "edits": [
      {
        "start": 15,
        "end": 16,
        "before": "type Db = NonNullable<Awaited<ReturnType<typeof import(\"../db\").getDb>>>;\n",
        "after": "type Db = import(\"drizzle-orm/mysql2\").MySql2Database<any>;\n"
      }
    ]
  },
  {
    "path": "server/lib/fulfillPrintifyOrder.ts",
    "baselineSha256": "d143b6fd700139638a9f06b106b31ecf433994f309e28d5c9573b7e50ff3f865",
    "approvedSha256": "a262c42c4edf7b8808d8d54363594546a2dab82194dd112d30a4fc54f07b6df5",
    "edits": [
      {
        "start": 16,
        "end": 17,
        "before": "type Db = NonNullable<Awaited<ReturnType<typeof import(\"../db\").getDb>>>;\n",
        "after": "type Db = import(\"drizzle-orm/mysql2\").MySql2Database<any>;\n"
      }
    ]
  },
  {
    "path": "server/lib/funnel360Scope.ts",
    "baselineSha256": "e34c349b7353f40c3e64a14f78faab9b2b6a2531acd98e41e2b063a07aea5255",
    "approvedSha256": "63bc7c8035126079ef51c5cb07308d60ecdeb58cd20e86183e566f1612df8539",
    "edits": [
      {
        "start": 4,
        "end": 5,
        "before": "import { getEffectiveSubscriptionPlan } from \"../../shared/subscriptionEntitlement\";\n",
        "after": "import { getEffectiveSchoolSubscriptionPlan } from \"../../shared/subscriptionEntitlement\";\n"
      },
      {
        "start": 17,
        "end": 18,
        "before": "    if (![\"pro\", \"enterprise\"].includes(getEffectiveSubscriptionPlan(subscription?.plan, subscription?.status)))\n",
        "after": "    if (![\"pro\", \"enterprise\"].includes(getEffectiveSchoolSubscriptionPlan(subscription)))\n"
      }
    ]
  },
  {
    "path": "server/lib/mockExamEntitlement.ts",
    "baselineSha256": "b35fd4779e8b54f11e7cf088fae901dfd899affb5f73cc93a40155d2a9eefe4f",
    "approvedSha256": "3101fd05980c51ef83e64813834f1ee3a558427bceb77a8cf7e0ccec68af5341",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "import { hasUsableSubscriptionStatus } from \"../../shared/subscriptionEntitlement\";\n",
        "after": "import { hasUsableSubscriptionStatus, hasUsableSchoolSubscription, type Course360SchoolSubscription } from \"../../shared/subscriptionEntitlement\";\n"
      },
      {
        "start": 13,
        "end": 14,
        "before": "",
        "after": "  subscription?: Course360SchoolSubscription | null,\n"
      },
      {
        "start": 15,
        "end": 16,
        "before": "  return canUseMockExams(plan) && hasUsableSubscriptionStatus(status);\n",
        "after": "  return canUseMockExams(plan) && (subscription === undefined ? hasUsableSubscriptionStatus(status) : hasUsableSchoolSubscription(subscription));\n"
      }
    ]
  },
  {
    "path": "server/lms.test.ts",
    "baselineSha256": "8956f8c4de86cb4d6fafa359dfba75f9b67e4c33f34594f66ee12853b23b826b",
    "approvedSha256": "75ff7421840377560696501285831b3c329eec1236f514f02d2a6e4b0ccda898",
    "edits": [
      {
        "start": 2,
        "end": 3,
        "before": " * Tests the actual procedures available in lmsRouter using the real DB.\n",
        "after": " * Tests the actual procedures available in lmsRouter using a strict synthetic MySQL-shaped DB (never the project DB).\n"
      },
      {
        "start": 5,
        "end": 6,
        "before": "import { describe, it, expect, beforeAll } from \"vitest\";\n",
        "after": "import { describe, it, expect, beforeAll, vi } from \"vitest\";\n"
      },
      {
        "start": 9,
        "end": 17,
        "before": "// Mock context \u2014 user id 1 is the platform owner\n",
        "after": "import { course360LaunchCorrectiveRegressionDb } from \"./course360LaunchCorrectiveRegressionDb\";\nimport { course360LaunchCorrectiveSeedAuthor } from \"./course360LaunchCorrectiveRegressionFixtures\";\nimport { organizations, orgMembers, userActiveOrg, coursePricing } from \"../drizzle/schema\";\nlet syntheticDb: ReturnType<typeof course360LaunchCorrectiveRegressionDb>;\nvi.mock(\"./db\", async () => { const { course360LaunchCorrectiveDbExports } = await import(\"./course360LaunchCorrectiveRegressionFixtures\"); return course360LaunchCorrectiveDbExports(() => syntheticDb); });\nvi.mock(\"drizzle-orm/mysql2\", async importOriginal => ({ ...await importOriginal<typeof import(\"drizzle-orm/mysql2\")>(), drizzle: () => syntheticDb }));\nvi.mock(\"./zapierRouter\", () => ({ dispatchZapierEvent: (orgId: number, type: string, payload: any) => { if (orgId !== 1 || type !== \"new_enrollment\" || payload.user_id !== 1) throw new Error(\"Unexpected synthetic external event\"); syntheticDb.journal.push({ syntheticExternalEvent: type, orgId, payload }); return Promise.resolve(); } }));\n// Persisted school administrator fixture; browser global role grants no authority.\n"
      },
      {
        "start": 18,
        "end": 19,
        "before": "  user: { id: 1, email: \"test@example.com\", role: \"admin\" },\n",
        "after": "  user: { id: 1, email: \"test@example.com\", role: \"user\" },\n"
      },
      {
        "start": 28,
        "end": 32,
        "before": "",
        "after": "    syntheticDb = course360LaunchCorrectiveRegressionDb();\n    course360LaunchCorrectiveSeedAuthor(syntheticDb, 1, 1);\n    syntheticDb.rows(organizations).push({ id: 999, slug: \"other\", isActive: true });\n    syntheticDb.rows(orgMembers).push({ id: 2, userId: 1, orgId: 999, role: \"org_admin\" });\n"
      },
      {
        "start": 53,
        "end": 54,
        "before": "",
        "after": "      syntheticDb.seed(coursePricing, [{ id: 1, courseId, isActive: true, pricingType: \"free\", price: \"0\" }]);\n"
      },
      {
        "start": 253,
        "end": 255,
        "before": "",
        "after": "      // Explicitly switch a persisted authorized identity before creating in the other school.\n      syntheticDb.rows(userActiveOrg)[0].orgId = 999;\n"
      },
      {
        "start": 262,
        "end": 263,
        "before": "",
        "after": "      syntheticDb.rows(userActiveOrg)[0].orgId = testOrgId;\n"
      }
    ]
  },
  {
    "path": "server/lmsDb.ts",
    "baselineSha256": "33dd3d2de032d0ce2f3edf08f3c95c9509a9c68888ca454734230b51a388167c",
    "approvedSha256": "458226392f52c07b9736b389e8b9233fa4454ef2582553f59d941eb5661886d9",
    "edits": [
      {
        "start": 0,
        "end": 3,
        "before": "import { and, desc, asc, eq, sql, gt, gte } from \"drizzle-orm\";\n",
        "after": "import { and, desc, asc, eq, sql, gt, gte, or, isNull, inArray } from \"drizzle-orm\";\nimport { getDb as getCourse360LaunchLmsDb } from \"./db\";\nimport { lmsCourses, lmsEnrollments, lmsLessonProgress, lmsLessons, lmsSections } from \"../drizzle/schema\";\n"
      },
      {
        "start": 364,
        "end": 365,
        "before": "      completedAt: progressPct >= 100 ? new Date() : undefined,\n",
        "after": "      completedAt: progressPct >= 100 ? sql`COALESCE(${courseEnrollments.completedAt}, NOW())` : undefined,\n"
      },
      {
        "start": 847,
        "end": 848,
        "before": "",
        "after": "      or(isNull(courseEnrollments.expiresAt), gt(courseEnrollments.expiresAt, new Date())),\n"
      },
      {
        "start": 2442,
        "end": 2464,
        "before": "",
        "after": "\n/** Both retained models are identified explicitly; no numeric ID adoption or migration. */\nexport async function getCourse360LaunchLmsSchoolCourses(userId: number, orgId: number) {\n  const db = await getCourse360LaunchLmsDb();\n  if (!db) throw new Error(\"Course storage is unavailable\");\n  const current = await db.select({\n    enrollmentId: lmsEnrollments.id, courseId: lmsCourses.id, title: lmsCourses.title,\n    slug: lmsCourses.slug, thumbnailUrl: lmsCourses.coverImageUrl, status: lmsCourses.status,\n    progressPercent: lmsEnrollments.progressPercent, completedAt: lmsEnrollments.completedAt,\n    lastAccessedAt: lmsEnrollments.lastAccessedAt, enrolledAt: lmsEnrollments.enrolledAt, orgId: lmsCourses.orgId,\n  }).from(lmsEnrollments).innerJoin(lmsCourses, eq(lmsEnrollments.courseId, lmsCourses.id)).where(and(\n    eq(lmsEnrollments.userId, userId), eq(lmsEnrollments.orgId, orgId), eq(lmsCourses.orgId, orgId),\n    inArray(lmsEnrollments.status, [\"active\", \"completed\"]),\n    or(isNull(lmsEnrollments.accessExpiresAt), gt(lmsEnrollments.accessExpiresAt, new Date())),\n    or(isNull(lmsEnrollments.expiresAt), gt(lmsEnrollments.expiresAt, new Date())),\n  )).orderBy(desc(lmsEnrollments.lastAccessedAt));\n  const legacy = await getEnrolledCoursesForUser(userId, orgId);\n  return [\n    ...current.map(row => ({ ...row, model: \"current\" as const, progressPct: Number(row.progressPercent), lastLessonId: null as number | null, continueUrl: `/courses/${encodeURIComponent(row.slug)}/player` })),\n    ...legacy.map(row => ({ ...row, model: \"legacy\" as const, progressPercent: String(row.progressPct), continueUrl: row.lastLessonId ? `/learn/${row.courseId}/lesson/${row.lastLessonId}` : `/learn/${row.courseId}` })),\n  ];\n}\n"
      }
    ]
  },
  {
    "path": "server/lmsInlineCmeSurveyRouter.test.ts",
    "baselineSha256": "608e6c3a1434f5dea9adf505c67d2b948f060383f8aa0ac1faadd33efc8ec541",
    "approvedSha256": "a9a99a3dabf2cbe90c611d177d90a690547e536b6e7cc5a035c6e97cf986b02c",
    "edits": [
      {
        "start": 76,
        "end": 77,
        "before": "",
        "after": "      innerJoin: () => ({ where: () => ({ limit: async () => [{ id: 14, orgId: 1, courseId: 7, userId: 44, status: \"active\", enrollmentType: \"full\" }] }) }),\n"
      },
      {
        "start": 82,
        "end": 83,
        "before": "            if (table === lmsLessons) return [{ id: 21, courseId: 7, sectionId: null, contentBlocks }];\n",
        "after": "            if (table === lmsLessons) return [{ id: 21, orgId: 1, courseId: 7, sectionId: null, lessonStatus: \"published\", contentBlocks }];\n"
      },
      {
        "start": 103,
        "end": 104,
        "before": "",
        "after": "      innerJoin: () => ({ where: () => ({ limit: async () => [{ id: 14, orgId: 1, courseId: 7, userId: 44, status: \"active\", enrollmentType: \"full\" }] }) }),\n"
      },
      {
        "start": 109,
        "end": 110,
        "before": "          if (table === lmsLessons) return [{ id: 21, courseId: 7, sectionId: null, contentBlocks }];\n",
        "after": "          if (table === lmsLessons) return [{ id: 21, orgId: 1, courseId: 7, sectionId: null, lessonStatus: \"published\", contentBlocks }];\n"
      },
      {
        "start": 120,
        "end": 121,
        "before": "",
        "after": "      innerJoin: () => ({ where: () => ({ limit: async () => [{ id: 14, orgId: 1, courseId: 7, userId: 44, status: \"active\", enrollmentType: \"full\" }] }) }),\n"
      },
      {
        "start": 127,
        "end": 128,
        "before": "            if (table === lmsLessons) return [{ id: 21, courseId: 7, sectionId: null, contentBlocks }];\n",
        "after": "            if (table === lmsLessons) return [{ id: 21, orgId: 1, courseId: 7, sectionId: null, lessonStatus: \"published\", contentBlocks }];\n"
      },
      {
        "start": 210,
        "end": 211,
        "before": "      .rejects.toMatchObject({ message: \"Please complete the required survey before marking this lesson complete\" });\n",
        "after": "      .rejects.toMatchObject({ message: \"Complete each required lesson assessment and CME survey before course completion or a new certificate.\" });\n"
      },
      {
        "start": 220,
        "end": 221,
        "before": "        message: \"Pass each required lesson quiz before marking this lesson complete.\",\n",
        "after": "        message: \"Complete each required lesson assessment and CME survey before course completion or a new certificate.\",\n"
      },
      {
        "start": 236,
        "end": 237,
        "before": "",
        "after": "      feedback: [{ questionKey: \"recommend\" }],\n"
      }
    ]
  },
  {
    "path": "server/lmsRouter.ts",
    "baselineSha256": "5a9e45e1d6c84b82b96767ee723594b1b431e03ed0c27bcb774c89f5a9d49c26",
    "approvedSha256": "0bf284e4ab052cd684652b4c79d953fdab03b5544a14e5d6c878e7e32913f593",
    "edits": [
      {
        "start": 210,
        "end": 212,
        "before": "",
        "after": "  getCourse360LaunchLmsSchoolCourses,\n  getLessonsByCourse,\n"
      },
      {
        "start": 360,
        "end": 361,
        "before": "  const plan = getEffectiveSubscriptionPlan(subscription?.plan, subscription?.status);\n",
        "after": "  const plan = getEffectiveSubscriptionPlan(subscription?.plan, subscription?.status, subscription ?? null);\n"
      },
      {
        "start": 910,
        "end": 921,
        "before": "",
        "after": "async function course360LaunchLmsAssertPaidWebinar(db: any, ctx: any, webinar: any) {\n  if (Number(webinar.price ?? 0) === 0) return;\n  if (!ctx.user) throw new TRPCError({ code: \"UNAUTHORIZED\", message: \"Sign in to the purchasing account to watch this paid webinar.\" });\n  const selectedOrg = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);\n  if (selectedOrg !== webinar.orgId) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Select the webinar's school to recover your purchase.\" });\n  const { course360EntitlementSources } = await import(\"./lib/course360HostedCheckoutTables\");\n  const sources = await db.select().from(course360EntitlementSources).where(and(eq(course360EntitlementSources.orgId, webinar.orgId), eq(course360EntitlementSources.userId, ctx.user.id), eq(course360EntitlementSources.family, \"webinar\"), eq(course360EntitlementSources.resourceId, webinar.id), eq(course360EntitlementSources.status, \"active\")));\n  if (!sources.some((source: any) => source.cutoff == null ? !source.subscriptionId : Number.isFinite(new Date(source.cutoff).getTime()) && new Date(source.cutoff).getTime() > Date.now())) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"The school owner must verify this existing paid webinar access or complete school Checkout. Registration email alone cannot establish purchase ownership. Your registration is preserved.\" });\n  const { hasCourse360SourceEntitlement } = await import(\"./lib/course360HostedCheckoutEntitlements\");\n  if (!await hasCourse360SourceEntitlement(db, { orgId: webinar.orgId, userId: ctx.user.id, family: \"webinar\", resourceId: webinar.id })) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Verified webinar access is required. Use school Checkout or ask its owner to review your existing registration.\" });\n}\n"
      },
      {
        "start": 929,
        "end": 933,
        "before": "",
        "after": "  if (Number(webinar.price ?? 0) > 0) {\n    const { videoUrl, videoFileUrl, meetingUrl, meetingId, meetingPassword, embedCode, ...salesOnly } = publicWebinar;\n    return { ...salesOnly, requiresPaidAccess: true };\n  }\n"
      },
      {
        "start": 1273,
        "end": 1274,
        "before": "  if (enrollment?.isActive && enrollment.orgId === course.orgId) return course;\n",
        "after": "  if (enrollment?.isActive && enrollment.orgId === course.orgId && (!enrollment.expiresAt || enrollment.expiresAt.getTime() > Date.now())) return course;\n"
      },
      {
        "start": 1286,
        "end": 1287,
        "before": "  if (!enrollment?.isActive || enrollment.orgId !== course.orgId) {\n",
        "after": "  if (!enrollment?.isActive || enrollment.orgId !== course.orgId || (enrollment.expiresAt && enrollment.expiresAt.getTime() <= Date.now())) {\n"
      },
      {
        "start": 1549,
        "end": 1557,
        "before": "",
        "after": "        const course = await requireLegacyCourseInActiveOrg(ctx, input.courseId);\n        const orgId = await requireLegacyLearnerDashboardOrg(ctx);\n        if (orgId !== course.orgId || (input.orgId !== undefined && input.orgId !== course.orgId)) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Enrollment must use the course's school.\" });\n        if (![\"published\", \"hidden\"].includes(course.status) || course.isPrivate) throw new TRPCError({ code: \"FORBIDDEN\", message: \"This course is not open for enrollment.\" });\n        if (input.amountPaid !== undefined && input.amountPaid !== 0) throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Paid enrollment requires verified Checkout, not a browser-supplied amount.\" });\n        const prices = await getPricingByCourse(course.id);\n        const free = prices.find(price => price.isActive && price.pricingType === \"free\" && Number(price.price) === 0);\n        if (!free) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"This course requires verified payment. Use the school's Checkout or ask its owner for enrollment help.\" });\n"
      },
      {
        "start": 1558,
        "end": 1561,
        "before": "        if (existing) return existing;\n        // Resolve the course owner server-side so callers cannot enroll under another org.\n        const { getDb } = await import(\"./db\");\n        const { contentAvailability, lmsCourses } = await import(\"../drizzle/schema\");\n        const { and, eq } = await import(\"drizzle-orm\");\n        const db = await getDb();\n        if (db) {\n          const [course] = await db.select({ enrollmentClosed: lmsCourses.enrollmentClosed, orgId: lmsCourses.orgId }).from(lmsCourses).where(eq(lmsCourses.id, input.courseId)).limit(1);\n          if (course?.enrollmentClosed) {\n            throw new TRPCError({ code: \"FORBIDDEN\", message: \"Enrollment is closed for this course.\" });\n          }\n          if (course) {\n            const [availability] = await db.select({ status: contentAvailability.status }).from(contentAvailability).where(and(\n              eq(contentAvailability.orgId, course.orgId),\n              eq(contentAvailability.productType, \"course\"),\n              eq(contentAvailability.productId, input.courseId),\n            )).limit(1);\n            if (availability?.status === \"waitlist\") {\n              throw new TRPCError({ code: \"FORBIDDEN\", message: \"This course is currently accepting waitlist registrations only.\" });\n            }\n            if (availability?.status === \"enrollment_closed\") {\n              throw new TRPCError({ code: \"FORBIDDEN\", message: \"Enrollment is closed for this course.\" });\n            }\n            return createEnrollment({\n              courseId: input.courseId,\n              userId: ctx.user.id,\n              orgId: course.orgId,\n              amountPaid: input.amountPaid ?? 0,\n              isActive: true,\n            });\n          }\n        }\n        const orgId = input.orgId ?? await requireOrgId(ctx.user.id);\n        return createEnrollment({\n          courseId: input.courseId,\n          userId: ctx.user.id,\n          orgId,\n          amountPaid: input.amountPaid ?? 0,\n          isActive: true,\n        });\n",
        "after": "        if (existing && existing.orgId === course.orgId && (!existing.expiresAt || existing.expiresAt.getTime() > Date.now())) return existing;\n        if (existing) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Ask the school owner to review your existing enrollment before retrying.\" });\n        return createEnrollment({ courseId: course.id, userId: ctx.user.id, orgId: course.orgId, pricingId: free.id, amountPaid: 0, isActive: true });\n"
      },
      {
        "start": 1575,
        "end": 1577,
        "before": "        progressPct: z.number().optional(),\n        watchedSeconds: z.number().optional(),\n",
        "after": "        progressPct: z.number().min(0).max(100).optional(), // retained compatibility hint, never completion authority\n        watchedSeconds: z.number().int().min(0).max(86400).optional(),\n"
      },
      {
        "start": 1579,
        "end": 1598,
        "before": "        const enrollment = await getEnrollment(input.courseId, ctx.user.id);\n        if (!enrollment) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Not enrolled\" });\n",
        "after": "        const { course, enrollment } = await requireLegacyLearnerPrivateCourseAccess(ctx, input.courseId, input.lessonId);\n        if (enrollment.expiresAt && enrollment.expiresAt.getTime() <= Date.now()) throw new TRPCError({ code: \"FORBIDDEN\", message: \"This enrollment has expired. Ask the school owner to review access.\" });\n        const lesson = await getLessonById(input.lessonId);\n        if (!lesson?.isPublished) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Published lesson not found.\" });\n        const allProgress = await getAllLessonProgress(enrollment.id);\n        const previous = allProgress.find(p => p.lessonId === lesson.id);\n        if (input.completed && [\"quiz\", \"exam\"].includes(lesson.lessonType)) {\n          const db = await getDb();\n          if (!db || !lesson.quizId) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"This assessment requires owner-reviewed results before completion.\" });\n          const { quizAttempts, quizzes } = await import(\"../drizzle/schema\");\n          const [quiz] = await db.select().from(quizzes).where(and(eq(quizzes.id, lesson.quizId), eq(quizzes.orgId, course.orgId))).limit(1);\n          const attempts = await db.select().from(quizAttempts).where(and(eq(quizAttempts.quizId, lesson.quizId), eq(quizAttempts.userId, ctx.user.id), eq(quizAttempts.sourceLessonId, lesson.id), eq(quizAttempts.status, \"completed\"), eq(quizAttempts.passed, true)));\n          const passed = quiz && attempts.some(attempt => {\n            const snapshot = attempt.questionSnapshot as any;\n            return snapshot?.gradingStatus === \"graded\" && snapshot.source?.mode === \"enrolled\" && snapshot.source?.orgId === course.orgId && snapshot.source?.userId === ctx.user.id && snapshot.source?.courseId === course.id && snapshot.source?.lessonId === lesson.id && snapshot.source?.enrollmentId === enrollment.id && snapshot.scoring?.pendingManual === false && Number(attempt.scorePercent) >= Number(lesson.passingScore ?? quiz.legacyPassingScore ?? quiz.passScorePercent ?? 70);\n          });\n          if (!passed) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Pass the assigned assessment and complete any manual review before marking this lesson complete.\" });\n        }\n        const complete = input.completed === true || previous?.status === \"completed\";\n"
      },
      {
        "start": 1603,
        "end": 1605,
        "before": "          status: input.completed ? \"completed\" : \"in_progress\",\n",
        "after": "          status: complete ? \"completed\" : \"in_progress\",\n          completedAt: complete ? previous?.completedAt ?? new Date() : null,\n"
      },
      {
        "start": 1607,
        "end": 1612,
        "before": "        const allProgress = await getAllLessonProgress(enrollment.id);\n        const completedCount = allProgress.filter((p: any) => p.completed).length;\n        const totalLessons = allProgress.length || 1;\n        const pct = Math.round((completedCount / totalLessons) * 100);\n",
        "after": "        const savedProgress = await getAllLessonProgress(enrollment.id);\n        const lessons = (await getLessonsByCourse(course.id)).filter(l => l.isPublished && l.requiresCompletion);\n        const countableIds = new Set(lessons.map(l => l.id));\n        const completedIds = new Set(savedProgress.filter(p => p.status === \"completed\" && countableIds.has(p.lessonId)).map(p => p.lessonId));\n        const pct = countableIds.size ? Math.round(completedIds.size / countableIds.size * 100) : 0;\n"
      },
      {
        "start": 1644,
        "end": 1645,
        "before": "          effectivePlan: getEffectiveSubscriptionPlan(subscription.plan, subscription.status),\n",
        "after": "          effectivePlan: getEffectiveSubscriptionPlan(subscription.plan, subscription.status, subscription ?? null),\n"
      },
      {
        "start": 2072,
        "end": 2082,
        "before": "",
        "after": "    getWatchDetails: protectedProcedure\n      .input(z.object({ slug: z.string().trim().min(1).max(255), orgSlug: z.string().trim().min(1).max(100).optional() }))\n      .query(async ({ ctx, input }) => {\n        const { webinar } = await requirePublicPublishedLegacyWebinar(ctx, input.slug, input.orgSlug);\n        const db = await getDb();\n        if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n        await course360LaunchLmsAssertPaidWebinar(db, ctx, webinar);\n        const { videoFileKey, stripePriceId, stripeProductId, stripePaymentLinkUrl, ...watch } = webinar;\n        return watch;\n      }),\n"
      },
      {
        "start": 2135,
        "end": 2137,
        "before": "",
        "after": "        await course360LaunchLmsAssertPaidWebinar(db, ctx, webinar);\n        if (Number(webinar.price ?? 0) > 0 && input.email.toLowerCase() !== ctx.user?.email?.toLowerCase()) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Use the authenticated purchasing account email for this webinar registration.\" });\n"
      },
      {
        "start": 2168,
        "end": 2169,
        "before": "",
        "after": "        await course360LaunchLmsAssertPaidWebinar(db, ctx, webinar);\n"
      },
      {
        "start": 2175,
        "end": 2176,
        "before": "",
        "after": "          if (Number(webinar.price ?? 0) > 0 && registration.email.toLowerCase() !== ctx.user?.email?.toLowerCase()) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Use your own purchasing account registration.\" });\n"
      },
      {
        "start": 2206,
        "end": 2207,
        "before": "",
        "after": "        await course360LaunchLmsAssertPaidWebinar(db, ctx, webinar);\n"
      },
      {
        "start": 3332,
        "end": 3338,
        "before": "",
        "after": "      }),\n    schoolCourses: protectedProcedure\n      .input(z.object({ orgSlug: z.string().trim().min(1).max(120).optional() }).optional())\n      .query(async ({ ctx, input }) => {\n        const orgId = await requireLegacyLearnerDashboardOrg(ctx, input?.orgSlug);\n        return getCourse360LaunchLmsSchoolCourses(ctx.user.id, orgId);\n"
      }
    ]
  },
  {
    "path": "server/orgAccountLifecycle.test.ts",
    "baselineSha256": "1623d18c57228ab7d8413dd284d33e94b7507aaff4edc2d2c9eaba9fddd92b9a",
    "approvedSha256": "29ae6f5f67d0a39381e9666b7d975e0796cadaf4b0e3d81dfe8cc533749ca919",
    "edits": [
      {
        "start": 44,
        "end": 47,
        "before": "    const source = readFileSync(new URL(\"./stripeWebhookRoutes.ts\", import.meta.url), \"utf8\");\n    expect(source.match(/\\.\\.\\.getOrgSubscriptionTrialDates\\(subscription\\)/g)?.length).toBe(6);\n    expect(source.match(/await isCurrentOrgPlatformSubscription\\(orgId, subscription\\)/g)?.length).toBe(4);\n",
        "after": "    const source = readFileSync(new URL(\"./stripeWebhookRoutes.ts\", import.meta.url), \"utf8\") + readFileSync(new URL(\"./lib/course360PaymentLedger.ts\", import.meta.url), \"utf8\");\n    expect(source.match(/\\.\\.\\.getOrgSubscriptionTrialDates\\(subscription\\)/g)?.length).toBe(3);\n    expect(source.match(/await isCurrentOrgPlatformSubscription\\(orgId, subscription\\)/g)?.length).toBe(2);\n"
      }
    ]
  },
  {
    "path": "server/organizationTransactionalEmailRouting.test.ts",
    "baselineSha256": "c56cd20d98b3942ae23553dd4f1c44d3114ca48482f337eecc3fd5f11e0fbe6f",
    "approvedSha256": "2d6149c98af7235b20b7bdb233c7ffa1151c921a480e7748d8cd0958576aee2a",
    "edits": [
      {
        "start": 5,
        "end": 6,
        "before": "const embeddedCheckoutSource = readFileSync(new URL(\"./embeddedCheckoutWebhook.ts\", import.meta.url), \"utf8\");\n",
        "after": "const embeddedCheckoutSource = readFileSync(new URL(\"./embeddedCheckoutWebhook.ts\", import.meta.url), \"utf8\") + readFileSync(new URL(\"./lib/embeddedCheckoutNotifications.ts\", import.meta.url), \"utf8\");\n"
      },
      {
        "start": 43,
        "end": 44,
        "before": "      stripeWebhookSource.indexOf(\"const router = express.Router()\"),\n",
        "after": "      stripeWebhookSource.indexOf(\"const router = express.Router()\", stripeWebhookSource.indexOf(\"async function notifyOrgAdminsOfPurchase\")) === -1 ? undefined : stripeWebhookSource.indexOf(\"const router = express.Router()\", stripeWebhookSource.indexOf(\"async function notifyOrgAdminsOfPurchase\")),\n"
      }
    ]
  },
  {
    "path": "server/quizMaker.test.ts",
    "baselineSha256": "e2014d98466dc9a417f7e8328432573a2bcd0cb69016365cf3d5df736fcf0e64",
    "approvedSha256": "de2324791447266d788084226a66014c99062a02d956af8c545a4e67b11c1130",
    "edits": [
      {
        "start": 4,
        "end": 13,
        "before": "// Mock the database module\nvi.mock(\"./db\", () => {\n  // In-memory store for quizzes\n  let quizIdCounter = 0;\n  const quizzesStore: any[] = [];\n\n  return {\n    requireOrgAdmin: () => Promise.resolve(1),\n    getDb: () => {\n      // Return a mock db object with chainable query methods\n      const mockDb = {\n        select: () => ({\n          from: (table: any) => ({\n            where: (condition: any) => ({\n              orderBy: (order: any) => {\n                // listQuizzes: return quizzes for user\n                return Promise.resolve(quizzesStore.filter((q) => !q._deleted));\n              },\n              // For single select (getQuiz, etc.)\n              then: undefined,\n            }),\n            orderBy: (order: any) => Promise.resolve(quizzesStore.filter((q) => !q._deleted)),\n          }),\n        }),\n        insert: (table: any) => ({\n          values: (data: any) => {\n            quizIdCounter++;\n            const row = { ...data, id: quizIdCounter };\n            quizzesStore.push(row);\n            return Promise.resolve([{ insertId: quizIdCounter }]);\n          },\n        }),\n        update: (table: any) => ({\n          set: (data: any) => ({\n            where: (condition: any) => {\n              // Simple mock update\n              return Promise.resolve([{ affectedRows: 1 }]);\n            },\n          }),\n        }),\n        delete: (table: any) => ({\n          where: (condition: any) => Promise.resolve([{ affectedRows: 1 }]),\n        }),\n      };\n      return mockDb;\n    },\n  };\n",
        "after": "import { configureCourse360AppCapabilityLedger } from \"./lib/course360AppCapabilities\";\nimport { course360LaunchCorrectiveRegressionDb } from \"./course360LaunchCorrectiveRegressionDb\";\nimport { course360LaunchCorrectiveSeedAuthor } from \"./course360LaunchCorrectiveRegressionFixtures\";\nlet syntheticDb: ReturnType<typeof course360LaunchCorrectiveRegressionDb>;\nvi.mock(\"./db\", async () => { const { course360LaunchCorrectiveDbExports } = await import(\"./course360LaunchCorrectiveRegressionFixtures\"); return course360LaunchCorrectiveDbExports(() => syntheticDb); });\nbeforeEach(() => {\n  syntheticDb = course360LaunchCorrectiveRegressionDb();\n  course360LaunchCorrectiveSeedAuthor(syntheticDb, 1, 1);\n  configureCourse360AppCapabilityLedger({ getDb: async () => syntheticDb, accountId: \"acct_correctiveSynthetic\", livemode: false });\n"
      }
    ]
  },
  {
    "path": "server/quizMakerFeatures.test.ts",
    "baselineSha256": "07c149513d2b6b90b7d6b4b02a11fef69ad09195ac105927420c0cef20a66452",
    "approvedSha256": "65e911718ed6e01ccdaeae4400d5755830472e25bba15dc8f691336702394074",
    "edits": [
      {
        "start": 12,
        "end": 19,
        "before": "",
        "after": "import { quizzes, quizAttempts, quizBanks, quizBankQuestions } from \"../drizzle/schema\";\nimport { course360LaunchCorrectiveQuestionBankReview } from \"./lib/course360LaunchCorrectiveQuestionBank\";\nimport { configureCourse360AppCapabilityLedger } from \"./lib/course360AppCapabilities\";\nimport { course360LaunchCorrectiveRegressionDb } from \"./course360LaunchCorrectiveRegressionDb\";\nimport { course360LaunchCorrectiveSeedAuthor } from \"./course360LaunchCorrectiveRegressionFixtures\";\nlet syntheticDb: ReturnType<typeof course360LaunchCorrectiveRegressionDb>;\n// Legacy queued content remains explicit; new authority queries never consume it.\n"
      },
      {
        "start": 20,
        "end": 22,
        "before": "",
        "after": "  let table: any, predicate: any, projection: any, maximum: number | undefined;\n  const ordering: any[] = [];\n"
      },
      {
        "start": 23,
        "end": 36,
        "before": "    from: () => chain,\n    where: () => chain,\n    orderBy: () => chain,\n    limit: () => chain,\n    set: () => chain,\n    values: () => chain,\n    then: (resolve: any) => resolve(result),\n",
        "after": "    from: (t: any) => { table = t; return chain; },\n    withProjection: (p: any) => { projection = p; return chain; },\n    where: (p: any) => { predicate = p; return chain; },\n    orderBy: (...values: any[]) => { ordering.push(...values); return chain; },\n    limit: (value: number) => { maximum = value; return chain; },\n    then: (resolve: any, reject: any) => {\n      if (!table) throw new Error(\"Corrective queued query must name its schema table\");\n      syntheticDb.seed(table, result);\n      const query = syntheticDb.select(projection).from(table).where(predicate);\n      if (ordering.length) query.orderBy(...ordering);\n      if (maximum !== undefined) query.limit(maximum);\n      return query.then(resolve, reject);\n    },\n"
      },
      {
        "start": 39,
        "end": 56,
        "before": "\nvi.mock(\"./db\", () => ({\n  requireOrgAdmin: vi.fn().mockResolvedValue(1),\n  getDb: () => Promise.resolve(mockDb),\n}));\n",
        "after": "vi.mock(\"./db\", async () => { const { course360LaunchCorrectiveDbExports } = await import(\"./course360LaunchCorrectiveRegressionFixtures\"); return ({\n  ...course360LaunchCorrectiveDbExports(() => syntheticDb),\n  getDb: async () => ({ ...syntheticDb, transaction: (work: any) => syntheticDb.transaction((tx: any) => work({ ...tx, insert: mockDb.insert, update: mockDb.update, delete: mockDb.delete })), select: (projection?: any) => ({ from: (table: any) =>\n    [quizzes, quizAttempts, quizBanks, quizBankQuestions].includes(table)\n      ? mockDb.select(projection).withProjection(projection).from(table)\n      : syntheticDb.select(projection).from(table)\n  }), insert: mockDb.insert, update: mockDb.update, delete: mockDb.delete }),\n}); });\nbeforeEach(() => {\n  syntheticDb = course360LaunchCorrectiveRegressionDb();\n  course360LaunchCorrectiveSeedAuthor(syntheticDb);\n  configureCourse360AppCapabilityLedger({ getDb: async () => syntheticDb, accountId: \"acct_correctiveSynthetic\", livemode: false });\n  mockDb.select.mockReset();\n  mockDb.insert.mockReset().mockImplementation(table => syntheticDb.insert(table));\n  mockDb.update.mockReset().mockImplementation(table => syntheticDb.update(table));\n  mockDb.delete.mockReset().mockImplementation(table => syntheticDb.delete(table));\n});\n"
      },
      {
        "start": 71,
        "end": 72,
        "before": "",
        "after": "    syntheticDb.seed(quizAttempts, [{ id: 41, quizId: 2, status: \"completed\", scorePercent: \"0\" }]);\n"
      },
      {
        "start": 73,
        "end": 74,
        "before": "      chainable([{ id: 1, orgId: 5, isPublished: true, shareToken: \"abc123\" }])\n    );\n    mockDb.insert.mockReturnValue(\n      chainable([{ insertId: 42 }])\n",
        "after": "      chainable([{ id: 1, orgId: 5, visibility: \"published\", isPublished: true, shareToken: \"abc123\", instructions: JSON.stringify([{ id: \"q1\", type: \"short_answer\", stem: \"Capital?\", points: 1, data: { acceptedAnswers: [\"Paris\"] } }]) }])\n"
      },
      {
        "start": 86,
        "end": 87,
        "before": "      answersJson: JSON.stringify([{ q: 1, a: \"Paris\" }]),\n",
        "after": "      answersJson: JSON.stringify({ q1: \"Paris\" }),\n"
      },
      {
        "start": 104,
        "end": 105,
        "before": "        answersJson: \"[]\",\n",
        "after": "        answersJson: \"{}\",\n"
      },
      {
        "start": 114,
        "end": 116,
        "before": "          { id: 1, takerName: \"Alice\", scorePct: 90, isPassed: true, startedAt: new Date() },\n          { id: 2, takerName: \"Bob\", scorePct: 60, isPassed: false, startedAt: new Date() },\n",
        "after": "          { quizId: 1, status: \"completed\", id: 1, takerName: \"Alice\", scorePct: 90, isPassed: true, startedAt: new Date() },\n          { quizId: 1, status: \"completed\", id: 2, takerName: \"Bob\", scorePct: 60, isPassed: false, startedAt: new Date() },\n"
      },
      {
        "start": 132,
        "end": 135,
        "before": "          { scorePct: 90, isPassed: true, timeTakenSeconds: 60 },\n          { scorePct: 70, isPassed: true, timeTakenSeconds: 120 },\n          { scorePct: 40, isPassed: false, timeTakenSeconds: 90 },\n",
        "after": "          { quizId: 1, status: \"completed\", scorePercent: \"90\", passed: true, timeSpentSeconds: 60 },\n          { quizId: 1, status: \"completed\", scorePercent: \"70\", passed: true, timeSpentSeconds: 120 },\n          { quizId: 1, status: \"completed\", scorePercent: \"40\", passed: false, timeSpentSeconds: 90 },\n"
      },
      {
        "start": 157,
        "end": 157,
        "before": "    mockDb.update.mockReturnValue(chainable(undefined));\n",
        "after": ""
      },
      {
        "start": 175,
        "end": 176,
        "before": "",
        "after": "        orgId: 5, shareToken: \"abc123\", visibility: \"published\", isPublished: true,\n"
      },
      {
        "start": 217,
        "end": 218,
        "before": "        instructions: JSON.stringify([{ id: \"q1\", type: \"multiple_choice\", stem: \"Q1\" }]),\n",
        "after": "        instructions: JSON.stringify([{ id: \"q1\", type: \"mcq\", stem: \"Q1\", data: { choices: [{ id: \"a\", text: \"A\", correct: true }] } }]),\n"
      },
      {
        "start": 261,
        "end": 262,
        "before": "        instructions: JSON.stringify([{ id: \"q1\", type: \"multiple_choice\", stem: \"Q1\" }]),\n",
        "after": "        instructions: JSON.stringify([{ id: \"q1\", type: \"mcq\", stem: \"Q1\", data: { choices: [{ id: \"a\", text: \"A\", correct: true }] } }]),\n"
      },
      {
        "start": 280,
        "end": 283,
        "before": "    mockDb.insert.mockReset();\n    mockDb.update.mockReset();\n    mockDb.delete.mockReset();\n",
        "after": "    mockDb.insert.mockClear();\n    mockDb.update.mockClear();\n    mockDb.delete.mockClear();\n"
      },
      {
        "start": 330,
        "end": 331,
        "before": "",
        "after": "      .mockReturnValueOnce(chainable([]))\n"
      },
      {
        "start": 332,
        "end": 332,
        "before": "    mockDb.insert.mockReturnValue(chainable([{ insertId: 88 }]));\n    mockDb.update.mockReturnValue(chainable(undefined));\n",
        "after": ""
      },
      {
        "start": 363,
        "end": 364,
        "before": "      .mockReturnValueOnce(chainable([{ id: 88 }]));\n    mockDb.update.mockReturnValue(chainable(undefined));\n    mockDb.delete.mockReturnValue(chainable(undefined));\n    mockDb.insert.mockReturnValue(chainable([{ insertId: 99 }]));\n",
        "after": "      .mockReturnValueOnce(chainable([{ id: 88, orgId: 5, bankId: 10, sourceQuizId: 1, sourceQuestionId: \"q1\" }]));\n"
      },
      {
        "start": 365,
        "end": 368,
        "before": "",
        "after": "    syntheticDb.seed(quizBankQuestions, [{ id: 88, orgId: 5, bankId: 10, sourceQuizId: 1, sourceQuestionId: \"q1\", questionText: \"Previous authored question\" }]);\n    const proposed = { id: \"q1\", type: \"mcq\", stem: \"Updated question\", image: { url: \"https://cdn.example.com/updated-stem.png\", alt: \"Updated stem image\" }, data: { choices: [{ id: \"a\", text: \"Updated answer\", correct: true, imageUrl: \"https://cdn.example.com/updated-answer.png\" }] } };\n    const reviewHash = course360LaunchCorrectiveQuestionBankReview({ quizId: 1, bankId: 10, question: proposed, existing: syntheticDb.rows(quizBankQuestions)[0], choices: [], tags: [], folderId: null, tagIds: [] });\n"
      },
      {
        "start": 375,
        "end": 376,
        "before": "",
        "after": "      mergeApprovals: [{ questionId: \"q1\", reviewHash }],\n"
      },
      {
        "start": 440,
        "end": 443,
        "before": "          { answersJson: JSON.stringify({ q1: [\"b\"], q2: true }) },   // correct, correct\n          { answersJson: JSON.stringify({ q1: [\"a\"], q2: true }) },   // incorrect, correct\n          { answersJson: JSON.stringify({ q1: [\"b\"], q2: false }) },  // correct, incorrect\n",
        "after": "          { quizId: 1, status: \"completed\", answersJson: JSON.stringify({ q1: [\"b\"], q2: true }) },   // correct, correct\n          { quizId: 1, status: \"completed\", answersJson: JSON.stringify({ q1: [\"a\"], q2: true }) },   // incorrect, correct\n          { quizId: 1, status: \"completed\", answersJson: JSON.stringify({ q1: [\"b\"], q2: false }) },  // correct, incorrect\n"
      },
      {
        "start": 520,
        "end": 522,
        "before": "          { answersJson: \"invalid json{{{\" },\n          { answersJson: JSON.stringify({ q1: [\"a\"] }) },\n",
        "after": "          { quizId: 1, status: \"completed\", answersJson: \"invalid json{{{\" },\n          { quizId: 1, status: \"completed\", answersJson: JSON.stringify({ q1: [\"a\"] }) },\n"
      },
      {
        "start": 535,
        "end": 537,
        "before": "    mockDb.select.mockReturnValue(chainable([{ id: 1, userId: 10, orgId: 0 }]));\n",
        "after": "    course360LaunchCorrectiveSeedAuthor(syntheticDb, 999, 5);\n    mockDb.select.mockReturnValue(chainable([{ id: 1, userId: 10, orgId: 6 }]));\n"
      },
      {
        "start": 542,
        "end": 543,
        "before": "    ).rejects.toThrow(\"You do not have access to this quiz\");\n",
        "after": "    ).rejects.toThrow(\"Quiz is not owned by the explicitly selected school\");\n"
      }
    ]
  },
  {
    "path": "server/quizMakerPublish.test.ts",
    "baselineSha256": "ac0611d8f55f2926a5b1f41bd66fcc1daafbdc7b344fc520841e143f570b302a",
    "approvedSha256": "3428be43699772b8c01eac811e4d133e7c6082e8a0e43f6e693a483af7bce59f",
    "edits": [
      {
        "start": 4,
        "end": 8,
        "before": "// In-memory store for quizzes\n",
        "after": "import { quizzes } from \"../drizzle/schema\";\nimport { configureCourse360AppCapabilityLedger } from \"./lib/course360AppCapabilities\";\nimport { course360LaunchCorrectiveRegressionDb } from \"./course360LaunchCorrectiveRegressionDb\";\nimport { course360LaunchCorrectiveSeedAuthor } from \"./course360LaunchCorrectiveRegressionFixtures\";\n"
      },
      {
        "start": 9,
        "end": 12,
        "before": "const quizzesStore: any[] = [];\n\nvi.mock(\"./db\", () => {\n  return {\n    requireOrgAdmin: () => Promise.resolve(1),\n    getOrgIdForUserWithFallback: () => Promise.resolve(1),\n    getDb: () => {\n      const mockDb = {\n        select: () => ({\n          from: (table: any) => ({\n            where: (condition: any) => {\n              // Return matching quizzes based on the mock store\n              // For getPublishStatus and publish/unpublish, return the quiz by ID\n              const result = quizzesStore.filter((q) => !q._deleted);\n              const promiseLike = {\n                orderBy: () => Promise.resolve(result),\n                limit: () => Promise.resolve(result),\n                then: (resolve: any) => resolve(result),\n                [Symbol.toStringTag]: \"Promise\",\n              };\n              return promiseLike;\n            },\n            orderBy: () => Promise.resolve(quizzesStore.filter((q) => !q._deleted)),\n          }),\n        }),\n        insert: (table: any) => ({\n          values: (data: any) => {\n            quizIdCounter++;\n            const row = { ...data, id: quizIdCounter, isPublished: false, shareToken: null, publishedAt: null };\n            quizzesStore.push(row);\n            return Promise.resolve([{ insertId: quizIdCounter }]);\n          },\n        }),\n        update: (table: any) => ({\n          set: (data: any) => ({\n            where: (condition: any) => {\n              // Apply update to the first quiz in store\n              if (quizzesStore.length > 0) {\n                Object.assign(quizzesStore[0], data);\n              }\n              return Promise.resolve([{ affectedRows: 1 }]);\n            },\n          }),\n        }),\n        delete: (table: any) => ({\n          where: (condition: any) => Promise.resolve([{ affectedRows: 1 }]),\n        }),\n      };\n      return mockDb;\n    },\n  };\n});\n",
        "after": "let quizzesStore: any[] = [];\nlet syntheticDb: ReturnType<typeof course360LaunchCorrectiveRegressionDb>;\nvi.mock(\"./db\", async () => { const { course360LaunchCorrectiveDbExports } = await import(\"./course360LaunchCorrectiveRegressionFixtures\"); return course360LaunchCorrectiveDbExports(() => syntheticDb); });\n"
      },
      {
        "start": 45,
        "end": 49,
        "before": "",
        "after": "    syntheticDb = course360LaunchCorrectiveRegressionDb();\n    course360LaunchCorrectiveSeedAuthor(syntheticDb, 1, 1);\n    configureCourse360AppCapabilityLedger({ getDb: async () => syntheticDb, accountId: \"acct_correctiveSynthetic\", livemode: false });\n    quizzesStore = syntheticDb.rows(quizzes);\n"
      },
      {
        "start": 57,
        "end": 59,
        "before": "      slug: \"northwind\",\n      isActive: true,\n      customDomain: null,\n      domainVerificationStatus: null,\n      createdBy: 1,\n",
        "after": "      visibility: \"published\",\n      legacyCreatedBy: 1,\n"
      },
      {
        "start": 62,
        "end": 64,
        "before": "      passingScore: 70,\n      timeLimit: null,\n",
        "after": "      legacyPassingScore: 70,\n      timeLimitSeconds: null,\n"
      },
      {
        "start": 65,
        "end": 68,
        "before": "      shuffleQuestions: false,\n      shuffleAnswers: false,\n      showFeedbackImmediately: true,\n",
        "after": "      legacyShuffleQuestions: false,\n      legacyShuffleAnswers: false,\n      legacyShowFeedbackImmediately: true,\n"
      },
      {
        "start": 83,
        "end": 85,
        "before": "",
        "after": "      // Preserve the legacy 16-character saved credential; new credentials use stronger entropy.\n      quizzesStore[0].shareToken = \"1234567890abcdef\";\n"
      }
    ]
  },
  {
    "path": "server/quizMakerRouter.ts",
    "baselineSha256": "71ff1b1327a46020d7e7b660de4b9a97c5a934fe71da909254ab26c97ca99efa",
    "approvedSha256": "a80b10dc49ee898115cc2aac895ae92e7dd7202a657d7ead0542102b8091e700",
    "edits": [
      {
        "start": 5,
        "end": 6,
        "before": "",
        "after": "import { course360LaunchCorrectiveQuestionBankReview } from \"./lib/course360LaunchCorrectiveQuestionBank\";\n"
      },
      {
        "start": 41,
        "end": 42,
        "before": "    .select({ plan: orgSubscriptions.plan, status: orgSubscriptions.status })\n",
        "after": "    .select()\n"
      },
      {
        "start": 48,
        "end": 49,
        "before": "    canUseMockExams: canUseMockExamSubscription(subscription.plan, subscription.status),\n",
        "after": "    canUseMockExams: canUseMockExamSubscription(subscription.plan, subscription.status, subscription ?? null),\n"
      },
      {
        "start": 172,
        "end": 173,
        "before": "function mapQuestionBankType(question: SerializedQuizQuestion) {\n",
        "after": "function mapQuestionBankType(question: SerializedQuizQuestion): NonNullable<typeof quizBankQuestions.$inferInsert[\"questionType\"]> {\n"
      },
      {
        "start": 1485,
        "end": 1487,
        "before": "",
        "after": "      previewMerge: z.boolean().optional(),\n      mergeApprovals: z.array(z.object({ questionId: z.string(), reviewHash: z.string().regex(/^[a-f0-9]{64}$/) })).optional(),\n"
      },
      {
        "start": 1540,
        "end": 1557,
        "before": "      const existingCopies = await db.select({ id: quizBankQuestions.id }).from(quizBankQuestions).where(and(eq(quizBankQuestions.orgId, quiz.orgId), eq(quizBankQuestions.bankId, bank.id), eq(quizBankQuestions.sourceQuizId, quiz.id), inArray(quizBankQuestions.sourceQuestionId, selectedQuestions.map(q => String(q.id)))));\n      if (existingCopies.length) throw new TRPCError({ code: \"CONFLICT\", message: \"Existing Question Bank content is retained; preview and approve a merge before resynchronizing these questions.\" });\n",
        "after": "      return db.transaction(async tx => {\n      // Serialize canonical source writers and pin review to the saved current quiz and bank.\n      const [lockedBank] = await tx.select().from(quizBanks).where(and(eq(quizBanks.id, bank.id), eq(quizBanks.orgId, quiz.orgId))).limit(1).for(\"update\");\n      const [lockedQuiz] = await tx.select().from(quizzes).where(and(eq(quizzes.id, quiz.id), eq(quizzes.orgId, quiz.orgId))).limit(1).for(\"update\");\n      if (!lockedBank || !lockedQuiz || lockedQuiz.instructions !== quiz.instructions) throw new TRPCError({ code: \"CONFLICT\", message: \"Saved quiz or bank changed; reopen the merge preview.\" });\n      const reviews = [];\n      for (const question of selectedQuestions) {\n        const [existing] = await tx.select().from(quizBankQuestions).where(and(eq(quizBankQuestions.orgId, quiz.orgId), eq(quizBankQuestions.bankId, bank.id), eq(quizBankQuestions.sourceQuizId, quiz.id), eq(quizBankQuestions.sourceQuestionId, String(question.id)))).limit(1).for(\"update\");\n        if (!existing) continue;\n        const choices = await tx.select().from(quizAnswerChoices).where(eq(quizAnswerChoices.questionId, existing.id)).orderBy(asc(quizAnswerChoices.id)).for(\"update\");\n        const tags = await tx.select().from(quizQuestionTags).where(eq(quizQuestionTags.questionId, existing.id)).orderBy(asc(quizQuestionTags.tagId)).for(\"update\");\n        const reviewHash = course360LaunchCorrectiveQuestionBankReview({ quizId: quiz.id, bankId: bank.id, question, existing, choices, tags, folderId: input.folderId ?? null, tagIds: input.tagIds });\n        reviews.push({ questionId: String(question.id), reviewHash, existing, choices, tags, proposed: question });\n        if (!input.previewMerge && !input.mergeApprovals?.some(approval => approval.questionId === String(question.id) && approval.reviewHash === reviewHash)) throw new TRPCError({ code: \"CONFLICT\", message: \"Existing Question Bank content is retained; previewMerge and explicitly approve its exact reviewHash before resynchronizing.\" });\n      }\n      if (input.previewMerge) return { exportedCount: 0, updatedCount: 0, bankId: bank.id, mergeReview: reviews };\n\n"
      },
      {
        "start": 1561,
        "end": 1562,
        "before": "        const values = {\n",
        "after": "        const values: typeof quizBankQuestions.$inferInsert = {\n"
      },
      {
        "start": 1586,
        "end": 1600,
        "before": "        const [existingQuestion] = question.id\n          ? await db.select({ id: quizBankQuestions.id })\n            .from(quizBankQuestions)\n            .where(and(\n              eq(quizBankQuestions.orgId, quiz.orgId),\n              eq(quizBankQuestions.bankId, bank.id),\n              eq(quizBankQuestions.sourceQuizId, quiz.id),\n              eq(quizBankQuestions.sourceQuestionId, question.id),\n            ))\n            .limit(1)\n          : [];\n        if (existingQuestion) throw new TRPCError({ code: \"CONFLICT\", message: \"This Question Bank already contains a copy of this native question. Existing bank edits, choices and tags are retained. A reviewed merge is required before resynchronizing.\" });\n        const questionId = existingQuestion?.id ?? (await db.insert(quizBankQuestions).values(values)).insertId;\n\n        exportedCount++;\n",
        "after": "        const existingQuestion = reviews.find(review => review.questionId === String(question.id))?.existing;\n        let questionId: number;\n        if (existingQuestion) {\n          questionId = existingQuestion.id;\n          await tx.update(quizBankQuestions).set(values).where(and(eq(quizBankQuestions.id, questionId), eq(quizBankQuestions.orgId, quiz.orgId), eq(quizBankQuestions.bankId, bank.id)));\n          await tx.delete(quizAnswerChoices).where(eq(quizAnswerChoices.questionId, questionId));\n          await tx.delete(quizQuestionTags).where(eq(quizQuestionTags.questionId, questionId));\n          updatedCount++;\n        } else {\n          const [header] = await tx.insert(quizBankQuestions).values(values);\n          questionId = Number(header.insertId);\n          if (!Number.isSafeInteger(questionId) || questionId < 1) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\", message: \"Question Bank insert did not return its canonical identity.\" });\n          exportedCount++;\n        }\n"
      },
      {
        "start": 1602,
        "end": 1603,
        "before": "          await db.insert(quizAnswerChoices).values(choices.map((choice) => ({ ...choice, questionId })));\n",
        "after": "          await tx.insert(quizAnswerChoices).values(choices.map((choice) => ({ ...choice, questionId })));\n"
      },
      {
        "start": 1605,
        "end": 1606,
        "before": "          await db.insert(quizQuestionTags).values(input.tagIds.map((tagId) => ({ questionId, tagId })));\n",
        "after": "          await tx.insert(quizQuestionTags).values(input.tagIds.map((tagId) => ({ questionId, tagId })));\n"
      },
      {
        "start": 1610,
        "end": 1611,
        "before": "        await db.update(quizBanks)\n",
        "after": "        await tx.update(quizBanks)\n"
      },
      {
        "start": 1616,
        "end": 1617,
        "before": "",
        "after": "      });\n"
      }
    ]
  },
  {
    "path": "server/routers.ts",
    "baselineSha256": "16e5c4ccc0d8ecdd0af21750a22158a9397b8bb1203f2746fb88b59760279dd2",
    "approvedSha256": "6981d72a3e3d969bf3139776b0fceadacf4b0e0da9492a5748e99513324802a0",
    "edits": [
      {
        "start": 94,
        "end": 95,
        "before": "import { eq, sql, and, or, ne } from \"drizzle-orm\";\n",
        "after": "import { eq, sql, and, or, ne, gt } from \"drizzle-orm\";\n"
      },
      {
        "start": 125,
        "end": 128,
        "before": "import { getSessionCookieOptions } from \"./_core/cookies\";\n",
        "after": "import { getSessionCookieOptions, clearCourse360SessionCookies } from \"./_core/cookies\";\nimport { revokeCourse360UserSessionsInTransaction, issueCourse360AuthToken, issueCourse360AuthTokenInTransaction, lockCourse360AuthUser } from \"./lib/course360LaunchAuth\";\nimport { course360LaunchPaidToolsQuizLicenseProcedures } from \"./lib/course360LaunchPaidToolsLicense\";\n"
      },
      {
        "start": 191,
        "end": 195,
        "before": "",
        "after": "import { course360LaunchTenantOrgDto, course360LaunchTenantUserDto, course360LaunchTenantSubscriptionDto, course360LaunchTenantReadOrg, course360LaunchTenantPlatform, course360LaunchTenantExactAdmin, course360LaunchTenantIdentityGuard, course360LaunchTenantOwnerGuard, course360LaunchTenantLinkToken, course360LaunchTenantLinkRecipient, course360LaunchTenantRecipientAdmin } from \"./lib/course360LaunchTenantSecurity\";\nimport { course360LaunchCorrectiveLockUsers, course360LaunchCorrectivePlatformTarget, course360LaunchCorrectiveIdentityGuard, course360LaunchCorrectiveSchoolAuthority, course360LaunchCorrectiveAcceptLink } from \"./lib/course360LaunchCorrectiveSecurity\";\nimport { course360LaunchTenantInviteExisting, course360LaunchTenantAcceptInvitation, course360LaunchTenantReviewInvitation } from \"./lib/course360LaunchTenantInvitations\";\n\n"
      },
      {
        "start": 229,
        "end": 232,
        "before": "const orgAdminProcedure = protectedProcedure.use(({ ctx, next }) => {\n  if (!([\"site_owner\", \"site_admin\", \"org_super_admin\", \"org_admin\"] as string[]).includes(ctx.user.role)) {\n    throw new TRPCError({ code: \"FORBIDDEN\", message: \"Organization admin access required\" });\n  }\n",
        "after": "const orgAdminProcedure = protectedProcedure.use(async ({ ctx, next }) => {\n  // Persisted membership, not a globally promoted user role, grants school authority.\n  await requireOrgAdmin(ctx.user.id, ctx.user.role);\n"
      },
      {
        "start": 647,
        "end": 650,
        "before": "    me: publicProcedure.query((opts) => opts.ctx.user),\n    logout: publicProcedure.mutation(({ ctx }) => {\n      const cookieOptions = getSessionCookieOptions(ctx.req);\n      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });\n",
        "after": "    me: publicProcedure.query((opts) => course360LaunchTenantUserDto(opts.ctx.user ?? undefined)),\n    logout: publicProcedure.mutation(async ({ ctx }) => {\n      await clearCourse360SessionCookies(ctx.req, ctx.res);\n"
      },
      {
        "start": 697,
        "end": 698,
        "before": "        return updated[0];\n",
        "after": "        return course360LaunchTenantUserDto(updated[0]);\n"
      },
      {
        "start": 802,
        "end": 803,
        "before": "    list: adminProcedure.query(() => getAllUsers()),\n",
        "after": "    list: adminProcedure.query(async () => (await getAllUsers()).map(course360LaunchTenantUserDto)),\n"
      },
      {
        "start": 817,
        "end": 818,
        "before": "        ...u,\n",
        "after": "        ...course360LaunchTenantUserDto(u),\n"
      },
      {
        "start": 822,
        "end": 823,
        "before": "    get: adminProcedure.input(z.object({ id: z.number() })).query(({ input }) => getUserById(input.id)),\n",
        "after": "    get: adminProcedure.input(z.object({ id: z.number() })).query(async ({ input }) => course360LaunchTenantUserDto(await getUserById(input.id))),\n"
      },
      {
        "start": 858,
        "end": 859,
        "before": "        return newUser;\n",
        "after": "        return course360LaunchTenantUserDto(newUser);\n"
      },
      {
        "start": 891,
        "end": 897,
        "before": "      .mutation(({ input }) => updateUserRole(input.userId, input.role)),\n",
        "after": "      .mutation(({ input, ctx }) => updateUserRole(input.userId, input.role, async tx => {\n        const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.userId]);\n        const actor = locked.get(ctx.user.id)!;\n        if (actor.role !== \"site_owner\") throw new TRPCError({ code: \"FORBIDDEN\", message: \"Only the site owner can change this role.\" });\n        course360LaunchCorrectivePlatformTarget(actor, locked.get(input.userId)!, input.role);\n      })),\n"
      },
      {
        "start": 904,
        "end": 914,
        "before": "      .mutation(({ input }) => { const { userId, ...data } = input; return updateUser(userId, data); }),\n",
        "after": "      .mutation(async ({ input, ctx }) => {\n        const target = await getUserById(input.userId);\n        if (!target) throw new TRPCError({ code: \"NOT_FOUND\" });\n        course360LaunchTenantOwnerGuard(ctx.user, target.role, input.role);\n        const { userId, ...data } = input;\n        return updateUser(userId, data, async tx => {\n          const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, userId]);\n          course360LaunchCorrectivePlatformTarget(locked.get(ctx.user.id)!, locked.get(userId)!, data.role);\n        });\n      }),\n"
      },
      {
        "start": 937,
        "end": 941,
        "before": "      .mutation(async ({ input }) => {\n",
        "after": "      .mutation(async ({ input, ctx }) => {\n        const target = await getUserById(input.userId);\n        if (!target) throw new TRPCError({ code: \"NOT_FOUND\" });\n        course360LaunchTenantOwnerGuard(ctx.user, target.role);\n"
      },
      {
        "start": 946,
        "end": 952,
        "before": "        await db.update(usersTable).set({ passwordHash }).where(eq(usersTable.id, input.userId));\n",
        "after": "        await db.transaction(async tx => {\n            const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.userId]);\n            course360LaunchCorrectivePlatformTarget(locked.get(ctx.user.id)!, locked.get(input.userId)!);\n            await revokeCourse360UserSessionsInTransaction(tx, input.userId);\n            await tx.update(usersTable).set({ passwordHash, resetToken: null, resetTokenExpiry: null }).where(eq(usersTable.id, input.userId));\n          });\n"
      },
      {
        "start": 1007,
        "end": 1008,
        "before": "      .mutation(async ({ input }) => {\n",
        "after": "      .mutation(async ({ input, ctx }) => {\n"
      },
      {
        "start": 1010,
        "end": 1031,
        "before": "        const { users: usersTable } = await import(\"../drizzle/schema\");\n        let updated = 0;\n        for (const userId of input.userIds) {\n          if (input.role) {\n            await db.update(usersTable).set({ role: input.role }).where(eq(usersTable.id, userId));\n          }\n          if (input.orgId) {\n            const orgRole = input.orgRole ?? \"member\";\n            const existing = await getOrgMember(input.orgId, userId);\n            if (existing) {\n              await updateOrgMemberRole(input.orgId, userId, orgRole);\n            } else {\n              await addOrgMember(input.orgId, userId, orgRole);\n",
        "after": "        const addedMembers: number[] = [];\n        await db.transaction(async tx => {\n          const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, ...input.userIds]);\n          const actor = locked.get(ctx.user.id)!;\n          // Validate the whole exact-target batch before any credential write.\n          for (const userId of input.userIds) course360LaunchCorrectivePlatformTarget(actor, locked.get(userId)!, input.role);\n          if (input.orgId) await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, input.orgId)).limit(1).for(\"update\");\n          for (const userId of [...new Set(input.userIds)].sort((a, b) => a - b)) {\n            const target = locked.get(userId)!;\n            if (input.orgId) {\n              const orgRole = input.orgRole ?? \"member\";\n              const existing = await tx.select({ id: orgMembers.id }).from(orgMembers).where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, userId))).for(\"update\");\n              if (existing.length) await tx.update(orgMembers).set({ role: orgRole }).where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, userId)));\n              else {\n                await tx.insert(orgMembers).values({ orgId: input.orgId, userId, role: orgRole, memberSubRole: \"basic_member\" });\n                addedMembers.push(userId);\n              }\n            }\n            if (input.role && target.role !== input.role) {\n              await revokeCourse360UserSessionsInTransaction(tx, userId);\n              await tx.update(users).set({ role: input.role }).where(eq(users.id, userId));\n"
      },
      {
        "start": 1033,
        "end": 1039,
        "before": "          updated++;\n",
        "after": "        });\n        if (input.orgId && addedMembers.length) {\n          const orgId = input.orgId;\n          import(\"./zapierRouter\").then(({ dispatchZapierEvent }) => {\n            for (const userId of addedMembers) dispatchZapierEvent(orgId, \"new_member\", { user_id: userId, org_id: orgId, role: input.orgRole ?? \"member\", member_sub_role: \"basic_member\", joined_at: new Date().toISOString() });\n          }).catch(() => {});\n"
      },
      {
        "start": 1040,
        "end": 1041,
        "before": "",
        "after": "        const updated = input.userIds.length;\n"
      },
      {
        "start": 1064,
        "end": 1065,
        "before": "    myOrgs: protectedProcedure.query(({ ctx }) => getOrgsByUserId(ctx.user.id)),\n",
        "after": "    myOrgs: protectedProcedure.query(async ({ ctx }) => Promise.all((await getOrgsByUserId(ctx.user.id)).filter(org => org.isActive).map(org => course360LaunchTenantReadOrg(ctx.user, org)))),\n"
      },
      {
        "start": 1076,
        "end": 1077,
        "before": "        .where(eq(orgMembers.userId, ctx.user.id));\n",
        "after": "        .where(and(eq(orgMembers.userId, ctx.user.id), eq(organizations.isActive, true)));\n"
      },
      {
        "start": 1085,
        "end": 1087,
        "before": "            org: match.org,\n",
        "after": "            org: course360LaunchTenantOrgDto(match.org, match.role),\n            cmeEnabled: Boolean(match.org.cmeEnabled),\n"
      },
      {
        "start": 1089,
        "end": 1090,
        "before": "              ? { ...subscription, effectivePlan: getEffectiveSubscriptionPlan(subscription.plan, subscription.status) }\n",
        "after": "              ? { ...course360LaunchTenantSubscriptionDto(subscription), effectivePlan: getEffectiveSubscriptionPlan(subscription.plan, subscription.status, subscription ?? null) }\n"
      },
      {
        "start": 1118,
        "end": 1119,
        "before": "              // Use the user's highest role from their own orgs\n              const ROLE_PRIORITY_LINK: Record<string, number> = {\n                org_super_admin: 100, org_admin: 90, sub_admin: 70,\n                instructor: 60, group_manager: 50, group_member: 40, member: 20, user: 10,\n              };\n              const sortedRows = [...rows].sort((a, b) => (ROLE_PRIORITY_LINK[b.role] ?? 0) - (ROLE_PRIORITY_LINK[a.role] ?? 0));\n              const userRole = sortedRows[0]?.role ?? \"org_admin\";\n              const subscription = await getOrgSubscription(subdomainOrgData.id);\n",
        "after": "              // A link is a relationship, not foreign membership, paid access, or an admin grant.\n"
      },
      {
        "start": 1120,
        "end": 1125,
        "before": "                org: subdomainOrgData,\n                role: userRole as \"org_super_admin\" | \"org_admin\" | \"site_owner\" | \"site_admin\" | \"sub_admin\" | \"instructor\" | \"member\" | \"user\",\n                subscription: subscription\n                  ? { ...subscription, effectivePlan: getEffectiveSubscriptionPlan(subscription.plan, subscription.status) }\n                  : null,\n",
        "after": "                org: course360LaunchTenantOrgDto(subdomainOrgData, \"member\"),\n                role: \"member\" as const,\n                subscription: null,\n                linkedContext: true,\n                permissions: { branding: true, administer: false, contentAccess: false },\n"
      },
      {
        "start": 1129,
        "end": 1130,
        "before": "",
        "after": "        return null; // Never fall back to a different school for an explicit foreign slug.\n"
      },
      {
        "start": 1145,
        "end": 1147,
        "before": "      const best = sorted[0];\n",
        "after": "      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);\n      const best = rows.find(r => r.org.id === activeOrgId) ?? sorted[0];\n"
      },
      {
        "start": 1149,
        "end": 1150,
        "before": "        org: best.org,\n",
        "after": "        org: course360LaunchTenantOrgDto(best.org, best.role),\n"
      },
      {
        "start": 1152,
        "end": 1153,
        "before": "          ? { ...subscription, effectivePlan: getEffectiveSubscriptionPlan(subscription.plan, subscription.status) }\n",
        "after": "          ? { ...course360LaunchTenantSubscriptionDto(subscription), effectivePlan: getEffectiveSubscriptionPlan(subscription.plan, subscription.status, subscription ?? null) }\n"
      },
      {
        "start": 1172,
        "end": 1173,
        "before": "",
        "after": "        await course360LaunchTenantExactAdmin(ctx.user, activeOrgId);\n"
      },
      {
        "start": 1245,
        "end": 1246,
        "before": "      if (existing.length > 0) return existing[0];\n",
        "after": "      if (existing.length > 0) return course360LaunchTenantReadOrg(ctx.user, existing[0]);\n"
      },
      {
        "start": 1258,
        "end": 1259,
        "before": "      return newOrg;\n",
        "after": "      return newOrg ? course360LaunchTenantReadOrg(ctx.user, newOrg) : null;\n"
      },
      {
        "start": 1266,
        "end": 1269,
        "before": "",
        "after": "        const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);\n        if (!activeOrgId) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Select an authorized school.\" });\n        await course360LaunchTenantExactAdmin(ctx.user, activeOrgId);\n"
      },
      {
        "start": 1273,
        "end": 1274,
        "before": "          .where(eq(orgMembers.userId, ctx.user.id))\n",
        "after": "          .where(and(eq(orgMembers.userId, ctx.user.id), eq(orgMembers.orgId, activeOrgId)))\n"
      },
      {
        "start": 1291,
        "end": 1294,
        "before": "",
        "after": "        const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);\n        if (!activeOrgId) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Select an authorized school.\" });\n        await course360LaunchTenantExactAdmin(ctx.user, activeOrgId);\n"
      },
      {
        "start": 1298,
        "end": 1299,
        "before": "          .where(eq(orgMembers.userId, ctx.user.id))\n",
        "after": "          .where(and(eq(orgMembers.userId, ctx.user.id), eq(orgMembers.orgId, activeOrgId)))\n"
      },
      {
        "start": 1318,
        "end": 1321,
        "before": "",
        "after": "        const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);\n        if (!activeOrgId) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Select an authorized school.\" });\n        await course360LaunchTenantExactAdmin(ctx.user, activeOrgId);\n"
      },
      {
        "start": 1325,
        "end": 1326,
        "before": "          .where(eq(orgMembers.userId, ctx.user.id))\n",
        "after": "          .where(and(eq(orgMembers.userId, ctx.user.id), eq(orgMembers.orgId, activeOrgId)))\n"
      },
      {
        "start": 1339,
        "end": 1341,
        "before": "    get: protectedProcedure.input(z.object({ id: z.number() })).query(({ input }) => getOrgById(input.id)),\n    getBySlug: protectedProcedure.input(z.object({ slug: z.string() })).query(({ input }) => getOrgBySlug(input.slug)),\n",
        "after": "    get: protectedProcedure.input(z.object({ id: z.number() })).query(async ({ input, ctx }) => course360LaunchTenantReadOrg(ctx.user, await getOrgById(input.id))),\n    getBySlug: protectedProcedure.input(z.object({ slug: z.string() })).query(async ({ input, ctx }) => course360LaunchTenantReadOrg(ctx.user, await getOrgBySlug(input.slug))),\n"
      },
      {
        "start": 1363,
        "end": 1366,
        "before": "",
        "after": "      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);\n      if (!activeOrgId) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Select an authorized school.\" });\n      await course360LaunchTenantExactAdmin(ctx.user, activeOrgId);\n"
      },
      {
        "start": 1373,
        "end": 1374,
        "before": "        .where(eq(orgMembers.userId, ctx.user.id))\n",
        "after": "        .where(and(eq(orgMembers.userId, ctx.user.id), eq(orgMembers.orgId, activeOrgId)))\n"
      },
      {
        "start": 1397,
        "end": 1400,
        "before": "",
        "after": "      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);\n      if (!activeOrgId) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Select an authorized school.\" });\n      await course360LaunchTenantExactAdmin(ctx.user, activeOrgId);\n"
      },
      {
        "start": 1404,
        "end": 1405,
        "before": "        .where(eq(orgMembers.userId, ctx.user.id))\n",
        "after": "        .where(and(eq(orgMembers.userId, ctx.user.id), eq(orgMembers.orgId, activeOrgId)))\n"
      },
      {
        "start": 1461,
        "end": 1462,
        "before": "",
        "after": "        await course360LaunchTenantExactAdmin(ctx.user, input.orgId);\n"
      },
      {
        "start": 1466,
        "end": 1467,
        "before": "          .where(eq(orgMembers.orgId, input.orgId))\n",
        "after": "          .where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, ctx.user.id)))\n"
      },
      {
        "start": 1487,
        "end": 1488,
        "before": "",
        "after": "        await course360LaunchTenantExactAdmin(ctx.user, input.orgId);\n"
      },
      {
        "start": 1493,
        "end": 1494,
        "before": "            .where(eq(orgMembers.orgId, input.orgId)).limit(1);\n",
        "after": "            .where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, ctx.user.id))).limit(1);\n"
      },
      {
        "start": 1507,
        "end": 1508,
        "before": "",
        "after": "        await course360LaunchTenantExactAdmin(ctx.user, input.orgId);\n"
      },
      {
        "start": 1513,
        "end": 1514,
        "before": "            .where(eq(orgMembers.orgId, input.orgId)).limit(1);\n",
        "after": "            .where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, ctx.user.id))).limit(1);\n"
      },
      {
        "start": 1536,
        "end": 1537,
        "before": "        return rows[0] ? { ...rows[0], org } : null;\n",
        "after": "        return rows[0] ? { ...rows[0], org: course360LaunchTenantOrgDto(org, \"member\") } : null;\n"
      },
      {
        "start": 1720,
        "end": 1721,
        "before": "        return org;\n",
        "after": "        return org ? course360LaunchTenantOrgDto(org, ctx.user.role) : null;\n"
      },
      {
        "start": 1752,
        "end": 1753,
        "before": "          .where(eq(orgMembers.userId, ctx.user.id)).limit(1);\n",
        "after": "          .where(and(eq(orgMembers.userId, ctx.user.id), eq(orgMembers.orgId, input.orgId))).limit(1);\n"
      },
      {
        "start": 1763,
        "end": 1764,
        "before": "",
        "after": "        await course360LaunchTenantExactAdmin(ctx.user, input.orgId);\n"
      },
      {
        "start": 1768,
        "end": 1769,
        "before": "          .where(eq(orgMembers.userId, ctx.user.id)).limit(1);\n",
        "after": "          .where(and(eq(orgMembers.userId, ctx.user.id), eq(orgMembers.orgId, input.orgId))).limit(1);\n"
      },
      {
        "start": 1817,
        "end": 1818,
        "before": "",
        "after": "        await course360LaunchTenantExactAdmin(ctx.user, input.orgId);\n"
      },
      {
        "start": 1820,
        "end": 1821,
        "before": "        return members.map((m, i) => ({ ...m, user: users[i] }));\n",
        "after": "        return members.map((m, i) => ({ ...m, user: course360LaunchTenantUserDto(users[i]) }));\n"
      },
      {
        "start": 1828,
        "end": 1837,
        "before": "",
        "after": "      inviteExisting: orgAdminProcedure\n        .input(z.object({ orgId: z.number().int().positive(), userId: z.number().int().positive(), role: z.enum([\"org_super_admin\", \"org_admin\", \"member\", \"user\"]).default(\"member\"), memberSubRole: z.enum([\"basic_member\", \"instructor\", \"group_manager\", \"group_member\"]).optional() }))\n        .mutation(({ ctx, input }) => course360LaunchTenantInviteExisting(ctx.user, input)),\n      reviewInvitation: protectedProcedure\n        .input(z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }))\n        .query(({ ctx, input }) => course360LaunchTenantReviewInvitation(ctx.user, input.token)),\n      acceptInvitation: protectedProcedure\n        .input(z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) }))\n        .mutation(({ ctx, input }) => course360LaunchTenantAcceptInvitation(ctx.user, input.token)),\n"
      },
      {
        "start": 1855,
        "end": 1856,
        "before": "",
        "after": "          await course360LaunchTenantExactAdmin(ctx.user, input.orgId);\n"
      },
      {
        "start": 1864,
        "end": 1866,
        "before": "",
        "after": "            const targetMembership = await getOrgMember(input.orgId, input.userId);\n            if (targetMembership?.role === \"org_super_admin\" && membership.role !== \"org_super_admin\") throw new TRPCError({ code: \"FORBIDDEN\", message: \"Only a school super admin can change another super admin's membership.\" });\n"
      },
      {
        "start": 1869,
        "end": 1877,
        "before": "          const { and: andOp } = await import(\"drizzle-orm\");\n          await db2.update(orgMembers).set({ role: input.role, ...(input.memberSubRole !== undefined ? { memberSubRole: input.memberSubRole } : {}) }).where(\n            andOp(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, input.userId))\n          );\n",
        "after": "          await db2.transaction(async tx => {\n            const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.userId]);\n            const actor = locked.get(ctx.user.id)!;\n            const authority = await course360LaunchCorrectiveSchoolAuthority(tx, actor, input.orgId, input.userId);\n            const targetMembership = authority.targetMemberships.find(row => row.orgId === input.orgId);\n            if (!course360LaunchTenantPlatform(actor.role) && (input.role === \"org_super_admin\" || targetMembership?.role === \"org_super_admin\") && authority.callerMembership?.role !== \"org_super_admin\") throw new TRPCError({ code: \"FORBIDDEN\", message: \"Only a school super admin can change super admin membership.\" });\n            await tx.update(orgMembers).set({ role: input.role, ...(input.memberSubRole !== undefined ? { memberSubRole: input.memberSubRole } : {}) }).where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, input.userId)));\n          });\n"
      },
      {
        "start": 1886,
        "end": 1887,
        "before": "",
        "after": "          await course360LaunchTenantExactAdmin(ctx.user, input.orgId);\n"
      },
      {
        "start": 1892,
        "end": 1894,
        "before": "",
        "after": "            const targetMembership = await getOrgMember(input.orgId, input.userId);\n            if (targetMembership?.role === \"org_super_admin\" && membership.role !== \"org_super_admin\") throw new TRPCError({ code: \"FORBIDDEN\", message: \"Only a school super admin can remove another super admin's membership.\" });\n"
      },
      {
        "start": 1895,
        "end": 1905,
        "before": "          await removeOrgMember(input.orgId, input.userId);\n",
        "after": "          const db2 = await getDb();\n          if (!db2) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n          await db2.transaction(async tx => {\n            const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.userId]);\n            const actor = locked.get(ctx.user.id)!;\n            const authority = await course360LaunchCorrectiveSchoolAuthority(tx, actor, input.orgId, input.userId);\n            const targetMembership = authority.targetMemberships.find(row => row.orgId === input.orgId);\n            if (!course360LaunchTenantPlatform(actor.role) && targetMembership?.role === \"org_super_admin\" && authority.callerMembership?.role !== \"org_super_admin\") throw new TRPCError({ code: \"FORBIDDEN\", message: \"Only a school super admin can remove another super admin's membership.\" });\n            await tx.delete(orgMembers).where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, input.userId)));\n          });\n"
      },
      {
        "start": 1927,
        "end": 1928,
        "before": "",
        "after": "          await course360LaunchTenantExactAdmin(ctx.user, input.orgId);\n"
      },
      {
        "start": 1992,
        "end": 1993,
        "before": "          console.log(\"[createAndAdd] START\", { orgId: input.orgId, email: input.email, name: input.name, role: input.role, callerRole: ctx.user.role, callerId: ctx.user.id });\n",
        "after": "          await course360LaunchTenantExactAdmin(ctx.user, input.orgId);\n"
      },
      {
        "start": 1995,
        "end": 1996,
        "before": "            if (!membership) { console.log(\"[createAndAdd] FORBIDDEN: caller not member of org\"); throw new TRPCError({ code: \"FORBIDDEN\" }); }\n",
        "after": "            if (!membership) throw new TRPCError({ code: \"FORBIDDEN\" });\n"
      },
      {
        "start": 1998,
        "end": 1998,
        "before": "              console.log(\"[createAndAdd] FORBIDDEN: cannot assign org_super_admin\");\n",
        "after": ""
      },
      {
        "start": 2001,
        "end": 2007,
        "before": "          const existing = await getUserByEmail(input.email);\n          console.log(\"[createAndAdd] existing user?\", existing ? `yes id=${existing.id}` : \"no\");\n",
        "after": "          const email = input.email.trim().toLowerCase();\n          const existing = await getUserByEmail(email);\n          if (input.courseIds?.length) {\n            const schoolCourses = await getCoursesByOrg(input.orgId);\n            if (input.courseIds.some(id => !schoolCourses.some(course => course.id === id))) throw new TRPCError({ code: \"FORBIDDEN\", message: \"A selected course does not belong to this organization.\" });\n          }\n"
      },
      {
        "start": 2012,
        "end": 2013,
        "before": "              const orgRole = input.role === \"org_super_admin\" ? \"org_super_admin\" : input.role === \"org_admin\" ? \"org_admin\" : \"member\";\n              await addOrgMember(input.orgId, existing.id, orgRole, ctx.user.id, input.memberSubRole);\n              if (orgRole === \"org_admin\" || orgRole === \"org_super_admin\") await grantTeachificSchoolAccess(existing.id);\n            } else {\n              console.log(\"[createAndAdd] user already a member, skipping addOrgMember\");\n",
        "after": "              throw new TRPCError({ code: \"CONFLICT\", message: \"This email belongs to an existing identity. Ask the identity owner to accept a school invitation; do not choose a password or attach the identity by email. Platform support can assist with a consent-verified invitation.\" });\n"
      },
      {
        "start": 2015,
        "end": 2015,
        "before": "            console.log(\"[createAndAdd] creating new user...\");\n",
        "after": ""
      },
      {
        "start": 2018,
        "end": 2021,
        "before": "            await createManualUser({ openId, name: input.name, email: input.email, loginMethod: \"email\", role: \"user\", passwordHash });\n            const newUser = await getUserByEmail(input.email);\n            console.log(\"[createAndAdd] newUser after createManualUser:\", newUser ? `id=${newUser.id}` : \"NOT FOUND\");\n            if (!newUser) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\", message: \"Failed to create user\" });\n",
        "after": "            await createManualUser({ openId, name: input.name, email, loginMethod: \"email\", role: \"user\", passwordHash, emailVerified: false });\n            const newUser = await getUserByEmail(email);\n            if (!newUser || newUser.openId !== openId) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\", message: \"Failed to create user\" });\n"
      },
      {
        "start": 2023,
        "end": 2023,
        "before": "            console.log(\"[createAndAdd] calling addOrgMember\", { orgId: input.orgId, userId, orgRole });\n",
        "after": ""
      },
      {
        "start": 2024,
        "end": 2024,
        "before": "            console.log(\"[createAndAdd] addOrgMember done\");\n",
        "after": ""
      },
      {
        "start": 2044,
        "end": 2045,
        "before": "",
        "after": "          await course360LaunchTenantExactAdmin(ctx.user, input.orgId);\n"
      },
      {
        "start": 2049,
        "end": 2052,
        "before": "",
        "after": "          if (!await getOrgMember(input.orgId, input.userId)) throw new TRPCError({ code: \"FORBIDDEN\", message: \"The user must be a member of this organization.\" });\n          const schoolCourses = await getCoursesByOrg(input.orgId);\n          if (!schoolCourses.some(course => course.id === input.courseId)) throw new TRPCError({ code: \"FORBIDDEN\", message: \"The course must belong to this organization.\" });\n"
      },
      {
        "start": 2078,
        "end": 2079,
        "before": "",
        "after": "          await course360LaunchTenantExactAdmin(ctx.user, input.orgId);\n"
      },
      {
        "start": 2095,
        "end": 2096,
        "before": "            organization.domainStatus,\n",
        "after": "            organization.domainVerificationStatus,\n"
      },
      {
        "start": 2103,
        "end": 2104,
        "before": "                if (!existingMember) await addOrgMember(input.orgId, existing.id, orgRole, ctx.user.id, u.memberSubRole);\n",
        "after": "                if (!existingMember) throw new Error(\"Existing identity requires owner-accepted invitation; no automatic attachment by email.\");\n"
      },
      {
        "start": 2110,
        "end": 2112,
        "before": "                const resetToken = requiresPasswordSetup ? nanoid(48) : undefined;\n                const resetTokenExpiry = requiresPasswordSetup\n                  ? new Date(Date.now() + 24 * 60 * 60 * 1000)\n                  : undefined;\n",
        "after": "                // Raw setup credentials are delivered only, never stored on users.\n                let resetToken: string | undefined;\n"
      },
      {
        "start": 2121,
        "end": 2122,
        "before": "                  emailVerified: !requiresPasswordSetup,\n                  resetToken,\n                  resetTokenExpiry,\n",
        "after": "                  emailVerified: false,\n"
      },
      {
        "start": 2124,
        "end": 2125,
        "before": "                if (!newUser) throw new Error(\"Failed to create user\");\n",
        "after": "                if (!newUser || newUser.openId !== openId) throw new Error(\"Failed to safely create user\");\n"
      },
      {
        "start": 2128,
        "end": 2129,
        "before": "",
        "after": "                if (requiresPasswordSetup) resetToken = await issueCourse360AuthToken({ userId: newUser.id, purpose: \"setup_password\", ttlMs: 86400000 });\n"
      },
      {
        "start": 2134,
        "end": 2135,
        "before": "                    html: resetPasswordHtml(u.name, setupUrl),\n",
        "after": "                    htmlBody: resetPasswordHtml(u.name, setupUrl),\n"
      },
      {
        "start": 2157,
        "end": 2158,
        "before": "",
        "after": "          await course360LaunchTenantExactAdmin(ctx.user, input.orgId);\n"
      },
      {
        "start": 2168,
        "end": 2169,
        "before": "",
        "after": "          await course360LaunchTenantIdentityGuard(ctx.user, input.userId, input.orgId, \"password\");\n"
      },
      {
        "start": 2173,
        "end": 2178,
        "before": "          await db2.update(users).set({ passwordHash, emailVerified: true }).where(eq(users.id, input.userId));\n",
        "after": "          await db2.transaction(async tx => {\n            await course360LaunchCorrectiveIdentityGuard(tx, ctx.user.id, input.userId, input.orgId, \"password\", false);\n            await revokeCourse360UserSessionsInTransaction(tx, input.userId);\n            await tx.update(users).set({ passwordHash, resetToken: null, resetTokenExpiry: null }).where(eq(users.id, input.userId));\n          });\n"
      },
      {
        "start": 2197,
        "end": 2198,
        "before": "          subscription ? getEffectiveSubscriptionPlan(subscription.plan, subscription.status) : \"free\",\n",
        "after": "          subscription ? getEffectiveSubscriptionPlan(subscription.plan, subscription.status, subscription ?? null) : \"free\",\n"
      },
      {
        "start": 2216,
        "end": 2217,
        "before": "",
        "after": "        await course360LaunchTenantExactAdmin(ctx.user, input.orgId);\n"
      },
      {
        "start": 2231,
        "end": 2232,
        "before": "          subscription ? getEffectiveSubscriptionPlan(subscription.plan, subscription.status) : \"free\",\n",
        "after": "          subscription ? getEffectiveSubscriptionPlan(subscription.plan, subscription.status, subscription ?? null) : \"free\",\n"
      },
      {
        "start": 2292,
        "end": 2294,
        "before": "          .where(eq(organizations.ownerId, ctx.user.id));\n        return owned.map(r => ({ ...r.org, memberRole: \"site_owner\" as string }));\n",
        "after": "          .where(and(eq(organizations.ownerId, ctx.user.id), eq(organizations.isActive, true)));\n        return owned.map(r => ({ ...course360LaunchTenantOrgDto(r.org, ctx.user.role), memberRole: \"site_owner\" as string }));\n"
      },
      {
        "start": 2303,
        "end": 2304,
        "before": "",
        "after": "            eq(organizations.isActive, true),\n"
      },
      {
        "start": 2310,
        "end": 2311,
        "before": "      return rows.map(r => ({ ...r.org, memberRole: r.role as string }));\n",
        "after": "      return rows.map(r => ({ ...course360LaunchTenantOrgDto(r.org, r.role), memberRole: r.role as string }));\n"
      },
      {
        "start": 2330,
        "end": 2331,
        "before": "",
        "after": "        await course360LaunchTenantExactAdmin(ctx.user, input.orgId);\n"
      },
      {
        "start": 2391,
        "end": 2392,
        "before": "",
        "after": "          await course360LaunchTenantExactAdmin(ctx.user, input.primaryOrgId);\n"
      },
      {
        "start": 2439,
        "end": 2441,
        "before": "",
        "after": "          await course360LaunchTenantRecipientAdmin(targetUser.id, linkedOrg.id);\n          if (linkedOrg.id === input.primaryOrgId) throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Choose a different school to link.\" });\n"
      },
      {
        "start": 2458,
        "end": 2459,
        "before": "          const token = nanoid(48);\n",
        "after": "          const token = `${nanoid(48)}.r${targetUser.id}`;\n"
      },
      {
        "start": 2464,
        "end": 2465,
        "before": "            inviteToken: token,\n",
        "after": "            inviteToken: course360LaunchTenantLinkToken(token),\n"
      },
      {
        "start": 2487,
        "end": 2488,
        "before": "            .where(and(eq(orgLinks.inviteToken, input.token), eq(orgLinks.status, \"pending\")))\n",
        "after": "            .where(and(eq(orgLinks.inviteToken, course360LaunchTenantLinkToken(input.token)), eq(orgLinks.status, \"pending\")))\n"
      },
      {
        "start": 2494,
        "end": 2501,
        "before": "          // Verify the accepting user is an admin of the linked org\n          const membership = await db\n            .select({ role: orgMembers.role })\n            .from(orgMembers)\n            .where(and(eq(orgMembers.orgId, link.linkedOrgId), eq(orgMembers.userId, ctx.user.id)))\n            .limit(1);\n          const role = membership[0]?.role;\n          const isSiteAdmin = ctx.user.role === \"site_owner\" || ctx.user.role === \"site_admin\";\n          if (!isSiteAdmin && role !== \"org_admin\" && role !== \"org_super_admin\") {\n            throw new TRPCError({ code: \"FORBIDDEN\", message: \"You must be an admin of the linked organization to accept\" });\n          }\n          await db\n            .update(orgLinks)\n            .set({ status: \"accepted\", acceptedByUserId: ctx.user.id })\n                        .where(eq(orgLinks.id, link.id));\n          return { ok: true };\n",
        "after": "          const recipientId = course360LaunchTenantLinkRecipient(link.inviteToken);\n          if (recipientId !== null && recipientId !== ctx.user.id) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Sign in as the invitation recipient to accept this link.\" });\n          await course360LaunchTenantRecipientAdmin(ctx.user.id, link.linkedOrgId);\n          const initiator = await getUserById(link.initiatedByUserId);\n          if (!initiator) throw new TRPCError({ code: \"FORBIDDEN\", message: \"The source administrator is no longer available.\" });\n          await course360LaunchTenantExactAdmin(initiator, link.primaryOrgId);\n          return db.transaction(tx => course360LaunchCorrectiveAcceptLink(tx, ctx.user.id, link));\n"
      },
      {
        "start": 2505,
        "end": 2506,
        "before": "",
        "after": "          await course360LaunchTenantExactAdmin(ctx.user, input.orgId);\n"
      },
      {
        "start": 3763,
        "end": 3764,
        "before": "    listUsers: adminProcedure.query(() => getAllUsers()),\n",
        "after": "    listUsers: adminProcedure.query(async () => (await getAllUsers()).map(course360LaunchTenantUserDto)),\n"
      },
      {
        "start": 3775,
        "end": 3779,
        "before": "      .mutation(async ({ input }) => {\n",
        "after": "      .mutation(async ({ input, ctx }) => {\n        const target = await getUserById(input.userId);\n        if (!target) throw new TRPCError({ code: \"NOT_FOUND\" });\n        course360LaunchTenantOwnerGuard(ctx.user, target.role, input.role);\n"
      },
      {
        "start": 3780,
        "end": 3784,
        "before": "        await updateUser(userId, data);\n",
        "after": "        await updateUser(userId, data, async tx => {\n          const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, userId]);\n          course360LaunchCorrectivePlatformTarget(locked.get(ctx.user.id)!, locked.get(userId)!, data.role);\n        });\n"
      },
      {
        "start": 3948,
        "end": 3949,
        "before": "",
        "after": "        if ((orgAdmin.role === \"site_owner\" || orgAdmin.role === \"site_admin\") && ctx.user.role !== \"site_owner\") throw new TRPCError({ code: \"FORBIDDEN\", message: \"Cannot impersonate another admin\" });\n"
      },
      {
        "start": 4021,
        "end": 4022,
        "before": "          // Upgrade to org super admin if needed\n          if (existingUsers[0].role === \"user\") {\n            await db2.update(usersTable).set({ role: \"org_super_admin\", name: input.adminName }).where(eqOp(usersTable.id, adminUserId));\n          }\n",
        "after": "          throw new TRPCError({ code: \"CONFLICT\", message: \"Existing identities must consent to school ownership. Use the verified school claim flow or a consent-verified platform support process; email alone cannot establish ownership.\" });\n"
      },
      {
        "start": 4250,
        "end": 4251,
        "before": "          user: userList[i] ?? null,\n",
        "after": "          user: course360LaunchTenantUserDto(userList[i]),\n"
      },
      {
        "start": 4312,
        "end": 4313,
        "before": "",
        "after": "    ...course360LaunchPaidToolsQuizLicenseProcedures,\n"
      },
      {
        "start": 4316,
        "end": 4317,
        "before": "      return { ...status.access, role: status.access.tier, orgId: status.orgId, platformSupport: status.platformSupport, reason: status.reason };\n",
        "after": "      return { ...status.access, userId: ctx.user.id, role: status.access.tier, orgId: status.orgId, platformSupport: status.platformSupport, reason: status.reason };\n"
      }
    ]
  },
  {
    "path": "server/routers/adminUserRouter.ts",
    "baselineSha256": "15bf2c2a4d9bb0df49cb6f4135afb9646318365e347cb1ba25a393ce73014147",
    "approvedSha256": "1160b2f3c82ac9e91c75a90f24a8ad55e962dfa49cfcff12caffb28a217e3190",
    "edits": [
      {
        "start": 25,
        "end": 26,
        "before": "",
        "after": "import { revokeCourse360UserSessionsInTransaction, issueCourse360AuthToken, lockCourse360AuthUser } from \"../lib/course360LaunchAuth\";\n"
      },
      {
        "start": 66,
        "end": 68,
        "before": "",
        "after": "import { course360LaunchTenantIdentityGuard, course360LaunchTenantOwnerGuard } from \"../lib/course360LaunchTenantSecurity\";\nimport { course360LaunchCorrectiveLockUsers, course360LaunchCorrectivePlatformTarget, course360LaunchCorrectiveIdentityGuard, course360LaunchCorrectiveSchoolAuthority } from \"../lib/course360LaunchCorrectiveSecurity\";\n"
      },
      {
        "start": 91,
        "end": 98,
        "before": "",
        "after": "async function course360LaunchTenantAdminTarget(ctx: { user: { id: number; role: string } }, userId: number, nextRole?: string) {\n  const db = await getDb();\n  if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n  const [target] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId)).limit(1);\n  if (!target) throw new TRPCError({ code: \"NOT_FOUND\", message: \"User not found\" });\n  course360LaunchTenantOwnerGuard(ctx.user, target.role, nextRole);\n}\n"
      },
      {
        "start": 410,
        "end": 411,
        "before": "",
        "after": "      await course360LaunchTenantAdminTarget(ctx, input.userId, input.role);\n"
      },
      {
        "start": 415,
        "end": 420,
        "before": "        await db.update(users).set({ isPremium: true }).where(eq(users.id, input.userId));\n",
        "after": "        await db.transaction(async tx => {\n          const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.userId]);\n          course360LaunchCorrectivePlatformTarget(locked.get(ctx.user.id)!, locked.get(input.userId)!);\n          await tx.update(users).set({ isPremium: true }).where(eq(users.id, input.userId));\n        });\n"
      },
      {
        "start": 427,
        "end": 434,
        "before": "      await db.update(users).set({ role: input.role as any }).where(eq(users.id, input.userId));\n",
        "after": "      await db.transaction(async tx => {\n        const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.userId]);\n        const current = locked.get(input.userId)!;\n        course360LaunchCorrectivePlatformTarget(locked.get(ctx.user.id)!, current, input.role);\n        if (current.role !== input.role) await revokeCourse360UserSessionsInTransaction(tx, input.userId);\n        await tx.update(users).set({ role: input.role as any }).where(eq(users.id, input.userId));\n      });\n"
      },
      {
        "start": 442,
        "end": 443,
        "before": "",
        "after": "      await course360LaunchTenantAdminTarget(ctx, input.userId, \"member\");\n"
      },
      {
        "start": 446,
        "end": 451,
        "before": "        await db.update(users).set({ isPremium: false }).where(eq(users.id, input.userId));\n",
        "after": "        await db.transaction(async tx => {\n          const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.userId]);\n          course360LaunchCorrectivePlatformTarget(locked.get(ctx.user.id)!, locked.get(input.userId)!);\n          await tx.update(users).set({ isPremium: false }).where(eq(users.id, input.userId));\n        });\n"
      },
      {
        "start": 453,
        "end": 461,
        "before": "      // Revert to base member role\n      await db.update(users).set({ role: \"member\" }).where(eq(users.id, input.userId));\n",
        "after": "      // Revert to base member role; unchanged roles preserve every session/link.\n      await db.transaction(async tx => {\n        const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.userId]);\n        const current = locked.get(input.userId)!;\n        course360LaunchCorrectivePlatformTarget(locked.get(ctx.user.id)!, current, \"member\");\n        if (current.role !== \"member\") await revokeCourse360UserSessionsInTransaction(tx, input.userId);\n        await tx.update(users).set({ role: \"member\" }).where(eq(users.id, input.userId));\n      });\n"
      },
      {
        "start": 471,
        "end": 472,
        "before": "",
        "after": "      await course360LaunchTenantAdminTarget(ctx, input.userId, input.role);\n"
      },
      {
        "start": 478,
        "end": 485,
        "before": "      await db.update(users).set({ role: input.role as any }).where(eq(users.id, input.userId));\n",
        "after": "      await db.transaction(async tx => {\n        const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.userId]);\n        const current = locked.get(input.userId)!;\n        course360LaunchCorrectivePlatformTarget(locked.get(ctx.user.id)!, current, input.role);\n        if (current.role !== input.role) await revokeCourse360UserSessionsInTransaction(tx, input.userId);\n        await tx.update(users).set({ role: input.role as any }).where(eq(users.id, input.userId));\n      });\n"
      },
      {
        "start": 506,
        "end": 515,
        "before": "      const { db } = await requireActiveOrgUserMembership(ctx, userId);\n",
        "after": "      const { db, orgId } = await requireActiveOrgUserMembership(ctx, userId);\n      await course360LaunchTenantIdentityGuard(ctx.user, userId, orgId, \"profile\");\n      if (fields.email !== undefined) {\n        const [current] = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).limit(1);\n        if (fields.email.trim().toLowerCase() !== current?.email?.trim().toLowerCase()) {\n          await course360LaunchTenantIdentityGuard(ctx.user, userId, orgId, \"email\");\n          fields.email = fields.email.trim().toLowerCase();\n        } else delete fields.email;\n      }\n"
      },
      {
        "start": 519,
        "end": 527,
        "before": "      if (fields.email !== undefined) updateData.email = fields.email;\n",
        "after": "      if (fields.email !== undefined) {\n        updateData.email = fields.email;\n        updateData.emailVerified = false;\n        updateData.emailVerificationToken = null;\n        updateData.emailVerificationExpiry = null;\n        updateData.resetToken = null;\n        updateData.resetTokenExpiry = null;\n      }\n"
      },
      {
        "start": 534,
        "end": 549,
        "before": "      await db.update(users).set(updateData).where(eq(users.id, userId));\n",
        "after": "      await db.transaction(async tx => {\n        const { target } = await course360LaunchCorrectiveIdentityGuard(tx, ctx.user.id, userId, orgId, \"profile\");\n        if (updateData.email !== undefined && updateData.email === target.email?.trim().toLowerCase()) {\n          delete updateData.email;\n          delete updateData.emailVerified;\n          delete updateData.emailVerificationToken;\n          delete updateData.emailVerificationExpiry;\n          delete updateData.resetToken;\n          delete updateData.resetTokenExpiry;\n        } else if (updateData.email !== undefined) {\n          await course360LaunchCorrectiveIdentityGuard(tx, ctx.user.id, userId, orgId, \"email\");\n        }\n        if (updateData.email !== undefined) await revokeCourse360UserSessionsInTransaction(tx, userId);\n        await tx.update(users).set(updateData).where(eq(users.id, userId));\n      });\n"
      },
      {
        "start": 560,
        "end": 561,
        "before": "      const resetToken = randomBytes(32).toString(\"hex\");\n      const resetExpiry = new Date(Date.now() + 3600_000); // 1 hour\n      await db.update(users).set({ resetToken, resetTokenExpiry: resetExpiry }).where(eq(users.id, user.id));\n",
        "after": "      const resetToken = await issueCourse360AuthToken({ userId: user.id, purpose: \"reset_password\", ttlMs: 3600_000 });\n"
      },
      {
        "start": 580,
        "end": 581,
        "before": "      await sendEmailViaOrg({\n",
        "after": "      const sent = await sendEmailViaOrg({\n"
      },
      {
        "start": 585,
        "end": 586,
        "before": "",
        "after": "      if (!sent) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"The recovery message could not be delivered. Check this school's email configuration and retry; do not replace a shared identity's password.\" });\n"
      },
      {
        "start": 593,
        "end": 595,
        "before": "      const { db } = await requireActiveOrgUserMembership(ctx, input.userId);\n",
        "after": "      const { db, orgId } = await requireActiveOrgUserMembership(ctx, input.userId);\n      await course360LaunchTenantIdentityGuard(ctx.user, input.userId, orgId, \"password\");\n"
      },
      {
        "start": 598,
        "end": 603,
        "before": "      await db.update(users).set({ passwordHash, emailVerified: true, resetToken: null, resetTokenExpiry: null }).where(eq(users.id, input.userId));\n",
        "after": "      await db.transaction(async tx => {\n        await course360LaunchCorrectiveIdentityGuard(tx, ctx.user.id, input.userId, orgId, \"password\");\n        await revokeCourse360UserSessionsInTransaction(tx, input.userId);\n        await tx.update(users).set({ passwordHash, resetToken: null, resetTokenExpiry: null }).where(eq(users.id, input.userId));\n      });\n"
      },
      {
        "start": 1211,
        "end": 1221,
        "before": "      const { db } = await requireActiveOrgUserMembership(ctx, input.userId);\n      await db.insert(userEmailAliases).values({\n        userId: input.userId,\n        email: input.email,\n        label: input.label,\n        source: \"admin_added\",\n",
        "after": "      const { db, orgId } = await requireActiveOrgUserMembership(ctx, input.userId);\n      await course360LaunchTenantIdentityGuard(ctx.user, input.userId, orgId, \"email\");\n      await db.transaction(async tx => {\n        await course360LaunchCorrectiveIdentityGuard(tx, ctx.user.id, input.userId, orgId, \"email\");\n        await tx.insert(userEmailAliases).values({\n          userId: input.userId,\n          email: input.email,\n          label: input.label,\n          source: \"admin_added\",\n        });\n"
      },
      {
        "start": 1233,
        "end": 1239,
        "before": "      await requireActiveOrgUserMembership(ctx, alias.userId);\n      await db.delete(userEmailAliases).where(eq(userEmailAliases.id, input.aliasId));\n",
        "after": "      const { orgId } = await requireActiveOrgUserMembership(ctx, alias.userId);\n      await course360LaunchTenantIdentityGuard(ctx.user, alias.userId, orgId, \"email\");\n      await db.transaction(async tx => {\n        await course360LaunchCorrectiveIdentityGuard(tx, ctx.user.id, alias.userId, orgId, \"email\");\n        await tx.delete(userEmailAliases).where(and(eq(userEmailAliases.id, input.aliasId), eq(userEmailAliases.userId, alias.userId)));\n      });\n"
      },
      {
        "start": 1280,
        "end": 1282,
        "before": "",
        "after": "      await course360LaunchTenantAdminTarget(ctx, input.primaryUserId);\n      await course360LaunchTenantAdminTarget(ctx, input.secondaryUserId);\n"
      },
      {
        "start": 1297,
        "end": 1325,
        "before": "      // Transfer enrollments from secondary to primary\n      await db.update(lmsEnrollments).set({ userId: input.primaryUserId }).where(and(eq(lmsEnrollments.userId, input.secondaryUserId), eq(lmsEnrollments.orgId, orgId)));\n      // Transfer certificates\n      await db.update(lmsCertificates).set({ userId: input.primaryUserId }).where(and(eq(lmsCertificates.userId, input.secondaryUserId), eq(lmsCertificates.orgId, orgId)));\n      // Transfer org memberships (skip duplicates)\n      const primaryOrgs = await db.select({ orgId: orgMembers.orgId }).from(orgMembers).where(eq(orgMembers.userId, input.primaryUserId));\n      const primaryOrgIds = new Set(primaryOrgs.map(o => o.orgId));\n      const secondaryOrgs = await db.select().from(orgMembers).where(eq(orgMembers.userId, input.secondaryUserId));\n      for (const om of secondaryOrgs) {\n        if (!primaryOrgIds.has(om.orgId)) {\n          await db.update(orgMembers).set({ userId: input.primaryUserId }).where(eq(orgMembers.id, om.id));\n        } else {\n          await db.delete(orgMembers).where(eq(orgMembers.id, om.id));\n",
        "after": "      await db.transaction(async tx => {\n        const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.primaryUserId, input.secondaryUserId]);\n        const actor = locked.get(ctx.user.id)!;\n        course360LaunchCorrectivePlatformTarget(actor, locked.get(input.primaryUserId)!);\n        course360LaunchCorrectivePlatformTarget(actor, locked.get(input.secondaryUserId)!);\n        // Lock both identities before school/membership checks. A concurrent\n        // second-school attach or target elevation must not race this transfer.\n        await course360LaunchCorrectiveSchoolAuthority(tx, actor, orgId, input.primaryUserId);\n        const currentMemberships = await tx.select({ orgId: orgMembers.orgId, userId: orgMembers.userId }).from(orgMembers).where(or(eq(orgMembers.userId, input.primaryUserId), eq(orgMembers.userId, input.secondaryUserId))).for(\"update\");\n        if (currentMemberships.some(row => row.orgId !== orgId) || ![input.primaryUserId, input.secondaryUserId].every(id => currentMemberships.some(row => row.userId === id && row.orgId === orgId))) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Accounts shared with another school cannot be merged here.\" });\n        const currentEnrollments = await tx.select({ orgId: lmsEnrollments.orgId }).from(lmsEnrollments).where(or(eq(lmsEnrollments.userId, input.primaryUserId), eq(lmsEnrollments.userId, input.secondaryUserId))).for(\"update\");\n        const currentCertificates = await tx.select({ orgId: lmsCertificates.orgId }).from(lmsCertificates).where(or(eq(lmsCertificates.userId, input.primaryUserId), eq(lmsCertificates.userId, input.secondaryUserId))).for(\"update\");\n        if ([...currentEnrollments, ...currentCertificates].some(row => row.orgId !== orgId)) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Cross-school account data cannot be merged.\" });\n        await revokeCourse360UserSessionsInTransaction(tx, input.secondaryUserId);\n        // Transfer enrollments from secondary to primary\n        await tx.update(lmsEnrollments).set({ userId: input.primaryUserId }).where(and(eq(lmsEnrollments.userId, input.secondaryUserId), eq(lmsEnrollments.orgId, orgId)));\n        // Transfer certificates\n        await tx.update(lmsCertificates).set({ userId: input.primaryUserId }).where(and(eq(lmsCertificates.userId, input.secondaryUserId), eq(lmsCertificates.orgId, orgId)));\n        // Transfer org memberships (skip duplicates)\n        const primaryOrgs = await tx.select({ orgId: orgMembers.orgId }).from(orgMembers).where(eq(orgMembers.userId, input.primaryUserId));\n        const primaryOrgIds = new Set(primaryOrgs.map(o => o.orgId));\n        const secondaryOrgs = await tx.select().from(orgMembers).where(eq(orgMembers.userId, input.secondaryUserId));\n        for (const om of secondaryOrgs) {\n          if (!primaryOrgIds.has(om.orgId)) {\n            await tx.update(orgMembers).set({ userId: input.primaryUserId }).where(eq(orgMembers.id, om.id));\n          } else {\n            await tx.delete(orgMembers).where(eq(orgMembers.id, om.id));\n          }\n"
      },
      {
        "start": 1326,
        "end": 1339,
        "before": "      }\n      // Add secondary email as alias\n      const [secondary] = await db.select({ email: users.email }).from(users).where(eq(users.id, input.secondaryUserId)).limit(1);\n      if (secondary?.email) {\n        const [existingAlias] = await db.select({ id: userEmailAliases.id }).from(userEmailAliases)\n          .where(and(eq(userEmailAliases.userId, input.primaryUserId), eq(userEmailAliases.email, secondary.email)))\n          .limit(1);\n        if (!existingAlias) {\n          await db.insert(userEmailAliases).values({\n            userId: input.primaryUserId,\n            email: secondary.email,\n            source: \"account_merge\",\n          });\n",
        "after": "        // Add secondary email as alias\n        const [secondary] = await tx.select({ email: users.email }).from(users).where(eq(users.id, input.secondaryUserId)).limit(1);\n        if (secondary?.email) {\n          const [existingAlias] = await tx.select({ id: userEmailAliases.id }).from(userEmailAliases)\n            .where(and(eq(userEmailAliases.userId, input.primaryUserId), eq(userEmailAliases.email, secondary.email)))\n            .limit(1);\n          if (!existingAlias) {\n            await tx.insert(userEmailAliases).values({\n              userId: input.primaryUserId,\n              email: secondary.email,\n              source: \"account_merge\",\n            });\n          }\n"
      },
      {
        "start": 1340,
        "end": 1348,
        "before": "      }\n      // Soft-delete secondary user by clearing sensitive fields\n      await db.update(users).set({\n        email: `merged-${input.secondaryUserId}@deleted.invalid`,\n        name: `[Merged into ${input.primaryUserId}]`,\n        passwordHash: null,\n        resetToken: null,\n      } as any).where(eq(users.id, input.secondaryUserId));\n",
        "after": "        // Soft-delete secondary user by clearing sensitive fields\n        await tx.update(users).set({\n          email: `merged-${input.secondaryUserId}@deleted.invalid`,\n          name: `[Merged into ${input.primaryUserId}]`,\n          passwordHash: null,\n          resetToken: null,\n        } as any).where(eq(users.id, input.secondaryUserId));\n      });\n"
      }
    ]
  },
  {
    "path": "server/routers/downloadsRouter.ts",
    "baselineSha256": "3d41d2bb53ae06f5e34000ea2e4f5ddb507e9c07ac72950a6815cf64dab90516",
    "approvedSha256": "4e68ffb30c75ef29b347d50e07f245f7f9b163b9547626331c849680336c1e98",
    "edits": [
      {
        "start": 1,
        "end": 4,
        "before": "",
        "after": "import type { TrpcContext } from \"../_core/context\";\nimport { course360LaunchCorrectiveLegacyField, course360LaunchCorrectiveLegacyString, course360LaunchCorrectiveLegacyBoolean } from \"../lib/course360LaunchCorrectiveLegacyFields\";\nimport { course360LaunchCorrectiveDownloadCheckout, course360LaunchCorrectiveDigitalBundleCheckout } from \"../lib/course360LaunchCorrectiveCommerce\";\n"
      },
      {
        "start": 29,
        "end": 30,
        "before": "import { couponIsRedeemableForTarget } from \"../lib/couponTargeting\";\n",
        "after": "import { couponIsRedeemableForTarget, couponIsRedeemableForCheckout } from \"../lib/couponTargeting\";\n"
      },
      {
        "start": 31,
        "end": 34,
        "before": "",
        "after": "import { hasCourse360SourceEntitlement } from \"../lib/course360HostedCheckoutEntitlements\";\nimport { requireCourse360LaunchSchoolCommerceLearner } from \"../lib/course360LaunchSchoolCommerce\";\nimport { course360LaunchSchoolCommercePublicProduct, course360LaunchSchoolCommerceProtectedFiles } from \"../lib/course360LaunchSchoolCommerceDelivery\";\n"
      },
      {
        "start": 110,
        "end": 111,
        "before": "      return { products, total: countResult[0]?.count ?? 0 };\n",
        "after": "      return { products: products.map(course360LaunchSchoolCommercePublicProduct), total: countResult[0]?.count ?? 0 };\n"
      },
      {
        "start": 137,
        "end": 138,
        "before": "      return { ...product, files };\n",
        "after": "      return { ...course360LaunchSchoolCommercePublicProduct(product), files };\n"
      },
      {
        "start": 160,
        "end": 164,
        "before": "      const [purchase] = await db.select().from(digitalPurchases)\n        .where(and(\n          eq(digitalPurchases.userId, ctx.user.id),\n          eq(digitalPurchases.productId, input.productId),\n        )).limit(1);\n      return { purchased: !!purchase };\n",
        "after": "      const [product] = await db.select().from(digitalProducts).where(eq(digitalProducts.id, input.productId)).limit(1);\n      if (!product) return { purchased: false };\n      await requireCourse360LaunchSchoolCommerceLearner(db, ctx, product.orgId);\n      return { purchased: await hasCourse360SourceEntitlement(db, { orgId: product.orgId, userId: ctx.user.id, family: \"download\", resourceId: product.id }) };\n"
      },
      {
        "start": 179,
        "end": 185,
        "before": "      const isAdminPreview = input.preview && isAdminRole(ctx.user.role);\n",
        "after": "      await requireCourse360LaunchSchoolCommerceLearner(db, ctx, product.orgId);\n      let isAdminPreview = false;\n      if (input.preview) {\n        await requireOrgAdmin(ctx.user.id, ctx.user.role, product.orgId);\n        isAdminPreview = true;\n      }\n"
      },
      {
        "start": 186,
        "end": 188,
        "before": "        const [purchase] = await db.select().from(digitalPurchases)\n          .where(and(\n            eq(digitalPurchases.userId, ctx.user.id),\n            eq(digitalPurchases.productId, input.productId),\n          )).limit(1);\n        if (!purchase) {\n          throw new TRPCError({ code: \"FORBIDDEN\", message: \"You have not purchased this product\" });\n",
        "after": "        if (!await hasCourse360SourceEntitlement(db, { orgId: product.orgId, userId: ctx.user.id, family: \"download\", resourceId: product.id })) {\n          throw new TRPCError({ code: \"FORBIDDEN\", message: \"Current download access is required. Contact the school owner for purchase recovery.\" });\n"
      },
      {
        "start": 195,
        "end": 196,
        "before": "      return { product, files };\n",
        "after": "      return { product: course360LaunchSchoolCommercePublicProduct(product), files: course360LaunchSchoolCommerceProtectedFiles(files, isAdminPreview) };\n"
      },
      {
        "start": 232,
        "end": 234,
        "before": "      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n\n      const [product] = await db.select().from(digitalProducts)\n        .where(eq(digitalProducts.id, input.productId)).limit(1);\n      if (!product) throw new TRPCError({ code: \"NOT_FOUND\" });\n      if ((product as any).bundleOnly) throw new TRPCError({ code: \"FORBIDDEN\", message: \"This product is only available as part of a bundle.\" });\n      const [organization] = await db.select({\n        slug: organizations.slug,\n        customDomain: organizations.customDomain,\n        domainVerificationStatus: organizations.domainVerificationStatus,\n      }).from(organizations).where(eq(organizations.id, product.orgId)).limit(1);\n      if (!organization) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Product organization not found\" });\n      const organizationBaseUrl = getOrgBaseUrl(\n        organization.slug,\n        organization.customDomain,\n        organization.domainVerificationStatus,\n      );\n      const orderBumpCheckout = await buildOrderBumpCheckoutLine(db, {\n        orderBumpId: input.orderBumpId,\n        triggerType: \"download\",\n        triggerProductId: product.id,\n        currency: product.currency,\n      });\n\n      if (product.isFree && !orderBumpCheckout) {\n        // Auto-grant free product\n        await db.insert(digitalPurchases).values({\n          userId: ctx.user.id,\n          productId: product.id,\n        });\n        return { checkoutUrl: null, free: true };\n      }\n\n      // Check if already purchased\n      const [existing] = await db.select().from(digitalPurchases)\n        .where(and(\n          eq(digitalPurchases.userId, ctx.user.id),\n          eq(digitalPurchases.productId, input.productId),\n        )).limit(1);\n      if (existing && !orderBumpCheckout) {\n        return { checkoutUrl: null, free: false, alreadyPurchased: true };\n      }\n\n      const Stripe = (await import(\"stripe\")).default;\n      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: \"2024-06-20\" as any });\n\n      const shippingOptions = orderBumpCheckout?.requiresShipping\n        ? { shipping_address_collection: { allowed_countries: [\"US\", \"CA\"] as any } }\n        : {};\n      const primaryLineItem = product.isFree ? [] : [{\n        price_data: {\n          currency: product.currency,\n          product_data: {\n            name: product.title,\n            description: product.subtitle ?? undefined,\n            images: product.thumbnailUrl ? [product.thumbnailUrl] : undefined,\n          },\n          unit_amount: Math.round(Number(product.price) * 100),\n        },\n        quantity: 1,\n      }];\n      // Coupon codes are validated against the download's owning organization and target scope.\n      let discounts: Array<{ coupon: string }> | undefined;\n      let internalCouponId: string | undefined;\n      let internalCouponCode: string | undefined;\n      if (input.promoCode) {\n        const normalizedCode = input.promoCode.trim().toUpperCase();\n        const [coupon] = await db.select().from(coupons)\n          .where(and(eq(coupons.orgId, product.orgId), eq(coupons.code, normalizedCode)))\n          .limit(1);\n        if (!coupon || !couponIsRedeemableForCheckout(coupon, {\n          orgId: product.orgId,\n          contentType: \"download\",\n          productId: product.id,\n        })) {\n          throw new TRPCError({ code: \"BAD_REQUEST\", message: \"This discount code is not available for this download.\" });\n        }\n        try {\n          const stripeCoupon = await stripe.coupons.create({\n            ...(coupon.discountType === \"percentage\"\n              ? { percent_off: Number(coupon.discountValue) }\n              : { amount_off: Math.round(Number(coupon.discountValue) * 100), currency: product.currency }),\n            duration: \"once\",\n            name: `Course360 ${normalizedCode}`,\n          });\n          discounts = [{ coupon: stripeCoupon.id }];\n          internalCouponId = String(coupon.id);\n          internalCouponCode = normalizedCode;\n        } catch {\n          throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\", message: \"The discount code could not be applied. Please try again.\" });\n        }\n      }\n      const session = await stripe.checkout.sessions.create({\n        mode: \"payment\",\n        customer_email: ctx.user.email ?? undefined,\n        client_reference_id: ctx.user.id.toString(),\n        ...(discounts ? { discounts } : {}),\n        line_items: [...primaryLineItem, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],\n        metadata: {\n          type: \"digital_download\",\n          product_id: product.id.toString(),\n          org_id: product.orgId.toString(),\n          content_type: \"download\",\n          content_id: product.id.toString(),\n          user_id: ctx.user.id.toString(),\n          customer_email: ctx.user.email ?? \"\",\n          trigger_order_type: \"download\",\n          affiliate_code: input.affiliateCode ?? \"\",\n          ...(internalCouponId ? { internal_coupon_id: internalCouponId } : {}),\n          ...(internalCouponCode ? { internal_coupon_code: internalCouponCode } : {}),\n          ...orderBumpCheckout?.metadata,\n        },\n        success_url: `${organizationBaseUrl}/downloads/${encodeURIComponent(product.slug)}/files?success=1`,\n        cancel_url: `${organizationBaseUrl}/downloads/${encodeURIComponent(product.slug)}`,\n        ...shippingOptions,\n      });\n\n      return { checkoutUrl: session.url, free: false };\n",
        "after": "      const { lmsCheckoutLearnerRouter } = await import(\"./lmsCheckoutRouter\");\n      return course360LaunchCorrectiveDownloadCheckout(ctx, input, value => lmsCheckoutLearnerRouter.createCaller(ctx).createHostedCheckoutSession(value));\n"
      },
      {
        "start": 278,
        "end": 279,
        "before": "      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n\n      const [bundle] = await db.select().from(digitalBundles)\n        .where(eq(digitalBundles.id, input.bundleId)).limit(1);\n      if (!bundle || bundle.status !== \"published\") throw new TRPCError({ code: \"NOT_FOUND\" });\n      const [organization] = await db.select({\n        slug: organizations.slug,\n        customDomain: organizations.customDomain,\n        domainVerificationStatus: organizations.domainVerificationStatus,\n      }).from(organizations).where(eq(organizations.id, bundle.orgId)).limit(1);\n      if (!organization) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Bundle organization not found\" });\n      const organizationBaseUrl = getOrgBaseUrl(\n        organization.slug,\n        organization.customDomain,\n        organization.domainVerificationStatus,\n      );\n\n      // Check if already purchased\n      const [existing] = await db.select().from(digitalBundlePurchases)\n        .where(and(\n          eq(digitalBundlePurchases.userId, ctx.user.id),\n          eq(digitalBundlePurchases.bundleId, input.bundleId),\n        )).limit(1);\n      if (existing) return { checkoutUrl: null, alreadyPurchased: true };\n\n      const Stripe = (await import(\"stripe\")).default;\n      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: \"2024-06-20\" as any });\n\n      const session = await stripe.checkout.sessions.create({\n        mode: \"payment\",\n        customer_email: ctx.user.email ?? undefined,\n        client_reference_id: ctx.user.id.toString(),\n        line_items: [{\n          price_data: {\n            currency: bundle.currency,\n            product_data: {\n              name: bundle.title,\n              description: bundle.subtitle ?? undefined,\n              images: bundle.thumbnailUrl ? [bundle.thumbnailUrl] : undefined,\n            },\n            unit_amount: Math.round(Number(bundle.discountPrice) * 100),\n          },\n          quantity: 1,\n        }],\n        metadata: {\n          type: \"digital_bundle\",\n          bundle_id: bundle.id.toString(),\n          user_id: ctx.user.id.toString(),\n          customer_email: ctx.user.email ?? \"\",\n        },\n        success_url: `${organizationBaseUrl}/my-downloads?success=1`,\n        cancel_url: `${organizationBaseUrl}/bundles/${encodeURIComponent(bundle.slug)}`,\n      });\n\n      return { checkoutUrl: session.url, alreadyPurchased: false };\n",
        "after": "      return course360LaunchCorrectiveDigitalBundleCheckout(ctx, input);\n"
      },
      {
        "start": 1388,
        "end": 1578,
        "before": "",
        "after": "\n/** Preservation-only former platform checkout blocks: deliberately uncalled and not a payment fallback. */\ntype Course360RetainedDownloadContext = TrpcContext & { user: NonNullable<TrpcContext[\"user\"]> };\nasync function course360RetainedDownloadCheckout(ctx: Course360RetainedDownloadContext, input: { productId: number; orderBumpId?: number; promoCode?: string; affiliateCode?: string }) {\n      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n\n      const [product] = await db.select().from(digitalProducts)\n        .where(eq(digitalProducts.id, input.productId)).limit(1);\n      if (!product) throw new TRPCError({ code: \"NOT_FOUND\" });\n      const legacy = {\n        isFree: course360LaunchCorrectiveLegacyBoolean(product, \"isFree\"),\n        price: course360LaunchCorrectiveLegacyField(product, \"price\"),\n        subtitle: course360LaunchCorrectiveLegacyString(product, \"subtitle\"),\n        currency: course360LaunchCorrectiveLegacyString(product, \"currency\"),\n      };\n      if (!legacy.currency) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Retained download price projection is unavailable; use school durable checkout.\" });\n      if (course360LaunchCorrectiveLegacyBoolean(product, \"bundleOnly\")) throw new TRPCError({ code: \"FORBIDDEN\", message: \"This product is only available as part of a bundle.\" });\n      const [organization] = await db.select({\n        slug: organizations.slug,\n        customDomain: organizations.customDomain,\n        domainVerificationStatus: organizations.domainVerificationStatus,\n      }).from(organizations).where(eq(organizations.id, product.orgId)).limit(1);\n      if (!organization) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Product organization not found\" });\n      const organizationBaseUrl = getOrgBaseUrl(\n        organization.slug,\n        organization.customDomain,\n        organization.domainVerificationStatus,\n      );\n      const orderBumpCheckout = await buildOrderBumpCheckoutLine(db, {\n        orderBumpId: input.orderBumpId,\n        triggerType: \"download\",\n        triggerProductId: product.id,\n        currency: legacy.currency,\n      });\n\n      if (legacy.isFree && !orderBumpCheckout) {\n        // Auto-grant free product\n        await db.insert(digitalPurchases).values({\n          userId: ctx.user.id,\n          productId: product.id,\n        });\n        return { checkoutUrl: null, free: true };\n      }\n\n      // Check if already purchased\n      const [existing] = await db.select().from(digitalPurchases)\n        .where(and(\n          eq(digitalPurchases.userId, ctx.user.id),\n          eq(digitalPurchases.productId, input.productId),\n        )).limit(1);\n      if (existing && !orderBumpCheckout) {\n        return { checkoutUrl: null, free: false, alreadyPurchased: true };\n      }\n\n      const Stripe = (await import(\"stripe\")).default;\n      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: \"2024-06-20\" as any });\n\n      const shippingOptions = orderBumpCheckout?.requiresShipping\n        ? { shipping_address_collection: { allowed_countries: [\"US\", \"CA\"] as any } }\n        : {};\n      const primaryLineItem = legacy.isFree ? [] : [{\n        price_data: {\n          currency: legacy.currency,\n          product_data: {\n            name: product.title,\n            description: legacy.subtitle ?? undefined,\n            images: product.thumbnailUrl ? [product.thumbnailUrl] : undefined,\n          },\n          unit_amount: Math.round(Number(legacy.price) * 100),\n        },\n        quantity: 1,\n      }];\n      // Coupon codes are validated against the download's owning organization and target scope.\n      let discounts: Array<{ coupon: string }> | undefined;\n      let internalCouponId: string | undefined;\n      let internalCouponCode: string | undefined;\n      if (input.promoCode) {\n        const normalizedCode = input.promoCode.trim().toUpperCase();\n        const [coupon] = await db.select().from(coupons)\n          .where(and(eq(coupons.orgId, product.orgId), eq(coupons.code, normalizedCode)))\n          .limit(1);\n        if (!coupon || !couponIsRedeemableForCheckout(coupon, {\n          orgId: product.orgId,\n          contentType: \"download\",\n          productId: product.id,\n        })) {\n          throw new TRPCError({ code: \"BAD_REQUEST\", message: \"This discount code is not available for this download.\" });\n        }\n        try {\n          const stripeCoupon = await stripe.coupons.create({\n            ...(coupon.discountType === \"percentage\"\n              ? { percent_off: Number(coupon.discountValue) }\n              : { amount_off: Math.round(Number(coupon.discountValue) * 100), currency: legacy.currency }),\n            duration: \"once\",\n            name: `Course360 ${normalizedCode}`,\n          });\n          discounts = [{ coupon: stripeCoupon.id }];\n          internalCouponId = String(coupon.id);\n          internalCouponCode = normalizedCode;\n        } catch {\n          throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\", message: \"The discount code could not be applied. Please try again.\" });\n        }\n      }\n      const session = await stripe.checkout.sessions.create({\n        mode: \"payment\",\n        customer_email: ctx.user.email ?? undefined,\n        client_reference_id: ctx.user.id.toString(),\n        ...(discounts ? { discounts } : {}),\n        line_items: [...primaryLineItem, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],\n        metadata: {\n          type: \"digital_download\",\n          product_id: product.id.toString(),\n          org_id: product.orgId.toString(),\n          content_type: \"download\",\n          content_id: product.id.toString(),\n          user_id: ctx.user.id.toString(),\n          customer_email: ctx.user.email ?? \"\",\n          trigger_order_type: \"download\",\n          affiliate_code: input.affiliateCode ?? \"\",\n          ...(internalCouponId ? { internal_coupon_id: internalCouponId } : {}),\n          ...(internalCouponCode ? { internal_coupon_code: internalCouponCode } : {}),\n          ...orderBumpCheckout?.metadata,\n        },\n        success_url: `${organizationBaseUrl}/downloads/${encodeURIComponent(product.slug)}/files?success=1`,\n        cancel_url: `${organizationBaseUrl}/downloads/${encodeURIComponent(product.slug)}`,\n        ...shippingOptions,\n      });\n\n      return { checkoutUrl: session.url, free: false };\n}\nasync function course360RetainedDigitalBundleCheckout(ctx: Course360RetainedDownloadContext, input: { bundleId: number }) {\n      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n\n      const [bundle] = await db.select().from(digitalBundles)\n        .where(eq(digitalBundles.id, input.bundleId)).limit(1);\n      if (!bundle || bundle.status !== \"published\") throw new TRPCError({ code: \"NOT_FOUND\" });\n      if (!bundle.orgId) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Retained bundle school identity is unavailable; use school durable checkout.\" });\n      const [organization] = await db.select({\n        slug: organizations.slug,\n        customDomain: organizations.customDomain,\n        domainVerificationStatus: organizations.domainVerificationStatus,\n      }).from(organizations).where(eq(organizations.id, bundle.orgId)).limit(1);\n      if (!organization) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Bundle organization not found\" });\n      const organizationBaseUrl = getOrgBaseUrl(\n        organization.slug,\n        organization.customDomain,\n        organization.domainVerificationStatus,\n      );\n\n      // Check if already purchased\n      const [existing] = await db.select().from(digitalBundlePurchases)\n        .where(and(\n          eq(digitalBundlePurchases.userId, ctx.user.id),\n          eq(digitalBundlePurchases.bundleId, input.bundleId),\n        )).limit(1);\n      if (existing) return { checkoutUrl: null, alreadyPurchased: true };\n\n      const Stripe = (await import(\"stripe\")).default;\n      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: \"2024-06-20\" as any });\n\n      const session = await stripe.checkout.sessions.create({\n        mode: \"payment\",\n        customer_email: ctx.user.email ?? undefined,\n        client_reference_id: ctx.user.id.toString(),\n        line_items: [{\n          price_data: {\n            currency: bundle.currency,\n            product_data: {\n              name: bundle.title,\n              description: bundle.subtitle ?? undefined,\n              images: bundle.thumbnailUrl ? [bundle.thumbnailUrl] : undefined,\n            },\n            unit_amount: Math.round(Number(bundle.discountPrice) * 100),\n          },\n          quantity: 1,\n        }],\n        metadata: {\n          type: \"digital_bundle\",\n          bundle_id: bundle.id.toString(),\n          user_id: ctx.user.id.toString(),\n          customer_email: ctx.user.email ?? \"\",\n        },\n        success_url: `${organizationBaseUrl}/my-downloads?success=1`,\n        cancel_url: `${organizationBaseUrl}/bundles/${encodeURIComponent(bundle.slug)}`,\n      });\n\n      return { checkoutUrl: session.url, alreadyPurchased: false };\n}\n"
      }
    ]
  },
  {
    "path": "server/routers/emailCampaignRouter.ts",
    "baselineSha256": "fa7a3c05a24781284e3538840beefa8aaa15fd990a16b615f83335c69961aa80",
    "approvedSha256": "d7fa49be97988657dd6ccc2786588b740978dd36e0145fd6667db91efdbe6664",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { claimCourse360LaunchPaidToolsRecipient, completeCourse360LaunchPaidToolsRecipient } from \"../lib/course360LaunchPaidToolsDelivery\";\n"
      },
      {
        "start": 22,
        "end": 23,
        "before": "import { eq, and, desc, sql, inArray } from \"drizzle-orm\";\n",
        "after": "import { eq, and, desc, sql, inArray, isNull } from \"drizzle-orm\";\n"
      },
      {
        "start": 67,
        "end": 69,
        "before": "import { sendEmail } from \"../_core/email\";\n",
        "after": "import { sendEmail, sendEmailViaOrg } from \"../_core/email\";\nimport { assertCourse360LaunchPaidToolsMarketing, course360LaunchPaidToolsClaimOwned, course360LaunchPaidToolsRecipientSuppressed, requireCourse360LaunchPaidToolsMarketingOrg } from \"../lib/course360LaunchPaidToolsMarketing\";\n"
      },
      {
        "start": 235,
        "end": 236,
        "before": "  const orgId = await getOrgIdForUserWithFallback(user.id, user.role);\n  if (!orgId) {\n    throw new TRPCError({ code: \"FORBIDDEN\", message: \"No active organization is available for email campaigns.\" });\n  }\n  return requireOrgAdmin(user.id, user.role, orgId);\n",
        "after": "  return requireCourse360LaunchPaidToolsMarketingOrg(user);\n"
      },
      {
        "start": 241,
        "end": 242,
        "before": "    .select({ plan: orgSubscriptions.plan, status: orgSubscriptions.status })\n",
        "after": "    .select()\n"
      },
      {
        "start": 245,
        "end": 246,
        "before": "  if (!canUseEmailCampaignAbTests(subscription?.plan, subscription?.status)) {\n",
        "after": "  if (!canUseEmailCampaignAbTests(subscription?.plan, subscription?.status, subscription ?? null)) {\n"
      },
      {
        "start": 505,
        "end": 506,
        "before": "",
        "after": "  await assertCourse360LaunchPaidToolsMarketing(orgId, db);\n"
      },
      {
        "start": 523,
        "end": 524,
        "before": "  return error instanceof Error ? error.message : String(error);\n",
        "after": "  return error instanceof TRPCError && [\"FORBIDDEN\", \"BAD_REQUEST\", \"NOT_FOUND\", \"CONFLICT\"].includes(error.code) ? error.message : \"Email operation failed. Review the saved task and delivery receipt with the school owner; provider details are withheld.\";\n"
      },
      {
        "start": 724,
        "end": 726,
        "before": "  if (!campaign) return;\n",
        "after": "  if (!campaign || ![\"draft\", \"scheduled\"].includes(campaign.status)) return;\n  if (campaign.status === \"scheduled\" && (!campaign.scheduledAt || new Date(campaign.scheduledAt).getTime() > Date.now())) return;\n"
      },
      {
        "start": 730,
        "end": 731,
        "before": "      .where(eq(emailCampaigns.id, campaignId));\n",
        "after": "      .where(and(eq(emailCampaigns.id, campaignId), campaign.orgId == null ? isNull(emailCampaigns.orgId) : eq(emailCampaigns.orgId, campaign.orgId), eq(emailCampaigns.status, campaign.status)));\n"
      },
      {
        "start": 742,
        "end": 743,
        "before": "      .where(eq(emailCampaigns.id, campaignId));\n",
        "after": "      .where(and(eq(emailCampaigns.id, campaignId), eq(emailCampaigns.orgId, campaign.orgId), eq(emailCampaigns.status, campaign.status)));\n"
      },
      {
        "start": 754,
        "end": 755,
        "before": "      .where(eq(emailCampaigns.id, campaignId));\n",
        "after": "      .where(and(eq(emailCampaigns.id, campaignId), eq(emailCampaigns.orgId, campaign.orgId), eq(emailCampaigns.status, campaign.status)));\n"
      },
      {
        "start": 758,
        "end": 759,
        "before": "",
        "after": "    await validateAudienceScopeForOrg(db, filter, campaign.orgId);\n"
      },
      {
        "start": 764,
        "end": 765,
        "before": "      .where(eq(emailCampaigns.id, campaignId));\n",
        "after": "      .where(and(eq(emailCampaigns.id, campaignId), eq(emailCampaigns.orgId, campaign.orgId), eq(emailCampaigns.status, campaign.status)));\n"
      },
      {
        "start": 780,
        "end": 781,
        "before": "  await db\n",
        "after": "  const claim = await db\n"
      },
      {
        "start": 783,
        "end": 786,
        "before": "    .where(eq(emailCampaigns.id, campaignId));\n",
        "after": "    .where(and(eq(emailCampaigns.id, campaignId), eq(emailCampaigns.orgId, campaign.orgId), eq(emailCampaigns.status, campaign.status)));\n  if (!course360LaunchPaidToolsClaimOwned(claim)) return;\n  try {\n"
      },
      {
        "start": 792,
        "end": 795,
        "before": "",
        "after": "    await assertCourse360LaunchPaidToolsMarketing(campaign.orgId, db);\n    if (await course360LaunchPaidToolsRecipientSuppressed(db, campaign.orgId, recipient.email)) continue;\n    if (!await claimCourse360LaunchPaidToolsRecipient(db, campaign.orgId, campaignId, recipient.email)) continue;\n"
      },
      {
        "start": 838,
        "end": 839,
        "before": "    const ok = await sendEmail({\n",
        "after": "    const ok = await sendEmailViaOrg({\n"
      },
      {
        "start": 846,
        "end": 848,
        "before": "    });\n",
        "after": "    }, campaign.orgId);\n    await completeCourse360LaunchPaidToolsRecipient(db, campaign.orgId, campaignId, recipient.email, ok ? \"accepted\" : \"uncertain\");\n"
      },
      {
        "start": 870,
        "end": 874,
        "before": "    .where(eq(emailCampaigns.id, campaignId));\n",
        "after": "    .where(and(eq(emailCampaigns.id, campaignId), eq(emailCampaigns.orgId, campaign.orgId), eq(emailCampaigns.status, \"sending\")));\n  } catch {\n    await db.update(emailCampaigns).set({ status: \"failed\", errorMessage: \"Delivery failed or acceptance is uncertain. Review provider receipts before retrying.\" }).where(and(eq(emailCampaigns.id, campaignId), eq(emailCampaigns.orgId, campaign.orgId), eq(emailCampaigns.status, \"sending\")));\n  }\n"
      },
      {
        "start": 923,
        "end": 924,
        "before": "        .select({ plan: orgSubscriptions.plan, status: orgSubscriptions.status })\n",
        "after": "        .select()\n"
      },
      {
        "start": 935,
        "end": 936,
        "before": "      canUseAbTesting: canUseEmailCampaignAbTests(subscription?.plan, subscription?.status),\n",
        "after": "      canUseAbTesting: canUseEmailCampaignAbTests(subscription?.plan, subscription?.status, subscription ?? null),\n"
      },
      {
        "start": 1150,
        "end": 1151,
        "before": "",
        "after": "      await assertCourse360LaunchPaidToolsMarketing(orgId, db);\n"
      },
      {
        "start": 1182,
        "end": 1183,
        "before": "        status: \"sending\",\n",
        "after": "        status: \"draft\",\n"
      },
      {
        "start": 1190,
        "end": 1192,
        "before": "      // Send (fire and forget \u2014 status updated inside executeCampaignSend)\n      executeCampaignSend(campaignId).catch((err) =>\n        console.error(`[EmailCampaign] Send error for campaign #${campaignId}:`, err),\n      );\n",
        "after": "      // Await the claimed dispatch: request termination cannot silently drop delivery.\n      await executeCampaignSend(campaignId);\n"
      },
      {
        "start": 1220,
        "end": 1221,
        "before": "",
        "after": "      await assertCourse360LaunchPaidToolsMarketing(orgId, db);\n"
      },
      {
        "start": 1323,
        "end": 1324,
        "before": "",
        "after": "      await assertCourse360LaunchPaidToolsMarketing(orgId, db);\n"
      },
      {
        "start": 1363,
        "end": 1364,
        "before": "        await db\n",
        "after": "        const saved = await db\n"
      },
      {
        "start": 1386,
        "end": 1387,
        "before": "",
        "after": "        if (!course360LaunchPaidToolsClaimOwned(saved)) throw new TRPCError({ code: \"CONFLICT\", message: \"Campaign was claimed while rescheduling. Reload before retrying.\" });\n"
      },
      {
        "start": 2310,
        "end": 2311,
        "before": "",
        "after": "      await assertCourse360LaunchPaidToolsMarketing(orgId, db);\n"
      },
      {
        "start": 2346,
        "end": 2348,
        "before": "        await db.update(emailCampaigns).set(vals).where(and(eq(emailCampaigns.id, input.id), eq(emailCampaigns.orgId, orgId)));\n",
        "after": "        const saved = await db.update(emailCampaigns).set(vals).where(and(eq(emailCampaigns.id, input.id), eq(emailCampaigns.orgId, orgId), eq(emailCampaigns.status, \"draft\")));\n        if (!course360LaunchPaidToolsClaimOwned(saved)) throw new TRPCError({ code: \"CONFLICT\", message: \"Campaign changed while saving. Reload before retrying.\" });\n"
      }
    ]
  },
  {
    "path": "server/routers/emailWorkflowRouter.ts",
    "baselineSha256": "3d075d843baa40faa09147a63f15d38dddf60073c8649ca300ae836e51c092bb",
    "approvedSha256": "132c4816173f0febf998a1edf83826de53f1c8cfda6550dc92223d8e5a2281d0",
    "edits": [
      {
        "start": 7,
        "end": 8,
        "before": "",
        "after": "import { requireCourse360LaunchPaidToolsMarketingOrg } from \"../lib/course360LaunchPaidToolsMarketing\";\n"
      },
      {
        "start": 12,
        "end": 13,
        "before": "  const orgId = await getOrgIdForUserWithFallback(user.id, user.role);\n  if (!orgId) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Select an active organization before managing email automations.\" });\n  await requireOrgAdmin(user.id, user.role, orgId);\n  return orgId;\n",
        "after": "  return requireCourse360LaunchPaidToolsMarketingOrg(user);\n"
      },
      {
        "start": 14,
        "end": 15,
        "before": "",
        "after": "\n"
      }
    ]
  },
  {
    "path": "server/routers/lmsAdminRouter.ts",
    "baselineSha256": "9978e71170f2bc670c1193b0011166181f438958d86ecb424195f03f91d6a7b1",
    "approvedSha256": "b475c494bf060c19f050f3fa28b723b63664e30412c1b67776d8d17745e9543c",
    "edits": [
      {
        "start": 8,
        "end": 9,
        "before": "import { lmsLandingPageRouter } from \"./lmsQuizLandingRouter\";\n",
        "after": "import { lmsLandingPageRouter, course360LaunchLmsLessonQuizRouter } from \"./lmsQuizLandingRouter\";\n"
      },
      {
        "start": 85,
        "end": 86,
        "before": "  const plan = getEffectiveSubscriptionPlan(subscription?.plan, subscription?.status);\n",
        "after": "  const plan = getEffectiveSubscriptionPlan(subscription?.plan, subscription?.status, subscription ?? null);\n"
      },
      {
        "start": 553,
        "end": 554,
        "before": "",
        "after": "  ...course360LaunchLmsLessonQuizRouter._def.procedures,\n"
      }
    ]
  },
  {
    "path": "server/routers/lmsCheckoutRouter.ts",
    "baselineSha256": "5f800818849fca0d796578471e62ae0fe5c56a32b749f1d701b47832471bfed0",
    "approvedSha256": "c875a16107841eedc9fa50edbb2a7186cedf9f466187f18ad1c6f67c279cc011",
    "edits": [
      {
        "start": 45,
        "end": 46,
        "before": "",
        "after": "  orgSubscriptions,\n"
      },
      {
        "start": 61,
        "end": 62,
        "before": "",
        "after": "import { assertCourse360LaunchSchoolCommerceHost, requireCourse360LaunchSchoolCommerceLearner } from \"../lib/course360LaunchSchoolCommerce\";\n"
      },
      {
        "start": 403,
        "end": 404,
        "before": "",
        "after": "      await assertCourse360LaunchSchoolCommerceHost(db, ctx.req, content.orgId);\n"
      },
      {
        "start": 500,
        "end": 514,
        "before": "",
        "after": "  /** Retained checkout-first guest UI must not establish a global identity from\n   * name/email. Until its durable payment-to-proof adapter is integrated, give\n   * actionable recovery without setting a cookie, verifying email or attaching accounts.\n   */\n  course360LaunchSchoolCommerceGuestCheckout: publicProcedure\n    .input(z.object({ courseSlug: z.string().min(1), name: z.string().min(1), email: z.string().email(), pricingOptionId: z.number().int().positive().optional(), orderBumpId: z.number().int().positive().optional(), promoCode: z.string().optional(), origin: z.string() }))\n    .mutation(async ({ input, ctx }) => {\n      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"School checkout is temporarily unavailable.\" });\n      const content = await resolveContentBySlug(db, \"course\", input.courseSlug);\n      if (!content?.isAvailable) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Course not available.\" });\n      await assertCourse360LaunchSchoolCommerceHost(db, ctx.req, content.orgId);\n      throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Guest checkout needs a secure payment-to-email-proof recovery link. No account or payment has been created. You can sign in to purchase, or contact the school owner for checkout-first assistance.\" });\n    }),\n"
      },
      {
        "start": 524,
        "end": 525,
        "before": "",
        "after": "      affiliateCode: z.string().max(128).regex(/^[A-Za-z0-9_-]+$/).optional(),\n"
      },
      {
        "start": 539,
        "end": 540,
        "before": "",
        "after": "      await requireCourse360LaunchSchoolCommerceLearner(db, ctx, content.orgId);\n"
      },
      {
        "start": 616,
        "end": 619,
        "before": "",
        "after": "      const [schoolPlan] = await db.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, content.orgId)).limit(1);\n      const { PLAN_LIMITS } = await import(\"../stripePlans\");\n      const feePercent = gateway.gateway === \"connect\" ? (PLAN_LIMITS[schoolPlan?.plan as keyof typeof PLAN_LIMITS] ?? PLAN_LIMITS.free).teachificPayFeePercent : 0;\n"
      },
      {
        "start": 621,
        "end": 622,
        "before": "      let commonMeta: Record<string, string> = {};\n",
        "after": "      let commonMeta: Record<string, string> = input.affiliateCode ? { affiliate_code: input.affiliateCode } : {};\n"
      },
      {
        "start": 740,
        "end": 742,
        "before": "          ? { subscription_data: { trial_period_days: effectiveTrialDays, metadata: subscriptionMeta } }\n          : { subscription_data: { metadata: subscriptionMeta } };\n",
        "after": "          ? { subscription_data: { trial_period_days: effectiveTrialDays, metadata: subscriptionMeta, ...(feePercent > 0 ? { application_fee_percent: feePercent } : {}) } }\n          : { subscription_data: { metadata: subscriptionMeta, ...(feePercent > 0 ? { application_fee_percent: feePercent } : {}) } };\n"
      },
      {
        "start": 756,
        "end": 757,
        "before": "",
        "after": "          ...(feePercent > 0 ? { payment_intent_data: { application_fee_amount: Math.round(lineItems.reduce((sum, item) => sum + (item.price_data?.unit_amount ?? 0) * (item.quantity ?? 1), 0) * feePercent / 100) } } : {}),\n"
      },
      {
        "start": 788,
        "end": 789,
        "before": "",
        "after": "      await requireCourse360LaunchSchoolCommerceLearner(db, ctx, content.orgId);\n"
      },
      {
        "start": 795,
        "end": 797,
        "before": "      const gateway = await resolveProtectedCourse360PurchaseGateway(db, savedPurchases[0]) ?? await resolveCourse360HostedGateway(organization, ENV.stripeSecretKey, db);\n",
        "after": "      const gateway = await resolveProtectedCourse360PurchaseGateway(db, savedPurchases[0]);\n      if (!gateway) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"The original payment account needs owner-mediated recovery. No replacement charge was created.\" });\n"
      }
    ]
  },
  {
    "path": "server/routers/lmsCourseBuilderRouter.ts",
    "baselineSha256": "733e8987a4928d1128c6acaa914c918a00548ac1d39ba1f99ef5ac91981f6dd9",
    "approvedSha256": "765704cb21006eeb6d7f4b4b2a633d8d1c325a63bf09ef1c300d1d8b2745888e",
    "edits": [
      {
        "start": 153,
        "end": 154,
        "before": "    .select({ plan: orgSubscriptions.plan, status: orgSubscriptions.status })\n",
        "after": "    .select()\n"
      },
      {
        "start": 157,
        "end": 158,
        "before": "  if (!canUseAiCourseGenerator(subscription?.plan, subscription?.status)) {\n",
        "after": "  if (!canUseAiCourseGenerator(subscription?.plan, subscription?.status, subscription ?? null)) {\n"
      },
      {
        "start": 555,
        "end": 556,
        "before": "          if (!canUseHiddenPrivateCourseVisibility(subscription?.plan, subscription?.status)) {\n",
        "after": "          if (!canUseHiddenPrivateCourseVisibility(subscription?.plan, subscription?.status, subscription ?? null)) {\n"
      },
      {
        "start": 1208,
        "end": 1212,
        "before": "      const [result] = await db.insert(lmsLessons).values({\n",
        "after": "      const orgId = (await requireCourse360BuilderSchool(ctx)).orgId;\n      return db.transaction(async tx => {\n      const [result] = await tx.insert(lmsLessons).values({\n        orgId,\n"
      },
      {
        "start": 1231,
        "end": 1232,
        "before": "        await db.insert(lmsQuizzes).values({ lessonId: result.id, title: input.title });\n",
        "after": "        await tx.insert(lmsQuizzes).values({ orgId, courseId: input.courseId, lessonId: result.id, title: input.title });\n"
      },
      {
        "start": 1234,
        "end": 1235,
        "before": "",
        "after": "      });\n"
      },
      {
        "start": 1899,
        "end": 1900,
        "before": "        const [subscription] = await db.select({ plan: orgSubscriptions.plan, status: orgSubscriptions.status }).from(orgSubscriptions).where(eq(orgSubscriptions.orgId, course.orgId)).limit(1);\n",
        "after": "        const [subscription] = await db.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, course.orgId)).limit(1);\n"
      }
    ]
  },
  {
    "path": "server/routers/lmsEnrollmentAdminRouter.ts",
    "baselineSha256": "1784eeeed60e0e072667e1ec5075d232586134d1af560906a983e74312de5c54",
    "approvedSha256": "0dc9374bf3377d27f4084d9a7a055c3bb24b028c5abb930c883a509b4de3499a",
    "edits": [
      {
        "start": 99,
        "end": 100,
        "before": "import { assertAdmin, generateSlug, uniqueSlug, recalcProgress, issueCertificateIfEnabled } from \"./lmsHelpers\";\n",
        "after": "import { assertAdmin, assertCourseOwnership, generateSlug, uniqueSlug, recalcProgress, issueCertificateIfEnabled } from \"./lmsHelpers\";\n"
      },
      {
        "start": 124,
        "end": 125,
        "before": "    .select({ plan: orgSubscriptions.plan, status: orgSubscriptions.status })\n",
        "after": "    .select()\n"
      },
      {
        "start": 128,
        "end": 129,
        "before": "  if (!canUseAiCourseGenerator(subscription?.plan, subscription?.status)) {\n",
        "after": "  if (!canUseAiCourseGenerator(subscription?.plan, subscription?.status, subscription ?? null)) {\n"
      },
      {
        "start": 777,
        "end": 778,
        "before": "      const [subscription] = await db.select({ plan: orgSubscriptions.plan, status: orgSubscriptions.status })\n",
        "after": "      const [subscription] = await db.select()\n"
      },
      {
        "start": 897,
        "end": 898,
        "before": "                const [quizResult] = await tx.insert(lmsQuizzes).values({ lessonId: quizLesResult.id, title: quizLessonTitle }).$returningId();\n",
        "after": "                const [quizResult] = await tx.insert(lmsQuizzes).values({ orgId: course.orgId, courseId, lessonId: quizLesResult.id, title: quizLessonTitle }).$returningId();\n"
      },
      {
        "start": 901,
        "end": 902,
        "before": "",
        "after": "                    orgId: course.orgId,\n"
      },
      {
        "start": 904,
        "end": 905,
        "before": "                    type: \"mcq\",\n",
        "after": "                    type: \"multiple_choice\",\n"
      },
      {
        "start": 942,
        "end": 943,
        "before": "          const [assessmentQuiz] = await tx.insert(lmsQuizzes).values({ lessonId: assessmentLesson.id, title: assessmentTitle }).$returningId();\n",
        "after": "          const [assessmentQuiz] = await tx.insert(lmsQuizzes).values({ orgId: course.orgId, courseId, lessonId: assessmentLesson.id, title: assessmentTitle }).$returningId();\n"
      },
      {
        "start": 946,
        "end": 947,
        "before": "",
        "after": "              orgId: course.orgId,\n"
      },
      {
        "start": 949,
        "end": 950,
        "before": "              type: \"mcq\",\n",
        "after": "              type: \"multiple_choice\",\n"
      },
      {
        "start": 967,
        "end": 968,
        "before": "        const [quizResult] = await tx.insert(lmsQuizzes).values({ lessonId: lesResult.id, title: generated.title ?? \"Quiz\" }).$returningId();\n",
        "after": "        const [quizResult] = await tx.insert(lmsQuizzes).values({ orgId: course.orgId, courseId, lessonId: lesResult.id, title: generated.title ?? \"Quiz\" }).$returningId();\n"
      },
      {
        "start": 971,
        "end": 972,
        "before": "",
        "after": "            orgId: course.orgId,\n"
      },
      {
        "start": 974,
        "end": 975,
        "before": "            type: q.type === \"truefalse\" ? \"truefalse\" : \"mcq\",\n",
        "after": "            type: q.type === \"truefalse\" ? \"true_false\" : \"multiple_choice\",\n"
      },
      {
        "start": 1301,
        "end": 1302,
        "before": "",
        "after": "      await assertCourseOwnership(ctx, input.courseId);\n"
      },
      {
        "start": 2889,
        "end": 2890,
        "before": "      if (input.forceReissue) {\n        await db.delete(lmsCertificates).where(\n          and(eq(lmsCertificates.userId, enrollment.userId), eq(lmsCertificates.courseId, enrollment.courseId))\n        );\n      }\n",
        "after": "      await assertCourseOwnership(ctx, enrollment.courseId);\n"
      },
      {
        "start": 2892,
        "end": 2894,
        "before": "        .where(and(eq(lmsCertificates.userId, enrollment.userId), eq(lmsCertificates.courseId, enrollment.courseId)))\n",
        "after": "        .where(and(eq(lmsCertificates.orgId, enrollment.orgId), eq(lmsCertificates.enrollmentId, enrollment.id), eq(lmsCertificates.userId, enrollment.userId), eq(lmsCertificates.courseId, enrollment.courseId)))\n        .orderBy(desc(lmsCertificates.id))\n"
      },
      {
        "start": 2895,
        "end": 2896,
        "before": "      if (existing) {\n",
        "after": "      if (existing && !input.forceReissue) {\n"
      },
      {
        "start": 2898,
        "end": 2899,
        "before": "      await issueCertificateIfEnabled(db, enrollment.id, enrollment.userId, enrollment.courseId, enrollment.enrollmentType);\n",
        "after": "      await issueCertificateIfEnabled(db, enrollment.id, enrollment.userId, enrollment.courseId, enrollment.enrollmentType, input.forceReissue);\n"
      },
      {
        "start": 2901,
        "end": 2903,
        "before": "        .where(and(eq(lmsCertificates.userId, enrollment.userId), eq(lmsCertificates.courseId, enrollment.courseId)))\n",
        "after": "        .where(and(eq(lmsCertificates.orgId, enrollment.orgId), eq(lmsCertificates.enrollmentId, enrollment.id), eq(lmsCertificates.userId, enrollment.userId), eq(lmsCertificates.courseId, enrollment.courseId)))\n        .orderBy(desc(lmsCertificates.id))\n"
      },
      {
        "start": 2904,
        "end": 2906,
        "before": "      return { success: true, alreadyExisted: false, certificateUrl: newCert?.certificateUrl ?? null };\n",
        "after": "      if (!newCert?.certificateUrl) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Certificate generation did not produce a downloadable record. Check the learner profile and retry; any existing certificate remains available.\" });\n      return { success: true, alreadyExisted: false, certificateUrl: newCert.certificateUrl };\n"
      }
    ]
  },
  {
    "path": "server/routers/lmsHelpers.ts",
    "baselineSha256": "7463c99d4d2a832fe6112736d43ac7ed508b03e60028591a828a19c59f6349ed",
    "approvedSha256": "93dda4b8db6a01b2d38fe0a9ce903d23e1218093ce6cb3495cb77e5313c0902e",
    "edits": [
      {
        "start": 74,
        "end": 75,
        "before": "",
        "after": "import { course360LaunchLmsAssertFullEnrollment, course360LaunchLmsAssertLessonAssessments, course360LaunchLmsCertificateNumber } from \"../lib/course360LaunchLms\";\n"
      },
      {
        "start": 84,
        "end": 87,
        "before": "  if (!(ADMIN_ROLES as readonly string[]).includes(ctx.user.role)) {\n    // Re-fetch from DB in case the session role is stale\n    const db = await getDb();\n    if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n    const [u] = await db.select({ role: users.role }).from(users).where(eq(users.id, ctx.user.id)).limit(1);\n    if (!u || !(ADMIN_ROLES as readonly string[]).includes(u.role)) {\n      throw new TRPCError({ code: \"FORBIDDEN\", message: \"Admin access required\" });\n    }\n  }\n",
        "after": "  const orgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);\n  if (!orgId) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Choose your school before opening administration.\" });\n  await requireOrgAdmin(ctx.user.id, ctx.user.role, orgId);\n"
      },
      {
        "start": 110,
        "end": 111,
        "before": "",
        "after": "  if (![\"active\", \"completed\"].includes(enrollRow.status) || [enrollRow.expiresAt, enrollRow.accessExpiresAt].some(value => value != null && (!Number.isFinite(new Date(value).getTime()) || new Date(value).getTime() <= Date.now()))) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Active course access is required to save progress.\" });\n"
      },
      {
        "start": 125,
        "end": 126,
        "before": "        sql`(${lmsLessons.courseId} = ${courseId} OR ${lmsLessons.sectionId} IN (${sql.join(sectionIds.map(id => sql`${id}`), sql`, `)}))`,\n",
        "after": "        sql`(${lmsLessons.courseId} = ${courseId} OR (${lmsLessons.courseId} IS NULL AND ${lmsLessons.sectionId} IN (${sql.join(sectionIds.map(id => sql`${id}`), sql`, `)})))`,\n"
      },
      {
        "start": 155,
        "end": 156,
        "before": "            sql`(${lmsLessons.courseId} = ${courseId} OR ${lmsLessons.sectionId} IN (${sql.join(sectionIds.map(id => sql`${id}`), sql`, `)}))`,\n",
        "after": "            sql`(${lmsLessons.courseId} = ${courseId} OR (${lmsLessons.courseId} IS NULL AND ${lmsLessons.sectionId} IN (${sql.join(sectionIds.map(id => sql`${id}`), sql`, `)})))`,\n"
      },
      {
        "start": 162,
        "end": 163,
        "before": "    ? await db.select({ count: sql<number>`count(*)` }).from(lmsLessonProgress).where(\n",
        "after": "    ? await db.select({ count: sql<number>`count(distinct ${lmsLessonProgress.lessonId})` }).from(lmsLessonProgress).where(\n"
      },
      {
        "start": 171,
        "end": 172,
        "before": "  const pct = Math.round((completed / total) * 100);\n  const wasCompleted = !!enrollRow.completedAt;\n",
        "after": "  const pct = Math.min(100, Math.round((completed / total) * 100));\n"
      },
      {
        "start": 175,
        "end": 184,
        "before": "  if (pct >= 100) await assertCourse360NativeCourseCompletion(db, enrollRow.userId, courseId, enrollmentId, countableIdSet);\n",
        "after": "  if (pct >= 100) {\n    await assertCourse360NativeCourseCompletion(db, enrollRow.userId, courseId, enrollmentId, countableIdSet);\n    course360LaunchLmsAssertFullEnrollment(enrollRow);\n    const [course] = await db.select({ orgId: lmsCourses.orgId }).from(lmsCourses).where(eq(lmsCourses.id, courseId)).limit(1);\n    if (!course || course.orgId !== enrollRow.orgId) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Enrollment school ownership needs review.\" });\n    const [school] = await db.select({ cmeEnabled: organizations.cmeEnabled }).from(organizations).where(eq(organizations.id, course.orgId)).limit(1);\n    const lessons = await db.select().from(lmsLessons).where(inArray(lmsLessons.id, countableIdSet));\n    for (const lesson of lessons) await course360LaunchLmsAssertLessonAssessments(db, { orgId: course.orgId, userId: enrollRow.userId, courseId, enrollmentId }, lesson, !!school?.cmeEnabled);\n  }\n"
      },
      {
        "start": 186,
        "end": 188,
        "before": "    progressPct: pct,\n    completedAt: pct >= 100 ? new Date() : null,\n",
        "after": "    progressPercent: String(pct),\n    completedAt: pct >= 100 ? sql`COALESCE(${lmsEnrollments.completedAt}, NOW())` : null,\n"
      },
      {
        "start": 191,
        "end": 195,
        "before": "  if (pct >= 100 && !wasCompleted) {\n    void issueCertificateIfEnabled(db, enrollmentId, enrollRow.userId, courseId, enrollRow.enrollmentType).catch(e =>\n      console.error(\"[certificate] Failed to issue certificate:\", e)\n    );\n",
        "after": "  if (pct >= 100) {\n    // Awaited and retryable: repeating completion retries a missing certificate.\n    // Progress remains saved if external generation fails; the caller sees recovery.\n    await issueCertificateIfEnabled(db, enrollmentId, enrollRow.userId, courseId, enrollRow.enrollmentType);\n"
      },
      {
        "start": 212,
        "end": 220,
        "before": "  const [existing] = await db.select({ id: lmsCertificates.id }).from(lmsCertificates)\n    .where(and(eq(lmsCertificates.userId, userId), eq(lmsCertificates.courseId, courseId))).limit(1);\n  if (existing) {\n    if (!forceReissue) return;\n    await assertCourse360NativeCourseCompletion(db, userId, courseId, enrollmentId);\n    // Force re-issue: delete the existing certificate so it regenerates with latest data\n    await db.delete(lmsCertificates).where(and(eq(lmsCertificates.userId, userId), eq(lmsCertificates.courseId, courseId)));\n",
        "after": "  const [existing] = await db.select().from(lmsCertificates)\n    .where(and(eq(lmsCertificates.orgId, course.orgId), eq(lmsCertificates.enrollmentId, enrollmentId), eq(lmsCertificates.userId, userId), eq(lmsCertificates.courseId, courseId))).orderBy(desc(lmsCertificates.id)).limit(1);\n  if (existing && !forceReissue) return { certificateUrl: existing.certificateUrl, certificateNumber: existing.certificateNumber, alreadyExisted: true };\n  await assertCourse360NativeCourseCompletion(db, userId, courseId, enrollmentId);\n  const [enrollment] = await db.select().from(lmsEnrollments).where(and(eq(lmsEnrollments.id, enrollmentId), eq(lmsEnrollments.orgId, course.orgId), eq(lmsEnrollments.userId, userId), eq(lmsEnrollments.courseId, courseId))).limit(1);\n  course360LaunchLmsAssertFullEnrollment(enrollment);\n  if (!enrollment.completedAt || Number(enrollment.progressPercent) < 100 || ![\"active\", \"completed\"].includes(enrollment.status) || [enrollment.expiresAt, enrollment.accessExpiresAt].some(value => value != null && (!Number.isFinite(new Date(value).getTime()) || new Date(value).getTime() <= Date.now()))) {\n    throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Complete the active course and required assessments before requesting a certificate.\" });\n"
      },
      {
        "start": 221,
        "end": 230,
        "before": "\n  if (!existing) await assertCourse360NativeCourseCompletion(db, userId, courseId, enrollmentId);\n",
        "after": "  const [school] = await db.select({ cmeEnabled: organizations.cmeEnabled }).from(organizations).where(eq(organizations.id, course.orgId)).limit(1);\n  const sections = await db.select({ id: lmsSections.id }).from(lmsSections).where(eq(lmsSections.courseId, courseId));\n  const lessons = await db.select().from(lmsLessons).where(sections.length ? or(eq(lmsLessons.courseId, courseId), inArray(lmsLessons.sectionId, sections.map(s => s.id))) : eq(lmsLessons.courseId, courseId));\n  for (const lesson of lessons.filter(l => l.lessonStatus === \"published\" && l.countTowardCompletion && l.previewMode !== \"preview_hide_after_purchase\")) {\n    const [progress] = await db.select({ completedAt: lmsLessonProgress.completedAt }).from(lmsLessonProgress).where(and(eq(lmsLessonProgress.orgId, course.orgId), eq(lmsLessonProgress.enrollmentId, enrollmentId), eq(lmsLessonProgress.lessonId, lesson.id))).limit(1);\n    if (!progress?.completedAt) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Required lesson completion must be saved before requesting a certificate.\" });\n    await course360LaunchLmsAssertLessonAssessments(db, { orgId: course.orgId, userId, courseId, enrollmentId }, lesson, !!school?.cmeEnabled);\n  }\n  const certificateNumber = course360LaunchLmsCertificateNumber(course.orgId, enrollmentId, forceReissue ? existing?.certificateNumber : undefined);\n"
      },
      {
        "start": 309,
        "end": 315,
        "before": "  await db.insert(lmsCertificates).values({\n    orgId: course.orgId,\n    userId,\n    courseId,\n    enrollmentId,\n    certificateUrl,\n    templateId: template?.id ?? null,\n    issuedAt,\n  });\n",
        "after": "  // Append validated reissues; old numbers, PDFs and records remain downloadable.\n  await db.insert(lmsCertificates).values({ orgId: course.orgId, userId, courseId, enrollmentId, certificateNumber, certificateUrl, templateId: template?.id ?? null, issuedAt })\n    .onDuplicateKeyUpdate({ set: { certificateNumber } });\n  const [persisted] = await db.select().from(lmsCertificates).where(eq(lmsCertificates.certificateNumber, certificateNumber)).limit(1);\n  if (!persisted || persisted.orgId !== course.orgId || persisted.enrollmentId !== enrollmentId || persisted.userId !== userId || persisted.courseId !== courseId) throw new TRPCError({ code: \"CONFLICT\", message: \"Certificate persistence needs owner review. Your previous certificate has been preserved.\" });\n  if (persisted.certificateUrl !== certificateUrl) return { certificateUrl: persisted.certificateUrl, certificateNumber, alreadyExisted: true };\n"
      },
      {
        "start": 332,
        "end": 333,
        "before": "  console.log(`[certificate] Issued certificate for user ${userId}, course ${courseId}${enrollmentType === \"admin_preview\" ? \" (admin preview \u2014 email suppressed)\" : \"\"}`);\n",
        "after": "  return { certificateUrl, certificateNumber, alreadyExisted: false };\n"
      }
    ]
  },
  {
    "path": "server/routers/lmsQuizLandingRouter.ts",
    "baselineSha256": "1e27e6fa9aaef6a0b86168cbe3b0f77e3037115c209299c97cfbcd4c7b5b0bfd",
    "approvedSha256": "6c81943cd16fef9383c1937588509fe7318b38368df9622595d4a4f0a4727287",
    "edits": [
      {
        "start": 19,
        "end": 20,
        "before": "",
        "after": "import { course360LaunchLmsQuestionType } from \"../lib/course360LaunchLms\";\n"
      },
      {
        "start": 90,
        "end": 91,
        "before": "  const [lesson] = await db.select({ courseId: lmsLessons.courseId })\n",
        "after": "  const [lesson] = await db.select({ courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId })\n"
      },
      {
        "start": 95,
        "end": 99,
        "before": "  if (lesson.courseId == null) throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Lesson is not associated with a course.\" });\n  await assertCourseOwnership(ctx, lesson.courseId);\n  return { courseId: lesson.courseId };\n",
        "after": "  const courseId = lesson.courseId ?? (lesson.sectionId ? (await db.select({ courseId: lmsSections.courseId }).from(lmsSections).where(eq(lmsSections.id, lesson.sectionId)).limit(1))[0]?.courseId : null);\n  if (!courseId) throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Lesson is not associated with a course.\" });\n  await assertCourseOwnership(ctx, courseId);\n  return { courseId };\n"
      },
      {
        "start": 104,
        "end": 105,
        "before": "  const [quiz] = await db.select({ id: lmsQuizzes.id, courseId: lmsQuizzes.courseId, lessonId: lmsQuizzes.lessonId })\n",
        "after": "  const [quiz] = await db.select({ id: lmsQuizzes.id, orgId: lmsQuizzes.orgId, courseId: lmsQuizzes.courseId, lessonId: lmsQuizzes.lessonId })\n"
      },
      {
        "start": 211,
        "end": 212,
        "before": "",
        "after": "      attemptsAllowed: z.number().int().min(0).max(100).optional(),\n"
      },
      {
        "start": 247,
        "end": 248,
        "before": "      await requireLegacyQuizOwnership(ctx, input.quizId);\n",
        "after": "      const ownedQuiz = await requireLegacyQuizOwnership(ctx, input.quizId);\n"
      },
      {
        "start": 253,
        "end": 255,
        "before": "",
        "after": "        orgId: ownedQuiz.orgId,\n        type: course360LaunchLmsQuestionType(rest.type),\n"
      },
      {
        "start": 287,
        "end": 288,
        "before": "",
        "after": "      if (rest.type !== undefined) updates.type = course360LaunchLmsQuestionType(rest.type);\n"
      },
      {
        "start": 397,
        "end": 400,
        "before": "      } catch {\n        // Ignore context fetch errors \u2014 proceed without course context\n",
        "after": "      } catch (error) {\n        if (error instanceof TRPCError) throw error;\n        // Provider context may be unavailable; never swallow an ownership denial.\n"
      },
      {
        "start": 503,
        "end": 504,
        "before": "      await requireLegacyQuizOwnership(ctx, input.quizId);\n",
        "after": "      const ownedQuiz = await requireLegacyQuizOwnership(ctx, input.quizId);\n"
      },
      {
        "start": 520,
        "end": 522,
        "before": "",
        "after": "          orgId: ownedQuiz.orgId,\n          type: course360LaunchLmsQuestionType(rest.type),\n"
      },
      {
        "start": 919,
        "end": 920,
        "before": "      await requireLegacyQuizOwnership(ctx, input.quizId);\n",
        "after": "      const ownedQuiz = await requireLegacyQuizOwnership(ctx, input.quizId);\n"
      },
      {
        "start": 930,
        "end": 931,
        "before": "      await requireLegacyQuizOwnership(ctx, input.quizId);\n",
        "after": "      const ownedQuiz = await requireLegacyQuizOwnership(ctx, input.quizId);\n"
      },
      {
        "start": 954,
        "end": 955,
        "before": "      await requireLegacyQuizOwnership(ctx, input.quizId);\n",
        "after": "      const ownedQuiz = await requireLegacyQuizOwnership(ctx, input.quizId);\n"
      },
      {
        "start": 1067,
        "end": 1078,
        "before": "",
        "after": "\n/** Mounted compatibility API for the retained lesson quiz editor, separate from native Quiz Creator. */\nexport const course360LaunchLmsLessonQuizRouter = router({\n  getQuiz: lmsQuizLandingRouter._def.procedures.getQuiz,\n  updateQuiz: lmsQuizLandingRouter._def.procedures.updateQuiz,\n  addQuestion: lmsQuizLandingRouter._def.procedures.addQuestion,\n  updateQuestion: lmsQuizLandingRouter._def.procedures.updateQuestion,\n  deleteQuestion: lmsQuizLandingRouter._def.procedures.deleteQuestion,\n  aiGenerateQuizQuestions: lmsQuizLandingRouter._def.procedures.aiGenerateQuizQuestions,\n  bulkInsertQuizQuestions: lmsQuizLandingRouter._def.procedures.bulkInsertQuizQuestions,\n});\n"
      }
    ]
  },
  {
    "path": "server/routers/lmsRouter.ts",
    "baselineSha256": "7a3215bcc53e8970c0f0abf54adf23e85eb178c78b35deaf68b462b41fc2366a",
    "approvedSha256": "ff9b92e981125189e6c0f3438d4fe83e4539895e83d359e3d6343fff7af19c53",
    "edits": [
      {
        "start": 24,
        "end": 28,
        "before": "",
        "after": "import type { TrpcContext } from \"../_core/context\";\nimport { course360LaunchCorrectiveLegacyString, course360LaunchCorrectiveLegacyBoolean } from \"../lib/course360LaunchCorrectiveLegacyFields\";\nimport { course360LaunchCorrectiveCourseCheckout } from \"../lib/course360LaunchCorrectiveCommerce\";\nimport { course360LaunchLmsAssertFullEnrollment, course360LaunchLmsAssertAttempts, course360LaunchLmsAssertLessonAssessments, course360LaunchLmsGradeQuestion, course360LaunchLmsRedactBlocks, course360LaunchLmsRedactQuestion, course360LaunchLmsInlineFeedback } from \"../lib/course360LaunchLms\";\n"
      },
      {
        "start": 861,
        "end": 1005,
        "before": "",
        "after": "async function course360LaunchLmsCompleteLesson({ ctx, input }: { ctx: any; input: { lessonId: number; courseSlug: string } }): Promise<{ success: boolean }> {\n      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n      const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);\n      if (!course) throw new TRPCError({ code: \"NOT_FOUND\" });\n      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);\n      if (!activeOrgId || activeOrgId !== course.orgId) {\n        throw new TRPCError({ code: \"FORBIDDEN\", message: \"This course is not available in the active organization\" });\n      }\n      const [lesson] = await db.select({ id: lmsLessons.id, courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, contentBlocks: lmsLessons.contentBlocks, lessonStatus: lmsLessons.lessonStatus, previewMode: lmsLessons.previewMode })\n        .from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);\n      if (!lesson || lesson.lessonStatus !== \"published\" || lesson.previewMode === \"preview_hide_after_purchase\") throw new TRPCError({ code: \"NOT_FOUND\", message: \"Published lesson not found\" });\n      let lessonCourseId = lesson.courseId;\n      if (!lessonCourseId && lesson.sectionId) {\n        const [section] = await db.select({ courseId: lmsSections.courseId })\n          .from(lmsSections).where(eq(lmsSections.id, lesson.sectionId)).limit(1);\n        lessonCourseId = section?.courseId ?? null;\n      }\n      if (lessonCourseId !== course.id) {\n        throw new TRPCError({ code: \"FORBIDDEN\", message: \"Lesson does not belong to this course\" });\n      }\n      const enrollment = await getActiveEnrollment(db as any, ctx.user.id, course.id);\n      if (!enrollment) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Enrollment required\" });\n      course360LaunchLmsAssertFullEnrollment(enrollment);\n\n      await assertCourse360NativeLessonCompletion(db, ctx.user.id, course.id, input.lessonId, enrollment.id, { user: ctx.user, req: ctx.req, courseSlug: input.courseSlug });\n\n      const [organization] = await db.select({ cmeEnabled: organizations.cmeEnabled })\n        .from(organizations).where(eq(organizations.id, course.orgId)).limit(1);\n      await course360LaunchLmsAssertLessonAssessments(db, { orgId: course.orgId, userId: ctx.user.id, courseId: course.id, enrollmentId: enrollment.id }, lesson, !!organization?.cmeEnabled);\n      const requiredQuizBlockIds = getRequiredGradedInlineQuizBlockIds(lesson.contentBlocks);\n      if (requiredQuizBlockIds.length > 0) {\n        const passedQuizAttempts = await db.select({ quizBlockId: lmsInlineQuizAttempts.quizBlockId })\n          .from(lmsInlineQuizAttempts)\n          .where(and(\n            eq(lmsInlineQuizAttempts.orgId, course.orgId),\n            eq(lmsInlineQuizAttempts.userId, ctx.user.id),\n            eq(lmsInlineQuizAttempts.enrollmentId, enrollment.id),\n            eq(lmsInlineQuizAttempts.courseId, course.id),\n            eq(lmsInlineQuizAttempts.lessonId, input.lessonId),\n            eq(lmsInlineQuizAttempts.passed, true),\n            inArray(lmsInlineQuizAttempts.quizBlockId, requiredQuizBlockIds),\n          ));\n        const passedQuizBlockIds = new Set(passedQuizAttempts.map((attempt) => attempt.quizBlockId));\n        if (requiredQuizBlockIds.some((blockId) => !passedQuizBlockIds.has(blockId))) {\n          throw new TRPCError({\n            code: \"PRECONDITION_FAILED\",\n            message: \"Pass each required lesson quiz before marking this lesson complete.\",\n          });\n        }\n      }\n      const requiredSurveyBlockIds = organization?.cmeEnabled\n        ? getRequiredCmeSurveyBlockIds(lesson.contentBlocks)\n        : [];\n      if (requiredSurveyBlockIds.length > 0) {\n        const completedSurveyAttempts = await db.select({ quizBlockId: lmsInlineQuizAttempts.quizBlockId })\n          .from(lmsInlineQuizAttempts)\n          .where(and(\n            eq(lmsInlineQuizAttempts.orgId, course.orgId),\n            eq(lmsInlineQuizAttempts.userId, ctx.user.id),\n            eq(lmsInlineQuizAttempts.enrollmentId, enrollment.id),\n            eq(lmsInlineQuizAttempts.courseId, course.id),\n            eq(lmsInlineQuizAttempts.lessonId, input.lessonId),\n            eq(lmsInlineQuizAttempts.passed, true),\n            inArray(lmsInlineQuizAttempts.quizBlockId, requiredSurveyBlockIds),\n          ));\n        const completedBlockIds = new Set(completedSurveyAttempts.map((attempt) => attempt.quizBlockId));\n        if (requiredSurveyBlockIds.some((blockId) => !completedBlockIds.has(blockId))) {\n          throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Please complete the required survey before marking this lesson complete\" });\n        }\n      }\n\n      const [existing] = await db.select().from(lmsLessonProgress)\n        .where(and(eq(lmsLessonProgress.enrollmentId, enrollment.id), eq(lmsLessonProgress.lessonId, input.lessonId))).limit(1);\n      let wasAlreadyComplete = false;\n      if (existing) {\n        wasAlreadyComplete = !!existing.completedAt;\n        if (!existing.completedAt) {\n          await db.update(lmsLessonProgress).set({ status: \"completed\", completedAt: new Date() }).where(eq(lmsLessonProgress.id, existing.id));\n        }\n      } else {\n        await db.insert(lmsLessonProgress).values({\n          orgId: course.orgId,\n          enrollmentId: enrollment.id,\n          lessonId: input.lessonId,\n          status: \"completed\",\n          completedAt: new Date(),\n          lastAccessedAt: new Date(),\n        }).onDuplicateKeyUpdate({\n          // A concurrent open or completion write must retain the first\n          // completion timestamp instead of creating a duplicate row.\n          set: {\n            status: \"completed\",\n            completedAt: sql`COALESCE(${lmsLessonProgress.completedAt}, VALUES(${lmsLessonProgress.completedAt}))`,\n          },\n        });\n      }\n      await recalcProgress(db, enrollment.id);\n      // Log lesson completion to unified activity log (fire-and-forget)\n      if (!wasAlreadyComplete) {\n        const [lesson] = await db.select({ title: lmsLessons.title }).from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);\n        db.insert(userActivityLogs).values({\n          userId: ctx.user.id,\n          eventType: 'lesson_complete',\n          description: `Completed lesson: ${lesson?.title ?? `Lesson #${input.lessonId}`} in ${course.title}`,\n          courseId: course.id,\n          lessonId: input.lessonId,\n          contentTitle: lesson?.title ?? null,\n          metadata: { courseSlug: input.courseSlug, courseTitle: course.title },\n        }).catch(() => {});\n        // Workflow evaluation always receives the server-resolved course organization\n        // and authenticated learner identity. The engine's idempotency key makes this\n        // safe even if two completion writes arrive concurrently.\n        void emitEmailWorkflowEvent({\n          orgId: course.orgId,\n          eventType: \"lesson_completed\",\n          sourceType: \"lms_lesson\",\n          sourceId: input.lessonId,\n          idempotencyKey: `lesson_completed:${course.orgId}:${enrollment.id}:${input.lessonId}`,\n          recipientEmail: ctx.user.email,\n          recipientName: ctx.user.name,\n          recipientUserId: ctx.user.id,\n          payload: { courseId: course.id, courseSlug: course.slug, lessonId: input.lessonId, lessonTitle: lesson?.title ?? null },\n        }).catch(() => {});\n\n        const [completedEnrollment] = await db.select({ completedAt: lmsEnrollments.completedAt })\n          .from(lmsEnrollments).where(eq(lmsEnrollments.id, enrollment.id)).limit(1);\n        if (completedEnrollment?.completedAt) {\n          void emitEmailWorkflowEvent({\n            orgId: course.orgId,\n            eventType: \"course_completed\",\n            sourceType: \"lms_enrollment\",\n            sourceId: enrollment.id,\n            idempotencyKey: `course_completed:${course.orgId}:${enrollment.id}`,\n            recipientEmail: ctx.user.email,\n            recipientName: ctx.user.name,\n            recipientUserId: ctx.user.id,\n            payload: { courseId: course.id, courseSlug: course.slug, courseTitle: course.title, enrollmentId: enrollment.id },\n          }).catch(() => {});\n        }\n      }\n      return { success: true };\n}\n\n"
      },
      {
        "start": 1030,
        "end": 1031,
        "before": "      const [lesson] = await db.select({ id: lmsLessons.id, courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, contentBlocks: lmsLessons.contentBlocks })\n",
        "after": "      const [lesson] = await db.select({ id: lmsLessons.id, courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, contentBlocks: lmsLessons.contentBlocks, lessonStatus: lmsLessons.lessonStatus })\n"
      },
      {
        "start": 1032,
        "end": 1033,
        "before": "      if (!lesson) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Lesson not found\" });\n",
        "after": "      if (!lesson || lesson.lessonStatus !== \"published\") throw new TRPCError({ code: \"NOT_FOUND\", message: \"Published lesson not found\" });\n"
      },
      {
        "start": 1047,
        "end": 1050,
        "before": "    const enrollments = await db.select().from(lmsEnrollments).where(eq(lmsEnrollments.userId, ctx.user.id)).orderBy(desc(lmsEnrollments.enrolledAt));\n",
        "after": "    const orgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);\n    if (!orgId) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Select a school to view your courses.\" });\n    const enrollments = await db.select().from(lmsEnrollments).where(and(eq(lmsEnrollments.userId, ctx.user.id), eq(lmsEnrollments.orgId, orgId))).orderBy(desc(lmsEnrollments.enrolledAt));\n"
      },
      {
        "start": 1235,
        "end": 1236,
        "before": "    .input(z.object({ lessonId: z.number() }))\n",
        "after": "    .input(z.object({ lessonId: z.number(), isAdminPreview: z.boolean().optional() }))\n"
      },
      {
        "start": 1257,
        "end": 1262,
        "before": "",
        "after": "      let authorizedAuthorPreview = false;\n      if (input.isAdminPreview) {\n        await requireOrgAdmin(ctx.user.id, ctx.user.role, course.orgId);\n        authorizedAuthorPreview = true;\n      }\n"
      },
      {
        "start": 1263,
        "end": 1264,
        "before": "      if (!isAdmin && lesson.lessonStatus === \"draft\") {\n",
        "after": "      if (!authorizedAuthorPreview && lesson.lessonStatus !== \"published\") {\n"
      },
      {
        "start": 1300,
        "end": 1302,
        "before": "          quiz = { ...q, questions };\n",
        "after": "          if (q.orgId !== course.orgId || q.courseId !== course.id) throw new TRPCError({ code: \"FORBIDDEN\", message: \"This quiz needs school-owner review before learner delivery.\" });\n          quiz = { ...q, questions: authorizedAuthorPreview ? questions : course360LaunchLmsRedactQuestion(questions) };\n"
      },
      {
        "start": 1318,
        "end": 1319,
        "before": "      return { ...lesson, quiz, linkedMediaAsset };\n",
        "after": "      return { ...lesson, contentBlocks: authorizedAuthorPreview ? lesson.contentBlocks : course360LaunchLmsRedactBlocks(lesson.contentBlocks), quiz, linkedMediaAsset };\n"
      },
      {
        "start": 1358,
        "end": 1360,
        "before": "      const [enrollment] = await db.select({ id: lmsEnrollments.id, orgId: lmsEnrollments.orgId, courseId: lmsEnrollments.courseId })\n        .from(lmsEnrollments)\n        .where(and(eq(lmsEnrollments.userId, ctx.user.id), eq(lmsEnrollments.courseId, course.id)))\n        .limit(1);\n",
        "after": "      const enrollment = await getActiveEnrollment(db as any, ctx.user.id, course.id);\n      course360LaunchLmsAssertFullEnrollment(enrollment);\n"
      },
      {
        "start": 1438,
        "end": 1439,
        "before": "",
        "after": "        feedback: submittedResponses.map(response => ({ questionKey: response.questionKey, correctAnswer: result.nonScoringSurvey ? undefined : response.question.correctAnswer, explanation: course360LaunchLmsInlineFeedback(lesson.contentBlocks, block.id, response.questionKey, result.nonScoringSurvey).explanation })),\n"
      },
      {
        "start": 1471,
        "end": 1472,
        "before": "      const [lesson] = await db.select({ courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, contentBlocks: lmsLessons.contentBlocks })\n",
        "after": "      const [lesson] = await db.select({ id: lmsLessons.id, courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, contentBlocks: lmsLessons.contentBlocks, lessonStatus: lmsLessons.lessonStatus, previewMode: lmsLessons.previewMode })\n"
      },
      {
        "start": 1473,
        "end": 1474,
        "before": "      if (!lesson) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Lesson not found\" });\n",
        "after": "      if (!lesson || lesson.lessonStatus !== \"published\" || lesson.previewMode === \"preview_hide_after_purchase\") throw new TRPCError({ code: \"NOT_FOUND\", message: \"Published lesson not found\" });\n"
      },
      {
        "start": 1507,
        "end": 1510,
        "before": "      return { attempt, responses };\n",
        "after": "      const block = getStoredInlineLessonQuizBlock(lesson.contentBlocks, input.quizBlockId);\n      const feedback = responses.map(response => ({ questionKey: response.questionKey, ...course360LaunchLmsInlineFeedback(lesson.contentBlocks, input.quizBlockId, response.questionKey, !!block?.data.isSurvey || !!block?.data.requireSurveyCompletion) }));\n      return { attempt, responses, feedback };\n"
      },
      {
        "start": 1797,
        "end": 1798,
        "before": "    .mutation(async ({ ctx, input }) => {\n      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n      const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);\n      if (!course) throw new TRPCError({ code: \"NOT_FOUND\" });\n      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);\n      if (!activeOrgId || activeOrgId !== course.orgId) {\n        throw new TRPCError({ code: \"FORBIDDEN\", message: \"This course is not available in the active organization\" });\n      }\n      const [lesson] = await db.select({ courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, contentBlocks: lmsLessons.contentBlocks })\n        .from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);\n      if (!lesson) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Lesson not found\" });\n      let lessonCourseId = lesson.courseId;\n      if (!lessonCourseId && lesson.sectionId) {\n        const [section] = await db.select({ courseId: lmsSections.courseId })\n          .from(lmsSections).where(eq(lmsSections.id, lesson.sectionId)).limit(1);\n        lessonCourseId = section?.courseId ?? null;\n      }\n      if (lessonCourseId !== course.id) {\n        throw new TRPCError({ code: \"FORBIDDEN\", message: \"Lesson does not belong to this course\" });\n      }\n      const enrollment = await getActiveEnrollment(db as any, ctx.user.id, course.id);\n      if (!enrollment) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Enrollment required\" });\n\n      await assertCourse360NativeLessonCompletion(db, ctx.user.id, course.id, input.lessonId, enrollment.id, { user: ctx.user, req: ctx.req, courseSlug: input.courseSlug });\n\n      const [organization] = await db.select({ cmeEnabled: organizations.cmeEnabled })\n        .from(organizations).where(eq(organizations.id, course.orgId)).limit(1);\n      const requiredQuizBlockIds = getRequiredGradedInlineQuizBlockIds(lesson.contentBlocks);\n      if (requiredQuizBlockIds.length > 0) {\n        const passedQuizAttempts = await db.select({ quizBlockId: lmsInlineQuizAttempts.quizBlockId })\n          .from(lmsInlineQuizAttempts)\n          .where(and(\n            eq(lmsInlineQuizAttempts.orgId, course.orgId),\n            eq(lmsInlineQuizAttempts.userId, ctx.user.id),\n            eq(lmsInlineQuizAttempts.enrollmentId, enrollment.id),\n            eq(lmsInlineQuizAttempts.courseId, course.id),\n            eq(lmsInlineQuizAttempts.lessonId, input.lessonId),\n            eq(lmsInlineQuizAttempts.passed, true),\n            inArray(lmsInlineQuizAttempts.quizBlockId, requiredQuizBlockIds),\n          ));\n        const passedQuizBlockIds = new Set(passedQuizAttempts.map((attempt) => attempt.quizBlockId));\n        if (requiredQuizBlockIds.some((blockId) => !passedQuizBlockIds.has(blockId))) {\n          throw new TRPCError({\n            code: \"PRECONDITION_FAILED\",\n            message: \"Pass each required lesson quiz before marking this lesson complete.\",\n          });\n        }\n      }\n      const requiredSurveyBlockIds = organization?.cmeEnabled\n        ? getRequiredCmeSurveyBlockIds(lesson.contentBlocks)\n        : [];\n      if (requiredSurveyBlockIds.length > 0) {\n        const completedSurveyAttempts = await db.select({ quizBlockId: lmsInlineQuizAttempts.quizBlockId })\n          .from(lmsInlineQuizAttempts)\n          .where(and(\n            eq(lmsInlineQuizAttempts.orgId, course.orgId),\n            eq(lmsInlineQuizAttempts.userId, ctx.user.id),\n            eq(lmsInlineQuizAttempts.enrollmentId, enrollment.id),\n            eq(lmsInlineQuizAttempts.courseId, course.id),\n            eq(lmsInlineQuizAttempts.lessonId, input.lessonId),\n            eq(lmsInlineQuizAttempts.passed, true),\n            inArray(lmsInlineQuizAttempts.quizBlockId, requiredSurveyBlockIds),\n          ));\n        const completedBlockIds = new Set(completedSurveyAttempts.map((attempt) => attempt.quizBlockId));\n        if (requiredSurveyBlockIds.some((blockId) => !completedBlockIds.has(blockId))) {\n          throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Please complete the required survey before marking this lesson complete\" });\n        }\n      }\n\n      const [existing] = await db.select().from(lmsLessonProgress)\n        .where(and(eq(lmsLessonProgress.enrollmentId, enrollment.id), eq(lmsLessonProgress.lessonId, input.lessonId))).limit(1);\n      let wasAlreadyComplete = false;\n      if (existing) {\n        wasAlreadyComplete = !!existing.completedAt;\n        if (!existing.completedAt) {\n          await db.update(lmsLessonProgress).set({ status: \"completed\", completedAt: new Date() }).where(eq(lmsLessonProgress.id, existing.id));\n        }\n      } else {\n        await db.insert(lmsLessonProgress).values({\n          orgId: course.orgId,\n          enrollmentId: enrollment.id,\n          lessonId: input.lessonId,\n          status: \"completed\",\n          completedAt: new Date(),\n          lastAccessedAt: new Date(),\n        }).onDuplicateKeyUpdate({\n          // A concurrent open or completion write must retain the first\n          // completion timestamp instead of creating a duplicate row.\n          set: {\n            status: \"completed\",\n            completedAt: sql`COALESCE(${lmsLessonProgress.completedAt}, VALUES(${lmsLessonProgress.completedAt}))`,\n          },\n        });\n      }\n      await recalcProgress(db, enrollment.id);\n      // Log lesson completion to unified activity log (fire-and-forget)\n      if (!wasAlreadyComplete) {\n        const [lesson] = await db.select({ title: lmsLessons.title }).from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);\n        db.insert(userActivityLogs).values({\n          userId: ctx.user.id,\n          eventType: 'lesson_complete',\n          description: `Completed lesson: ${lesson?.title ?? `Lesson #${input.lessonId}`} in ${course.title}`,\n          courseId: course.id,\n          lessonId: input.lessonId,\n          contentTitle: lesson?.title ?? null,\n          metadata: { courseSlug: input.courseSlug, courseTitle: course.title },\n        }).catch(() => {});\n        // Workflow evaluation always receives the server-resolved course organization\n        // and authenticated learner identity. The engine's idempotency key makes this\n        // safe even if two completion writes arrive concurrently.\n        void emitEmailWorkflowEvent({\n          orgId: course.orgId,\n          eventType: \"lesson_completed\",\n          sourceType: \"lms_lesson\",\n          sourceId: input.lessonId,\n          idempotencyKey: `lesson_completed:${course.orgId}:${enrollment.id}:${input.lessonId}`,\n          recipientEmail: ctx.user.email,\n          recipientName: ctx.user.name,\n          recipientUserId: ctx.user.id,\n          payload: { courseId: course.id, courseSlug: course.slug, lessonId: input.lessonId, lessonTitle: lesson?.title ?? null },\n        }).catch(() => {});\n\n        const [completedEnrollment] = await db.select({ completedAt: lmsEnrollments.completedAt })\n          .from(lmsEnrollments).where(eq(lmsEnrollments.id, enrollment.id)).limit(1);\n        if (completedEnrollment?.completedAt) {\n          void emitEmailWorkflowEvent({\n            orgId: course.orgId,\n            eventType: \"course_completed\",\n            sourceType: \"lms_enrollment\",\n            sourceId: enrollment.id,\n            idempotencyKey: `course_completed:${course.orgId}:${enrollment.id}`,\n            recipientEmail: ctx.user.email,\n            recipientName: ctx.user.name,\n            recipientUserId: ctx.user.id,\n            payload: { courseId: course.id, courseSlug: course.slug, courseTitle: course.title, enrollmentId: enrollment.id },\n          }).catch(() => {});\n        }\n      }\n      return { success: true };\n    }),\n",
        "after": "    .mutation(course360LaunchLmsCompleteLesson),\n"
      },
      {
        "start": 1827,
        "end": 1859,
        "before": "      const [quiz] = await db.select().from(lmsQuizzes).where(eq(lmsQuizzes.lessonId, input.lessonId)).limit(1);\n      if (!quiz) throw new TRPCError({ code: \"NOT_FOUND\" });\n      const questions = await db.select().from(lmsQuizQuestions).where(eq(lmsQuizQuestions.quizId, quiz.id));\n\n      let correct = 0;\n      const results = questions.map(q => {\n        const given = input.answers[String(q.id)] ?? \"\";\n        const isCorrect = given.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();\n        if (isCorrect) correct++;\n        return { questionId: q.id, correct: isCorrect, correctAnswer: quiz.showAnswers ? q.correctAnswer : undefined, explanation: quiz.showAnswers ? q.explanation : undefined };\n",
        "after": "      course360LaunchLmsAssertFullEnrollment(enrollment);\n      const [publishedLesson] = await db.select().from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);\n      if (!publishedLesson || publishedLesson.lessonStatus !== \"published\" || publishedLesson.previewMode === \"preview_hide_after_purchase\") throw new TRPCError({ code: \"NOT_FOUND\", message: \"Published assessment not found.\" });\n      const submission = await db.transaction(async tx => {\n        // Serialize attempt limits for this exact persisted entitlement, across workers.\n        const [locked] = await tx.select().from(lmsEnrollments).where(and(eq(lmsEnrollments.id, enrollment.id), eq(lmsEnrollments.userId, ctx.user.id), eq(lmsEnrollments.orgId, course.orgId), eq(lmsEnrollments.courseId, course.id))).for(\"update\");\n        if (!locked || ![\"active\", \"completed\"].includes(locked.status) || [locked.accessExpiresAt, locked.expiresAt].some(value => value != null && (!Number.isFinite(new Date(value).getTime()) || new Date(value).getTime() <= Date.now()))) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Current course access is required.\" });\n        const [quiz] = await tx.select().from(lmsQuizzes).where(and(eq(lmsQuizzes.lessonId, input.lessonId), eq(lmsQuizzes.courseId, course.id), eq(lmsQuizzes.orgId, course.orgId))).limit(1);\n        if (!quiz) throw new TRPCError({ code: \"NOT_FOUND\" });\n        const [progress] = await tx.select().from(lmsLessonProgress).where(and(eq(lmsLessonProgress.enrollmentId, enrollment.id), eq(lmsLessonProgress.lessonId, input.lessonId))).limit(1);\n        course360LaunchLmsAssertAttempts(quiz, Number(progress?.attempts ?? 0));\n        const questions = await tx.select().from(lmsQuizQuestions).where(and(eq(lmsQuizQuestions.quizId, quiz.id), eq(lmsQuizQuestions.orgId, course.orgId)));\n        if (!questions.length) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"This quiz needs questions before submission. Ask the school owner for help.\" });\n        const knownIds = new Set(questions.map(question => String(question.id)));\n        if (Object.keys(input.answers).some(id => !knownIds.has(id))) throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Answers must belong to this assessment.\" });\n        let earned = 0, possible = 0;\n        const results = questions.map(question => {\n          const correct = course360LaunchLmsGradeQuestion(question, input.answers[String(question.id)] ?? \"\");\n          const points = Math.max(0, Number(question.points ?? 1)); possible += points; if (correct) earned += points;\n          const releaseAnswers = quiz.showAnswers && quiz.showCorrectAnswers && !quiz.showOnlyPercentage;\n          return { questionId: question.id, correct: quiz.showPerQuestionResult && !quiz.showOnlyPercentage ? correct : undefined, correctAnswer: releaseAnswers ? question.correctAnswer : undefined, explanation: releaseAnswers ? question.explanation : undefined };\n        });\n        const score = possible > 0 ? Math.round(earned / possible * 100) : 0;\n        const passed = possible > 0 && score >= quiz.passingScore;\n        // Assessment success alone must not bypass native/inline/CME completion gates.\n        await tx.insert(lmsLessonProgress).values({ orgId: course.orgId, enrollmentId: enrollment.id, lessonId: input.lessonId, status: \"in_progress\", lastAccessedAt: new Date(), quizScore: score, quizPassed: passed, completedAt: null, attempts: 1 }).onDuplicateKeyUpdate({ set: {\n          lastAccessedAt: new Date(), quizScore: score,\n          quizPassed: passed ? true : sql`${lmsLessonProgress.quizPassed}`,\n          attempts: sql`${lmsLessonProgress.attempts} + 1`,\n        } });\n        const limit = quiz.allowRetakes === false ? 1 : Number(quiz.attemptsAllowed);\n        return { score, passed, passingScore: quiz.passingScore, results, attemptsRemaining: limit > 0 ? Math.max(0, limit - Number(progress?.attempts ?? 0) - 1) : null };\n"
      },
      {
        "start": 1860,
        "end": 1864,
        "before": "      const score = questions.length > 0 ? Math.round((correct / questions.length) * 100) : 0;\n      const passed = score >= quiz.passingScore;\n\n      // The unique enrollment/lesson key gives concurrent submissions one\n      // authoritative row while retaining the number of actual attempts.\n      await db.insert(lmsLessonProgress).values({\n        orgId: course.orgId,\n        enrollmentId: enrollment.id,\n        lessonId: input.lessonId,\n        status: passed ? \"completed\" : \"in_progress\",\n        lastAccessedAt: new Date(),\n        quizScore: score,\n        quizPassed: passed,\n        completedAt: passed ? new Date() : null,\n        attempts: 1,\n      }).onDuplicateKeyUpdate({\n        set: {\n          status: passed ? \"completed\" : sql`IF(${lmsLessonProgress.status} = 'not_started', 'in_progress', ${lmsLessonProgress.status})`,\n          lastAccessedAt: new Date(),\n          quizScore: score,\n          quizPassed: passed,\n          completedAt: passed\n            ? sql`COALESCE(${lmsLessonProgress.completedAt}, VALUES(${lmsLessonProgress.completedAt}))`\n            : lmsLessonProgress.completedAt,\n          attempts: sql`${lmsLessonProgress.attempts} + 1`,\n        },\n      });\n      if (passed) {\n        await recalcProgress(db, enrollment.id);\n        void emitEmailWorkflowEvent({\n          orgId: course.orgId,\n          eventType: \"lesson_completed\",\n          sourceType: \"lms_lesson_quiz\",\n          sourceId: input.lessonId,\n          idempotencyKey: `lesson_completed:${course.orgId}:${enrollment.id}:${input.lessonId}`,\n          recipientEmail: ctx.user.email,\n          recipientName: ctx.user.name,\n          recipientUserId: ctx.user.id,\n          payload: { courseId: course.id, courseSlug: course.slug, lessonId: input.lessonId, quizId: quiz.id, quizScore: score },\n        }).catch(() => {});\n        const [completedEnrollment] = await db.select({ completedAt: lmsEnrollments.completedAt })\n          .from(lmsEnrollments).where(eq(lmsEnrollments.id, enrollment.id)).limit(1);\n        if (completedEnrollment?.completedAt) {\n          void emitEmailWorkflowEvent({\n            orgId: course.orgId,\n            eventType: \"course_completed\",\n            sourceType: \"lms_enrollment\",\n            sourceId: enrollment.id,\n            idempotencyKey: `course_completed:${course.orgId}:${enrollment.id}`,\n            recipientEmail: ctx.user.email,\n            recipientName: ctx.user.name,\n            recipientUserId: ctx.user.id,\n            payload: { courseId: course.id, courseSlug: course.slug, courseTitle: course.title, enrollmentId: enrollment.id },\n          }).catch(() => {});\n        }\n",
        "after": "      let completionRequired: string | null = null;\n      if (submission.passed) {\n        try { await course360LaunchLmsCompleteLesson({ ctx, input: { lessonId: input.lessonId, courseSlug: input.courseSlug } }); }\n        catch (error) { if (error instanceof TRPCError && [\"PRECONDITION_FAILED\", \"BAD_REQUEST\"].includes(error.code)) completionRequired = error.message; else throw error; }\n"
      },
      {
        "start": 1865,
        "end": 1866,
        "before": "      return { score, passed, passingScore: quiz.passingScore, results };\n",
        "after": "      return { ...submission, completionRequired };\n"
      },
      {
        "start": 1876,
        "end": 1881,
        "before": "      if (!course.isFree) throw new TRPCError({ code: \"BAD_REQUEST\", message: \"This course requires payment\" });\n      if (course.status !== \"public\") throw new TRPCError({ code: \"FORBIDDEN\" });\n",
        "after": "      const selectedOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);\n      const publicScope = await resolvePublicOrganizationScope(db as any, ctx.req);\n      if (selectedOrgId !== course.orgId || !publicScope || publicScope.id !== course.orgId) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Open this course in its school and select that school before enrolling.\" });\n      if (!course.isFree || Number(course.price) !== 0) throw new TRPCError({ code: \"BAD_REQUEST\", message: \"This course requires payment\" });\n      if (course.status !== \"public\" || course.enrollmentClosed || (course.enrollmentCloseDate && new Date(course.enrollmentCloseDate).getTime() <= Date.now())) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Enrollment is not open for this course.\" });\n"
      },
      {
        "start": 1884,
        "end": 1889,
        "before": "      if (existing) return { enrollmentId: existing.id, alreadyEnrolled: true };\n",
        "after": "      if (existing) {\n        const active = await getActiveEnrollment(db as any, ctx.user.id, course.id);\n        if (!active || active.enrollmentType !== \"full\" || existing.orgId !== course.orgId) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Ask the school owner to review your existing enrollment before retrying.\" });\n        return { enrollmentId: existing.id, alreadyEnrolled: true };\n      }\n"
      },
      {
        "start": 1931,
        "end": 1935,
        "before": "      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n      const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);\n      if (!course) throw new TRPCError({ code: \"NOT_FOUND\" });\n\n      // Block checkout if enrollment close date has passed\n      if (course.enrollmentCloseDate && new Date(course.enrollmentCloseDate) < new Date()) {\n        throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Enrollment is closed for this cohort\" });\n      }\n\n      // DEBUG: log incoming pricingOptionId\n      console.log(`[createCheckout] courseSlug=${input.courseSlug} pricingOptionId=${input.pricingOptionId} (type=${typeof input.pricingOptionId})`);\n      // Resolve pricing: secondary option overrides primary course pricing\n      let pricingType: string = course.pricingType ?? (course.isFree ? \"free\" : \"one_time\");\n      let effectivePrice = course.price;\n      let effectiveDownPayment = course.downPayment ?? 0;\n      let effectiveInstallmentAmount = course.installmentAmount ?? 0;\n      let effectiveInstallmentCount = course.installmentCount ?? 0;\n      let effectiveInstallmentIntervalDays = course.installmentIntervalDays ?? 30;\n      let effectiveStripePriceId = course.stripePriceId;\n      let effectiveSubscriptionInterval = course.subscriptionInterval ?? \"monthly\";\n      let pricingOptionLabel: string | null = null;\n\n      if (input.pricingOptionId) {\n        const [opt] = await db.select().from(lmsPricingOptions)\n          .where(and(eq(lmsPricingOptions.id, input.pricingOptionId), eq(lmsPricingOptions.courseId, course.id), eq(lmsPricingOptions.isActive, true)))\n          .limit(1);\n        if (!opt) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Pricing option not found\" });\n        pricingType = opt.pricingType;\n        effectivePrice = opt.price;\n        effectiveDownPayment = opt.downPayment ?? 0;\n        effectiveInstallmentAmount = opt.installmentAmount ?? 0;\n        effectiveInstallmentCount = opt.installmentCount ?? 0;\n        effectiveInstallmentIntervalDays = opt.installmentIntervalDays ?? 30;\n        effectiveStripePriceId = opt.stripePriceId ?? null;\n        effectiveSubscriptionInterval = opt.subscriptionInterval ?? \"monthly\";\n        pricingOptionLabel = opt.label;\n      }\n\n      if (pricingType === \"free\") throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Use enrollFree for free courses\" });\n\n      // \u2500\u2500 Duplicate charge prevention \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n      // If the user is already enrolled, return a special response so the\n      // frontend can redirect them to the player instead of creating a new\n      // Stripe session.\n      const [existingEnrollment] = await db\n        .select({ id: lmsEnrollments.id })\n        .from(lmsEnrollments)\n        .where(and(\n          eq(lmsEnrollments.userId, ctx.user.id),\n          eq(lmsEnrollments.courseId, course.id),\n        ))\n        .limit(1);\n      if (existingEnrollment) {\n        return { alreadyEnrolled: true as const, courseSlug: course.slug, checkoutUrl: null };\n      }\n\n      const Stripe = (await import(\"stripe\")).default;\n      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: \"2024-06-20\" as any });\n\n      // Load per-org invoice settings\n      const _invoiceSettings = await getOrCreateOrgPaymentSettings(course.orgId).catch(() => null);\n      const [_orgRow] = await db.select({\n        name: organizations.name,\n        slug: organizations.slug,\n        customDomain: organizations.customDomain,\n        domainVerificationStatus: organizations.domainVerificationStatus,\n      }).from(organizations).where(eq(organizations.id, course.orgId)).limit(1);\n      if (!_orgRow) {\n        throw new TRPCError({ code: \"NOT_FOUND\", message: \"Organization not found\" });\n      }\n      const organizationBaseUrl = getOrgBaseUrl(\n        _orgRow.slug,\n        _orgRow.customDomain,\n        _orgRow.domainVerificationStatus,\n      );\n      const _buildInvoiceOpts = (productLabel: string) => {\n        const prefix = _invoiceSettings?.invoicePrefix?.trim() || \"\";\n        const num = _invoiceSettings?.nextInvoiceNumber ?? 1;\n        const invoiceNum = prefix ? `${prefix}-${String(num).padStart(5, \"0\")}` : String(num).padStart(5, \"0\");\n        const descTemplate = _invoiceSettings?.purchaseDescriptionTemplate?.trim() || \"\";\n        const studentName = ctx.user.name ?? ctx.user.email ?? \"Student\";\n        const orgName = _orgRow?.name ?? \"\";\n        const description = descTemplate\n          ? descTemplate.replace(/\\{courseName\\}/g, productLabel).replace(/\\{studentName\\}/g, studentName).replace(/\\{orgName\\}/g, orgName)\n          : `${productLabel} \u2014 ${studentName}`;\n        return {\n          payment_intent_data: { description, metadata: { invoice_number: invoiceNum } },\n          invoice_creation: { enabled: true, invoice_data: { description, custom_fields: [{ name: \"Invoice #\", value: invoiceNum }] } },\n        };\n      };\n      const _invoiceOpts = _buildInvoiceOpts(course.title);\n      // Increment nextInvoiceNumber (fire-and-forget)\n      if (_invoiceSettings) {\n        const { orgPaymentSettings: _ops } = await import(\"../../drizzle/schema\");\n        db.update(_ops).set({ nextInvoiceNumber: (_invoiceSettings.nextInvoiceNumber ?? 1) + 1 }).where(eq(_ops.orgId, course.orgId)).catch(() => {});\n      }\n\n      const orderBumpCheckout = await buildOrderBumpCheckoutLine(db, {\n        orderBumpId: input.orderBumpId,\n        triggerType: \"course\",\n        triggerProductId: course.id,\n        currency: course.currency,\n      });\n      const shippingOptions = orderBumpCheckout?.requiresShipping\n        ? { shipping_address_collection: { allowed_countries: [\"US\", \"CA\"] as any } }\n        : {};\n\n      // Create order record (use effective pricing \u2014 may come from secondary option)\n      const orderAmount = (pricingType === \"payment_plan\"\n        ? effectiveDownPayment\n        : effectivePrice * input.seats) + (orderBumpCheckout?.amount ?? 0);\n      const [orderResult] = await db.insert(lmsOrders).values({\n        userId: ctx.user.id, courseId: course.id,\n        amount: orderAmount,\n        affiliateId: null, seats: input.seats, status: \"pending\",\n      }).$returningId();\n\n      const commonMeta = {\n        user_id: ctx.user.id.toString(),\n        course_id: course.id.toString(),\n        order_id: orderResult.id.toString(),\n        affiliate_code: input.affiliateCode ?? \"\",\n        seats: input.seats.toString(),\n        pricing_type: pricingType,\n        trigger_order_type: \"course\",\n        ...orderBumpCheckout?.metadata,\n      };\n      const coursePath = `/courses/${encodeURIComponent(course.slug)}`;\n      const successUrl = `${organizationBaseUrl}${coursePath}/success?session_id={CHECKOUT_SESSION_ID}`;\n      const cancelUrl = `${organizationBaseUrl}${coursePath}`;\n\n      let session: any;\n\n      // Resolve promo code to a Stripe promotion code ID if provided\n      let discounts: Array<{ promotion_code: string }> | undefined;\n      if (input.promoCode) {\n        try {\n          const promoCodes = await stripe.promotionCodes.list({ code: input.promoCode.toUpperCase(), active: true, limit: 1 });\n          if (promoCodes.data[0]) discounts = [{ promotion_code: promoCodes.data[0].id }];\n        } catch { /* ignore \u2014 checkout still works without promo */ }\n      }\n      const promoOpts = discounts ? { discounts } : { allow_promotion_codes: true };\n\n      const productName = pricingOptionLabel ? `${course.title} \u2014 ${pricingOptionLabel}` : course.title;\n\n      if (pricingType === \"one_time\") {\n        // If the option has a pre-created Stripe Price ID, use it directly\n        const lineItem = effectiveStripePriceId\n          ? { price: effectiveStripePriceId, quantity: input.seats }\n          : {\n              price_data: {\n                currency: course.currency,\n                product_data: { name: productName, description: course.subtitle ?? undefined },\n                unit_amount: Math.round(Number(effectivePrice) * 100),\n              },\n              quantity: input.seats,\n            };\n        session = await stripe.checkout.sessions.create({\n          mode: \"payment\",\n          customer_email: ctx.user.email ?? undefined,\n          ...promoOpts,\n          line_items: [lineItem, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],\n          success_url: successUrl, cancel_url: cancelUrl,\n          client_reference_id: ctx.user.id.toString(),\n          metadata: { ...commonMeta, pricing_option_id: input.pricingOptionId?.toString() ?? \"\" },\n          ...shippingOptions,\n        });\n\n      } else if (pricingType === \"subscription\") {\n        // Create or reuse a Stripe Price for this subscription option\n        let stripePriceId = effectiveStripePriceId;\n        if (!stripePriceId) {\n          const intervalMap: Record<string, \"month\" | \"year\"> = { monthly: \"month\", quarterly: \"month\", annual: \"year\" };\n          const intervalCountMap: Record<string, number> = { monthly: 1, quarterly: 3, annual: 1 };\n          const interval = effectiveSubscriptionInterval;\n          const stripeProduct = await stripe.products.create({\n            name: productName,\n            description: course.subtitle ?? undefined,\n            metadata: { course_id: course.id.toString() },\n          });\n          const stripePrice = await stripe.prices.create({\n            product: stripeProduct.id,\n            unit_amount: Math.round(Number(effectivePrice) * 100),\n            currency: course.currency,\n            recurring: { interval: intervalMap[interval], interval_count: intervalCountMap[interval] },\n          });\n          stripePriceId = stripePrice.id;\n          // Cache on the option row (or course if primary)\n          if (input.pricingOptionId) {\n            await db.update(lmsPricingOptions).set({ stripePriceId }).where(eq(lmsPricingOptions.id, input.pricingOptionId));\n          } else {\n            await db.update(lmsCourses).set({ stripePriceId }).where(eq(lmsCourses.id, course.id));\n          }\n        }\n        session = await stripe.checkout.sessions.create({\n          mode: \"subscription\",\n          customer_email: ctx.user.email ?? undefined,\n          ...promoOpts,\n          line_items: [{ price: stripePriceId, quantity: 1 }, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],\n          success_url: successUrl, cancel_url: cancelUrl,\n          client_reference_id: ctx.user.id.toString(),\n          metadata: { ...commonMeta, pricing_option_id: input.pricingOptionId?.toString() ?? \"\" },\n          ...shippingOptions,\n          ..._invoiceOpts,\n        });\n\n      } else if (pricingType === \"payment_plan\") {\n        // Charge down payment now; installments handled via subscription\n        const downPayment = effectiveDownPayment;\n        const installmentAmount = effectiveInstallmentAmount;\n        const installmentCount = effectiveInstallmentCount;\n        const intervalDays = effectiveInstallmentIntervalDays;\n        const lineItems: any[] = [];\n        if (downPayment > 0) {\n          lineItems.push({\n            price_data: {\n              currency: course.currency,\n              product_data: { name: `${productName} \u2014 Down Payment` },\n              unit_amount: Math.round(Number(downPayment) * 100),\n            },\n            quantity: 1,\n          });\n        }\n        if (installmentAmount > 0 && installmentCount > 0) {\n          let stripePriceId = effectiveStripePriceId;\n          if (!stripePriceId) {\n            const stripeProduct = await stripe.products.create({\n              name: `${productName} \u2014 Installment`,\n              metadata: { course_id: course.id.toString() },\n            });\n            const intervalMonths = Math.round(intervalDays / 30) || 1;\n            const stripePrice = await stripe.prices.create({\n              product: stripeProduct.id,\n              unit_amount: Math.round(Number(installmentAmount) * 100),\n              currency: course.currency,\n              recurring: { interval: \"month\", interval_count: intervalMonths },\n            });\n            stripePriceId = stripePrice.id;\n            if (input.pricingOptionId) {\n              await db.update(lmsPricingOptions).set({ stripePriceId }).where(eq(lmsPricingOptions.id, input.pricingOptionId));\n            } else {\n              await db.update(lmsCourses).set({ stripePriceId }).where(eq(lmsCourses.id, course.id));\n            }\n          }\n          lineItems.push({ price: stripePriceId, quantity: 1 });\n        }\n        const hasInstallments = installmentAmount > 0 && installmentCount > 0;\n        session = await stripe.checkout.sessions.create({\n          mode: hasInstallments ? \"subscription\" : \"payment\",\n          customer_email: ctx.user.email ?? undefined,\n          ...promoOpts,\n          line_items: [...lineItems, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],\n          success_url: successUrl, cancel_url: cancelUrl,\n          client_reference_id: ctx.user.id.toString(),\n          metadata: { ...commonMeta, installment_count: installmentCount.toString(), pricing_option_id: input.pricingOptionId?.toString() ?? \"\" },\n          ...shippingOptions,\n          ..._invoiceOpts,\n        });\n      } else {\n        throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Unknown pricing type\" });\n      }\n\n      if (!session) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\", message: \"Failed to create checkout session\" });\n      await db.update(lmsOrders).set({ stripeSessionId: session.id }).where(eq(lmsOrders.id, orderResult.id));\n      return { checkoutUrl: session.url, alreadyEnrolled: false as const };\n",
        "after": "      // Live compatibility delegates to the durable, school-owned purchase path.\n      const { lmsCheckoutLearnerRouter } = await import(\"./lmsCheckoutRouter\");\n      return course360LaunchCorrectiveCourseCheckout(ctx, input, value => lmsCheckoutLearnerRouter.createCaller(ctx).createHostedCheckoutSession(value));\n      // Retained former implementation is explicit and never an authority or fallback.\n"
      },
      {
        "start": 1953,
        "end": 1957,
        "before": "      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n\n      // 1. Create or find user account\n      const { getOrCreateUserByEmail } = await import('../db');\n      const { user } = await getOrCreateUserByEmail({\n        email: input.email.trim().toLowerCase(),\n        name: input.name.trim(),\n      });\n\n      // 2. Set session cookie \u2014 auto sign-in\n      const { sdk } = await import('../_core/sdk');\n      const { COOKIE_NAME, ONE_YEAR_MS } = await import('@shared/const');\n      const { getSessionCookieOptions } = await import('../_core/cookies');\n      const openId = `email:${input.email.trim().toLowerCase()}`;\n      // Persist openId on user row if not set\n      await db.update(users).set({ openId }).where(and(eq(users.id, user.id), isNull(users.openId)));\n      const sessionToken = await sdk.createSessionToken(openId, { name: input.name, expiresInMs: ONE_YEAR_MS });\n      const cookieOptions = getSessionCookieOptions(ctx.req);\n      ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });\n\n      // 3. Save as lead in funnel_leads\n      try {\n        await db.insert(funnelLeads).values({\n          funnelId: 0,\n          funnelPageId: 0,\n          email: input.email.trim().toLowerCase(),\n          name: input.name.trim(),\n          userId: user.id,\n          source: \"course_checkout\",\n          sourcePage: `/courses/${input.courseSlug}`,\n          referrer: input.referrer ?? null,\n          ipAddress: (ctx.req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ?? null,\n          userAgent: ctx.req.headers['user-agent'] ?? null,\n        });\n      } catch { /* non-fatal \u2014 lead capture failure should not block checkout */ }\n\n      // 4. Create Stripe checkout session (same logic as createCheckout but with user.id)\n      const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);\n      if (!course) throw new TRPCError({ code: \"NOT_FOUND\" });\n      if (course.enrollmentCloseDate && new Date(course.enrollmentCloseDate) < new Date()) {\n        throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Enrollment is closed for this cohort\" });\n      }\n\n      let pricingType: string = course.pricingType ?? (course.isFree ? \"free\" : \"one_time\");\n      let effectivePrice = course.price;\n      let effectiveDownPayment = course.downPayment ?? 0;\n      let effectiveInstallmentAmount = course.installmentAmount ?? 0;\n      let effectiveInstallmentCount = course.installmentCount ?? 0;\n      let effectiveInstallmentIntervalDays = course.installmentIntervalDays ?? 30;\n      let effectiveStripePriceId = course.stripePriceId;\n      let effectiveSubscriptionInterval = course.subscriptionInterval ?? \"monthly\";\n      let pricingOptionLabel: string | null = null;\n\n      if (input.pricingOptionId) {\n        const [opt] = await db.select().from(lmsPricingOptions)\n          .where(and(eq(lmsPricingOptions.id, input.pricingOptionId), eq(lmsPricingOptions.courseId, course.id), eq(lmsPricingOptions.isActive, true)))\n          .limit(1);\n        if (!opt) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Pricing option not found\" });\n        pricingType = opt.pricingType;\n        effectivePrice = opt.price;\n        effectiveDownPayment = opt.downPayment ?? 0;\n        effectiveInstallmentAmount = opt.installmentAmount ?? 0;\n        effectiveInstallmentCount = opt.installmentCount ?? 0;\n        effectiveInstallmentIntervalDays = opt.installmentIntervalDays ?? 30;\n        effectiveStripePriceId = opt.stripePriceId ?? null;\n        effectiveSubscriptionInterval = opt.subscriptionInterval ?? \"monthly\";\n        pricingOptionLabel = opt.label;\n      }\n\n      if (pricingType === \"free\") {\n        // Free course \u2014 just enroll directly\n        const existing = await db.select({ id: lmsEnrollments.id }).from(lmsEnrollments)\n          .where(and(eq(lmsEnrollments.userId, user.id), eq(lmsEnrollments.courseId, course.id))).limit(1);\n        if (!existing[0]) {\n          await db.insert(lmsEnrollments).values({ userId: user.id, courseId: course.id, status: \"active\", progressPercent: 0 });\n          try {\n            const [settings] = await db.select({ enrollmentEmailEnabled: platformSettings.enrollmentEmailEnabled, enrollmentEmailSubject: platformSettings.enrollmentEmailSubject, enrollmentEmailIntro: platformSettings.enrollmentEmailIntro }).from(platformSettings).limit(1);\n            if (settings?.enrollmentEmailEnabled !== false && course.sendEnrollmentEmail) {\n              const accessToken = await getOrCreateAccessToken(user.id);\n              await sendEnrollmentEmail({\n                to: { name: user.displayName || user.name || \"Student\", email: user.email! },\n                courseTitle: course.title,\n                courseSlug: course.slug,\n                customSubject: settings?.enrollmentEmailSubject,\n                customIntro: settings?.enrollmentEmailIntro,\n                accessToken,\n                orgId: course.orgId ?? null,\n              });\n            }\n          } catch {}\n        }\n        return { checkoutUrl: null, enrolled: true };\n      }\n\n      const Stripe = (await import(\"stripe\")).default;\n      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: \"2024-06-20\" as any });\n\n      const [organization] = await db.select({\n        slug: organizations.slug,\n        customDomain: organizations.customDomain,\n        domainVerificationStatus: organizations.domainVerificationStatus,\n      }).from(organizations).where(eq(organizations.id, course.orgId)).limit(1);\n      if (!organization) {\n        throw new TRPCError({ code: \"NOT_FOUND\", message: \"Organization not found\" });\n      }\n      const organizationBaseUrl = getOrgBaseUrl(\n        organization.slug,\n        organization.customDomain,\n        organization.domainVerificationStatus,\n      );\n\n      const orderBumpCheckout = await buildOrderBumpCheckoutLine(db, {\n        orderBumpId: input.orderBumpId,\n        triggerType: \"course\",\n        triggerProductId: course.id,\n        currency: course.currency,\n      });\n      const shippingOptions = orderBumpCheckout?.requiresShipping\n        ? { shipping_address_collection: { allowed_countries: [\"US\", \"CA\"] as any } }\n        : {};\n\n      const orderAmount = (pricingType === \"payment_plan\"\n        ? effectiveDownPayment\n        : effectivePrice * 1) + (orderBumpCheckout?.amount ?? 0);\n      const [orderResult] = await db.insert(lmsOrders).values({\n        userId: user.id, courseId: course.id,\n        amount: orderAmount, affiliateId: null, seats: 1, status: \"pending\",\n      }).$returningId();\n\n      const commonMeta = {\n        user_id: user.id.toString(),\n        course_id: course.id.toString(),\n        order_id: orderResult.id.toString(),\n        affiliate_code: \"\",\n        seats: \"1\",\n        pricing_type: pricingType,\n        trigger_order_type: \"course\",\n        ...orderBumpCheckout?.metadata,\n      };\n\n      const coursePath = `/courses/${encodeURIComponent(course.slug)}`;\n      const successUrl = `${organizationBaseUrl}${coursePath}/success?session_id={CHECKOUT_SESSION_ID}`;\n      const cancelUrl = `${organizationBaseUrl}${coursePath}`;\n\n      let discounts: Array<{ promotion_code: string }> | undefined;\n      if (input.promoCode) {\n        try {\n          const promoCodes = await stripe.promotionCodes.list({ code: input.promoCode.toUpperCase(), active: true, limit: 1 });\n          if (promoCodes.data[0]) discounts = [{ promotion_code: promoCodes.data[0].id }];\n        } catch { /* ignore */ }\n      }\n      const promoOpts = discounts ? { discounts } : { allow_promotion_codes: true };\n      const productName = pricingOptionLabel ? `${course.title} \u2014 ${pricingOptionLabel}` : course.title;\n\n      let session: any;\n      if (pricingType === \"one_time\") {\n        const lineItem = effectiveStripePriceId\n          ? { price: effectiveStripePriceId, quantity: 1 }\n          : { price_data: { currency: course.currency, product_data: { name: productName, description: course.subtitle ?? undefined }, unit_amount: Math.round(Number(effectivePrice) * 100) }, quantity: 1 };\n        session = await stripe.checkout.sessions.create({\n          mode: \"payment\",\n          customer_email: input.email,\n          ...promoOpts,\n          line_items: [lineItem, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],\n          success_url: successUrl, cancel_url: cancelUrl,\n          client_reference_id: user.id.toString(),\n          metadata: { ...commonMeta, pricing_option_id: input.pricingOptionId?.toString() ?? \"\" },\n          ...shippingOptions,\n          ..._invoiceOpts,\n        });\n      } else if (pricingType === \"subscription\") {\n        let stripePriceId = effectiveStripePriceId;\n        if (!stripePriceId) {\n          const intervalMap: Record<string, \"month\" | \"year\"> = { monthly: \"month\", quarterly: \"month\", annual: \"year\" };\n          const intervalCountMap: Record<string, number> = { monthly: 1, quarterly: 3, annual: 1 };\n          const stripeProduct = await stripe.products.create({ name: productName, description: course.subtitle ?? undefined, metadata: { course_id: course.id.toString() } });\n          const stripePrice = await stripe.prices.create({ product: stripeProduct.id, unit_amount: Math.round(Number(effectivePrice) * 100), currency: course.currency, recurring: { interval: intervalMap[effectiveSubscriptionInterval], interval_count: intervalCountMap[effectiveSubscriptionInterval] } });\n          stripePriceId = stripePrice.id;\n          if (input.pricingOptionId) await db.update(lmsPricingOptions).set({ stripePriceId }).where(eq(lmsPricingOptions.id, input.pricingOptionId));\n          else await db.update(lmsCourses).set({ stripePriceId }).where(eq(lmsCourses.id, course.id));\n        }\n        session = await stripe.checkout.sessions.create({\n          mode: \"subscription\",\n          customer_email: input.email,\n          ...promoOpts,\n          line_items: [{ price: stripePriceId, quantity: 1 }, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],\n          success_url: successUrl, cancel_url: cancelUrl,\n          client_reference_id: user.id.toString(),\n          metadata: { ...commonMeta, pricing_option_id: input.pricingOptionId?.toString() ?? \"\" },\n          ...shippingOptions,\n        });\n      } else {\n        throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Unsupported pricing type for guest checkout\" });\n      }\n\n      if (!session) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\", message: \"Failed to create checkout session\" });\n      await db.update(lmsOrders).set({ stripeSessionId: session.id }).where(eq(lmsOrders.id, orderResult.id));\n      return { checkoutUrl: session.url, enrolled: false };\n",
        "after": "      // An entered email never proves identity; no user/session writes occur here.\n      const { lmsCheckoutLearnerRouter } = await import(\"./lmsCheckoutRouter\");\n      return lmsCheckoutLearnerRouter.createCaller(ctx).course360LaunchSchoolCommerceGuestCheckout(input);\n      // Retained former implementation is explicit and never called or used as fallback.\n"
      },
      {
        "start": 2180,
        "end": 2181,
        "before": "        )).limit(1);\n",
        "after": "        )).orderBy(desc(lmsCertificates.id)).limit(1);\n"
      },
      {
        "start": 3220,
        "end": 3221,
        "before": "        if (!canUseHiddenPrivateCourseVisibility(subscription?.plan, subscription?.status)) {\n",
        "after": "        if (!canUseHiddenPrivateCourseVisibility(subscription?.plan, subscription?.status, subscription ?? null)) {\n"
      },
      {
        "start": 3833,
        "end": 4318,
        "before": "",
        "after": "\n\n/** Preservation-only former checkout implementations. Never called, exported, mounted, or used as a fallback. */\ntype Course360RetainedCheckoutContext = TrpcContext & { user: NonNullable<TrpcContext[\"user\"]> };\nasync function course360RetainedCourseCheckout(ctx: Course360RetainedCheckoutContext, input: {\n  courseSlug: string; affiliateCode?: string; seats: number; origin: string;\n  orderBumpId?: number; pricingOptionId?: number; promoCode?: string;\n}) {\n      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n      const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);\n      if (!course) throw new TRPCError({ code: \"NOT_FOUND\" });\n\n      // Block checkout if enrollment close date has passed\n      if (course.enrollmentCloseDate && new Date(course.enrollmentCloseDate) < new Date()) {\n        throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Enrollment is closed for this cohort\" });\n      }\n\n      // DEBUG: log incoming pricingOptionId\n      console.log(`[createCheckout] courseSlug=${input.courseSlug} pricingOptionId=${input.pricingOptionId} (type=${typeof input.pricingOptionId})`);\n      // Resolve pricing: secondary option overrides primary course pricing\n      let pricingType: string = course.pricingType ?? (course.isFree ? \"free\" : \"one_time\");\n      let effectivePrice = Number(course.price);\n      let effectiveDownPayment = Number(course.downPayment ?? 0);\n      let effectiveInstallmentAmount = Number(course.installmentAmount ?? 0);\n      let effectiveInstallmentCount = course.installmentCount ?? 0;\n      let effectiveInstallmentIntervalDays = course.installmentIntervalDays ?? 30;\n      let effectiveStripePriceId = course.stripePriceId;\n      let effectiveSubscriptionInterval = course.subscriptionInterval ?? \"monthly\";\n      let pricingOptionLabel: string | null = null;\n\n      if (input.pricingOptionId) {\n        const [opt] = await db.select().from(lmsPricingOptions)\n          .where(and(eq(lmsPricingOptions.id, input.pricingOptionId), eq(lmsPricingOptions.courseId, course.id), eq(lmsPricingOptions.isActive, true)))\n          .limit(1);\n        if (!opt) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Pricing option not found\" });\n        pricingType = opt.pricingType;\n        effectivePrice = Number(opt.price);\n        effectiveDownPayment = Number(opt.downPayment ?? 0);\n        effectiveInstallmentAmount = Number(opt.installmentAmount ?? 0);\n        effectiveInstallmentCount = opt.installmentCount ?? 0;\n        effectiveInstallmentIntervalDays = opt.installmentIntervalDays ?? 30;\n        effectiveStripePriceId = opt.stripePriceId ?? null;\n        effectiveSubscriptionInterval = opt.subscriptionInterval ?? \"monthly\";\n        pricingOptionLabel = opt.label;\n      }\n\n      if (pricingType === \"free\") throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Use enrollFree for free courses\" });\n\n      // \u2500\u2500 Duplicate charge prevention \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n      // If the user is already enrolled, return a special response so the\n      // frontend can redirect them to the player instead of creating a new\n      // Stripe session.\n      const [existingEnrollment] = await db\n        .select({ id: lmsEnrollments.id })\n        .from(lmsEnrollments)\n        .where(and(\n          eq(lmsEnrollments.userId, ctx.user.id),\n          eq(lmsEnrollments.courseId, course.id),\n        ))\n        .limit(1);\n      if (existingEnrollment) {\n        return { alreadyEnrolled: true as const, courseSlug: course.slug, checkoutUrl: null };\n      }\n\n      const Stripe = (await import(\"stripe\")).default;\n      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: \"2024-06-20\" as any });\n\n      // Load per-org invoice settings\n      const _invoiceSettings = await getOrCreateOrgPaymentSettings(course.orgId).catch(() => null);\n      const [_orgRow] = await db.select({\n        name: organizations.name,\n        slug: organizations.slug,\n        customDomain: organizations.customDomain,\n        domainVerificationStatus: organizations.domainVerificationStatus,\n      }).from(organizations).where(eq(organizations.id, course.orgId)).limit(1);\n      if (!_orgRow) {\n        throw new TRPCError({ code: \"NOT_FOUND\", message: \"Organization not found\" });\n      }\n      const organizationBaseUrl = getOrgBaseUrl(\n        _orgRow.slug,\n        _orgRow.customDomain,\n        _orgRow.domainVerificationStatus,\n      );\n      const _buildInvoiceOpts = (productLabel: string) => {\n        const prefix = _invoiceSettings?.invoicePrefix?.trim() || \"\";\n        const num = _invoiceSettings?.nextInvoiceNumber ?? 1;\n        const invoiceNum = prefix ? `${prefix}-${String(num).padStart(5, \"0\")}` : String(num).padStart(5, \"0\");\n        const descTemplate = _invoiceSettings?.purchaseDescriptionTemplate?.trim() || \"\";\n        const studentName = ctx.user.name ?? ctx.user.email ?? \"Student\";\n        const orgName = _orgRow?.name ?? \"\";\n        const description = descTemplate\n          ? descTemplate.replace(/\\{courseName\\}/g, productLabel).replace(/\\{studentName\\}/g, studentName).replace(/\\{orgName\\}/g, orgName)\n          : `${productLabel} \u2014 ${studentName}`;\n        return {\n          payment_intent_data: { description, metadata: { invoice_number: invoiceNum } },\n          invoice_creation: { enabled: true, invoice_data: { description, custom_fields: [{ name: \"Invoice #\", value: invoiceNum }] } },\n        };\n      };\n      const _invoiceOpts = _buildInvoiceOpts(course.title);\n      // Increment nextInvoiceNumber (fire-and-forget)\n      if (_invoiceSettings) {\n        const { orgPaymentSettings: _ops } = await import(\"../../drizzle/schema\");\n        db.update(_ops).set({ nextInvoiceNumber: (_invoiceSettings.nextInvoiceNumber ?? 1) + 1 }).where(eq(_ops.orgId, course.orgId)).catch(() => {});\n      }\n\n      const orderBumpCheckout = await buildOrderBumpCheckoutLine(db, {\n        orderBumpId: input.orderBumpId,\n        triggerType: \"course\",\n        triggerProductId: course.id,\n        currency: course.currency,\n      });\n      const shippingOptions = orderBumpCheckout?.requiresShipping\n        ? { shipping_address_collection: { allowed_countries: [\"US\", \"CA\"] as any } }\n        : {};\n\n      // Create order record (use effective pricing \u2014 may come from secondary option)\n      const orderAmount = (pricingType === \"payment_plan\"\n        ? effectiveDownPayment\n        : effectivePrice * input.seats) + (orderBumpCheckout?.amount ?? 0);\n      const [orderResult] = await db.insert(lmsOrders).values({\n        orgId: course.orgId, userId: ctx.user.id, courseId: course.id,\n        amount: orderAmount.toFixed(2),\n        affiliateId: null, seats: input.seats, status: \"pending\",\n      }).$returningId();\n\n      const commonMeta = {\n        user_id: ctx.user.id.toString(),\n        course_id: course.id.toString(),\n        order_id: orderResult.id.toString(),\n        affiliate_code: input.affiliateCode ?? \"\",\n        seats: input.seats.toString(),\n        pricing_type: pricingType,\n        trigger_order_type: \"course\",\n        ...orderBumpCheckout?.metadata,\n      };\n      const coursePath = `/courses/${encodeURIComponent(course.slug)}`;\n      const successUrl = `${organizationBaseUrl}${coursePath}/success?session_id={CHECKOUT_SESSION_ID}`;\n      const cancelUrl = `${organizationBaseUrl}${coursePath}`;\n\n      let session: any;\n\n      // Resolve promo code to a Stripe promotion code ID if provided\n      let discounts: Array<{ promotion_code: string }> | undefined;\n      if (input.promoCode) {\n        try {\n          const promoCodes = await stripe.promotionCodes.list({ code: input.promoCode.toUpperCase(), active: true, limit: 1 });\n          if (promoCodes.data[0]) discounts = [{ promotion_code: promoCodes.data[0].id }];\n        } catch { /* ignore \u2014 checkout still works without promo */ }\n      }\n      const promoOpts = discounts ? { discounts } : { allow_promotion_codes: true };\n\n      const productName = pricingOptionLabel ? `${course.title} \u2014 ${pricingOptionLabel}` : course.title;\n\n      if (pricingType === \"one_time\") {\n        // If the option has a pre-created Stripe Price ID, use it directly\n        const lineItem = effectiveStripePriceId\n          ? { price: effectiveStripePriceId, quantity: input.seats }\n          : {\n              price_data: {\n                currency: course.currency,\n                product_data: { name: productName, description: course.subtitle ?? undefined },\n                unit_amount: Math.round(Number(effectivePrice) * 100),\n              },\n              quantity: input.seats,\n            };\n        session = await stripe.checkout.sessions.create({\n          mode: \"payment\",\n          customer_email: ctx.user.email ?? undefined,\n          ...promoOpts,\n          line_items: [lineItem, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],\n          success_url: successUrl, cancel_url: cancelUrl,\n          client_reference_id: ctx.user.id.toString(),\n          metadata: { ...commonMeta, pricing_option_id: input.pricingOptionId?.toString() ?? \"\" },\n          ...shippingOptions,\n        });\n\n      } else if (pricingType === \"subscription\") {\n        // Create or reuse a Stripe Price for this subscription option\n        let stripePriceId = effectiveStripePriceId;\n        if (!stripePriceId) {\n          const intervalMap: Record<string, \"month\" | \"year\"> = { monthly: \"month\", quarterly: \"month\", annual: \"year\" };\n          const intervalCountMap: Record<string, number> = { monthly: 1, quarterly: 3, annual: 1 };\n          const interval = effectiveSubscriptionInterval;\n          const stripeProduct = await stripe.products.create({\n            name: productName,\n            description: course.subtitle ?? undefined,\n            metadata: { course_id: course.id.toString() },\n          });\n          const stripePrice = await stripe.prices.create({\n            product: stripeProduct.id,\n            unit_amount: Math.round(Number(effectivePrice) * 100),\n            currency: course.currency,\n            recurring: { interval: intervalMap[interval], interval_count: intervalCountMap[interval] },\n          });\n          stripePriceId = stripePrice.id;\n          // Cache on the option row (or course if primary)\n          if (input.pricingOptionId) {\n            await db.update(lmsPricingOptions).set({ stripePriceId }).where(eq(lmsPricingOptions.id, input.pricingOptionId));\n          } else {\n            await db.update(lmsCourses).set({ stripePriceId }).where(eq(lmsCourses.id, course.id));\n          }\n        }\n        session = await stripe.checkout.sessions.create({\n          mode: \"subscription\",\n          customer_email: ctx.user.email ?? undefined,\n          ...promoOpts,\n          line_items: [{ price: stripePriceId, quantity: 1 }, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],\n          success_url: successUrl, cancel_url: cancelUrl,\n          client_reference_id: ctx.user.id.toString(),\n          metadata: { ...commonMeta, pricing_option_id: input.pricingOptionId?.toString() ?? \"\" },\n          ...shippingOptions,\n          ..._invoiceOpts,\n        });\n\n      } else if (pricingType === \"payment_plan\") {\n        // Charge down payment now; installments handled via subscription\n        const downPayment = effectiveDownPayment;\n        const installmentAmount = effectiveInstallmentAmount;\n        const installmentCount = effectiveInstallmentCount;\n        const intervalDays = effectiveInstallmentIntervalDays;\n        const lineItems: any[] = [];\n        if (downPayment > 0) {\n          lineItems.push({\n            price_data: {\n              currency: course.currency,\n              product_data: { name: `${productName} \u2014 Down Payment` },\n              unit_amount: Math.round(Number(downPayment) * 100),\n            },\n            quantity: 1,\n          });\n        }\n        if (installmentAmount > 0 && installmentCount > 0) {\n          let stripePriceId = effectiveStripePriceId;\n          if (!stripePriceId) {\n            const stripeProduct = await stripe.products.create({\n              name: `${productName} \u2014 Installment`,\n              metadata: { course_id: course.id.toString() },\n            });\n            const intervalMonths = Math.round(intervalDays / 30) || 1;\n            const stripePrice = await stripe.prices.create({\n              product: stripeProduct.id,\n              unit_amount: Math.round(Number(installmentAmount) * 100),\n              currency: course.currency,\n              recurring: { interval: \"month\", interval_count: intervalMonths },\n            });\n            stripePriceId = stripePrice.id;\n            if (input.pricingOptionId) {\n              await db.update(lmsPricingOptions).set({ stripePriceId }).where(eq(lmsPricingOptions.id, input.pricingOptionId));\n            } else {\n              await db.update(lmsCourses).set({ stripePriceId }).where(eq(lmsCourses.id, course.id));\n            }\n          }\n          lineItems.push({ price: stripePriceId, quantity: 1 });\n        }\n        const hasInstallments = installmentAmount > 0 && installmentCount > 0;\n        session = await stripe.checkout.sessions.create({\n          mode: hasInstallments ? \"subscription\" : \"payment\",\n          customer_email: ctx.user.email ?? undefined,\n          ...promoOpts,\n          line_items: [...lineItems, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],\n          success_url: successUrl, cancel_url: cancelUrl,\n          client_reference_id: ctx.user.id.toString(),\n          metadata: { ...commonMeta, installment_count: installmentCount.toString(), pricing_option_id: input.pricingOptionId?.toString() ?? \"\" },\n          ...shippingOptions,\n          ..._invoiceOpts,\n        });\n      } else {\n        throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Unknown pricing type\" });\n      }\n\n      if (!session) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\", message: \"Failed to create checkout session\" });\n      await db.update(lmsOrders).set({ stripeSessionId: session.id }).where(eq(lmsOrders.id, orderResult.id));\n      return { checkoutUrl: session.url, alreadyEnrolled: false as const };\n}\nasync function course360RetainedGuestCheckout(ctx: TrpcContext, input: {\n  courseSlug: string; name: string; email: string; origin: string; referrer?: string;\n  pricingOptionId?: number; orderBumpId?: number; promoCode?: string;\n}) {\n      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n\n      // 1. Create or find user account\n      const { getOrCreateUserByEmail } = await import('../db');\n      const { user } = await getOrCreateUserByEmail({\n        email: input.email.trim().toLowerCase(),\n        name: input.name.trim(),\n      });\n\n      // 2. Set session cookie \u2014 auto sign-in\n      const { sdk } = await import('../_core/sdk');\n      const { COOKIE_NAME, ONE_YEAR_MS } = await import('@shared/const');\n      const { getSessionCookieOptions } = await import('../_core/cookies');\n      const openId = `email:${input.email.trim().toLowerCase()}`;\n      // Persist openId on user row if not set\n      await db.update(users).set({ openId }).where(and(eq(users.id, user.id), isNull(users.openId)));\n      const sessionToken = await sdk.createSessionToken(openId, { name: input.name, expiresInMs: ONE_YEAR_MS });\n      const cookieOptions = getSessionCookieOptions(ctx.req);\n      ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });\n\n      // 3. Save as lead in funnel_leads\n      const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);\n      if (!course) throw new TRPCError({ code: \"NOT_FOUND\" });\n      try {\n        await db.insert(funnelLeads).values({\n          orgId: course.orgId,\n          pageId: 0,\n          email: input.email.trim().toLowerCase(),\n          name: input.name.trim(),\n          leadData: {\n            funnelId: 0, funnelPageId: 0, userId: user.id, source: \"course_checkout\",\n            sourcePage: `/courses/${input.courseSlug}`, referrer: input.referrer ?? null,\n            ipAddress: (typeof ctx.req.headers['x-forwarded-for'] === \"string\" ? ctx.req.headers['x-forwarded-for'].split(',')[0]?.trim() : undefined) ?? null,\n            userAgent: ctx.req.headers['user-agent'] ?? null,\n          },\n        });\n      } catch { /* non-fatal \u2014 lead capture failure should not block checkout */ }\n\n      // 4. Create Stripe checkout session (same logic as createCheckout but with user.id)\n      if (course.enrollmentCloseDate && new Date(course.enrollmentCloseDate) < new Date()) {\n        throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Enrollment is closed for this cohort\" });\n      }\n\n      let pricingType: string = course.pricingType ?? (course.isFree ? \"free\" : \"one_time\");\n      let effectivePrice = Number(course.price);\n      let effectiveDownPayment = Number(course.downPayment ?? 0);\n      let effectiveInstallmentAmount = Number(course.installmentAmount ?? 0);\n      let effectiveInstallmentCount = course.installmentCount ?? 0;\n      let effectiveInstallmentIntervalDays = course.installmentIntervalDays ?? 30;\n      let effectiveStripePriceId = course.stripePriceId;\n      let effectiveSubscriptionInterval = course.subscriptionInterval ?? \"monthly\";\n      let pricingOptionLabel: string | null = null;\n\n      if (input.pricingOptionId) {\n        const [opt] = await db.select().from(lmsPricingOptions)\n          .where(and(eq(lmsPricingOptions.id, input.pricingOptionId), eq(lmsPricingOptions.courseId, course.id), eq(lmsPricingOptions.isActive, true)))\n          .limit(1);\n        if (!opt) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Pricing option not found\" });\n        pricingType = opt.pricingType;\n        effectivePrice = Number(opt.price);\n        effectiveDownPayment = Number(opt.downPayment ?? 0);\n        effectiveInstallmentAmount = Number(opt.installmentAmount ?? 0);\n        effectiveInstallmentCount = opt.installmentCount ?? 0;\n        effectiveInstallmentIntervalDays = opt.installmentIntervalDays ?? 30;\n        effectiveStripePriceId = opt.stripePriceId ?? null;\n        effectiveSubscriptionInterval = opt.subscriptionInterval ?? \"monthly\";\n        pricingOptionLabel = opt.label;\n      }\n\n      if (pricingType === \"free\") {\n        // Free course \u2014 just enroll directly\n        const existing = await db.select({ id: lmsEnrollments.id }).from(lmsEnrollments)\n          .where(and(eq(lmsEnrollments.userId, user.id), eq(lmsEnrollments.courseId, course.id))).limit(1);\n        if (!existing[0]) {\n          await db.insert(lmsEnrollments).values({ orgId: course.orgId, userId: user.id, courseId: course.id, status: \"active\", progressPercent: \"0\" });\n          try {\n            const [settingsRow] = await db.select().from(platformSettings).limit(1);\n            const settings = settingsRow ? {\n              enrollmentEmailEnabled: course360LaunchCorrectiveLegacyBoolean(settingsRow, \"enrollmentEmailEnabled\"),\n              enrollmentEmailSubject: course360LaunchCorrectiveLegacyString(settingsRow, \"enrollmentEmailSubject\"),\n              enrollmentEmailIntro: course360LaunchCorrectiveLegacyString(settingsRow, \"enrollmentEmailIntro\"),\n            } : undefined;\n            if (settings?.enrollmentEmailEnabled !== false && course.sendEnrollmentEmail) {\n              const accessToken = await getOrCreateAccessToken(user.id);\n              await sendEnrollmentEmail({\n                to: { name: course360LaunchCorrectiveLegacyString(user, \"displayName\") || user.name || \"Student\", email: user.email! },\n                courseTitle: course.title,\n                courseSlug: course.slug,\n                customSubject: settings?.enrollmentEmailSubject,\n                customIntro: settings?.enrollmentEmailIntro,\n                accessToken,\n                orgId: course.orgId ?? null,\n              });\n            }\n          } catch {}\n        }\n        return { checkoutUrl: null, enrolled: true };\n      }\n\n      const Stripe = (await import(\"stripe\")).default;\n      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: \"2024-06-20\" as any });\n\n      const [organization] = await db.select({\n        slug: organizations.slug,\n        customDomain: organizations.customDomain,\n        domainVerificationStatus: organizations.domainVerificationStatus,\n      }).from(organizations).where(eq(organizations.id, course.orgId)).limit(1);\n      if (!organization) {\n        throw new TRPCError({ code: \"NOT_FOUND\", message: \"Organization not found\" });\n      }\n      const organizationBaseUrl = getOrgBaseUrl(\n        organization.slug,\n        organization.customDomain,\n        organization.domainVerificationStatus,\n      );\n\n      const orderBumpCheckout = await buildOrderBumpCheckoutLine(db, {\n        orderBumpId: input.orderBumpId,\n        triggerType: \"course\",\n        triggerProductId: course.id,\n        currency: course.currency,\n      });\n      const shippingOptions = orderBumpCheckout?.requiresShipping\n        ? { shipping_address_collection: { allowed_countries: [\"US\", \"CA\"] as any } }\n        : {};\n\n      const orderAmount = (pricingType === \"payment_plan\"\n        ? effectiveDownPayment\n        : effectivePrice * 1) + (orderBumpCheckout?.amount ?? 0);\n      const [orderResult] = await db.insert(lmsOrders).values({\n        orgId: course.orgId, userId: user.id, courseId: course.id,\n        amount: orderAmount.toFixed(2), affiliateId: null, seats: 1, status: \"pending\",\n      }).$returningId();\n\n      const commonMeta = {\n        user_id: user.id.toString(),\n        course_id: course.id.toString(),\n        order_id: orderResult.id.toString(),\n        affiliate_code: \"\",\n        seats: \"1\",\n        pricing_type: pricingType,\n        trigger_order_type: \"course\",\n        ...orderBumpCheckout?.metadata,\n      };\n\n      const coursePath = `/courses/${encodeURIComponent(course.slug)}`;\n      const successUrl = `${organizationBaseUrl}${coursePath}/success?session_id={CHECKOUT_SESSION_ID}`;\n      const cancelUrl = `${organizationBaseUrl}${coursePath}`;\n\n      let discounts: Array<{ promotion_code: string }> | undefined;\n      if (input.promoCode) {\n        try {\n          const promoCodes = await stripe.promotionCodes.list({ code: input.promoCode.toUpperCase(), active: true, limit: 1 });\n          if (promoCodes.data[0]) discounts = [{ promotion_code: promoCodes.data[0].id }];\n        } catch { /* ignore */ }\n      }\n      const promoOpts = discounts ? { discounts } : { allow_promotion_codes: true };\n      const productName = pricingOptionLabel ? `${course.title} \u2014 ${pricingOptionLabel}` : course.title;\n\n      const _invoiceOpts: Record<string, never> = {}; // No guest invoice configuration was declared in this retained block.\n      let session: any;\n      if (pricingType === \"one_time\") {\n        const lineItem = effectiveStripePriceId\n          ? { price: effectiveStripePriceId, quantity: 1 }\n          : { price_data: { currency: course.currency, product_data: { name: productName, description: course.subtitle ?? undefined }, unit_amount: Math.round(Number(effectivePrice) * 100) }, quantity: 1 };\n        session = await stripe.checkout.sessions.create({\n          mode: \"payment\",\n          customer_email: input.email,\n          ...promoOpts,\n          line_items: [lineItem, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],\n          success_url: successUrl, cancel_url: cancelUrl,\n          client_reference_id: user.id.toString(),\n          metadata: { ...commonMeta, pricing_option_id: input.pricingOptionId?.toString() ?? \"\" },\n          ...shippingOptions,\n          ..._invoiceOpts,\n        });\n      } else if (pricingType === \"subscription\") {\n        let stripePriceId = effectiveStripePriceId;\n        if (!stripePriceId) {\n          const intervalMap: Record<string, \"month\" | \"year\"> = { monthly: \"month\", quarterly: \"month\", annual: \"year\" };\n          const intervalCountMap: Record<string, number> = { monthly: 1, quarterly: 3, annual: 1 };\n          const stripeProduct = await stripe.products.create({ name: productName, description: course.subtitle ?? undefined, metadata: { course_id: course.id.toString() } });\n          const stripePrice = await stripe.prices.create({ product: stripeProduct.id, unit_amount: Math.round(Number(effectivePrice) * 100), currency: course.currency, recurring: { interval: intervalMap[effectiveSubscriptionInterval], interval_count: intervalCountMap[effectiveSubscriptionInterval] } });\n          stripePriceId = stripePrice.id;\n          if (input.pricingOptionId) await db.update(lmsPricingOptions).set({ stripePriceId }).where(eq(lmsPricingOptions.id, input.pricingOptionId));\n          else await db.update(lmsCourses).set({ stripePriceId }).where(eq(lmsCourses.id, course.id));\n        }\n        session = await stripe.checkout.sessions.create({\n          mode: \"subscription\",\n          customer_email: input.email,\n          ...promoOpts,\n          line_items: [{ price: stripePriceId, quantity: 1 }, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],\n          success_url: successUrl, cancel_url: cancelUrl,\n          client_reference_id: user.id.toString(),\n          metadata: { ...commonMeta, pricing_option_id: input.pricingOptionId?.toString() ?? \"\" },\n          ...shippingOptions,\n        });\n      } else {\n        throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Unsupported pricing type for guest checkout\" });\n      }\n\n      if (!session) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\", message: \"Failed to create checkout session\" });\n      await db.update(lmsOrders).set({ stripeSessionId: session.id }).where(eq(lmsOrders.id, orderResult.id));\n      return { checkoutUrl: session.url, enrolled: false };\n}\n"
      }
    ]
  },
  {
    "path": "server/sendgrid.ts",
    "baselineSha256": "4661da7b50b5c5a3b91731c5b25fcdaf991b421f4230779b56d8e9ff61422e83",
    "approvedSha256": "8c6fa56f4b7826f304d872daf1c0a8d54a9627e96b3715b31c482774854672cd",
    "edits": [
      {
        "start": 71,
        "end": 72,
        "before": "    console.error(\"[SendGrid] Send failed:\", err?.response?.body ?? err);\n",
        "after": "    console.error(\"[SendGrid] Send failed; provider details withheld.\");\n"
      },
      {
        "start": 93,
        "end": 94,
        "before": "      console.error(\"[SendGrid] Failed to decrypt org key, falling back to platform key:\", e);\n",
        "after": "      console.error(\"[SendGrid] Failed to decrypt org key, falling back to platform key; details withheld.\");\n"
      }
    ]
  },
  {
    "path": "server/stripeRouter.ts",
    "baselineSha256": "037b1acccb75ff9d01449197d61fc5b23c5ced6296fa10d5dc15b25278734e57",
    "approvedSha256": "07d96c40b1f0ea244aba97446f0246c8448207f559282a274b8fec508fd18d60",
    "edits": [
      {
        "start": 38,
        "end": 41,
        "before": "",
        "after": "import { isCourse360LaunchOnboardingConfigured } from \"./lib/course360CrossToolOnboardingReadiness\";\nimport { getCourse360PaymentBootstrapStatus } from \"./lib/course360PaymentBootstrap\";\nimport { getCourse360LaunchOnboardingSchoolReadiness } from \"./lib/course360LaunchOnboardingCatalog\";\n"
      },
      {
        "start": 287,
        "end": 288,
        "before": "",
        "after": "  getSchoolSignupReadiness: publicProcedure.query(() => getCourse360LaunchOnboardingSchoolReadiness()),\n"
      },
      {
        "start": 290,
        "end": 297,
        "before": "",
        "after": "    const onboardingReady = isCourse360LaunchOnboardingConfigured();\n    const schoolCatalogReady = [\"starter\", \"builder\", \"pro\"].every(plan => [\"monthly\", \"annual\"].every(interval => /^price_[A-Za-z0-9_]+$/.test(STRIPE_PRICE_IDS[`${plan}_${interval}`] ?? \"\")));\n    const bootstrapReady = getCourse360PaymentBootstrapStatus().state === \"ready\";\n    // Existing inline school sales consume ready/publishableKey. Do not disable\n    // that separate journey because a platform-signup dependency is unavailable.\n    const ready = readiness.ready && course360PaymentLedgerReady();\n    const schoolSignupConfigured = ready && bootstrapReady && schoolCatalogReady && onboardingReady;\n"
      },
      {
        "start": 298,
        "end": 299,
        "before": "      ready: readiness.ready && course360PaymentLedgerReady(),\n",
        "after": "      ready, schoolSignupConfigured, onboardingReady, schoolCatalogReady, bootstrapReady,\n"
      },
      {
        "start": 301,
        "end": 302,
        "before": "      publishableKey: readiness.ready && course360PaymentLedgerReady()\n",
        "after": "      publishableKey: ready\n"
      },
      {
        "start": 337,
        "end": 340,
        "before": "",
        "after": "      if (!isCourse360LaunchOnboardingConfigured()) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"School account setup email is not configured. Please retry after support restores onboarding delivery.\" });\n      const signupReadiness = await getCourse360LaunchOnboardingSchoolReadiness();\n      if (!signupReadiness.ready) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: signupReadiness.reason ?? \"School signup is not ready. Please retry after support restores the payment configuration.\" });\n"
      },
      {
        "start": 372,
        "end": 373,
        "before": "      return { url: session.url };\n",
        "after": "      return { url: session.url, billingDisclosure: session.course360BillingDisclosure };\n"
      },
      {
        "start": 564,
        "end": 565,
        "before": "        return { url: session.url };\n",
        "after": "        return { url: session.url, billingDisclosure: session.course360BillingDisclosure };\n"
      }
    ]
  },
  {
    "path": "server/stripeWebhookRoutes.ts",
    "baselineSha256": "281ae609d1547f5e8e94a04386e138b448a4b3399700c36d84fa4262136952eb",
    "approvedSha256": "246fe18a181d5611e7fad775ab3113e5ea03184be8c127208233372451fdc49d",
    "edits": [
      {
        "start": 13,
        "end": 15,
        "before": "import { accountSetupHtml, courseEnrollmentHtml, trialActivatedHtml } from \"./emailTemplates\";\n",
        "after": "import { courseEnrollmentHtml } from \"./emailTemplates\";\nimport { course360LaunchOnboardingPending, deliverCourse360LaunchOnboarding } from \"./lib/course360LaunchOnboarding\";\n"
      },
      {
        "start": 383,
        "end": 385,
        "before": "",
        "after": "      if (existingFulfillment.status !== \"completed\" || existingFulfillment.stripeSubscriptionId !== subscriptionId || !existingFulfillment.orgId || !existingFulfillment.userId)\n        throw new Error(\"Standalone signup fulfillment requires exact committed identity reconciliation\");\n"
      },
      {
        "start": 396,
        "end": 396,
        "before": "    let setupToken: string | null = null;\n",
        "after": ""
      },
      {
        "start": 397,
        "end": 397,
        "before": "      setupToken = randomBytes(32).toString(\"hex\");\n",
        "after": ""
      },
      {
        "start": 405,
        "end": 405,
        "before": "        resetToken: setupToken,\n        resetTokenExpiry: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),\n",
        "after": ""
      },
      {
        "start": 453,
        "end": 454,
        "before": "",
        "after": "      rawStripeStatus: subscription.status,\n"
      },
      {
        "start": 484,
        "end": 485,
        "before": "      errorMessage: null,\n",
        "after": "      errorMessage: course360LaunchOnboardingPending(existingAccount),\n"
      },
      {
        "start": 489,
        "end": 490,
        "before": "      setupToken,\n",
        "after": "      setupToken: null,\n"
      },
      {
        "start": 515,
        "end": 517,
        "before": "  if (!result.duplicate) {\n    const accountUrl = result.setupToken\n      ? `${getCourse360PlatformAppUrl()}/reset-password?token=${result.setupToken}`\n      : `${getCourse360PlatformAppUrl()}/login`;\n    await sendEmail({\n      to: email,\n      subject: result.setupToken ? \"Set up your Course360\u2122 account\" : \"Your Course360\u2122 school is ready\",\n      html: result.setupToken\n        ? accountSetupHtml(result.userName ?? requestedName, accountUrl, result.plan ?? plan)\n        : trialActivatedHtml(result.userName ?? requestedName, accountUrl, result.plan ?? plan),\n    }).catch((error: unknown) => {\n      console.error(\"[Stripe Webhook] Course360 account setup email failed:\", error instanceof Error ? error.message : error);\n    });\n  }\n",
        "after": "  // Durable delivery is attempted only after the outer verified Inbox transaction commits.\n\n"
      },
      {
        "start": 554,
        "end": 557,
        "before": "      if (await dispatchCourse360CrossToolVerifiedEvent(event, getStripe())) return;\n",
        "after": "      // Invocation-local authenticated current reads; never accept event snapshots or cross-event caches.\n      const currentReads = new Map<string, Stripe.Subscription>();\n      if (await dispatchCourse360CrossToolVerifiedEvent(event, getStripe(), currentReads)) return;\n"
      },
      {
        "start": 1033,
        "end": 1034,
        "before": "          const subscription = await stripe.subscriptions.retrieve(subscriptionId);\n",
        "after": "          const subscription = currentReads.get(subscriptionId) ?? await stripe.subscriptions.retrieve(subscriptionId);\n"
      },
      {
        "start": 1110,
        "end": 1111,
        "before": "          const subscription = await stripe.subscriptions.retrieve(subscriptionId);\n",
        "after": "          const subscription = currentReads.get(subscriptionId) ?? await stripe.subscriptions.retrieve(subscriptionId);\n"
      },
      {
        "start": 1389,
        "end": 1390,
        "before": "",
        "after": "      await deliverCourse360LaunchOnboarding(event);\n"
      }
    ]
  },
  {
    "path": "server/teachificPayRouter.ts",
    "baselineSha256": "2da3d658f361dfc9df421c6f0ddf200c2948efe71feeafb16b9c94754f552a5b",
    "approvedSha256": "d3ace285678b9fe3002600efb1980f361417b78b45f8210d7c337106f86aa65c",
    "edits": [
      {
        "start": 21,
        "end": 26,
        "before": "",
        "after": "import { protectCourse360LaunchSchoolCommerceSetting, openCourse360LaunchSchoolCommerceSetting, course360LaunchSchoolCommerceGatewayStatus } from \"./lib/course360LaunchSchoolCommerceGateway\";\nimport { provisionCourse360SchoolStripeEndpoint } from \"./lib/course360SchoolStripeGateway\";\nimport Stripe from \"stripe\";\nimport { lmsCheckoutLearnerRouter } from \"./routers/lmsCheckoutRouter\";\nimport { lmsCourses } from \"../drizzle/schema\";\n"
      },
      {
        "start": 60,
        "end": 84,
        "before": "",
        "after": "  /** Register a separately owner-created signed endpoint. No provider endpoint\n   * creation here, on startup, or during settings rendering. Merchant verification\n   * is read-only; signing delivery must be certified separately before launch.\n   */\n  course360LaunchSchoolCommerceRegisterEndpoint: protectedProcedure\n    .input(z.object({ orgId: z.number().int().positive(), accountId: z.string().regex(/^acct_[A-Za-z0-9]+$/), livemode: z.boolean(), signingSecret: z.string().regex(/^whsec_[A-Za-z0-9]+$/) }))\n    .mutation(async ({ ctx, input }) => {\n      const { org, limits } = await getOrgWithPlan(input.orgId);\n      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n      const gateway = org.paymentGateway === \"own_gateway\" ? \"own_gateway\" : \"connect\";\n      if (gateway === \"own_gateway\" && !limits.customGateway) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Your plan does not support a custom gateway.\" });\n      if (gateway === \"connect\" && (org.stripeConnectStatus !== \"active\" || org.stripeConnectAccountId !== input.accountId)) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"The school must select its verified active connected account first.\" });\n      const merchantApiKey = gateway === \"own_gateway\" ? openCourse360LaunchSchoolCommerceSetting(input.orgId, org.ownStripeSecretKeyEncrypted ?? \"\") : undefined;\n      if (merchantApiKey && !new RegExp(`^(sk|rk)_${input.livemode ? \"live\" : \"test\"}_`).test(merchantApiKey)) throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Merchant key and endpoint mode must match.\" });\n      const stripe = merchantApiKey ? new Stripe(merchantApiKey, { apiVersion: \"2024-06-20\" as any }) : getStripe();\n      let account: any;\n      try { account = await stripe.accounts.retrieve(input.accountId); }\n      catch { throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Could not verify the selected school's merchant. No endpoint was changed.\" }); }\n      if (account.id !== input.accountId || !account.charges_enabled || !account.payouts_enabled) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"This merchant is not ready for charges and payouts.\" });\n      const connection = await getDb();\n      if (!connection) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Protected school registry is unavailable.\" });\n      const registered = await provisionCourse360SchoolStripeEndpoint(connection, { ...input, gateway, merchantApiKey });\n      return { ...registered, path: `/api/webhooks/stripe/school/${registered.endpointId}`, deliveryVerified: false, recovery: \"Configure this exact URL in the already selected merchant, then verify signed delivery. Preserve the encryption key and old-account records.\" };\n    }),\n"
      },
      {
        "start": 92,
        "end": 95,
        "before": "      requireOrgAccess(ctx, input.orgId, org.ownerId);\n",
        "after": "      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n      const connection = await getDb();\n      const schoolCommerce = connection ? await course360LaunchSchoolCommerceGatewayStatus(connection, org) : { ready: false, recovery: \"School payment storage is unavailable.\" };\n"
      },
      {
        "start": 106,
        "end": 107,
        "before": "",
        "after": "        schoolCommerce,\n"
      },
      {
        "start": 124,
        "end": 125,
        "before": "      requireOrgAccess(ctx, input.orgId, org.ownerId);\n",
        "after": "      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n"
      },
      {
        "start": 175,
        "end": 176,
        "before": "      requireOrgAccess(ctx, input.orgId, org.ownerId);\n",
        "after": "      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n"
      },
      {
        "start": 216,
        "end": 217,
        "before": "      requireOrgAccess(ctx, input.orgId, org.ownerId);\n",
        "after": "      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n"
      },
      {
        "start": 233,
        "end": 235,
        "before": "        // In production, encrypt the secret key before storing\n",
        "after": "        // Protect only explicitly supplied settings; never rewrite existing keys or\n        // infer merchant ownership. Endpoint registration remains a separate owner action.\n"
      },
      {
        "start": 236,
        "end": 237,
        "before": "          updates.ownStripeSecretKeyEncrypted = input.ownStripeSecretKey;\n",
        "after": "          updates.ownStripeSecretKeyEncrypted = protectCourse360LaunchSchoolCommerceSetting(input.orgId, input.ownStripeSecretKey, input.ownStripePublishableKey ?? org.ownStripePublishableKey ?? undefined);\n"
      },
      {
        "start": 266,
        "end": 274,
        "before": "      const { org, tier, limits } = await getOrgWithPlan(input.orgId);\n",
        "after": "      const connection = await getDb();\n      if (!connection) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"School checkout is unavailable.\" });\n      const [course] = await connection.select().from(lmsCourses).where(and(eq(lmsCourses.id, input.courseId), eq(lmsCourses.orgId, input.orgId))).limit(1);\n      if (!course) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Course not found in this school.\" });\n      if (input.groupSize > 1) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Choose the school-owned team pricing tier on the course checkout page to preserve seat limits and pricing.\" });\n      const { org, limits } = await getOrgWithPlan(input.orgId);\n      const result = await lmsCheckoutLearnerRouter.createCaller(ctx).createHostedCheckoutSession({ contentType: \"course\", slug: course.slug, origin: input.successUrl, seatCount: input.groupSize });\n      return { checkoutUrl: result.type === \"redirect\" ? result.checkoutUrl : null, sessionId: result.type === \"redirect\" ? result.sessionId : null, platformFeeAmount: 0, useTeachificPay: org.paymentGateway !== \"own_gateway\", free: result.type === \"free\" };\n"
      },
      {
        "start": 275,
        "end": 275,
        "before": "      const stripe = getStripe();\n      const useTeachificPay =\n        !limits.customGateway || // Free/Starter/Builder must use TeachificPay\n        org.paymentGateway === \"teachific_pay\"; // Pro/Enterprise opted into TeachificPay\n\n      if (!useTeachificPay && !org.stripeConnectAccountId) {\n        throw new TRPCError({\n          code: \"BAD_REQUEST\",\n          message: \"Own gateway selected but Stripe Connect account not configured.\",\n        });\n      }\n\n      const feePercent = limits.teachificPayFeePercent;\n      const platformFeeAmount = useTeachificPay\n        ? Math.round(input.priceInCents * (feePercent / 100))\n        : 0;\n\n      const sessionParams: Parameters<typeof stripe.checkout.sessions.create>[0] = {\n        payment_method_types: [\"card\"],\n        line_items: [\n          {\n            price_data: {\n              currency: \"usd\",\n              product_data: {\n                name: input.courseName,\n                metadata: { orgId: String(input.orgId), courseId: String(input.courseId) },\n              },\n              unit_amount: input.priceInCents,\n            },\n            quantity: input.groupSize,\n          },\n        ],\n        mode: \"payment\",\n        success_url: input.successUrl,\n        cancel_url: input.cancelUrl,\n        allow_promotion_codes: true,\n        client_reference_id: String(ctx.user.id),\n        customer_email: ctx.user.email ?? undefined,\n        metadata: {\n          user_id: String(ctx.user.id),\n          org_id: String(input.orgId),\n          course_id: String(input.courseId),\n          is_group_registration: String(input.isGroupRegistration),\n          group_size: String(input.groupSize),\n          gateway: useTeachificPay ? \"teachific_pay\" : \"own_gateway\",\n          platform_fee_percent: String(feePercent),\n        },\n      };\n\n      // Add platform fee and transfer for TeachificPay.\n      // transfer_data MUST always be set so funds route to the connected account.\n      // application_fee_amount is only set when there is actually a fee to collect.\n      if (useTeachificPay && org.stripeConnectAccountId) {\n        sessionParams.payment_intent_data = {\n          ...(platformFeeAmount > 0 ? { application_fee_amount: platformFeeAmount } : {}),\n          transfer_data: {\n            destination: org.stripeConnectAccountId,\n          },\n        };\n      }\n\n      const session = await stripe.checkout.sessions.create(sessionParams);\n      return { checkoutUrl: session.url, sessionId: session.id, platformFeeAmount, useTeachificPay };\n",
        "after": ""
      },
      {
        "start": 284,
        "end": 285,
        "before": "      requireOrgAccess(ctx, input.orgId, org.ownerId);\n",
        "after": "      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n"
      },
      {
        "start": 425,
        "end": 426,
        "before": "      requireOrgAccess(ctx, input.orgId, org.ownerId);\n",
        "after": "      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n"
      },
      {
        "start": 450,
        "end": 451,
        "before": "      requireOrgAccess(ctx, input.orgId, org.ownerId);\n",
        "after": "      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n"
      },
      {
        "start": 475,
        "end": 476,
        "before": "      requireOrgAccess(ctx, input.orgId, org.ownerId);\n",
        "after": "      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n"
      },
      {
        "start": 498,
        "end": 499,
        "before": "      requireOrgAccess(ctx, input.orgId, org.ownerId);\n",
        "after": "      await requireOrgAccess(ctx, input.orgId, org.ownerId);\n"
      }
    ]
  },
  {
    "path": "shared/subscriptionEntitlement.ts",
    "baselineSha256": "4034b56da9bb1165976c48f6aec9f0ae9c966e45bf4673be4c37d55451cacc67",
    "approvedSha256": "d053463aa6489e04b989ef801c24262de747e6831fedce16ad724ba413d80788",
    "edits": [
      {
        "start": 4,
        "end": 5,
        "before": "/** A paid organization retains plan entitlements only while Stripe reports it as active or trialing. */\n",
        "after": "/** Status-only compatibility predicate; never sufficient for a provider-backed paid operation. */\n"
      },
      {
        "start": 9,
        "end": 45,
        "before": "/** Converts a persisted plan to the entitlement tier that feature gates may use. */\n",
        "after": "export type Course360SchoolSubscription = {\n  plan?: string | null; status?: string | null; rawStripeStatus?: string | null;\n  stripeSubscriptionId?: string | null; assignedByUserId?: number | null;\n  currentPeriodEnd?: Date | string | number | null; trialEndsAt?: Date | string | number | null;\n  cancelAtPeriodEnd?: boolean | null;\n};\nfunction future(value: Date | string | number | null | undefined, now: Date): boolean {\n  if (value == null) return false;\n  const time = value instanceof Date ? value.getTime() : new Date(value).getTime();\n  return Number.isFinite(time) && time > now.getTime();\n}\n\n/** Exact-school paid capability decision. Does not gate login, claims, billing or recovery.\n * Reviewed administrator assignments retain their existing optional expiry; Free\n * remains Free, never a fabricated paid grant. Unknown paid provenance fails closed.\n */\nexport function hasUsableSchoolSubscription(subscription: Course360SchoolSubscription | null | undefined, now = new Date()): boolean {\n  if (!subscription || !Number.isFinite(now.getTime()) || !hasUsableSubscriptionStatus(subscription.status)\n    || (subscription.rawStripeStatus && !hasUsableSubscriptionStatus(subscription.rawStripeStatus))) return false;\n  const status = subscription.rawStripeStatus || subscription.status;\n  if (status === \"trialing\") return future(subscription.trialEndsAt, now)\n    && (subscription.currentPeriodEnd == null || future(subscription.currentPeriodEnd, now));\n  if (subscription.stripeSubscriptionId) return future(subscription.currentPeriodEnd, now);\n  if (subscription.assignedByUserId && subscription.status === \"active\")\n    return subscription.currentPeriodEnd == null || future(subscription.currentPeriodEnd, now);\n  return subscription.plan === \"free\"; // Retained legacy Free policy, no paid features.\n}\nexport function getEffectiveSchoolSubscriptionPlan(subscription: Course360SchoolSubscription | null | undefined, now = new Date()): PlanTier {\n  return hasUsableSchoolSubscription(subscription, now)\n    ? getEffectiveSubscriptionPlan(subscription?.plan, subscription?.status) : \"free\";\n}\n\n/** Converts a persisted plan to the entitlement tier that feature gates may use.\n * Pass the full saved subscription as the third argument at paid operation boundaries.\n * Two-argument compatibility is retained for existing callers pending integration.\n */\n"
      },
      {
        "start": 48,
        "end": 50,
        "before": "",
        "after": "  subscription?: Course360SchoolSubscription | null,\n  now = new Date(),\n"
      },
      {
        "start": 51,
        "end": 52,
        "before": "",
        "after": "  if (subscription !== undefined) return getEffectiveSchoolSubscriptionPlan(subscription, now);\n"
      }
    ]
  }
] as const;
export function restoreCourse360LaunchRepairSource(path: string, source: string): string {
 source = restoreCourse360LaunchContinuationSource(path, source);
 const record = COURSE360_LAUNCH_REPAIR_INVERSES.find(item => item.path === path);
 if (!record) return source;
 if (hash(source) === record.baselineSha256) return source;
 if (hash(source) !== record.approvedSha256) throw new Error(`Unexpected launch repair source bytes: ${path}`);
 const lines = source.match(/[^\n]*\n|[^\n]+$/g) ?? [];
 for (const edit of [...record.edits].reverse()) {
  if (lines.slice(edit.start, edit.end).join("") !== edit.after) throw new Error(`Unexpected launch repair fragment: ${path}`);
  lines.splice(edit.start, edit.end-edit.start, ...(edit.before.match(/[^\n]*\n|[^\n]+$/g) ?? []));
 }
 const restored = lines.join("");
 if (hash(restored) !== record.baselineSha256) throw new Error(`Launch repair baseline mismatch: ${path}`);
 return restored;
}
