import { restoreCourse360LaunchContinuationSource } from "./course360LaunchContinuationPreservation";
import { createHash } from "node:crypto";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
/** Exact added launch repair inverse, composed BEFORE existing trademark/mobile inverses. */
export const COURSE360_LAUNCH_REPAIR_INTEGRATION_INVERSES = [
  {
    "path": "client/src/components/DashboardLayout.tsx",
    "baselineSha256": "7f0dafcad5b50a0104ddbd443708cf6413789efe72614a3de21e060b22c6b9e1",
    "approvedSha256": "d67542521a472827d29f6a01d257afe54835e68955c8a9b1c4d5a96914c2077e",
    "edits": [
      {
        "start": 0,
        "end": 1,
        "before": "",
        "after": "import { Course360LaunchRepairInvitation } from \"./Course360LaunchRepairInvitation\";\n"
      },
      {
        "start": 400,
        "end": 401,
        "before": "    return <StudentLayout><OrgSwitcher />{children}</StudentLayout>;\n",
        "after": "    return <StudentLayout><OrgSwitcher /><Course360LaunchRepairInvitation />{children}</StudentLayout>;\n"
      },
      {
        "start": 449,
        "end": 450,
        "before": "",
        "after": "          <Course360LaunchRepairInvitation />\n"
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
    "path": "course360LaunchRepair.vitest.config.ts",
    "baselineSha256": "3b9ebc4ace20e895963ff477d7b3f86332b49688afecef5a866354787be037d0",
    "approvedSha256": "e96ac888ce5b23e692fb586f570653d970914bd05ed8136e312cd7a13970a4bc",
    "edits": [
      {
        "start": 15,
        "end": 16,
        "before": "    environment: \"node\", minWorkers: 1, maxWorkers: 1, fileParallelism: false,\n",
        "after": "    environment: \"node\", environmentOptions: { jsdom: { url: \"https://course360.app\", pretendToBeVisual: true } }, minWorkers: 1, maxWorkers: 1, fileParallelism: false,\n"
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
    "path": "server/course360CrossToolOffers.test.ts",
    "baselineSha256": "2fa3b86fb721ede31bc49dcdfff98a48d9838f3725ed476b24f9ffdfc0af31e8",
    "approvedSha256": "5fb4365e6de84417ecc732e7aaef3624532530eaecec0f3b772ab72d70987512",
    "edits": [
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
    "path": "server/course360LaunchOnboardingTestDb.ts",
    "baselineSha256": "f2fd6d797a870d0b10770990872723dd3c36b7c08992d060566d2c73471b6ac6",
    "approvedSha256": "8030028724e8c0c770a58d42b98da58aa77c23a06852319536c409d86b49b989",
    "edits": [
      {
        "start": 22,
        "end": 23,
        "before": "      const target = query.params[parameter++];\n",
        "after": "      const target: any = query.params[parameter++];\n"
      }
    ]
  },
  {
    "path": "server/course360LaunchTenantIdentity.test.ts",
    "baselineSha256": "b47184fdc20b66abd91f854b20236042dcb1a1cc38d33d31b4b031ad122f868f",
    "approvedSha256": "d2e10caffb9892954a9998bd3b77ddd6ef8a5dfba0e72b9ec0d75303bf00a465",
    "edits": [
      {
        "start": 10,
        "end": 11,
        "before": "",
        "after": "import { revokeCourse360UserSessionsInTransaction, issueCourse360AuthToken, lockCourse360AuthUser } from \"./lib/course360LaunchAuth\";\n"
      },
      {
        "start": 13,
        "end": 18,
        "before": "const caller = (role = \"user\") => adminUserRouter.createCaller(ctx(1, role));\n",
        "after": "const caller = (role = \"user\") => {\n  // The synthetic authenticated actor must also exist in persisted authority.\n  fake.rows.get(users)!.find(user => user.id === 1).role = role;\n  return adminUserRouter.createCaller(ctx(1, role));\n};\n"
      },
      {
        "start": 19,
        "end": 20,
        "before": "  vi.clearAllMocks(); fake.rows.clear(); fake.writes.length = 0; fake.db = database(fake.rows, fake.writes); fake.hash.mockResolvedValue(\"NEW_SYNTHETIC_HASH\"); fake.send.mockResolvedValue(true);\n",
        "after": "  vi.stubEnv(\"JWT_SECRET\", \"synthetic-tenant-identity-test-secret\"); vi.clearAllMocks(); fake.rows.clear(); fake.writes.length = 0; fake.db = database(fake.rows, fake.writes); fake.hash.mockResolvedValue(\"NEW_SYNTHETIC_HASH\"); fake.send.mockResolvedValue(true);\n"
      },
      {
        "start": 21,
        "end": 22,
        "before": "  fake.rows.set(users, [{ id: 8, role: \"user\", email: \"member@example.invalid\", name: \"Learner\", emailVerified: false, passwordHash: \"UNCHANGED\", resetToken: \"existing-recovery\" }]);\n",
        "after": "  fake.rows.set(users, [{ id: 8, role: \"user\", email: \"member@example.invalid\", name: \"Learner\", emailVerified: false, passwordHash: \"UNCHANGED\", resetToken: \"existing-recovery\" }, { id: 1, role: \"user\", email: \"admin@example.invalid\", emailVerified: true }]);\n"
      },
      {
        "start": 63,
        "end": 64,
        "before": "  function globals() { return { ...course360LaunchTenantPredicates, ...policies, getDb: async () => fake.db, getOrgMember: fake.member, getUserByEmail: async () => fake.rows.get(users)![0], getOrgById: fake.org, users, orgMembers, organizations }; }\n",
        "after": "  function globals() { return { revokeCourse360UserSessionsInTransaction, issueCourse360AuthToken, lockCourse360AuthUser, ...course360LaunchTenantPredicates, ...policies, getDb: async () => fake.db, getOrgMember: fake.member, getUserByEmail: async () => fake.rows.get(users)![0], getOrgById: fake.org, users, orgMembers, organizations }; }\n"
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
    "path": "server/db.ts",
    "baselineSha256": "ddf4842a8c6a247ac65897a80e56ebfac17299db184cb4361d4cf6d93912585d",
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
        "start": 470,
        "end": 477,
        "before": "  await db.insert(orgMembers).values({ orgId, userId, role, invitedBy, memberSubRole: memberSubRole ?? \"basic_member\" }).onDuplicateKeyUpdate({ set: { role, memberSubRole: memberSubRole ?? \"basic_member\" } });\n",
        "after": "  await db.transaction(async tx => {\n    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1).for(\"update\");\n    await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, orgId)).limit(1).for(\"update\");\n    const existing = await tx.select({ id: orgMembers.id }).from(orgMembers).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId))).for(\"update\");\n    if (existing.length) await tx.update(orgMembers).set({ role, memberSubRole: memberSubRole ?? \"basic_member\" }).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId)));\n    else await tx.insert(orgMembers).values({ orgId, userId, role, invitedBy, memberSubRole: memberSubRole ?? \"basic_member\" });\n  });\n"
      },
      {
        "start": 511,
        "end": 516,
        "before": "  await db.delete(orgMembers).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId)));\n",
        "after": "  await db.transaction(async tx => {\n    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1).for(\"update\");\n    await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, orgId)).limit(1).for(\"update\");\n    await tx.delete(orgMembers).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId)));\n  });\n"
      },
      {
        "start": 523,
        "end": 528,
        "before": "  await db.update(orgMembers).set(updateData as any).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId)));\n",
        "after": "  await db.transaction(async tx => {\n    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1).for(\"update\");\n    await tx.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, orgId)).limit(1).for(\"update\");\n    await tx.update(orgMembers).set(updateData as any).where(and(eq(orgMembers.orgId, orgId), eq(orgMembers.userId, userId)));\n  });\n"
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
    "path": "server/lib/course360CrossToolFulfillment.ts",
    "baselineSha256": "353ac01cd04356894f6c52c67589a4697649452b07be3ae49501a07a71202bf5",
    "approvedSha256": "0e7d86ed9e664e1668f771af554d1bc7e8b15fbe75dd1ea83e246f02dd6afa16",
    "edits": [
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
      }
    ]
  },
  {
    "path": "server/lib/course360LaunchAuthTestDb.ts",
    "baselineSha256": "e71953a638eb44189368a15fd58ba78346218c5f00a9b054c7499a5927e1b2c2",
    "approvedSha256": "6e1f504306885fe370d181644c6565f7014711b2e13c2f89b882a60cd997f3ed",
    "edits": [
      {
        "start": 24,
        "end": 25,
        "before": "      const target = query.params[parameter++];\n",
        "after": "      const target: any = query.params[parameter++];\n"
      }
    ]
  },
  {
    "path": "server/lib/course360LaunchReadiness.ts",
    "baselineSha256": "22a5bf9ff1ffb44d976bb436dca65810c5f49ae298cab44a49242dbd2c8b75dd",
    "approvedSha256": "19a406599363ad8043c3009993e4a3e58b5279904efc4e40da051e3e4af3a239",
    "edits": [
      {
        "start": 11,
        "end": 12,
        "before": "",
        "after": "  quizSchema: \"quiz_file_key_schema_0111_required\", campaignSchema: \"campaign_delivery_schema_0112_required\",\n"
      }
    ]
  },
  {
    "path": "server/lib/course360LaunchReadinessRecovery.ts",
    "baselineSha256": "11b4d1a5e34c5d82f5198d00b14e103f3c0b28460c061653a65e84c1138276e9",
    "approvedSha256": "ca4defbf28128f0f4f1050c68175dcf9a296a9638d397e1a0aa9bd44cf842168",
    "edits": [
      {
        "start": 17,
        "end": 19,
        "before": "  const inboxRow = (inbox[0] as any[])?.[0];\n  const mailRow = (mail[0] as any[])?.[0];\n",
        "after": "  const inboxRow = (inbox[0] as unknown as any[])?.[0];\n  const mailRow = (mail[0] as unknown as any[])?.[0];\n"
      }
    ]
  },
  {
    "path": "server/lib/course360LaunchReadinessRuntime.ts",
    "baselineSha256": "c15586a4bf6363fd3cadad7e66400fe6a4a944363545724c8f0d73d5de6039f3",
    "approvedSha256": "46236dd0730da567abfd41e287e05bd12e576003c96eccbee39a1f0f2584f409",
    "edits": [
      {
        "start": 10,
        "end": 12,
        "before": "",
        "after": "import { course360LaunchPaidToolsQuizKeys } from \"./course360LaunchPaidToolsLicense\";\nimport { course360LaunchPaidToolsDeliveries } from \"./course360LaunchPaidToolsDelivery\";\n"
      },
      {
        "start": 37,
        "end": 39,
        "before": "",
        "after": "    quizSchema: async () => probeCourse360LaunchSchema(await getDb(), { tables: [course360LaunchPaidToolsQuizKeys], indexes: { course360_launch_quiz_file_keys: [\"course360_launch_quiz_key_identity\"] }, indexColumns: { course360_launch_quiz_file_keys: { course360_launch_quiz_key_identity: [\"org_id\", \"user_id\"] } } }),\n    campaignSchema: async () => probeCourse360LaunchSchema(await getDb(), { tables: [course360LaunchPaidToolsDeliveries], indexes: { course360_launch_campaign_deliveries: [\"course360_launch_campaign_delivery_recipient\"] }, indexColumns: { course360_launch_campaign_deliveries: { course360_launch_campaign_delivery_recipient: [\"campaign_id\", \"email\"] } } }),\n"
      }
    ]
  },
  {
    "path": "server/lib/course360LaunchReadinessSchema.ts",
    "baselineSha256": "fcaf0cfee0240d9c52d8739163d99dcd4f20c33f071536cd13b3a54282a084a0",
    "approvedSha256": "ab2bb4b0b3fcb054c2fc639d8117648722d61e43044dd25b3309c6bff0aa40e3",
    "edits": [
      {
        "start": 1,
        "end": 2,
        "before": "",
        "after": "import type { MySqlTable } from \"drizzle-orm/mysql-core\";\n"
      },
      {
        "start": 4,
        "end": 5,
        "before": "export type Course360LaunchSchemaContract = { tables: readonly Table[]; binaryIdentity?: boolean; indexes?: Record<string, readonly string[]>; indexColumns?: Record<string, Record<string, readonly string[]>> };\n",
        "after": "export type Course360LaunchSchemaContract = { tables: readonly MySqlTable[]; binaryIdentity?: boolean; indexes?: Record<string, readonly string[]>; indexColumns?: Record<string, Record<string, readonly string[]>> };\n"
      }
    ]
  },
  {
    "path": "server/lib/course360LaunchTenantSecurity.ts",
    "baselineSha256": "7b7c5811296f6353c8d321b729fa42c3648ad5b095e300d530faf0fe66b695fe",
    "approvedSha256": "0576160faba440870a4eaa97fce2c9e3ac99821c79b16f0e812de2f6387c1281",
    "edits": [
      {
        "start": 4,
        "end": 5,
        "before": "import { organizations, orgMembers, users } from \"../../drizzle/schema\";\n",
        "after": "import { organizations, orgMembers, users, orgThemes } from \"../../drizzle/schema\";\n"
      },
      {
        "start": 14,
        "end": 15,
        "before": "export function course360LaunchTenantOrgDto(org: Organization, role = \"member\") {\n",
        "after": "export function course360LaunchTenantOrgDto(org: Organization & Partial<Pick<typeof orgThemes.$inferSelect, \"primaryColor\" | \"accentColor\" | \"buttonColor\" | \"buttonTextColor\" | \"fontFamily\" | \"adminLogoUrl\">>, role = \"member\") {\n"
      },
      {
        "start": 18,
        "end": 21,
        "before": "",
        "after": "    primaryColor: org.primaryColor, accentColor: org.accentColor, buttonColor: org.buttonColor,\n    buttonTextColor: org.buttonTextColor, fontFamily: org.fontFamily, adminLogoUrl: org.adminLogoUrl,\n    domainVerificationStatus: org.domainVerificationStatus,\n"
      },
      {
        "start": 48,
        "end": 49,
        "before": "export function course360LaunchTenantUserDto(user: User | undefined) {\n  if (!user) return null;\n",
        "after": "function course360LaunchTenantUserData(user: User) {\n"
      },
      {
        "start": 60,
        "end": 65,
        "before": "",
        "after": "}\n\nexport function course360LaunchTenantUserDto<T extends User | undefined | null>(user: T): T extends User ? ReturnType<typeof course360LaunchTenantUserData> : null;\nexport function course360LaunchTenantUserDto(user: User | undefined | null) {\n  return user ? course360LaunchTenantUserData(user) : null;\n"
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
    "baselineSha256": "a4858204bc5a63fa7ff7cb6a90b9e078ee656a621173960859f704494a8499e0",
    "approvedSha256": "96edcaf1ebcfd47d64d660566de273ce84d42728160a40061effb5f9cb574b2a",
    "edits": [
      {
        "start": 117,
        "end": 118,
        "before": "          await db.update(emailWorkflowExecutions).set({ status: \"failed\", errorMessage: \"Unable to schedule workflow email. Retry scheduling from the owning school.\", completedAt: new Date() }).where(pendingScope);\n",
        "after": "          await db.update(emailWorkflowExecutions).set({ status: \"failed\", errorMessage: \"Unable to schedule workflow email. Retry scheduling from the owning school.\", completedAt: new Date() }).where(and(eq(emailWorkflowExecutions.id, executionId), eq(emailWorkflowExecutions.orgId, input.orgId), eq(emailWorkflowExecutions.status, \"scheduled\")));\n"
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
    "path": "server/lmsRouter.ts",
    "baselineSha256": "7056cc1477128d3ad6d95c36bf114eb53df23684180e08a46a07a73058e4ff3f",
    "approvedSha256": "0bf284e4ab052cd684652b4c79d953fdab03b5544a14e5d6c878e7e32913f593",
    "edits": [
      {
        "start": 360,
        "end": 361,
        "before": "  const plan = getEffectiveSubscriptionPlan(subscription?.plan, subscription?.status);\n",
        "after": "  const plan = getEffectiveSubscriptionPlan(subscription?.plan, subscription?.status, subscription ?? null);\n"
      },
      {
        "start": 1593,
        "end": 1594,
        "before": "            return snapshot?.gradingStatus === \"graded\" && snapshot.source?.mode === \"enrolled\" && snapshot.source?.orgId === course.orgId && snapshot.source?.userId === ctx.user.id && snapshot.source?.courseId === course.id && snapshot.source?.lessonId === lesson.id && snapshot.source?.enrollmentId === enrollment.id && snapshot.scoring?.pendingManual === false && Number(attempt.scorePercent) >= Number(lesson.passingScore ?? quiz.passingScore ?? 70);\n",
        "after": "            return snapshot?.gradingStatus === \"graded\" && snapshot.source?.mode === \"enrolled\" && snapshot.source?.orgId === course.orgId && snapshot.source?.userId === ctx.user.id && snapshot.source?.courseId === course.id && snapshot.source?.lessonId === lesson.id && snapshot.source?.enrollmentId === enrollment.id && snapshot.scoring?.pendingManual === false && Number(attempt.scorePercent) >= Number(lesson.passingScore ?? quiz.legacyPassingScore ?? quiz.passScorePercent ?? 70);\n"
      },
      {
        "start": 1644,
        "end": 1645,
        "before": "          effectivePlan: getEffectiveSubscriptionPlan(subscription.plan, subscription.status),\n",
        "after": "          effectivePlan: getEffectiveSubscriptionPlan(subscription.plan, subscription.status, subscription ?? null),\n"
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
    "baselineSha256": "f321f82e63f9f2f1669f10abae49ed8c17fa2c9db3a2582efa146f3cd34efc69",
    "approvedSha256": "6981d72a3e3d969bf3139776b0fceadacf4b0e0da9492a5748e99513324802a0",
    "edits": [
      {
        "start": 125,
        "end": 128,
        "before": "import { getSessionCookieOptions } from \"./_core/cookies\";\n",
        "after": "import { getSessionCookieOptions, clearCourse360SessionCookies } from \"./_core/cookies\";\nimport { revokeCourse360UserSessionsInTransaction, issueCourse360AuthToken, issueCourse360AuthTokenInTransaction, lockCourse360AuthUser } from \"./lib/course360LaunchAuth\";\nimport { course360LaunchPaidToolsQuizLicenseProcedures } from \"./lib/course360LaunchPaidToolsLicense\";\n"
      },
      {
        "start": 191,
        "end": 193,
        "before": "import { course360LaunchTenantOrgDto, course360LaunchTenantUserDto, course360LaunchTenantSubscriptionDto, course360LaunchTenantReadOrg, course360LaunchTenantExactAdmin, course360LaunchTenantIdentityGuard, course360LaunchTenantOwnerGuard, course360LaunchTenantLinkToken, course360LaunchTenantLinkRecipient, course360LaunchTenantRecipientAdmin } from \"./lib/course360LaunchTenantSecurity\";\n",
        "after": "import { course360LaunchTenantOrgDto, course360LaunchTenantUserDto, course360LaunchTenantSubscriptionDto, course360LaunchTenantReadOrg, course360LaunchTenantPlatform, course360LaunchTenantExactAdmin, course360LaunchTenantIdentityGuard, course360LaunchTenantOwnerGuard, course360LaunchTenantLinkToken, course360LaunchTenantLinkRecipient, course360LaunchTenantRecipientAdmin } from \"./lib/course360LaunchTenantSecurity\";\nimport { course360LaunchCorrectiveLockUsers, course360LaunchCorrectivePlatformTarget, course360LaunchCorrectiveIdentityGuard, course360LaunchCorrectiveSchoolAuthority, course360LaunchCorrectiveAcceptLink } from \"./lib/course360LaunchCorrectiveSecurity\";\n"
      },
      {
        "start": 648,
        "end": 650,
        "before": "    logout: publicProcedure.mutation(({ ctx }) => {\n      const cookieOptions = getSessionCookieOptions(ctx.req);\n      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });\n",
        "after": "    logout: publicProcedure.mutation(async ({ ctx }) => {\n      await clearCourse360SessionCookies(ctx.req, ctx.res);\n"
      },
      {
        "start": 891,
        "end": 897,
        "before": "      .mutation(({ input }) => updateUserRole(input.userId, input.role)),\n",
        "after": "      .mutation(({ input, ctx }) => updateUserRole(input.userId, input.role, async tx => {\n        const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.userId]);\n        const actor = locked.get(ctx.user.id)!;\n        if (actor.role !== \"site_owner\") throw new TRPCError({ code: \"FORBIDDEN\", message: \"Only the site owner can change this role.\" });\n        course360LaunchCorrectivePlatformTarget(actor, locked.get(input.userId)!, input.role);\n      })),\n"
      },
      {
        "start": 909,
        "end": 913,
        "before": "        return updateUser(userId, data);\n",
        "after": "        return updateUser(userId, data, async tx => {\n          const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, userId]);\n          course360LaunchCorrectivePlatformTarget(locked.get(ctx.user.id)!, locked.get(userId)!, data.role);\n        });\n"
      },
      {
        "start": 946,
        "end": 952,
        "before": "        await db.update(usersTable).set({ passwordHash, resetToken: null, resetTokenExpiry: null }).where(eq(usersTable.id, input.userId));\n",
        "after": "        await db.transaction(async tx => {\n            const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.userId]);\n            course360LaunchCorrectivePlatformTarget(locked.get(ctx.user.id)!, locked.get(input.userId)!);\n            await revokeCourse360UserSessionsInTransaction(tx, input.userId);\n            await tx.update(usersTable).set({ passwordHash, resetToken: null, resetTokenExpiry: null }).where(eq(usersTable.id, input.userId));\n          });\n"
      },
      {
        "start": 1010,
        "end": 1031,
        "before": "        const { users: usersTable } = await import(\"../drizzle/schema\");\n        for (const userId of input.userIds) {\n          const target = await getUserById(userId);\n          if (!target) throw new TRPCError({ code: \"NOT_FOUND\" });\n          course360LaunchTenantOwnerGuard(ctx.user, target.role, input.role);\n        }\n        let updated = 0;\n        for (const userId of input.userIds) {\n          if (input.role) {\n            await db.update(usersTable).set({ role: input.role }).where(eq(usersTable.id, userId));\n          }\n          if (input.orgId) {\n            const orgRole = input.orgRole ?? \"member\";\n            const existing = await getOrgMember(input.orgId, userId);\n            if (existing) {\n              await updateOrgMemberRole(input.orgId, userId, orgRole);\n            } else {\n              await addOrgMember(input.orgId, userId, orgRole);\n",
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
        "start": 1086,
        "end": 1087,
        "before": "",
        "after": "            cmeEnabled: Boolean(match.org.cmeEnabled),\n"
      },
      {
        "start": 1089,
        "end": 1090,
        "before": "              ? { ...course360LaunchTenantSubscriptionDto(subscription), effectivePlan: getEffectiveSubscriptionPlan(subscription.plan, subscription.status) }\n",
        "after": "              ? { ...course360LaunchTenantSubscriptionDto(subscription), effectivePlan: getEffectiveSubscriptionPlan(subscription.plan, subscription.status, subscription ?? null) }\n"
      },
      {
        "start": 1152,
        "end": 1153,
        "before": "          ? { ...course360LaunchTenantSubscriptionDto(subscription), effectivePlan: getEffectiveSubscriptionPlan(subscription.plan, subscription.status) }\n",
        "after": "          ? { ...course360LaunchTenantSubscriptionDto(subscription), effectivePlan: getEffectiveSubscriptionPlan(subscription.plan, subscription.status, subscription ?? null) }\n"
      },
      {
        "start": 1869,
        "end": 1877,
        "before": "          const { and: andOp } = await import(\"drizzle-orm\");\n          await db2.update(orgMembers).set({ role: input.role, ...(input.memberSubRole !== undefined ? { memberSubRole: input.memberSubRole } : {}) }).where(\n            andOp(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, input.userId))\n          );\n",
        "after": "          await db2.transaction(async tx => {\n            const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.userId]);\n            const actor = locked.get(ctx.user.id)!;\n            const authority = await course360LaunchCorrectiveSchoolAuthority(tx, actor, input.orgId, input.userId);\n            const targetMembership = authority.targetMemberships.find(row => row.orgId === input.orgId);\n            if (!course360LaunchTenantPlatform(actor.role) && (input.role === \"org_super_admin\" || targetMembership?.role === \"org_super_admin\") && authority.callerMembership?.role !== \"org_super_admin\") throw new TRPCError({ code: \"FORBIDDEN\", message: \"Only a school super admin can change super admin membership.\" });\n            await tx.update(orgMembers).set({ role: input.role, ...(input.memberSubRole !== undefined ? { memberSubRole: input.memberSubRole } : {}) }).where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, input.userId)));\n          });\n"
      },
      {
        "start": 1895,
        "end": 1905,
        "before": "          await removeOrgMember(input.orgId, input.userId);\n",
        "after": "          const db2 = await getDb();\n          if (!db2) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n          await db2.transaction(async tx => {\n            const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.userId]);\n            const actor = locked.get(ctx.user.id)!;\n            const authority = await course360LaunchCorrectiveSchoolAuthority(tx, actor, input.orgId, input.userId);\n            const targetMembership = authority.targetMemberships.find(row => row.orgId === input.orgId);\n            if (!course360LaunchTenantPlatform(actor.role) && targetMembership?.role === \"org_super_admin\" && authority.callerMembership?.role !== \"org_super_admin\") throw new TRPCError({ code: \"FORBIDDEN\", message: \"Only a school super admin can remove another super admin's membership.\" });\n            await tx.delete(orgMembers).where(and(eq(orgMembers.orgId, input.orgId), eq(orgMembers.userId, input.userId)));\n          });\n"
      },
      {
        "start": 2095,
        "end": 2096,
        "before": "            organization.domainStatus,\n",
        "after": "            organization.domainVerificationStatus,\n"
      },
      {
        "start": 2110,
        "end": 2112,
        "before": "                const resetToken = requiresPasswordSetup ? nanoid(48) : undefined;\n                const resetTokenExpiry = requiresPasswordSetup\n                  ? new Date(Date.now() + 24 * 60 * 60 * 1000)\n                  : undefined;\n",
        "after": "                // Raw setup credentials are delivered only, never stored on users.\n                let resetToken: string | undefined;\n"
      },
      {
        "start": 2122,
        "end": 2122,
        "before": "                  resetToken,\n                  resetTokenExpiry,\n",
        "after": ""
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
        "start": 2173,
        "end": 2178,
        "before": "          await db2.update(users).set({ passwordHash, resetToken: null, resetTokenExpiry: null }).where(eq(users.id, input.userId));\n",
        "after": "          await db2.transaction(async tx => {\n            await course360LaunchCorrectiveIdentityGuard(tx, ctx.user.id, input.userId, input.orgId, \"password\", false);\n            await revokeCourse360UserSessionsInTransaction(tx, input.userId);\n            await tx.update(users).set({ passwordHash, resetToken: null, resetTokenExpiry: null }).where(eq(users.id, input.userId));\n          });\n"
      },
      {
        "start": 2197,
        "end": 2198,
        "before": "          subscription ? getEffectiveSubscriptionPlan(subscription.plan, subscription.status) : \"free\",\n",
        "after": "          subscription ? getEffectiveSubscriptionPlan(subscription.plan, subscription.status, subscription ?? null) : \"free\",\n"
      },
      {
        "start": 2231,
        "end": 2232,
        "before": "          subscription ? getEffectiveSubscriptionPlan(subscription.plan, subscription.status) : \"free\",\n",
        "after": "          subscription ? getEffectiveSubscriptionPlan(subscription.plan, subscription.status, subscription ?? null) : \"free\",\n"
      },
      {
        "start": 2500,
        "end": 2501,
        "before": "          const result = await db\n            .update(orgLinks)\n            .set({ status: \"accepted\", acceptedByUserId: ctx.user.id })\n            .where(and(eq(orgLinks.id, link.id), eq(orgLinks.status, \"pending\"),\n              eq(orgLinks.inviteToken, link.inviteToken), gt(orgLinks.inviteTokenExpiry, new Date())));\n          if (Number((result as any)[0]?.affectedRows ?? 0) !== 1) throw new TRPCError({ code: \"CONFLICT\", message: \"This invitation has already changed or expired. Refresh the link list.\" });\n          return { ok: true };\n",
        "after": "          return db.transaction(tx => course360LaunchCorrectiveAcceptLink(tx, ctx.user.id, link));\n"
      },
      {
        "start": 3780,
        "end": 3784,
        "before": "        await updateUser(userId, data);\n",
        "after": "        await updateUser(userId, data, async tx => {\n          const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, userId]);\n          course360LaunchCorrectivePlatformTarget(locked.get(ctx.user.id)!, locked.get(userId)!, data.role);\n        });\n"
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
    "baselineSha256": "1d218542ea18ae3460c1c566b3e8de457166e8e9638f348dbd7a5a8fd7e62f7d",
    "approvedSha256": "1160b2f3c82ac9e91c75a90f24a8ad55e962dfa49cfcff12caffb28a217e3190",
    "edits": [
      {
        "start": 25,
        "end": 26,
        "before": "",
        "after": "import { revokeCourse360UserSessionsInTransaction, issueCourse360AuthToken, lockCourse360AuthUser } from \"../lib/course360LaunchAuth\";\n"
      },
      {
        "start": 67,
        "end": 68,
        "before": "",
        "after": "import { course360LaunchCorrectiveLockUsers, course360LaunchCorrectivePlatformTarget, course360LaunchCorrectiveIdentityGuard, course360LaunchCorrectiveSchoolAuthority } from \"../lib/course360LaunchCorrectiveSecurity\";\n"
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
        "start": 478,
        "end": 485,
        "before": "      await db.update(users).set({ role: input.role as any }).where(eq(users.id, input.userId));\n",
        "after": "      await db.transaction(async tx => {\n        const locked = await course360LaunchCorrectiveLockUsers(tx, [ctx.user.id, input.userId]);\n        const current = locked.get(input.userId)!;\n        course360LaunchCorrectivePlatformTarget(locked.get(ctx.user.id)!, current, input.role);\n        if (current.role !== input.role) await revokeCourse360UserSessionsInTransaction(tx, input.userId);\n        await tx.update(users).set({ role: input.role as any }).where(eq(users.id, input.userId));\n      });\n"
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
        "start": 598,
        "end": 603,
        "before": "      await db.update(users).set({ passwordHash, resetToken: null, resetTokenExpiry: null }).where(eq(users.id, input.userId));\n",
        "after": "      await db.transaction(async tx => {\n        await course360LaunchCorrectiveIdentityGuard(tx, ctx.user.id, input.userId, orgId, \"password\");\n        await revokeCourse360UserSessionsInTransaction(tx, input.userId);\n        await tx.update(users).set({ passwordHash, resetToken: null, resetTokenExpiry: null }).where(eq(users.id, input.userId));\n      });\n"
      },
      {
        "start": 1213,
        "end": 1221,
        "before": "      await db.insert(userEmailAliases).values({\n        userId: input.userId,\n        email: input.email,\n        label: input.label,\n        source: \"admin_added\",\n",
        "after": "      await db.transaction(async tx => {\n        await course360LaunchCorrectiveIdentityGuard(tx, ctx.user.id, input.userId, orgId, \"email\");\n        await tx.insert(userEmailAliases).values({\n          userId: input.userId,\n          email: input.email,\n          label: input.label,\n          source: \"admin_added\",\n        });\n"
      },
      {
        "start": 1235,
        "end": 1239,
        "before": "      await db.delete(userEmailAliases).where(eq(userEmailAliases.id, input.aliasId));\n",
        "after": "      await db.transaction(async tx => {\n        await course360LaunchCorrectiveIdentityGuard(tx, ctx.user.id, alias.userId, orgId, \"email\");\n        await tx.delete(userEmailAliases).where(and(eq(userEmailAliases.id, input.aliasId), eq(userEmailAliases.userId, alias.userId)));\n      });\n"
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
    "baselineSha256": "a5d0dcd0aecc6b64af3c9531a2cec2c3be4ba1f0445c89e65aa9abd3eb7f16ec",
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
    "baselineSha256": "321ba5b260f6eaf7c4e4e39a087f56a1683799e74853e32aa5f30fd2ff3ecfad",
    "approvedSha256": "d7fa49be97988657dd6ccc2786588b740978dd36e0145fd6667db91efdbe6664",
    "edits": [
      {
        "start": 22,
        "end": 23,
        "before": "import { eq, and, desc, sql, inArray } from \"drizzle-orm\";\n",
        "after": "import { eq, and, desc, sql, inArray, isNull } from \"drizzle-orm\";\n"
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
        "start": 730,
        "end": 731,
        "before": "      .where(and(eq(emailCampaigns.id, campaignId), eq(emailCampaigns.orgId, campaign.orgId), eq(emailCampaigns.status, campaign.status)));\n",
        "after": "      .where(and(eq(emailCampaigns.id, campaignId), campaign.orgId == null ? isNull(emailCampaigns.orgId) : eq(emailCampaigns.orgId, campaign.orgId), eq(emailCampaigns.status, campaign.status)));\n"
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
      }
    ]
  },
  {
    "path": "server/routers/lmsAdminRouter.ts",
    "baselineSha256": "85787d6c51a91c1e58b64a96ad6dfb133a22f20407c26011c050176583c198c8",
    "approvedSha256": "b475c494bf060c19f050f3fa28b723b63664e30412c1b67776d8d17745e9543c",
    "edits": [
      {
        "start": 85,
        "end": 86,
        "before": "  const plan = getEffectiveSubscriptionPlan(subscription?.plan, subscription?.status);\n",
        "after": "  const plan = getEffectiveSubscriptionPlan(subscription?.plan, subscription?.status, subscription ?? null);\n"
      }
    ]
  },
  {
    "path": "server/routers/lmsCourseBuilderRouter.ts",
    "baselineSha256": "b25b6235413b481a16b75b45f0c240e7d634e3abe27c3b3996a7d1a84a82a4f3",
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
        "start": 1899,
        "end": 1900,
        "before": "        const [subscription] = await db.select({ plan: orgSubscriptions.plan, status: orgSubscriptions.status }).from(orgSubscriptions).where(eq(orgSubscriptions.orgId, course.orgId)).limit(1);\n",
        "after": "        const [subscription] = await db.select().from(orgSubscriptions).where(eq(orgSubscriptions.orgId, course.orgId)).limit(1);\n"
      }
    ]
  },
  {
    "path": "server/routers/lmsEnrollmentAdminRouter.ts",
    "baselineSha256": "088d934adafba28248e77db7ebb7cf3c0ac1a321dda5be35f32b9e34e44068ce",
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
      }
    ]
  },
  {
    "path": "server/routers/lmsRouter.ts",
    "baselineSha256": "d1a3778f02318f007c8d3857f9bca0f7e0e70ffc0ded8bc6b36bf5413e55980b",
    "approvedSha256": "ff9b92e981125189e6c0f3438d4fe83e4539895e83d359e3d6343fff7af19c53",
    "edits": [
      {
        "start": 24,
        "end": 27,
        "before": "",
        "after": "import type { TrpcContext } from \"../_core/context\";\nimport { course360LaunchCorrectiveLegacyString, course360LaunchCorrectiveLegacyBoolean } from \"../lib/course360LaunchCorrectiveLegacyFields\";\nimport { course360LaunchCorrectiveCourseCheckout } from \"../lib/course360LaunchCorrectiveCommerce\";\n"
      },
      {
        "start": 1854,
        "end": 1855,
        "before": "          quizPassed: passed ? true : lmsLessonProgress.quizPassed,\n",
        "after": "          quizPassed: passed ? true : sql`${lmsLessonProgress.quizPassed}`,\n"
      },
      {
        "start": 1933,
        "end": 1935,
        "before": "      const hosted = await lmsCheckoutLearnerRouter.createCaller(ctx).createHostedCheckoutSession({ contentType: \"course\", slug: input.courseSlug, pricingOptionId: input.pricingOptionId, origin: input.origin, promoCode: input.promoCode, seatCount: input.seats, selectedBumpIds: input.orderBumpId ? [input.orderBumpId] : undefined });\n      return { ...hosted, url: hosted.type === \"redirect\" ? hosted.checkoutUrl : undefined };\n      // Retained former implementation below is not an authority or fallback.\n\n      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n      const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);\n      if (!course) throw new TRPCError({ code: \"NOT_FOUND\" });\n\n      // Block checkout if enrollment close date has passed\n      if (course.enrollmentCloseDate && new Date(course.enrollmentCloseDate) < new Date()) {\n        throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Enrollment is closed for this cohort\" });\n      }\n\n      // DEBUG: log incoming pricingOptionId\n      console.log(`[createCheckout] courseSlug=${input.courseSlug} pricingOptionId=${input.pricingOptionId} (type=${typeof input.pricingOptionId})`);\n      // Resolve pricing: secondary option overrides primary course pricing\n      let pricingType: string = course.pricingType ?? (course.isFree ? \"free\" : \"one_time\");\n      let effectivePrice = course.price;\n      let effectiveDownPayment = course.downPayment ?? 0;\n      let effectiveInstallmentAmount = course.installmentAmount ?? 0;\n      let effectiveInstallmentCount = course.installmentCount ?? 0;\n      let effectiveInstallmentIntervalDays = course.installmentIntervalDays ?? 30;\n      let effectiveStripePriceId = course.stripePriceId;\n      let effectiveSubscriptionInterval = course.subscriptionInterval ?? \"monthly\";\n      let pricingOptionLabel: string | null = null;\n\n      if (input.pricingOptionId) {\n        const [opt] = await db.select().from(lmsPricingOptions)\n          .where(and(eq(lmsPricingOptions.id, input.pricingOptionId), eq(lmsPricingOptions.courseId, course.id), eq(lmsPricingOptions.isActive, true)))\n          .limit(1);\n        if (!opt) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Pricing option not found\" });\n        pricingType = opt.pricingType;\n        effectivePrice = opt.price;\n        effectiveDownPayment = opt.downPayment ?? 0;\n        effectiveInstallmentAmount = opt.installmentAmount ?? 0;\n        effectiveInstallmentCount = opt.installmentCount ?? 0;\n        effectiveInstallmentIntervalDays = opt.installmentIntervalDays ?? 30;\n        effectiveStripePriceId = opt.stripePriceId ?? null;\n        effectiveSubscriptionInterval = opt.subscriptionInterval ?? \"monthly\";\n        pricingOptionLabel = opt.label;\n      }\n\n      if (pricingType === \"free\") throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Use enrollFree for free courses\" });\n\n      // \u2500\u2500 Duplicate charge prevention \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\n      // If the user is already enrolled, return a special response so the\n      // frontend can redirect them to the player instead of creating a new\n      // Stripe session.\n      const [existingEnrollment] = await db\n        .select({ id: lmsEnrollments.id })\n        .from(lmsEnrollments)\n        .where(and(\n          eq(lmsEnrollments.userId, ctx.user.id),\n          eq(lmsEnrollments.courseId, course.id),\n        ))\n        .limit(1);\n      if (existingEnrollment) {\n        return { alreadyEnrolled: true as const, courseSlug: course.slug, checkoutUrl: null };\n      }\n\n      const Stripe = (await import(\"stripe\")).default;\n      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: \"2024-06-20\" as any });\n\n      // Load per-org invoice settings\n      const _invoiceSettings = await getOrCreateOrgPaymentSettings(course.orgId).catch(() => null);\n      const [_orgRow] = await db.select({\n        name: organizations.name,\n        slug: organizations.slug,\n        customDomain: organizations.customDomain,\n        domainVerificationStatus: organizations.domainVerificationStatus,\n      }).from(organizations).where(eq(organizations.id, course.orgId)).limit(1);\n      if (!_orgRow) {\n        throw new TRPCError({ code: \"NOT_FOUND\", message: \"Organization not found\" });\n      }\n      const organizationBaseUrl = getOrgBaseUrl(\n        _orgRow.slug,\n        _orgRow.customDomain,\n        _orgRow.domainVerificationStatus,\n      );\n      const _buildInvoiceOpts = (productLabel: string) => {\n        const prefix = _invoiceSettings?.invoicePrefix?.trim() || \"\";\n        const num = _invoiceSettings?.nextInvoiceNumber ?? 1;\n        const invoiceNum = prefix ? `${prefix}-${String(num).padStart(5, \"0\")}` : String(num).padStart(5, \"0\");\n        const descTemplate = _invoiceSettings?.purchaseDescriptionTemplate?.trim() || \"\";\n        const studentName = ctx.user.name ?? ctx.user.email ?? \"Student\";\n        const orgName = _orgRow?.name ?? \"\";\n        const description = descTemplate\n          ? descTemplate.replace(/\\{courseName\\}/g, productLabel).replace(/\\{studentName\\}/g, studentName).replace(/\\{orgName\\}/g, orgName)\n          : `${productLabel} \u2014 ${studentName}`;\n        return {\n          payment_intent_data: { description, metadata: { invoice_number: invoiceNum } },\n          invoice_creation: { enabled: true, invoice_data: { description, custom_fields: [{ name: \"Invoice #\", value: invoiceNum }] } },\n        };\n      };\n      const _invoiceOpts = _buildInvoiceOpts(course.title);\n      // Increment nextInvoiceNumber (fire-and-forget)\n      if (_invoiceSettings) {\n        const { orgPaymentSettings: _ops } = await import(\"../../drizzle/schema\");\n        db.update(_ops).set({ nextInvoiceNumber: (_invoiceSettings.nextInvoiceNumber ?? 1) + 1 }).where(eq(_ops.orgId, course.orgId)).catch(() => {});\n      }\n\n      const orderBumpCheckout = await buildOrderBumpCheckoutLine(db, {\n        orderBumpId: input.orderBumpId,\n        triggerType: \"course\",\n        triggerProductId: course.id,\n        currency: course.currency,\n      });\n      const shippingOptions = orderBumpCheckout?.requiresShipping\n        ? { shipping_address_collection: { allowed_countries: [\"US\", \"CA\"] as any } }\n        : {};\n\n      // Create order record (use effective pricing \u2014 may come from secondary option)\n      const orderAmount = (pricingType === \"payment_plan\"\n        ? effectiveDownPayment\n        : effectivePrice * input.seats) + (orderBumpCheckout?.amount ?? 0);\n      const [orderResult] = await db.insert(lmsOrders).values({\n        userId: ctx.user.id, courseId: course.id,\n        amount: orderAmount,\n        affiliateId: null, seats: input.seats, status: \"pending\",\n      }).$returningId();\n\n      const commonMeta = {\n        user_id: ctx.user.id.toString(),\n        course_id: course.id.toString(),\n        order_id: orderResult.id.toString(),\n        affiliate_code: input.affiliateCode ?? \"\",\n        seats: input.seats.toString(),\n        pricing_type: pricingType,\n        trigger_order_type: \"course\",\n        ...orderBumpCheckout?.metadata,\n      };\n      const coursePath = `/courses/${encodeURIComponent(course.slug)}`;\n      const successUrl = `${organizationBaseUrl}${coursePath}/success?session_id={CHECKOUT_SESSION_ID}`;\n      const cancelUrl = `${organizationBaseUrl}${coursePath}`;\n\n      let session: any;\n\n      // Resolve promo code to a Stripe promotion code ID if provided\n      let discounts: Array<{ promotion_code: string }> | undefined;\n      if (input.promoCode) {\n        try {\n          const promoCodes = await stripe.promotionCodes.list({ code: input.promoCode.toUpperCase(), active: true, limit: 1 });\n          if (promoCodes.data[0]) discounts = [{ promotion_code: promoCodes.data[0].id }];\n        } catch { /* ignore \u2014 checkout still works without promo */ }\n      }\n      const promoOpts = discounts ? { discounts } : { allow_promotion_codes: true };\n\n      const productName = pricingOptionLabel ? `${course.title} \u2014 ${pricingOptionLabel}` : course.title;\n\n      if (pricingType === \"one_time\") {\n        // If the option has a pre-created Stripe Price ID, use it directly\n        const lineItem = effectiveStripePriceId\n          ? { price: effectiveStripePriceId, quantity: input.seats }\n          : {\n              price_data: {\n                currency: course.currency,\n                product_data: { name: productName, description: course.subtitle ?? undefined },\n                unit_amount: Math.round(Number(effectivePrice) * 100),\n              },\n              quantity: input.seats,\n            };\n        session = await stripe.checkout.sessions.create({\n          mode: \"payment\",\n          customer_email: ctx.user.email ?? undefined,\n          ...promoOpts,\n          line_items: [lineItem, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],\n          success_url: successUrl, cancel_url: cancelUrl,\n          client_reference_id: ctx.user.id.toString(),\n          metadata: { ...commonMeta, pricing_option_id: input.pricingOptionId?.toString() ?? \"\" },\n          ...shippingOptions,\n        });\n\n      } else if (pricingType === \"subscription\") {\n        // Create or reuse a Stripe Price for this subscription option\n        let stripePriceId = effectiveStripePriceId;\n        if (!stripePriceId) {\n          const intervalMap: Record<string, \"month\" | \"year\"> = { monthly: \"month\", quarterly: \"month\", annual: \"year\" };\n          const intervalCountMap: Record<string, number> = { monthly: 1, quarterly: 3, annual: 1 };\n          const interval = effectiveSubscriptionInterval;\n          const stripeProduct = await stripe.products.create({\n            name: productName,\n            description: course.subtitle ?? undefined,\n            metadata: { course_id: course.id.toString() },\n          });\n          const stripePrice = await stripe.prices.create({\n            product: stripeProduct.id,\n            unit_amount: Math.round(Number(effectivePrice) * 100),\n            currency: course.currency,\n            recurring: { interval: intervalMap[interval], interval_count: intervalCountMap[interval] },\n          });\n          stripePriceId = stripePrice.id;\n          // Cache on the option row (or course if primary)\n          if (input.pricingOptionId) {\n            await db.update(lmsPricingOptions).set({ stripePriceId }).where(eq(lmsPricingOptions.id, input.pricingOptionId));\n          } else {\n            await db.update(lmsCourses).set({ stripePriceId }).where(eq(lmsCourses.id, course.id));\n          }\n        }\n        session = await stripe.checkout.sessions.create({\n          mode: \"subscription\",\n          customer_email: ctx.user.email ?? undefined,\n          ...promoOpts,\n          line_items: [{ price: stripePriceId, quantity: 1 }, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],\n          success_url: successUrl, cancel_url: cancelUrl,\n          client_reference_id: ctx.user.id.toString(),\n          metadata: { ...commonMeta, pricing_option_id: input.pricingOptionId?.toString() ?? \"\" },\n          ...shippingOptions,\n          ..._invoiceOpts,\n        });\n\n      } else if (pricingType === \"payment_plan\") {\n        // Charge down payment now; installments handled via subscription\n        const downPayment = effectiveDownPayment;\n        const installmentAmount = effectiveInstallmentAmount;\n        const installmentCount = effectiveInstallmentCount;\n        const intervalDays = effectiveInstallmentIntervalDays;\n        const lineItems: any[] = [];\n        if (downPayment > 0) {\n          lineItems.push({\n            price_data: {\n              currency: course.currency,\n              product_data: { name: `${productName} \u2014 Down Payment` },\n              unit_amount: Math.round(Number(downPayment) * 100),\n            },\n            quantity: 1,\n          });\n        }\n        if (installmentAmount > 0 && installmentCount > 0) {\n          let stripePriceId = effectiveStripePriceId;\n          if (!stripePriceId) {\n            const stripeProduct = await stripe.products.create({\n              name: `${productName} \u2014 Installment`,\n              metadata: { course_id: course.id.toString() },\n            });\n            const intervalMonths = Math.round(intervalDays / 30) || 1;\n            const stripePrice = await stripe.prices.create({\n              product: stripeProduct.id,\n              unit_amount: Math.round(Number(installmentAmount) * 100),\n              currency: course.currency,\n              recurring: { interval: \"month\", interval_count: intervalMonths },\n            });\n            stripePriceId = stripePrice.id;\n            if (input.pricingOptionId) {\n              await db.update(lmsPricingOptions).set({ stripePriceId }).where(eq(lmsPricingOptions.id, input.pricingOptionId));\n            } else {\n              await db.update(lmsCourses).set({ stripePriceId }).where(eq(lmsCourses.id, course.id));\n            }\n          }\n          lineItems.push({ price: stripePriceId, quantity: 1 });\n        }\n        const hasInstallments = installmentAmount > 0 && installmentCount > 0;\n        session = await stripe.checkout.sessions.create({\n          mode: hasInstallments ? \"subscription\" : \"payment\",\n          customer_email: ctx.user.email ?? undefined,\n          ...promoOpts,\n          line_items: [...lineItems, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],\n          success_url: successUrl, cancel_url: cancelUrl,\n          client_reference_id: ctx.user.id.toString(),\n          metadata: { ...commonMeta, installment_count: installmentCount.toString(), pricing_option_id: input.pricingOptionId?.toString() ?? \"\" },\n          ...shippingOptions,\n          ..._invoiceOpts,\n        });\n      } else {\n        throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Unknown pricing type\" });\n      }\n\n      if (!session) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\", message: \"Failed to create checkout session\" });\n      await db.update(lmsOrders).set({ stripeSessionId: session.id }).where(eq(lmsOrders.id, orderResult.id));\n      return { checkoutUrl: session.url, alreadyEnrolled: false as const };\n",
        "after": "      return course360LaunchCorrectiveCourseCheckout(ctx, input, value => lmsCheckoutLearnerRouter.createCaller(ctx).createHostedCheckoutSession(value));\n      // Retained former implementation is explicit and never an authority or fallback.\n"
      },
      {
        "start": 1956,
        "end": 1957,
        "before": "      // Retained former implementation below is never called or used as fallback.\n\n      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n\n      // 1. Create or find user account\n      const { getOrCreateUserByEmail } = await import('../db');\n      const { user } = await getOrCreateUserByEmail({\n        email: input.email.trim().toLowerCase(),\n        name: input.name.trim(),\n      });\n\n      // 2. Set session cookie \u2014 auto sign-in\n      const { sdk } = await import('../_core/sdk');\n      const { COOKIE_NAME, ONE_YEAR_MS } = await import('@shared/const');\n      const { getSessionCookieOptions } = await import('../_core/cookies');\n      const openId = `email:${input.email.trim().toLowerCase()}`;\n      // Persist openId on user row if not set\n      await db.update(users).set({ openId }).where(and(eq(users.id, user.id), isNull(users.openId)));\n      const sessionToken = await sdk.createSessionToken(openId, { name: input.name, expiresInMs: ONE_YEAR_MS });\n      const cookieOptions = getSessionCookieOptions(ctx.req);\n      ctx.res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });\n\n      // 3. Save as lead in funnel_leads\n      try {\n        await db.insert(funnelLeads).values({\n          funnelId: 0,\n          funnelPageId: 0,\n          email: input.email.trim().toLowerCase(),\n          name: input.name.trim(),\n          userId: user.id,\n          source: \"course_checkout\",\n          sourcePage: `/courses/${input.courseSlug}`,\n          referrer: input.referrer ?? null,\n          ipAddress: (ctx.req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ?? null,\n          userAgent: ctx.req.headers['user-agent'] ?? null,\n        });\n      } catch { /* non-fatal \u2014 lead capture failure should not block checkout */ }\n\n      // 4. Create Stripe checkout session (same logic as createCheckout but with user.id)\n      const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);\n      if (!course) throw new TRPCError({ code: \"NOT_FOUND\" });\n      if (course.enrollmentCloseDate && new Date(course.enrollmentCloseDate) < new Date()) {\n        throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Enrollment is closed for this cohort\" });\n      }\n\n      let pricingType: string = course.pricingType ?? (course.isFree ? \"free\" : \"one_time\");\n      let effectivePrice = course.price;\n      let effectiveDownPayment = course.downPayment ?? 0;\n      let effectiveInstallmentAmount = course.installmentAmount ?? 0;\n      let effectiveInstallmentCount = course.installmentCount ?? 0;\n      let effectiveInstallmentIntervalDays = course.installmentIntervalDays ?? 30;\n      let effectiveStripePriceId = course.stripePriceId;\n      let effectiveSubscriptionInterval = course.subscriptionInterval ?? \"monthly\";\n      let pricingOptionLabel: string | null = null;\n\n      if (input.pricingOptionId) {\n        const [opt] = await db.select().from(lmsPricingOptions)\n          .where(and(eq(lmsPricingOptions.id, input.pricingOptionId), eq(lmsPricingOptions.courseId, course.id), eq(lmsPricingOptions.isActive, true)))\n          .limit(1);\n        if (!opt) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Pricing option not found\" });\n        pricingType = opt.pricingType;\n        effectivePrice = opt.price;\n        effectiveDownPayment = opt.downPayment ?? 0;\n        effectiveInstallmentAmount = opt.installmentAmount ?? 0;\n        effectiveInstallmentCount = opt.installmentCount ?? 0;\n        effectiveInstallmentIntervalDays = opt.installmentIntervalDays ?? 30;\n        effectiveStripePriceId = opt.stripePriceId ?? null;\n        effectiveSubscriptionInterval = opt.subscriptionInterval ?? \"monthly\";\n        pricingOptionLabel = opt.label;\n      }\n\n      if (pricingType === \"free\") {\n        // Free course \u2014 just enroll directly\n        const existing = await db.select({ id: lmsEnrollments.id }).from(lmsEnrollments)\n          .where(and(eq(lmsEnrollments.userId, user.id), eq(lmsEnrollments.courseId, course.id))).limit(1);\n        if (!existing[0]) {\n          await db.insert(lmsEnrollments).values({ userId: user.id, courseId: course.id, status: \"active\", progressPercent: 0 });\n          try {\n            const [settings] = await db.select({ enrollmentEmailEnabled: platformSettings.enrollmentEmailEnabled, enrollmentEmailSubject: platformSettings.enrollmentEmailSubject, enrollmentEmailIntro: platformSettings.enrollmentEmailIntro }).from(platformSettings).limit(1);\n            if (settings?.enrollmentEmailEnabled !== false && course.sendEnrollmentEmail) {\n              const accessToken = await getOrCreateAccessToken(user.id);\n              await sendEnrollmentEmail({\n                to: { name: user.displayName || user.name || \"Student\", email: user.email! },\n                courseTitle: course.title,\n                courseSlug: course.slug,\n                customSubject: settings?.enrollmentEmailSubject,\n                customIntro: settings?.enrollmentEmailIntro,\n                accessToken,\n                orgId: course.orgId ?? null,\n              });\n            }\n          } catch {}\n        }\n        return { checkoutUrl: null, enrolled: true };\n      }\n\n      const Stripe = (await import(\"stripe\")).default;\n      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: \"2024-06-20\" as any });\n\n      const [organization] = await db.select({\n        slug: organizations.slug,\n        customDomain: organizations.customDomain,\n        domainVerificationStatus: organizations.domainVerificationStatus,\n      }).from(organizations).where(eq(organizations.id, course.orgId)).limit(1);\n      if (!organization) {\n        throw new TRPCError({ code: \"NOT_FOUND\", message: \"Organization not found\" });\n      }\n      const organizationBaseUrl = getOrgBaseUrl(\n        organization.slug,\n        organization.customDomain,\n        organization.domainVerificationStatus,\n      );\n\n      const orderBumpCheckout = await buildOrderBumpCheckoutLine(db, {\n        orderBumpId: input.orderBumpId,\n        triggerType: \"course\",\n        triggerProductId: course.id,\n        currency: course.currency,\n      });\n      const shippingOptions = orderBumpCheckout?.requiresShipping\n        ? { shipping_address_collection: { allowed_countries: [\"US\", \"CA\"] as any } }\n        : {};\n\n      const orderAmount = (pricingType === \"payment_plan\"\n        ? effectiveDownPayment\n        : effectivePrice * 1) + (orderBumpCheckout?.amount ?? 0);\n      const [orderResult] = await db.insert(lmsOrders).values({\n        userId: user.id, courseId: course.id,\n        amount: orderAmount, affiliateId: null, seats: 1, status: \"pending\",\n      }).$returningId();\n\n      const commonMeta = {\n        user_id: user.id.toString(),\n        course_id: course.id.toString(),\n        order_id: orderResult.id.toString(),\n        affiliate_code: \"\",\n        seats: \"1\",\n        pricing_type: pricingType,\n        trigger_order_type: \"course\",\n        ...orderBumpCheckout?.metadata,\n      };\n\n      const coursePath = `/courses/${encodeURIComponent(course.slug)}`;\n      const successUrl = `${organizationBaseUrl}${coursePath}/success?session_id={CHECKOUT_SESSION_ID}`;\n      const cancelUrl = `${organizationBaseUrl}${coursePath}`;\n\n      let discounts: Array<{ promotion_code: string }> | undefined;\n      if (input.promoCode) {\n        try {\n          const promoCodes = await stripe.promotionCodes.list({ code: input.promoCode.toUpperCase(), active: true, limit: 1 });\n          if (promoCodes.data[0]) discounts = [{ promotion_code: promoCodes.data[0].id }];\n        } catch { /* ignore */ }\n      }\n      const promoOpts = discounts ? { discounts } : { allow_promotion_codes: true };\n      const productName = pricingOptionLabel ? `${course.title} \u2014 ${pricingOptionLabel}` : course.title;\n\n      let session: any;\n      if (pricingType === \"one_time\") {\n        const lineItem = effectiveStripePriceId\n          ? { price: effectiveStripePriceId, quantity: 1 }\n          : { price_data: { currency: course.currency, product_data: { name: productName, description: course.subtitle ?? undefined }, unit_amount: Math.round(Number(effectivePrice) * 100) }, quantity: 1 };\n        session = await stripe.checkout.sessions.create({\n          mode: \"payment\",\n          customer_email: input.email,\n          ...promoOpts,\n          line_items: [lineItem, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],\n          success_url: successUrl, cancel_url: cancelUrl,\n          client_reference_id: user.id.toString(),\n          metadata: { ...commonMeta, pricing_option_id: input.pricingOptionId?.toString() ?? \"\" },\n          ...shippingOptions,\n          ..._invoiceOpts,\n        });\n      } else if (pricingType === \"subscription\") {\n        let stripePriceId = effectiveStripePriceId;\n        if (!stripePriceId) {\n          const intervalMap: Record<string, \"month\" | \"year\"> = { monthly: \"month\", quarterly: \"month\", annual: \"year\" };\n          const intervalCountMap: Record<string, number> = { monthly: 1, quarterly: 3, annual: 1 };\n          const stripeProduct = await stripe.products.create({ name: productName, description: course.subtitle ?? undefined, metadata: { course_id: course.id.toString() } });\n          const stripePrice = await stripe.prices.create({ product: stripeProduct.id, unit_amount: Math.round(Number(effectivePrice) * 100), currency: course.currency, recurring: { interval: intervalMap[effectiveSubscriptionInterval], interval_count: intervalCountMap[effectiveSubscriptionInterval] } });\n          stripePriceId = stripePrice.id;\n          if (input.pricingOptionId) await db.update(lmsPricingOptions).set({ stripePriceId }).where(eq(lmsPricingOptions.id, input.pricingOptionId));\n          else await db.update(lmsCourses).set({ stripePriceId }).where(eq(lmsCourses.id, course.id));\n        }\n        session = await stripe.checkout.sessions.create({\n          mode: \"subscription\",\n          customer_email: input.email,\n          ...promoOpts,\n          line_items: [{ price: stripePriceId, quantity: 1 }, ...(orderBumpCheckout ? [orderBumpCheckout.lineItem] : [])],\n          success_url: successUrl, cancel_url: cancelUrl,\n          client_reference_id: user.id.toString(),\n          metadata: { ...commonMeta, pricing_option_id: input.pricingOptionId?.toString() ?? \"\" },\n          ...shippingOptions,\n        });\n      } else {\n        throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Unsupported pricing type for guest checkout\" });\n      }\n\n      if (!session) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\", message: \"Failed to create checkout session\" });\n      await db.update(lmsOrders).set({ stripeSessionId: session.id }).where(eq(lmsOrders.id, orderResult.id));\n      return { checkoutUrl: session.url, enrolled: false };\n",
        "after": "      // Retained former implementation is explicit and never called or used as fallback.\n"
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
    "path": "server/stripeWebhookRoutes.ts",
    "baselineSha256": "5c1a3a4e29a2745b127f1119358c1d0f5465333d132d13391faf673bfa346cb4",
    "approvedSha256": "246fe18a181d5611e7fad775ab3113e5ea03184be8c127208233372451fdc49d",
    "edits": [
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
      }
    ]
  },
  {
    "path": "server/teachificPayRouter.ts",
    "baselineSha256": "f90749333880fefa6e0ba44fa3c98c3044e7013ae26e8024f5e814734842269f",
    "approvedSha256": "d3ace285678b9fe3002600efb1980f361417b78b45f8210d7c337106f86aa65c",
    "edits": [
      {
        "start": 76,
        "end": 77,
        "before": "      try { account = gateway === \"own_gateway\" ? await stripe.accounts.retrieve() : await stripe.accounts.retrieve(input.accountId); }\n",
        "after": "      try { account = await stripe.accounts.retrieve(input.accountId); }\n"
      }
    ]
  }
] as const;
export function restoreCourse360LaunchRepairIntegrationSource(path: string, source: string): string {
 source = restoreCourse360LaunchContinuationSource(path, source);
 const record = COURSE360_LAUNCH_REPAIR_INTEGRATION_INVERSES.find(item => item.path === path);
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
