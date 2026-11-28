import { defineConfig } from "vitest/config";
import path from "node:path";
const root = import.meta.dirname;
/** Focused capability repair coverage. Existing vitest.config.ts remains unchanged. */
const baseline = defineConfig({
  root,
  envFile: false,
  cacheDir: path.join(root, "node_modules/.cache/course360-capability-repair"),
  resolve: { alias: {
    "@": path.join(root, "client/src"),
    "@shared": path.join(root, "shared"),
    "@assets": path.join(root, "attached_assets"),
  } },
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node", environmentOptions: { jsdom: { url: "https://course360.app", pretendToBeVisual: true } }, minWorkers: 1, maxWorkers: 1, fileParallelism: false,
    include: [
      "server/lib/course360Studio*.test.ts", "server/lib/course360AppCapabilities.test.ts",
      "server/lib/course360PaymentBootstrap.test.ts", "server/course360AppRouteMount.test.ts",
      "server/course360AppAccessUi.test.tsx", "server/course360AppBillingRoutes.test.ts", "server/course360AppRootAuthorization.test.ts",
      "server/course360CreatorRuntime.test.ts", "server/course360CreatorRouter.test.ts", "server/course360CreatorEditor.test.tsx",
      "server/quizNativeRuntimeRepair.test.ts", "server/quizNativeUiRepair.test.tsx",
      "server/quizScoring.test.ts", "server/quizMakerServerScoring.test.ts", "server/publicQuizPlayerMockExam.test.ts", "server/quizFileQuestionBankImport.test.ts",
      "server/course360MainAccountMediaServer.test.ts", "server/legacyMediaLibraryScope.test.ts",
      "server/course360ApprovedPricing.test.ts", "server/course360ApprovedPriceUiRepair.test.ts", "server/course360MediaLibraryPickerCompatibility.test.ts",
      "server/course360StudioCaptureContracts.test.ts", "server/course360StudioCaptureUi.test.tsx",
      "server/course360CreatorSettingsSave.test.tsx", "server/course360AppLoginReturn.test.ts",
      "server/course360MainAccountMediaToolExports.test.ts", "server/course360MainAccountMediaUi.test.ts",
      "server/course360NativeCourseQuiz*.test.ts", "server/course360NativeCourseQuiz*.test.tsx",
      "server/course360NativeCompletionGate.test.ts", "server/course360NativePlayerPreview.test.tsx",
      "server/course360CreatorAiPptx*.test.ts", "server/course360CreatorAiPptx*.test.tsx", "server/course360CreatorAiProviderBounded.test.ts",
      "server/course360NativeQuizReview*.test.ts", "server/course360NativeQuizReview*.test.tsx",
      "server/course360CreatorImage*.test.ts", "server/course360CreatorImage*.test.tsx",
      "server/course360CreatorSchoolPublish*.test.ts", "server/course360CreatorSchoolPublish*.test.tsx",
      "server/course360NextCapabilityIntegration*.test.ts", "server/course360NextCapabilityIntegration*.test.tsx",
      "server/lmsInlineCmeSurveyRouter.test.ts", "server/courseBoundQuizResults.test.ts",
      "server/inlineLessonRequiredQuizCompletion.test.ts", "server/lessonProgressConcurrency.test.ts",
      "server/course360CrossTool*.test.ts", "server/course360CrossTool*.test.tsx",
      "server/lib/course360PaymentLedger.test.ts", "server/lib/course360PaymentIngress.test.ts",
      "server/course360LandingRendering.test.ts",
      "server/course360AccountSetupEntry.test.tsx",
    ],
  },
});

export default defineConfig({ ...baseline, envFile: false, test: { ...baseline.test, fileParallelism: false, minWorkers: 1, maxWorkers: 1, include: [ ...(baseline.test?.include ?? []), "server/course360Launch*.test.ts", "server/course360Launch*.test.tsx", "server/lib/course360Launch*.test.ts", "server/auth.logout.test.ts", "server/customAuth.test.ts", "server/orgAccountsScope.test.ts", "server/orgAccountLifecycle.test.ts", "server/activeOrganizationResolver.test.ts", "server/courseVisibilityEntitlement.test.ts", "server/courseVisibilityScope.test.ts", "server/certificateIssuanceOrgScope.test.ts", "server/coursePlayerProgressDisplay.test.ts", "server/coursePlayerDeliveryScope.test.ts", "server/lms.test.ts", "server/quizMaker.test.ts", "server/quizMakerFeatures.test.ts", "server/quizMakerPublish.test.ts", "server/course360SchoolStripeWebhook.test.ts", "server/course360WebhookLifecycleRepair.test.ts", "server/course360BillingAccessRepairs.test.ts", "server/course360BillingCatalogRepairs.test.ts", "server/course360BillingRepairs.test.ts", "server/emailCampaignOrgScope.test.ts", "server/funnelAdvancedAccess.test.ts", "server/organizationTransactionalEmailRouting.test.ts", "server/organizationEmailActionScope.test.ts", "server/orgLinkInvitationDomain.test.ts" ] } });
