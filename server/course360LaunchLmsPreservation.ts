import { restoreCourse360LaunchRepairIntegrationSource } from "./course360LaunchRepairIntegrationPreservation";
import { createHash } from "node:crypto";
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
/** Exact authorized LMS inverse: unrelated bytes or partially applied edits fail closed. */
export const COURSE360_LAUNCH_LMS_INVERSES = [
  {
    "path": "server/lmsRouter.ts",
    "baselineSha256": "5a9e45e1d6c84b82b96767ee723594b1b431e03ed0c27bcb774c89f5a9d49c26",
    "repairedSha256": "7056cc1477128d3ad6d95c36bf114eb53df23684180e08a46a07a73058e4ff3f",
    "edits": [
      {
        "start": 210,
        "end": 212,
        "before": "",
        "after": "  getCourse360LaunchLmsSchoolCourses,\n  getLessonsByCourse,\n"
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
        "after": "        const { course, enrollment } = await requireLegacyLearnerPrivateCourseAccess(ctx, input.courseId, input.lessonId);\n        if (enrollment.expiresAt && enrollment.expiresAt.getTime() <= Date.now()) throw new TRPCError({ code: \"FORBIDDEN\", message: \"This enrollment has expired. Ask the school owner to review access.\" });\n        const lesson = await getLessonById(input.lessonId);\n        if (!lesson?.isPublished) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Published lesson not found.\" });\n        const allProgress = await getAllLessonProgress(enrollment.id);\n        const previous = allProgress.find(p => p.lessonId === lesson.id);\n        if (input.completed && [\"quiz\", \"exam\"].includes(lesson.lessonType)) {\n          const db = await getDb();\n          if (!db || !lesson.quizId) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"This assessment requires owner-reviewed results before completion.\" });\n          const { quizAttempts, quizzes } = await import(\"../drizzle/schema\");\n          const [quiz] = await db.select().from(quizzes).where(and(eq(quizzes.id, lesson.quizId), eq(quizzes.orgId, course.orgId))).limit(1);\n          const attempts = await db.select().from(quizAttempts).where(and(eq(quizAttempts.quizId, lesson.quizId), eq(quizAttempts.userId, ctx.user.id), eq(quizAttempts.sourceLessonId, lesson.id), eq(quizAttempts.status, \"completed\"), eq(quizAttempts.passed, true)));\n          const passed = quiz && attempts.some(attempt => {\n            const snapshot = attempt.questionSnapshot as any;\n            return snapshot?.gradingStatus === \"graded\" && snapshot.source?.mode === \"enrolled\" && snapshot.source?.orgId === course.orgId && snapshot.source?.userId === ctx.user.id && snapshot.source?.courseId === course.id && snapshot.source?.lessonId === lesson.id && snapshot.source?.enrollmentId === enrollment.id && snapshot.scoring?.pendingManual === false && Number(attempt.scorePercent) >= Number(lesson.passingScore ?? quiz.passingScore ?? 70);\n          });\n          if (!passed) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Pass the assigned assessment and complete any manual review before marking this lesson complete.\" });\n        }\n        const complete = input.completed === true || previous?.status === \"completed\";\n"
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
    "path": "server/lmsDb.ts",
    "baselineSha256": "33dd3d2de032d0ce2f3edf08f3c95c9509a9c68888ca454734230b51a388167c",
    "repairedSha256": "458226392f52c07b9736b389e8b9233fa4454ef2582553f59d941eb5661886d9",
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
    "path": "server/routers/lmsRouter.ts",
    "baselineSha256": "7a3215bcc53e8970c0f0abf54adf23e85eb178c78b35deaf68b462b41fc2366a",
    "repairedSha256": "d1a3778f02318f007c8d3857f9bca0f7e0e70ffc0ded8bc6b36bf5413e55980b",
    "edits": [
      {
        "start": 24,
        "end": 25,
        "before": "",
        "after": "import { course360LaunchLmsAssertFullEnrollment, course360LaunchLmsAssertAttempts, course360LaunchLmsAssertLessonAssessments, course360LaunchLmsGradeQuestion, course360LaunchLmsRedactBlocks, course360LaunchLmsRedactQuestion, course360LaunchLmsInlineFeedback } from \"../lib/course360LaunchLms\";\n"
      },
      {
        "start": 858,
        "end": 1002,
        "before": "",
        "after": "async function course360LaunchLmsCompleteLesson({ ctx, input }: { ctx: any; input: { lessonId: number; courseSlug: string } }): Promise<{ success: boolean }> {\n      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n      const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);\n      if (!course) throw new TRPCError({ code: \"NOT_FOUND\" });\n      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);\n      if (!activeOrgId || activeOrgId !== course.orgId) {\n        throw new TRPCError({ code: \"FORBIDDEN\", message: \"This course is not available in the active organization\" });\n      }\n      const [lesson] = await db.select({ id: lmsLessons.id, courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, contentBlocks: lmsLessons.contentBlocks, lessonStatus: lmsLessons.lessonStatus, previewMode: lmsLessons.previewMode })\n        .from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);\n      if (!lesson || lesson.lessonStatus !== \"published\" || lesson.previewMode === \"preview_hide_after_purchase\") throw new TRPCError({ code: \"NOT_FOUND\", message: \"Published lesson not found\" });\n      let lessonCourseId = lesson.courseId;\n      if (!lessonCourseId && lesson.sectionId) {\n        const [section] = await db.select({ courseId: lmsSections.courseId })\n          .from(lmsSections).where(eq(lmsSections.id, lesson.sectionId)).limit(1);\n        lessonCourseId = section?.courseId ?? null;\n      }\n      if (lessonCourseId !== course.id) {\n        throw new TRPCError({ code: \"FORBIDDEN\", message: \"Lesson does not belong to this course\" });\n      }\n      const enrollment = await getActiveEnrollment(db as any, ctx.user.id, course.id);\n      if (!enrollment) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Enrollment required\" });\n      course360LaunchLmsAssertFullEnrollment(enrollment);\n\n      await assertCourse360NativeLessonCompletion(db, ctx.user.id, course.id, input.lessonId, enrollment.id, { user: ctx.user, req: ctx.req, courseSlug: input.courseSlug });\n\n      const [organization] = await db.select({ cmeEnabled: organizations.cmeEnabled })\n        .from(organizations).where(eq(organizations.id, course.orgId)).limit(1);\n      await course360LaunchLmsAssertLessonAssessments(db, { orgId: course.orgId, userId: ctx.user.id, courseId: course.id, enrollmentId: enrollment.id }, lesson, !!organization?.cmeEnabled);\n      const requiredQuizBlockIds = getRequiredGradedInlineQuizBlockIds(lesson.contentBlocks);\n      if (requiredQuizBlockIds.length > 0) {\n        const passedQuizAttempts = await db.select({ quizBlockId: lmsInlineQuizAttempts.quizBlockId })\n          .from(lmsInlineQuizAttempts)\n          .where(and(\n            eq(lmsInlineQuizAttempts.orgId, course.orgId),\n            eq(lmsInlineQuizAttempts.userId, ctx.user.id),\n            eq(lmsInlineQuizAttempts.enrollmentId, enrollment.id),\n            eq(lmsInlineQuizAttempts.courseId, course.id),\n            eq(lmsInlineQuizAttempts.lessonId, input.lessonId),\n            eq(lmsInlineQuizAttempts.passed, true),\n            inArray(lmsInlineQuizAttempts.quizBlockId, requiredQuizBlockIds),\n          ));\n        const passedQuizBlockIds = new Set(passedQuizAttempts.map((attempt) => attempt.quizBlockId));\n        if (requiredQuizBlockIds.some((blockId) => !passedQuizBlockIds.has(blockId))) {\n          throw new TRPCError({\n            code: \"PRECONDITION_FAILED\",\n            message: \"Pass each required lesson quiz before marking this lesson complete.\",\n          });\n        }\n      }\n      const requiredSurveyBlockIds = organization?.cmeEnabled\n        ? getRequiredCmeSurveyBlockIds(lesson.contentBlocks)\n        : [];\n      if (requiredSurveyBlockIds.length > 0) {\n        const completedSurveyAttempts = await db.select({ quizBlockId: lmsInlineQuizAttempts.quizBlockId })\n          .from(lmsInlineQuizAttempts)\n          .where(and(\n            eq(lmsInlineQuizAttempts.orgId, course.orgId),\n            eq(lmsInlineQuizAttempts.userId, ctx.user.id),\n            eq(lmsInlineQuizAttempts.enrollmentId, enrollment.id),\n            eq(lmsInlineQuizAttempts.courseId, course.id),\n            eq(lmsInlineQuizAttempts.lessonId, input.lessonId),\n            eq(lmsInlineQuizAttempts.passed, true),\n            inArray(lmsInlineQuizAttempts.quizBlockId, requiredSurveyBlockIds),\n          ));\n        const completedBlockIds = new Set(completedSurveyAttempts.map((attempt) => attempt.quizBlockId));\n        if (requiredSurveyBlockIds.some((blockId) => !completedBlockIds.has(blockId))) {\n          throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Please complete the required survey before marking this lesson complete\" });\n        }\n      }\n\n      const [existing] = await db.select().from(lmsLessonProgress)\n        .where(and(eq(lmsLessonProgress.enrollmentId, enrollment.id), eq(lmsLessonProgress.lessonId, input.lessonId))).limit(1);\n      let wasAlreadyComplete = false;\n      if (existing) {\n        wasAlreadyComplete = !!existing.completedAt;\n        if (!existing.completedAt) {\n          await db.update(lmsLessonProgress).set({ status: \"completed\", completedAt: new Date() }).where(eq(lmsLessonProgress.id, existing.id));\n        }\n      } else {\n        await db.insert(lmsLessonProgress).values({\n          orgId: course.orgId,\n          enrollmentId: enrollment.id,\n          lessonId: input.lessonId,\n          status: \"completed\",\n          completedAt: new Date(),\n          lastAccessedAt: new Date(),\n        }).onDuplicateKeyUpdate({\n          // A concurrent open or completion write must retain the first\n          // completion timestamp instead of creating a duplicate row.\n          set: {\n            status: \"completed\",\n            completedAt: sql`COALESCE(${lmsLessonProgress.completedAt}, VALUES(${lmsLessonProgress.completedAt}))`,\n          },\n        });\n      }\n      await recalcProgress(db, enrollment.id);\n      // Log lesson completion to unified activity log (fire-and-forget)\n      if (!wasAlreadyComplete) {\n        const [lesson] = await db.select({ title: lmsLessons.title }).from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);\n        db.insert(userActivityLogs).values({\n          userId: ctx.user.id,\n          eventType: 'lesson_complete',\n          description: `Completed lesson: ${lesson?.title ?? `Lesson #${input.lessonId}`} in ${course.title}`,\n          courseId: course.id,\n          lessonId: input.lessonId,\n          contentTitle: lesson?.title ?? null,\n          metadata: { courseSlug: input.courseSlug, courseTitle: course.title },\n        }).catch(() => {});\n        // Workflow evaluation always receives the server-resolved course organization\n        // and authenticated learner identity. The engine's idempotency key makes this\n        // safe even if two completion writes arrive concurrently.\n        void emitEmailWorkflowEvent({\n          orgId: course.orgId,\n          eventType: \"lesson_completed\",\n          sourceType: \"lms_lesson\",\n          sourceId: input.lessonId,\n          idempotencyKey: `lesson_completed:${course.orgId}:${enrollment.id}:${input.lessonId}`,\n          recipientEmail: ctx.user.email,\n          recipientName: ctx.user.name,\n          recipientUserId: ctx.user.id,\n          payload: { courseId: course.id, courseSlug: course.slug, lessonId: input.lessonId, lessonTitle: lesson?.title ?? null },\n        }).catch(() => {});\n\n        const [completedEnrollment] = await db.select({ completedAt: lmsEnrollments.completedAt })\n          .from(lmsEnrollments).where(eq(lmsEnrollments.id, enrollment.id)).limit(1);\n        if (completedEnrollment?.completedAt) {\n          void emitEmailWorkflowEvent({\n            orgId: course.orgId,\n            eventType: \"course_completed\",\n            sourceType: \"lms_enrollment\",\n            sourceId: enrollment.id,\n            idempotencyKey: `course_completed:${course.orgId}:${enrollment.id}`,\n            recipientEmail: ctx.user.email,\n            recipientName: ctx.user.name,\n            recipientUserId: ctx.user.id,\n            payload: { courseId: course.id, courseSlug: course.slug, courseTitle: course.title, enrollmentId: enrollment.id },\n          }).catch(() => {});\n        }\n      }\n      return { success: true };\n}\n\n"
      },
      {
        "start": 1027,
        "end": 1028,
        "before": "      const [lesson] = await db.select({ id: lmsLessons.id, courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, contentBlocks: lmsLessons.contentBlocks })\n",
        "after": "      const [lesson] = await db.select({ id: lmsLessons.id, courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, contentBlocks: lmsLessons.contentBlocks, lessonStatus: lmsLessons.lessonStatus })\n"
      },
      {
        "start": 1029,
        "end": 1030,
        "before": "      if (!lesson) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Lesson not found\" });\n",
        "after": "      if (!lesson || lesson.lessonStatus !== \"published\") throw new TRPCError({ code: \"NOT_FOUND\", message: \"Published lesson not found\" });\n"
      },
      {
        "start": 1044,
        "end": 1047,
        "before": "    const enrollments = await db.select().from(lmsEnrollments).where(eq(lmsEnrollments.userId, ctx.user.id)).orderBy(desc(lmsEnrollments.enrolledAt));\n",
        "after": "    const orgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);\n    if (!orgId) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Select a school to view your courses.\" });\n    const enrollments = await db.select().from(lmsEnrollments).where(and(eq(lmsEnrollments.userId, ctx.user.id), eq(lmsEnrollments.orgId, orgId))).orderBy(desc(lmsEnrollments.enrolledAt));\n"
      },
      {
        "start": 1232,
        "end": 1233,
        "before": "    .input(z.object({ lessonId: z.number() }))\n",
        "after": "    .input(z.object({ lessonId: z.number(), isAdminPreview: z.boolean().optional() }))\n"
      },
      {
        "start": 1254,
        "end": 1259,
        "before": "",
        "after": "      let authorizedAuthorPreview = false;\n      if (input.isAdminPreview) {\n        await requireOrgAdmin(ctx.user.id, ctx.user.role, course.orgId);\n        authorizedAuthorPreview = true;\n      }\n"
      },
      {
        "start": 1260,
        "end": 1261,
        "before": "      if (!isAdmin && lesson.lessonStatus === \"draft\") {\n",
        "after": "      if (!authorizedAuthorPreview && lesson.lessonStatus !== \"published\") {\n"
      },
      {
        "start": 1297,
        "end": 1299,
        "before": "          quiz = { ...q, questions };\n",
        "after": "          if (q.orgId !== course.orgId || q.courseId !== course.id) throw new TRPCError({ code: \"FORBIDDEN\", message: \"This quiz needs school-owner review before learner delivery.\" });\n          quiz = { ...q, questions: authorizedAuthorPreview ? questions : course360LaunchLmsRedactQuestion(questions) };\n"
      },
      {
        "start": 1315,
        "end": 1316,
        "before": "      return { ...lesson, quiz, linkedMediaAsset };\n",
        "after": "      return { ...lesson, contentBlocks: authorizedAuthorPreview ? lesson.contentBlocks : course360LaunchLmsRedactBlocks(lesson.contentBlocks), quiz, linkedMediaAsset };\n"
      },
      {
        "start": 1355,
        "end": 1357,
        "before": "      const [enrollment] = await db.select({ id: lmsEnrollments.id, orgId: lmsEnrollments.orgId, courseId: lmsEnrollments.courseId })\n        .from(lmsEnrollments)\n        .where(and(eq(lmsEnrollments.userId, ctx.user.id), eq(lmsEnrollments.courseId, course.id)))\n        .limit(1);\n",
        "after": "      const enrollment = await getActiveEnrollment(db as any, ctx.user.id, course.id);\n      course360LaunchLmsAssertFullEnrollment(enrollment);\n"
      },
      {
        "start": 1435,
        "end": 1436,
        "before": "",
        "after": "        feedback: submittedResponses.map(response => ({ questionKey: response.questionKey, correctAnswer: result.nonScoringSurvey ? undefined : response.question.correctAnswer, explanation: course360LaunchLmsInlineFeedback(lesson.contentBlocks, block.id, response.questionKey, result.nonScoringSurvey).explanation })),\n"
      },
      {
        "start": 1468,
        "end": 1469,
        "before": "      const [lesson] = await db.select({ courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, contentBlocks: lmsLessons.contentBlocks })\n",
        "after": "      const [lesson] = await db.select({ id: lmsLessons.id, courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, contentBlocks: lmsLessons.contentBlocks, lessonStatus: lmsLessons.lessonStatus, previewMode: lmsLessons.previewMode })\n"
      },
      {
        "start": 1470,
        "end": 1471,
        "before": "      if (!lesson) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Lesson not found\" });\n",
        "after": "      if (!lesson || lesson.lessonStatus !== \"published\" || lesson.previewMode === \"preview_hide_after_purchase\") throw new TRPCError({ code: \"NOT_FOUND\", message: \"Published lesson not found\" });\n"
      },
      {
        "start": 1504,
        "end": 1507,
        "before": "      return { attempt, responses };\n",
        "after": "      const block = getStoredInlineLessonQuizBlock(lesson.contentBlocks, input.quizBlockId);\n      const feedback = responses.map(response => ({ questionKey: response.questionKey, ...course360LaunchLmsInlineFeedback(lesson.contentBlocks, input.quizBlockId, response.questionKey, !!block?.data.isSurvey || !!block?.data.requireSurveyCompletion) }));\n      return { attempt, responses, feedback };\n"
      },
      {
        "start": 1794,
        "end": 1795,
        "before": "    .mutation(async ({ ctx, input }) => {\n      const db = await getDb();\n      if (!db) throw new TRPCError({ code: \"INTERNAL_SERVER_ERROR\" });\n      const [course] = await db.select().from(lmsCourses).where(eq(lmsCourses.slug, input.courseSlug)).limit(1);\n      if (!course) throw new TRPCError({ code: \"NOT_FOUND\" });\n      const activeOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);\n      if (!activeOrgId || activeOrgId !== course.orgId) {\n        throw new TRPCError({ code: \"FORBIDDEN\", message: \"This course is not available in the active organization\" });\n      }\n      const [lesson] = await db.select({ courseId: lmsLessons.courseId, sectionId: lmsLessons.sectionId, contentBlocks: lmsLessons.contentBlocks })\n        .from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);\n      if (!lesson) throw new TRPCError({ code: \"NOT_FOUND\", message: \"Lesson not found\" });\n      let lessonCourseId = lesson.courseId;\n      if (!lessonCourseId && lesson.sectionId) {\n        const [section] = await db.select({ courseId: lmsSections.courseId })\n          .from(lmsSections).where(eq(lmsSections.id, lesson.sectionId)).limit(1);\n        lessonCourseId = section?.courseId ?? null;\n      }\n      if (lessonCourseId !== course.id) {\n        throw new TRPCError({ code: \"FORBIDDEN\", message: \"Lesson does not belong to this course\" });\n      }\n      const enrollment = await getActiveEnrollment(db as any, ctx.user.id, course.id);\n      if (!enrollment) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Enrollment required\" });\n\n      await assertCourse360NativeLessonCompletion(db, ctx.user.id, course.id, input.lessonId, enrollment.id, { user: ctx.user, req: ctx.req, courseSlug: input.courseSlug });\n\n      const [organization] = await db.select({ cmeEnabled: organizations.cmeEnabled })\n        .from(organizations).where(eq(organizations.id, course.orgId)).limit(1);\n      const requiredQuizBlockIds = getRequiredGradedInlineQuizBlockIds(lesson.contentBlocks);\n      if (requiredQuizBlockIds.length > 0) {\n        const passedQuizAttempts = await db.select({ quizBlockId: lmsInlineQuizAttempts.quizBlockId })\n          .from(lmsInlineQuizAttempts)\n          .where(and(\n            eq(lmsInlineQuizAttempts.orgId, course.orgId),\n            eq(lmsInlineQuizAttempts.userId, ctx.user.id),\n            eq(lmsInlineQuizAttempts.enrollmentId, enrollment.id),\n            eq(lmsInlineQuizAttempts.courseId, course.id),\n            eq(lmsInlineQuizAttempts.lessonId, input.lessonId),\n            eq(lmsInlineQuizAttempts.passed, true),\n            inArray(lmsInlineQuizAttempts.quizBlockId, requiredQuizBlockIds),\n          ));\n        const passedQuizBlockIds = new Set(passedQuizAttempts.map((attempt) => attempt.quizBlockId));\n        if (requiredQuizBlockIds.some((blockId) => !passedQuizBlockIds.has(blockId))) {\n          throw new TRPCError({\n            code: \"PRECONDITION_FAILED\",\n            message: \"Pass each required lesson quiz before marking this lesson complete.\",\n          });\n        }\n      }\n      const requiredSurveyBlockIds = organization?.cmeEnabled\n        ? getRequiredCmeSurveyBlockIds(lesson.contentBlocks)\n        : [];\n      if (requiredSurveyBlockIds.length > 0) {\n        const completedSurveyAttempts = await db.select({ quizBlockId: lmsInlineQuizAttempts.quizBlockId })\n          .from(lmsInlineQuizAttempts)\n          .where(and(\n            eq(lmsInlineQuizAttempts.orgId, course.orgId),\n            eq(lmsInlineQuizAttempts.userId, ctx.user.id),\n            eq(lmsInlineQuizAttempts.enrollmentId, enrollment.id),\n            eq(lmsInlineQuizAttempts.courseId, course.id),\n            eq(lmsInlineQuizAttempts.lessonId, input.lessonId),\n            eq(lmsInlineQuizAttempts.passed, true),\n            inArray(lmsInlineQuizAttempts.quizBlockId, requiredSurveyBlockIds),\n          ));\n        const completedBlockIds = new Set(completedSurveyAttempts.map((attempt) => attempt.quizBlockId));\n        if (requiredSurveyBlockIds.some((blockId) => !completedBlockIds.has(blockId))) {\n          throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Please complete the required survey before marking this lesson complete\" });\n        }\n      }\n\n      const [existing] = await db.select().from(lmsLessonProgress)\n        .where(and(eq(lmsLessonProgress.enrollmentId, enrollment.id), eq(lmsLessonProgress.lessonId, input.lessonId))).limit(1);\n      let wasAlreadyComplete = false;\n      if (existing) {\n        wasAlreadyComplete = !!existing.completedAt;\n        if (!existing.completedAt) {\n          await db.update(lmsLessonProgress).set({ status: \"completed\", completedAt: new Date() }).where(eq(lmsLessonProgress.id, existing.id));\n        }\n      } else {\n        await db.insert(lmsLessonProgress).values({\n          orgId: course.orgId,\n          enrollmentId: enrollment.id,\n          lessonId: input.lessonId,\n          status: \"completed\",\n          completedAt: new Date(),\n          lastAccessedAt: new Date(),\n        }).onDuplicateKeyUpdate({\n          // A concurrent open or completion write must retain the first\n          // completion timestamp instead of creating a duplicate row.\n          set: {\n            status: \"completed\",\n            completedAt: sql`COALESCE(${lmsLessonProgress.completedAt}, VALUES(${lmsLessonProgress.completedAt}))`,\n          },\n        });\n      }\n      await recalcProgress(db, enrollment.id);\n      // Log lesson completion to unified activity log (fire-and-forget)\n      if (!wasAlreadyComplete) {\n        const [lesson] = await db.select({ title: lmsLessons.title }).from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);\n        db.insert(userActivityLogs).values({\n          userId: ctx.user.id,\n          eventType: 'lesson_complete',\n          description: `Completed lesson: ${lesson?.title ?? `Lesson #${input.lessonId}`} in ${course.title}`,\n          courseId: course.id,\n          lessonId: input.lessonId,\n          contentTitle: lesson?.title ?? null,\n          metadata: { courseSlug: input.courseSlug, courseTitle: course.title },\n        }).catch(() => {});\n        // Workflow evaluation always receives the server-resolved course organization\n        // and authenticated learner identity. The engine's idempotency key makes this\n        // safe even if two completion writes arrive concurrently.\n        void emitEmailWorkflowEvent({\n          orgId: course.orgId,\n          eventType: \"lesson_completed\",\n          sourceType: \"lms_lesson\",\n          sourceId: input.lessonId,\n          idempotencyKey: `lesson_completed:${course.orgId}:${enrollment.id}:${input.lessonId}`,\n          recipientEmail: ctx.user.email,\n          recipientName: ctx.user.name,\n          recipientUserId: ctx.user.id,\n          payload: { courseId: course.id, courseSlug: course.slug, lessonId: input.lessonId, lessonTitle: lesson?.title ?? null },\n        }).catch(() => {});\n\n        const [completedEnrollment] = await db.select({ completedAt: lmsEnrollments.completedAt })\n          .from(lmsEnrollments).where(eq(lmsEnrollments.id, enrollment.id)).limit(1);\n        if (completedEnrollment?.completedAt) {\n          void emitEmailWorkflowEvent({\n            orgId: course.orgId,\n            eventType: \"course_completed\",\n            sourceType: \"lms_enrollment\",\n            sourceId: enrollment.id,\n            idempotencyKey: `course_completed:${course.orgId}:${enrollment.id}`,\n            recipientEmail: ctx.user.email,\n            recipientName: ctx.user.name,\n            recipientUserId: ctx.user.id,\n            payload: { courseId: course.id, courseSlug: course.slug, courseTitle: course.title, enrollmentId: enrollment.id },\n          }).catch(() => {});\n        }\n      }\n      return { success: true };\n    }),\n",
        "after": "    .mutation(course360LaunchLmsCompleteLesson),\n"
      },
      {
        "start": 1824,
        "end": 1856,
        "before": "      const [quiz] = await db.select().from(lmsQuizzes).where(eq(lmsQuizzes.lessonId, input.lessonId)).limit(1);\n      if (!quiz) throw new TRPCError({ code: \"NOT_FOUND\" });\n      const questions = await db.select().from(lmsQuizQuestions).where(eq(lmsQuizQuestions.quizId, quiz.id));\n\n      let correct = 0;\n      const results = questions.map(q => {\n        const given = input.answers[String(q.id)] ?? \"\";\n        const isCorrect = given.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();\n        if (isCorrect) correct++;\n        return { questionId: q.id, correct: isCorrect, correctAnswer: quiz.showAnswers ? q.correctAnswer : undefined, explanation: quiz.showAnswers ? q.explanation : undefined };\n",
        "after": "      course360LaunchLmsAssertFullEnrollment(enrollment);\n      const [publishedLesson] = await db.select().from(lmsLessons).where(eq(lmsLessons.id, input.lessonId)).limit(1);\n      if (!publishedLesson || publishedLesson.lessonStatus !== \"published\" || publishedLesson.previewMode === \"preview_hide_after_purchase\") throw new TRPCError({ code: \"NOT_FOUND\", message: \"Published assessment not found.\" });\n      const submission = await db.transaction(async tx => {\n        // Serialize attempt limits for this exact persisted entitlement, across workers.\n        const [locked] = await tx.select().from(lmsEnrollments).where(and(eq(lmsEnrollments.id, enrollment.id), eq(lmsEnrollments.userId, ctx.user.id), eq(lmsEnrollments.orgId, course.orgId), eq(lmsEnrollments.courseId, course.id))).for(\"update\");\n        if (!locked || ![\"active\", \"completed\"].includes(locked.status) || [locked.accessExpiresAt, locked.expiresAt].some(value => value != null && (!Number.isFinite(new Date(value).getTime()) || new Date(value).getTime() <= Date.now()))) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Current course access is required.\" });\n        const [quiz] = await tx.select().from(lmsQuizzes).where(and(eq(lmsQuizzes.lessonId, input.lessonId), eq(lmsQuizzes.courseId, course.id), eq(lmsQuizzes.orgId, course.orgId))).limit(1);\n        if (!quiz) throw new TRPCError({ code: \"NOT_FOUND\" });\n        const [progress] = await tx.select().from(lmsLessonProgress).where(and(eq(lmsLessonProgress.enrollmentId, enrollment.id), eq(lmsLessonProgress.lessonId, input.lessonId))).limit(1);\n        course360LaunchLmsAssertAttempts(quiz, Number(progress?.attempts ?? 0));\n        const questions = await tx.select().from(lmsQuizQuestions).where(and(eq(lmsQuizQuestions.quizId, quiz.id), eq(lmsQuizQuestions.orgId, course.orgId)));\n        if (!questions.length) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"This quiz needs questions before submission. Ask the school owner for help.\" });\n        const knownIds = new Set(questions.map(question => String(question.id)));\n        if (Object.keys(input.answers).some(id => !knownIds.has(id))) throw new TRPCError({ code: \"BAD_REQUEST\", message: \"Answers must belong to this assessment.\" });\n        let earned = 0, possible = 0;\n        const results = questions.map(question => {\n          const correct = course360LaunchLmsGradeQuestion(question, input.answers[String(question.id)] ?? \"\");\n          const points = Math.max(0, Number(question.points ?? 1)); possible += points; if (correct) earned += points;\n          const releaseAnswers = quiz.showAnswers && quiz.showCorrectAnswers && !quiz.showOnlyPercentage;\n          return { questionId: question.id, correct: quiz.showPerQuestionResult && !quiz.showOnlyPercentage ? correct : undefined, correctAnswer: releaseAnswers ? question.correctAnswer : undefined, explanation: releaseAnswers ? question.explanation : undefined };\n        });\n        const score = possible > 0 ? Math.round(earned / possible * 100) : 0;\n        const passed = possible > 0 && score >= quiz.passingScore;\n        // Assessment success alone must not bypass native/inline/CME completion gates.\n        await tx.insert(lmsLessonProgress).values({ orgId: course.orgId, enrollmentId: enrollment.id, lessonId: input.lessonId, status: \"in_progress\", lastAccessedAt: new Date(), quizScore: score, quizPassed: passed, completedAt: null, attempts: 1 }).onDuplicateKeyUpdate({ set: {\n          lastAccessedAt: new Date(), quizScore: score,\n          quizPassed: passed ? true : lmsLessonProgress.quizPassed,\n          attempts: sql`${lmsLessonProgress.attempts} + 1`,\n        } });\n        const limit = quiz.allowRetakes === false ? 1 : Number(quiz.attemptsAllowed);\n        return { score, passed, passingScore: quiz.passingScore, results, attemptsRemaining: limit > 0 ? Math.max(0, limit - Number(progress?.attempts ?? 0) - 1) : null };\n"
      },
      {
        "start": 1857,
        "end": 1861,
        "before": "      const score = questions.length > 0 ? Math.round((correct / questions.length) * 100) : 0;\n      const passed = score >= quiz.passingScore;\n\n      // The unique enrollment/lesson key gives concurrent submissions one\n      // authoritative row while retaining the number of actual attempts.\n      await db.insert(lmsLessonProgress).values({\n        orgId: course.orgId,\n        enrollmentId: enrollment.id,\n        lessonId: input.lessonId,\n        status: passed ? \"completed\" : \"in_progress\",\n        lastAccessedAt: new Date(),\n        quizScore: score,\n        quizPassed: passed,\n        completedAt: passed ? new Date() : null,\n        attempts: 1,\n      }).onDuplicateKeyUpdate({\n        set: {\n          status: passed ? \"completed\" : sql`IF(${lmsLessonProgress.status} = 'not_started', 'in_progress', ${lmsLessonProgress.status})`,\n          lastAccessedAt: new Date(),\n          quizScore: score,\n          quizPassed: passed,\n          completedAt: passed\n            ? sql`COALESCE(${lmsLessonProgress.completedAt}, VALUES(${lmsLessonProgress.completedAt}))`\n            : lmsLessonProgress.completedAt,\n          attempts: sql`${lmsLessonProgress.attempts} + 1`,\n        },\n      });\n      if (passed) {\n        await recalcProgress(db, enrollment.id);\n        void emitEmailWorkflowEvent({\n          orgId: course.orgId,\n          eventType: \"lesson_completed\",\n          sourceType: \"lms_lesson_quiz\",\n          sourceId: input.lessonId,\n          idempotencyKey: `lesson_completed:${course.orgId}:${enrollment.id}:${input.lessonId}`,\n          recipientEmail: ctx.user.email,\n          recipientName: ctx.user.name,\n          recipientUserId: ctx.user.id,\n          payload: { courseId: course.id, courseSlug: course.slug, lessonId: input.lessonId, quizId: quiz.id, quizScore: score },\n        }).catch(() => {});\n        const [completedEnrollment] = await db.select({ completedAt: lmsEnrollments.completedAt })\n          .from(lmsEnrollments).where(eq(lmsEnrollments.id, enrollment.id)).limit(1);\n        if (completedEnrollment?.completedAt) {\n          void emitEmailWorkflowEvent({\n            orgId: course.orgId,\n            eventType: \"course_completed\",\n            sourceType: \"lms_enrollment\",\n            sourceId: enrollment.id,\n            idempotencyKey: `course_completed:${course.orgId}:${enrollment.id}`,\n            recipientEmail: ctx.user.email,\n            recipientName: ctx.user.name,\n            recipientUserId: ctx.user.id,\n            payload: { courseId: course.id, courseSlug: course.slug, courseTitle: course.title, enrollmentId: enrollment.id },\n          }).catch(() => {});\n        }\n",
        "after": "      let completionRequired: string | null = null;\n      if (submission.passed) {\n        try { await course360LaunchLmsCompleteLesson({ ctx, input: { lessonId: input.lessonId, courseSlug: input.courseSlug } }); }\n        catch (error) { if (error instanceof TRPCError && [\"PRECONDITION_FAILED\", \"BAD_REQUEST\"].includes(error.code)) completionRequired = error.message; else throw error; }\n"
      },
      {
        "start": 1862,
        "end": 1863,
        "before": "      return { score, passed, passingScore: quiz.passingScore, results };\n",
        "after": "      return { ...submission, completionRequired };\n"
      },
      {
        "start": 1873,
        "end": 1878,
        "before": "      if (!course.isFree) throw new TRPCError({ code: \"BAD_REQUEST\", message: \"This course requires payment\" });\n      if (course.status !== \"public\") throw new TRPCError({ code: \"FORBIDDEN\" });\n",
        "after": "      const selectedOrgId = await getOrgIdForUserWithFallback(ctx.user.id, ctx.user.role);\n      const publicScope = await resolvePublicOrganizationScope(db as any, ctx.req);\n      if (selectedOrgId !== course.orgId || !publicScope || publicScope.id !== course.orgId) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Open this course in its school and select that school before enrolling.\" });\n      if (!course.isFree || Number(course.price) !== 0) throw new TRPCError({ code: \"BAD_REQUEST\", message: \"This course requires payment\" });\n      if (course.status !== \"public\" || course.enrollmentClosed || (course.enrollmentCloseDate && new Date(course.enrollmentCloseDate).getTime() <= Date.now())) throw new TRPCError({ code: \"FORBIDDEN\", message: \"Enrollment is not open for this course.\" });\n"
      },
      {
        "start": 1881,
        "end": 1886,
        "before": "      if (existing) return { enrollmentId: existing.id, alreadyEnrolled: true };\n",
        "after": "      if (existing) {\n        const active = await getActiveEnrollment(db as any, ctx.user.id, course.id);\n        if (!active || active.enrollmentType !== \"full\" || existing.orgId !== course.orgId) throw new TRPCError({ code: \"PRECONDITION_FAILED\", message: \"Ask the school owner to review your existing enrollment before retrying.\" });\n        return { enrollmentId: existing.id, alreadyEnrolled: true };\n      }\n"
      },
      {
        "start": 1928,
        "end": 1934,
        "before": "",
        "after": "      // Live compatibility delegates to the durable, school-owned purchase path.\n      const { lmsCheckoutLearnerRouter } = await import(\"./lmsCheckoutRouter\");\n      const hosted = await lmsCheckoutLearnerRouter.createCaller(ctx).createHostedCheckoutSession({ contentType: \"course\", slug: input.courseSlug, pricingOptionId: input.pricingOptionId, origin: input.origin, promoCode: input.promoCode, seatCount: input.seats, selectedBumpIds: input.orderBumpId ? [input.orderBumpId] : undefined });\n      return { ...hosted, url: hosted.type === \"redirect\" ? hosted.checkoutUrl : undefined };\n      // Retained former implementation below is not an authority or fallback.\n\n"
      },
      {
        "start": 2218,
        "end": 2223,
        "before": "",
        "after": "      // An entered email never proves identity; no user/session writes occur here.\n      const { lmsCheckoutLearnerRouter } = await import(\"./lmsCheckoutRouter\");\n      return lmsCheckoutLearnerRouter.createCaller(ctx).course360LaunchSchoolCommerceGuestCheckout(input);\n      // Retained former implementation below is never called or used as fallback.\n\n"
      },
      {
        "start": 2645,
        "end": 2646,
        "before": "        )).limit(1);\n",
        "after": "        )).orderBy(desc(lmsCertificates.id)).limit(1);\n"
      }
    ]
  },
  {
    "path": "server/routers/lmsHelpers.ts",
    "baselineSha256": "7463c99d4d2a832fe6112736d43ac7ed508b03e60028591a828a19c59f6349ed",
    "repairedSha256": "93dda4b8db6a01b2d38fe0a9ce903d23e1218093ce6cb3495cb77e5313c0902e",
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
    "path": "server/routers/lmsCourseBuilderRouter.ts",
    "baselineSha256": "733e8987a4928d1128c6acaa914c918a00548ac1d39ba1f99ef5ac91981f6dd9",
    "repairedSha256": "b25b6235413b481a16b75b45f0c240e7d634e3abe27c3b3996a7d1a84a82a4f3",
    "edits": [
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
      }
    ]
  },
  {
    "path": "server/routers/lmsEnrollmentAdminRouter.ts",
    "baselineSha256": "1784eeeed60e0e072667e1ec5075d232586134d1af560906a983e74312de5c54",
    "repairedSha256": "088d934adafba28248e77db7ebb7cf3c0ac1a321dda5be35f32b9e34e44068ce",
    "edits": [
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
    "path": "server/routers/lmsAdminRouter.ts",
    "baselineSha256": "9978e71170f2bc670c1193b0011166181f438958d86ecb424195f03f91d6a7b1",
    "repairedSha256": "85787d6c51a91c1e58b64a96ad6dfb133a22f20407c26011c050176583c198c8",
    "edits": [
      {
        "start": 8,
        "end": 9,
        "before": "import { lmsLandingPageRouter } from \"./lmsQuizLandingRouter\";\n",
        "after": "import { lmsLandingPageRouter, course360LaunchLmsLessonQuizRouter } from \"./lmsQuizLandingRouter\";\n"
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
    "path": "server/routers/lmsQuizLandingRouter.ts",
    "baselineSha256": "1e27e6fa9aaef6a0b86168cbe3b0f77e3037115c209299c97cfbcd4c7b5b0bfd",
    "repairedSha256": "6c81943cd16fef9383c1937588509fe7318b38368df9622595d4a4f0a4727287",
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
    "path": "server/lib/enrollmentAccess.ts",
    "baselineSha256": "6f1b33028f74f9a361869eff925cfc36d6723ac7b3fb616da9561d3d153ced2b",
    "repairedSha256": "e690a1b9a6499dad5c18af7e54f2eb572b8693bc31eab9f0133bb81b43c1014d",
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
    "path": "client/src/pages/lms/SchoolMyCoursesPage.tsx",
    "baselineSha256": "2d16329ae56d9c64ccd736065b33cf08fca7e5bd851400769544a181be2f6090",
    "repairedSha256": "59f56bcf1491eae73fd99a4d40212f34f6d00bd01a0a83499062a920e3bb7bc0",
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
    "path": "client/src/pages/lms/CoursePlayer.tsx",
    "baselineSha256": "23e8b4092900fe23c433f089c8eea4c6497ea364760815187b51f3479696c084",
    "repairedSha256": "be317714fccf12f49a7f777e538dece15544c03f8cd3d736a94ea4e66ed8109c",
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
    "repairedSha256": "ee73c558432374ca389fae7d59d619b3f24fa4764613c87e2ff98dd6fe893f11",
    "edits": [
      {
        "start": 775,
        "end": 776,
        "before": "        status: \"completed\",\n",
        "after": "        completed: true,\n"
      }
    ]
  }
] as const;
export function restoreCourse360LaunchLmsSource(path: string, source: string): string {
  const record = COURSE360_LAUNCH_LMS_INVERSES.find(record => record.path === path);
  if (!record) return source;
  if (hash(source) === record.baselineSha256) return source;
  source = restoreCourse360LaunchRepairIntegrationSource(path, source);
  if (hash(source) !== record.repairedSha256) throw new Error(`Unexpected launch LMS source bytes: ${path}`);
  const lines = source.match(/[^\n]*\n|[^\n]+$/g) ?? [];
  for (const edit of [...record.edits].reverse()) {
    if (lines.slice(edit.start, edit.end).join("") !== edit.after) throw new Error(`Unexpected launch LMS edit: ${path}`);
    const original = edit.before.match(/[^\n]*\n|[^\n]+$/g) ?? [];
    lines.splice(edit.start, edit.end - edit.start, ...original);
  }
  const restored = lines.join("");
  if (hash(restored) !== record.baselineSha256) throw new Error(`Launch LMS baseline reconstruction mismatch: ${path}`);
  return restored;
}
