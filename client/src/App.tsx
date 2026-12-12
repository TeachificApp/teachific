import { Course360GuestPurchaseCheckout, Course360GuestPurchaseReview, Course360GuestPurchasePending, Course360GuestPurchaseDownloads } from "@/pages/Course360GuestPurchase";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import DashboardLayout from "@/components/DashboardLayout";
import NotFound from "@/pages/NotFound";
import { Course360OrganizationToolRoute } from "@/components/Course360OrganizationToolRoute";
import { Route, Switch } from "wouter";
import { useLocation } from "wouter";
import { Course360PrivateToolRoute } from "@/components/Course360PrivateToolRoute";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { UploadQueueProvider } from "./contexts/UploadQueueContext";
import { UploadQueuePanel } from "./components/UploadQueuePanel";
import { getSubdomain } from "./hooks/useSubdomain";
import { SubdomainThemeProvider } from "./components/SubdomainThemeProvider";


import Dashboard from "./pages/Dashboard";
import FilesPage from "./pages/FilesPage";
import UploadPage from "./pages/UploadPage";
import MediaLibraryPage from "./pages/MediaLibraryPage";
import QuestionBankPage from "./pages/QuestionBankPage";
import QuestionBankImportPage from "./pages/QuestionBankImportPage";
import OrgAnalyticsPage from "./pages/analytics/OrgAnalyticsPage";
import FileDetailPage from "./pages/FileDetailPage";
import PlayerPage from "./pages/PlayerPage";
import EmbedPage from "./pages/EmbedPage";
import WidgetRenderer from "./pages/WidgetRenderer";
import QuizzesPage from "./pages/QuizzesPage";
import QuizBuilderPage from "./pages/QuizBuilderPage";
import QuizPlayerPage from "./pages/QuizPlayerPage";
import QuizResultsPage from "./pages/QuizResultsPage";
import AnalyticsPage from "./pages/AnalyticsPage";
import AdminOrgsPage from "./pages/admin/AdminOrgsPage";
import OrgMergePage from "./pages/admin/OrgMergePage";
import SharingMonitorPage from "./pages/admin/SharingMonitorPage";
import AdminUsersPage from "./pages/admin/AdminUsersPage";
import AdminPermissionsPage from "./pages/admin/AdminPermissionsPage";
import AdminSettingsPage from "./pages/admin/AdminSettingsPage";
import PlatformAdminPage from "./pages/admin/PlatformAdminPage";

import CoursesPage from "./pages/lms/CoursesPage";
import CourseBuilderPage from "./pages/lms/CourseBuilderPage";
import CourseEditorPage from "./pages/lms/CourseEditorPage";
import BrandingPage from "./pages/lms/BrandingPage";
import MembersPage from "./pages/lms/MembersPage";
import LmsAnalyticsPage from "./pages/lms/LmsAnalyticsPage";
import PageBuilderPage from "./pages/lms/PageBuilderPage";
import SchoolPage from "./pages/lms/SchoolPage";
import OrgLandingPage from "./pages/lms/OrgLandingPage";
import SchoolMyCoursesPage from "./pages/lms/SchoolMyCoursesPage";
import SchoolProfilePage from "./pages/lms/SchoolProfilePage";
import FormsPage from "./pages/lms/FormsPage";
import CmeManagementPage from "./pages/lms/CmeManagementPage";
import FormBuilderPage from "./pages/lms/FormBuilderPage";
import FormResponsesPage from "./pages/lms/FormResponsesPage";
import FormAnalyticsPage from "./pages/lms/FormAnalyticsPage";
import FormPlayerPage from "./pages/FormPlayerPage";
import CourseSalesPage from "./pages/lms/CourseSalesPage";
import CoursePlayerPage from "./pages/lms/CoursePlayerPage";
import CourseLanding from "./pages/lms/CourseLanding";
import CoursePlayer from "./pages/lms/CoursePlayer";
import CourseQuizResultsPage from "./pages/lms/CourseQuizResultsPage";
import CourseOverviewPage from "./pages/lms/CourseOverviewPage";
import PublicPhysicalProductSalesPage from "./pages/lms/PublicPhysicalProductSalesPage";
import TeachGamesPage from "./pages/lms/TeachGamesPage";
import Course360EducationLibraryPage from "./pages/lms/Course360EducationLibraryPage";
import Course360CollectionPage from "./pages/lms/Course360CollectionPage";
import TeachGameHostPage from "./pages/lms/TeachGameHostPage";
import TeachGamePlayPage from "./pages/TeachGamePlayPage";
import OrgPoliciesPage from "./pages/OrgPoliciesPage";
import CustomPagesPage from "./pages/admin/CustomPagesPage";
import DigitalProductsPage from "./pages/admin/DigitalProductsPage";
import DigitalProductEditorPage from "./pages/admin/DigitalProductEditorPage";
import DigitalProductSalesPage from "./pages/DigitalProductSalesPage";
import DownloadProductPage from "./pages/DownloadProductPage";
import DigitalDownloadsReportsPage from "./pages/admin/DigitalDownloadsReportsPage";
import DigitalDownloadsAdminPage from "./pages/lms/DigitalDownloadsAdminPage";
import WebinarsPage from "./pages/admin/WebinarsPage";
import WebinarEditorPage from "./pages/admin/WebinarEditorPage";
import WebinarReportsPage from "./pages/admin/WebinarReportsPage";
import WebinarRegisterPage from "./pages/WebinarRegisterPage";
import WebinarWatchPage from "./pages/WebinarWatchPage";
import OrgSettingsPage from "./pages/OrgSettingsPage";
import StudentLogReportsPage from "./pages/lms/StudentLogReportsPage";
import LmsDashboardPage from "./pages/lms/LmsDashboardPage";
import MyCoursesPage from "./pages/lms/MyCoursesPage";
import MyCertificatesPage from "./pages/lms/MyCertificatesPage";
import MyReceiptsPage from "./pages/MyReceiptsPage";
import EmailMarketingPage from "./pages/lms/EmailMarketingPage";
import PublicPagePage from "./pages/PublicPagePage";
import PublicFunnelPage from "./pages/PublicFunnelPage";

import GroupsPage from "./pages/members/GroupsPage";
import MyTeamPage from "./pages/MyTeamPage";
import GroupSignupPage from "./pages/GroupSignupPage";
import GroupInvitePage from "./pages/GroupInvitePage";
import MemberCertificatesPage from "./pages/members/MemberCertificatesPage";
import OrganizationAccountsPage from "./pages/members/OrganizationAccountsPage";
import DiscussionsPage from "./pages/members/DiscussionsPage";
import AssignmentsPage from "./pages/members/AssignmentsPage";

import MembershipsPage from "./pages/products/MembershipsPage";
import MembershipEditorPage from "./pages/products/MembershipEditorPage";
import MembershipPublicPage from "./pages/MembershipPublicPage";
const MembershipPageBuilder = lazy(() => import("./pages/products/MembershipPageBuilder"));
import BundlesPage from "./pages/products/BundlesPage";
import BundleEditorPage from "./pages/products/BundleEditorPage";
import PhysicalProductsAdmin from "./pages/lms/PhysicalProductsAdmin";
import WorkshopsPage from "./pages/products/WorkshopsPage";
import CommunityPage from "./pages/products/CommunityPage";
import CommunityLearnerPage from "./pages/lms/CommunityLearnerPage";
import CommunityManagePage from "./pages/products/CommunityManagePage";
import CategoriesPage from "./pages/products/CategoriesPage";
import RecordPage from "./pages/RecordPage";

import WebsitePage from "./pages/marketing/WebsitePage";
import EmailCampaignsPage from "./pages/marketing/EmailCampaignsPage";
import EmailCampaignDashboard from "./pages/marketing/EmailCampaignDashboard";
import EmailWorkflowPage, { OrganizationWorkflowWorkspace } from "./pages/marketing/EmailWorkflowPage";
import SocialContentGeneratorPage from "./pages/marketing/SocialContentGeneratorPage";
import NewsletterSubscribe from "./pages/marketing/NewsletterSubscribe";
import NewsletterSubscribersPage from "./pages/marketing/NewsletterSubscribersPage";
import FunnelsPage from "./pages/marketing/FunnelsPage";
import FunnelBuilderPage from "./pages/marketing/FunnelBuilderPage";
import FunnelBuilder from "./pages/marketing/FunnelBuilder";
import CohortSchedule from "./pages/CohortSchedule";
import CohortReplay from "./pages/CohortReplay";
import AssignmentDetail from "./pages/AssignmentDetail";
import FunnelPageEditor from "./pages/marketing/FunnelPageEditor";
import Funnel360VisualPage from "./pages/marketing/Funnel360VisualPage";
import AffiliatesPage from "./pages/marketing/AffiliatesPage";
import WidgetsPage from "./pages/marketing/WidgetsPage";
import LandingPageBuilder from "./pages/lms/LandingPageBuilder";
import OrgLandingPageEditor from "./pages/lms/OrgLandingPageEditor";
import DownloadLandingPageBuilder from "./pages/admin/DownloadLandingPageBuilder";
import ProductLandingPageBuilder from "./pages/admin/ProductLandingPageBuilder";
import { lazy, Suspense } from "react";
const AdminDiscountCodesPage = lazy(() => import("./pages/admin/AdminDiscountCodesPage"));
const AdminLessonComments = lazy(() => import("./pages/admin/AdminLessonComments"));
const AdminNotificationsPage = lazy(() => import("./pages/admin/AdminNotifications"));
const AdminUserDetailPage = lazy(() => import("./pages/admin/AdminUserDetailPage"));
const BundleLandingPageBuilder = lazy(() => import("./pages/admin/BundleLandingPageBuilder"));
const CheckoutPageEditorPage = lazy(() => import("./pages/admin/CheckoutPageEditorPage"));
const ContactsAdminPage = lazy(() => import("./pages/admin/ContactsAdmin"));
const DownloadAnalyticsPage = lazy(() => import("./pages/admin/DownloadAnalytics"));
const FulfillmentAdminPage = lazy(() => import("./pages/admin/FulfillmentAdmin"));
const GeneralFormAnalyticsDashboard = lazy(() => import("./pages/admin/GeneralFormAnalyticsDashboard"));
const GeneralFormBuilderPage = lazy(() => import("./pages/admin/GeneralFormBuilder"));
const LMSAdminPage = lazy(() => import("./pages/admin/LMSAdmin"));
const MediaRepositoryPage = lazy(() => import("./pages/admin/MediaRepository"));
const PrintfulAdminPage = lazy(() => import("./pages/admin/PrintfulAdmin"));
const PrintifyAdminPage = lazy(() => import("./pages/admin/PrintifyAdmin"));
const BookvaultAdminPage = lazy(() => import("./pages/admin/BookvaultAdmin"));
const ProductAnalyticsPage = lazy(() => import("./pages/admin/ProductAnalytics"));
const SitePageBuilderPage = lazy(() => import("./pages/admin/SitePageBuilder"));
const SitePagesAdminPage = lazy(() => import("./pages/admin/SitePagesAdmin"));
const UserAnalyticsPage = lazy(() => import("./pages/admin/UserAnalytics"));
const WidgetManagerPage = lazy(() => import("./pages/admin/WidgetManager"));
import EmailCampaignEditor from "./pages/EmailCampaignEditor";

// Sales section
import OrdersPage from "./pages/sales/OrdersPage";
import SubscriptionsPage from "./pages/sales/SubscriptionsPage";
import GroupOrdersPage from "./pages/sales/GroupOrdersPage";
import CouponsPage from "./pages/sales/CouponsPage";
import InvoicesPage from "./pages/sales/InvoicesPage";
import BlueprintMarketplacePage from "./pages/blueprints/BlueprintMarketplacePage";
import InstalledBlueprintsPage from "./pages/blueprints/InstalledBlueprintsPage";
import ManageBlueprintsPage from "./pages/blueprints/ManageBlueprintsPage";
import BlueprintLandingPage from "./pages/blueprints/BlueprintLandingPage";
import BlueprintReferralDashboard from "./pages/blueprints/BlueprintReferralDashboard";
import BlueprintPurchaseSuccessPage from "./pages/blueprints/BlueprintPurchaseSuccessPage";
import RevenuePartnersPage from "./pages/sales/RevenuePartnersPage";
import OrderBumpsPage from "./pages/sales/OrderBumpsPage";
import OrderBumpEditorPage from "./pages/sales/OrderBumpEditorPage";

// Analytics section
import RevenueAnalyticsPage from "./pages/analytics/RevenueAnalyticsPage";
import EngagementAnalyticsPage from "./pages/analytics/EngagementAnalyticsPage";
import MarketingAnalyticsPage from "./pages/analytics/MarketingAnalyticsPage";
import CustomReportsPage from "./pages/analytics/CustomReportsPage";

// Integrations section
import IntegrationsPage from "./pages/integrations/IntegrationsPage";
import ApiPage from "./pages/integrations/ApiPage";
import WebhooksPage from "./pages/integrations/WebhooksPage";
import ThinkificImportPage from "./pages/integrations/ThinkificImportPage";
import TeachableImportPage from "./pages/integrations/TeachableImportPage";
import KajabiImportPage from "./pages/integrations/KajabiImportPage";
import ClaudeIntegrationPage from "./pages/integrations/ClaudeIntegrationPage";
import CanvaIntegrationPage from "./pages/integrations/CanvaIntegrationPage";
import ConnectClaudePage from "./pages/integrations/ConnectClaudePage";

// Profile section
import ProfilePage from "./pages/profile/ProfilePage";
import BillingPage from "./pages/profile/BillingPage";

import LandingPage from "./pages/LandingPage";
import SupportPage from "./pages/SupportPage";
import PlatformPoliciesPage from "./pages/PlatformPoliciesPage";
import HelpPage from "./pages/HelpPage";
import UnsubscribePage from "./pages/UnsubscribePage";
import CmeDisclosureForm from "./pages/CmeDisclosureForm";

import QuizCreatorPage from "./pages/QuizCreatorPage";
import QuizVisualBuilderPage from "./pages/QuizVisualBuilderPage";
import PublicQuizPlayerPage from "./pages/PublicQuizPlayerPage";
import QuizCreatorGate from "./pages/QuizCreatorGate";
import QuizCreatorDashboard from "./pages/QuizCreatorDashboard";
import QuizCreatorLandingPage from "./pages/QuizCreatorLandingPage";
import StudioDashboard from "./pages/StudioDashboard";
import StudioLandingPage from "./pages/StudioLandingPage";
import CreatorDashboardPage from "./pages/CreatorDashboardPage";
import CreatorEditorPage from "./pages/CreatorEditorPage";
import CreatorLandingPage from "./pages/CreatorLandingPage";
import DesktopDownloadPage from "./pages/DesktopDownloadPage";
import Course360AppBillingPage from "./pages/Course360AppBillingPage";

import ThankYouPage from "./pages/ThankYouPage";
import HostedCheckoutPage from "./pages/lms/HostedCheckoutPage";
import CheckoutCompletePage from "./pages/lms/CheckoutCompletePage";
import LoginPage from "./pages/auth/LoginPage";
import RegisterPage from "./pages/auth/RegisterPage";
import AccountSetupPage from "./pages/auth/AccountSetupPage";
import ForgotPasswordPage from "./pages/auth/ForgotPasswordPage";
import ResetPasswordPage from "./pages/auth/ResetPasswordPage";
import VerifyEmailPage from "./pages/auth/VerifyEmailPage";
import MagicLinkVerifyPage from "./pages/auth/MagicLinkVerifyPage";
import JoinGroupPage from "./pages/JoinGroupPage";
import CreateOrganizationPage from "./pages/CreateOrganizationPage";
import LinkOrganizationPage from "./pages/LinkOrganizationPage";



const AUTH_PATHS = ["/login", "/register", "/account-setup", "/forgot-password", "/reset-password", "/verify-email", "/magic-link"];

// Bare routes — no admin sidebar (share links, embeds, auth pages, student player)
function BareRouter() {
  const [privateToolPath] = useLocation();
  return (
    <Course360PrivateToolRoute pathname={privateToolPath}>
      <Switch>
        <Route path="/embed/:id" component={EmbedPage} />
        <Route path="/widget/:token" component={WidgetRenderer} />
        <Route path="/learn/education-library" component={Course360EducationLibraryPage} />
        <Route path="/learn/:courseId/overview" component={CourseOverviewPage} />
        <Route path="/teach-games/join/:joinCode" component={TeachGamePlayPage} />
        <Route path="/learn/:courseId" component={CoursePlayerPage} />
        <Route path="/learn/:courseId/lesson/:lessonId" component={CoursePlayerPage} />
        <Route path="/courses/:slug/player/quiz/:quizId/attempt/:attemptId/lesson/:lessonId" component={CourseQuizResultsPage} />
        <Route path="/courses/:slug/player" component={CoursePlayer} />
        <Route path="/courses/:slug" component={CourseLanding} />
        <Route path="/p/:slug" component={PublicPagePage} />
        <Route path="/funnel/:funnelSlug/:pageSlug" component={PublicFunnelPage} />
        <Route path="/webinar/:slug/register" component={WebinarRegisterPage} />
        <Route path="/webinar/:slug/watch" component={WebinarWatchPage} />
        <Route path="/product/:slug" component={PublicPhysicalProductSalesPage} />
        <Route path="/products/:slug" component={PublicPhysicalProductSalesPage} />
        <Route path="/downloads/:slug/files" component={DownloadProductPage} />
        <Route path="/downloads/:slug" component={DownloadProductPage} />
        <Route path="/memberships/:id" component={MembershipPublicPage} />
        <Route path="/shop/:slug" component={DigitalProductSalesPage} />
        <Route path="/checkout/complete" component={CheckoutCompletePage} />
        <Route path="/checkout/:contentType/:slug" component={HostedCheckoutPage} />
        <Route path="/forms/:orgSlug/:slug" component={FormPlayerPage} />
        <Route path="/forms/:slug" component={FormPlayerPage} />
        <Route path="/school/:orgSlug/p/:slug" component={PublicPagePage} />
        <Route path="/education-library" component={Course360EducationLibraryPage} />
        <Route path="/collections/:id" component={Course360CollectionPage} />
        <Route path="/collections" component={Course360EducationLibraryPage} />
        <Route path="/school/:orgSlug/education-library" component={Course360EducationLibraryPage} />
        <Route path="/school/:orgSlug/collections/:id" component={Course360CollectionPage} />
        <Route path="/school">{() => <SchoolPage />}</Route>
        <Route path="/school/:orgSlug">{() => <SchoolPage />}</Route>
        <Route path="/school/courses/:courseId/thank-you" component={ThankYouPage} />
        <Route path="/school/:orgSlug/courses/:courseId/thank-you" component={ThankYouPage} />
        <Route path="/school/courses/:courseId" component={CourseSalesPage} />
        <Route path="/school/:orgSlug/courses/:courseId" component={CourseSalesPage} />
        {/* Member portal routes — require auth, show member sidebar */}
        <Route path="/school/:orgSlug/my-courses" component={SchoolMyCoursesPage} />
        <Route path="/school/my-courses" component={SchoolMyCoursesPage} />
        <Route path="/school/:orgSlug/profile" component={SchoolProfilePage} />
        <Route path="/school/profile" component={SchoolProfilePage} />
        <Route path="/community/:hubId" component={CommunityLearnerPage} />
        {/* Cohort learner routes */}
        <Route path="/cohort/:courseId/assignment/:assignmentId" component={AssignmentDetail} />
        <Route path="/cohort/:courseId/replay/:recordingId" component={CohortReplay} />
        <Route path="/cohort/:courseId" component={CohortSchedule} />
        {/* Platform-level legal policies — independent of any org */}
        <Route path="/help" component={HelpPage} />
        <Route path="/unsubscribe" component={UnsubscribePage} />
        <Route path="/subscribe" component={NewsletterSubscribe} />
        <Route path="/cme-disclosure/:token" component={CmeDisclosureForm} />
        <Route path="/policies" component={PlatformPoliciesPage} />
        <Route path="/terms" component={PlatformPoliciesPage} />
        <Route path="/privacy" component={PlatformPoliciesPage} />
        {/* Org-specific policies */}
        <Route path="/policies/:orgSlug" component={OrgPoliciesPage} />
        <Route path="/login" component={LoginPage} />
        <Route path="/connect/claude/:requestId" component={ConnectClaudePage} />
        <Route path="/register" component={RegisterPage} />
        <Route path="/account-setup" component={AccountSetupPage} />
        <Route path="/forgot-password" component={ForgotPasswordPage} />
        <Route path="/reset-password" component={ResetPasswordPage} />
        <Route path="/verify-email" component={VerifyEmailPage} />
        <Route path="/magic-link/verify" component={MagicLinkVerifyPage} />
        <Route path="/join-group" component={JoinGroupPage} />
        <Route path="/group-signup" component={GroupSignupPage} />
        <Route path="/group-invite" component={GroupInvitePage} />
        <Route path="/my-team">{() => <MyTeamPage />}</Route>
        {/* Marketing landing page — shown to logged-out visitors at root */}
        <Route path="/" component={LandingPage} />
        {/* Support page — publicly accessible */}
        <Route path="/support" component={SupportPage} />
        {/* Standalone Quiz Creator — gated by role */}
        <Route path="/quiz-creator" component={QuizCreatorGate} />
        <Route path="/quiz-creator/:quizId/builder" component={QuizVisualBuilderPage} />
        <Route path="/quiz-creator/:quizId/preview" component={PublicQuizPlayerPage} />
        {/* QuizMaker standalone app for users without LMS access */}
        <Route path="/quiz-creator-app/download">{() => <DesktopDownloadPage app="quizCreator" />}</Route>
        <Route path="/quiz-creator-app/billing">{() => <Course360AppBillingPage app="quiz_creator" />}</Route>
        <Route path="/quiz-creator-app" component={QuizCreatorDashboard} />
        {/* QuizMaker sales/marketing page */}
        <Route path="/quiz-creator-pro" component={QuizCreatorLandingPage} />
        {/* Course360 Studio standalone dashboard */}
        <Route path="/studio/download">{() => <DesktopDownloadPage app="studio" />}</Route>
        <Route path="/studio/billing">{() => <Course360AppBillingPage app="studio" />}</Route>
        <Route path="/studio" component={StudioDashboard} />
        {/* Course360 Studio sales and marketing page */}
        <Route path="/studio-pro" component={StudioLandingPage} />
        {/* Course360 Creator — eLearning authoring tool */}
        <Route path="/creator-pro" component={CreatorLandingPage} />
        <Route path="/creator/download">{() => <DesktopDownloadPage app="creator" />}</Route>
        <Route path="/creator/billing">{() => <Course360AppBillingPage app="creator" />}</Route>
        <Route path="/creator" component={CreatorDashboardPage} />
        <Route path="/creator/:projectId" component={CreatorEditorPage} />
        {/* Public quiz player — no auth required */}
        <Route path="/school/:orgSlug/quiz/:shareToken" component={PublicQuizPlayerPage} />
        <Route path="/quiz/:shareToken" component={PublicQuizPlayerPage} />
      </Switch>
    </Course360PrivateToolRoute>
  );
}

// Admin shell routes — wrapped in DashboardLayout
function AdminRouter() {
  return (
    <DashboardLayout>
        <Switch>
          {/* Root → Dashboard */}
          {/* Root is handled by BareRouter (LandingPage redirects logged-in users to /lms) */}

          {/* Dashboard */}
          <Route path="/lms" component={LmsDashboardPage} />
          <Route path="/lms/dashboard" component={LmsDashboardPage} />

          {/* ── Members ── */}
          <Route path="/members/users" component={MembersPage} />
          <Route path="/members/organization-accounts" component={OrganizationAccountsPage} />
          <Route path="/members/groups">{() => <GroupsPage />}</Route>
          <Route path="/members/group-manager">{() => <div className="p-4 sm:p-6 max-w-5xl mx-auto"><MyTeamPage embedded /></div>}</Route>
          <Route path="/members/certificates" component={MemberCertificatesPage} />
          <Route path="/members/discussions" component={DiscussionsPage} />
          <Route path="/members/assignments" component={AssignmentsPage} />
          {/* Legacy /lms/members redirect */}
          <Route path="/lms/members">{() => { window.location.replace("/members/users"); return null; }}</Route>
          {/* Parent nav redirects — collapsed sidebar navigates to parent path */}
          <Route path="/members">{() => { window.location.replace("/members/users"); return null; }}</Route>
          <Route path="/products">{() => { window.location.replace("/lms/manage"); return null; }}</Route>
          <Route path="/marketing">{() => { window.location.replace("/marketing/website"); return null; }}</Route>
          <Route path="/sales">{() => { window.location.replace("/sales/orders"); return null; }}</Route>
          <Route path="/settings">{() => { window.location.replace("/lms/settings"); return null; }}</Route>
          <Route path="/admin">{() => { window.location.replace("/platform-admin"); return null; }}</Route>

          {/* ── Products ── */}
          <Route path="/lms/manage/:tab">{({ tab }) => <CourseBuilderPage tab={tab} />}</Route>
          <Route path="/lms/manage">{() => <CourseBuilderPage />}</Route>
          <Route path="/lms/courses">{() => <CoursesPage />}</Route>
          <Route path="/lms/courses/new" component={CourseEditorPage} />
          <Route path="/lms/courses/:id/curriculum" component={CourseEditorPage} />
          <Route path="/lms/courses/:id/settings" component={CourseEditorPage} />
          <Route path="/lms/courses/:id/pricing" component={CourseEditorPage} />
          <Route path="/lms/courses/:id/sales_page" component={CourseEditorPage} />
          <Route path="/lms/courses/:id/drip" component={CourseEditorPage} />
          <Route path="/lms/courses/:id/after_purchase" component={CourseEditorPage} />
          <Route path="/lms/courses/:id" component={CourseEditorPage} />
          <Route path="/admin/downloads" component={DigitalProductsPage} />
          <Route path="/lms/downloads" component={DigitalDownloadsAdminPage} />
          <Route path="/admin/downloads/reports" component={DigitalDownloadsReportsPage} />
          <Route path="/admin/downloads/new">{() => <DigitalProductEditorPage />}</Route>
          <Route path="/admin/downloads/:id">{() => <DigitalProductEditorPage />}</Route>
          <Route path="/lms/webinars" component={WebinarsPage} />
          <Route path="/lms/webinars/reports" component={WebinarReportsPage} />
          <Route path="/lms/webinars/:id/edit">{() => <WebinarEditorPage />}</Route>
          <Route path="/products/memberships" component={MembershipsPage} />
          <Route path="/products/memberships/:id/page-builder">{() => <Suspense fallback={null}><MembershipPageBuilder /></Suspense>}</Route>
          <Route path="/products/memberships/:id/edit">{() => <MembershipEditorPage />}</Route>
          <Route path="/products/bundles" component={BundlesPage} />
          <Route path="/products/bundles/:id/edit">{() => <BundleEditorPage />}</Route>
          <Route path="/products/physical">{() => <PhysicalProductsAdmin />}</Route>
          <Route path="/products/workshops">{() => <WorkshopsPage />}</Route>
          <Route path="/lms/cme" component={CmeManagementPage} />
          <Route path="/lms/forms" component={FormsPage} />
          <Route path="/lms/forms/:id/responses" component={FormResponsesPage} />
          <Route path="/lms/forms/:id/analytics" component={FormAnalyticsPage} />
          <Route path="/lms/forms/:id" component={FormBuilderPage} />
          <Route path="/products/community" component={CommunityPage} />
          <Route path="/products/community/:hubId/manage" component={CommunityManagePage} />
          <Route path="/products/categories" component={CategoriesPage} />
          <Route path="/media-library" component={MediaLibraryPage} />
          <Route path="/lms/teach-games">{() => <Course360OrganizationToolRoute><TeachGamesPage /></Course360OrganizationToolRoute>}</Route>
          <Route path="/teach-games/host/:sessionId">{() => <Course360OrganizationToolRoute><TeachGameHostPage /></Course360OrganizationToolRoute>}</Route>
          <Route path="/question-bank" component={QuestionBankPage} />
          <Route path="/question-bank/import" component={QuestionBankImportPage} />
          <Route path="/record">{() => { window.location.replace("/media-library#record-edit"); return null; }}</Route>

          {/* ── Marketing ── */}
          <Route path="/marketing/website" component={WebsitePage} />
          <Route path="/marketing/social">{() => <Course360OrganizationToolRoute><SocialContentGeneratorPage /></Course360OrganizationToolRoute>}</Route>
          <Route path="/marketing/email" component={EmailCampaignDashboard} />
          <Route path="/marketing/email-campaigns" component={EmailCampaignDashboard} />
          <Route path="/marketing/email-automations" component={OrganizationWorkflowWorkspace} />
          <Route path="/marketing/email/:campaignId/edit">{(params) => <EmailCampaignEditor campaignId={Number(params.campaignId)} />}</Route>
          <Route path="/marketing/newsletter" component={NewsletterSubscribersPage} />
          <Route path="/marketing/funnels/:funnelId/pages/:pageId/edit">{() => <FunnelPageEditor />}</Route>
          <Route path="/marketing/funnels/:id/steps/:stepId/design" component={Funnel360VisualPage} />
          <Route path="/marketing/funnels/:id">{() => <FunnelBuilderPage />}</Route>
          <Route path="/marketing/funnels" component={FunnelsPage} />
          <Route path="/admin/funnels/:funnelId/pages/:pageId/edit">{() => <FunnelPageEditor />}</Route>
          <Route path="/admin/funnels/:funnelId">{() => {
            const id = window.location.pathname.split("/")[3];
            window.location.replace(`/marketing/funnels/${id}`);
            return null;
          }}</Route>
          <Route path="/admin/funnels">{() => { window.location.replace("/marketing/funnels"); return null; }}</Route>
          <Route path="/marketing/widgets" component={WidgetsPage} />
          <Route path="/admin/widgets">{() => { window.location.replace("/marketing/widgets"); return null; }}</Route>
          <Route path="/admin/community">{() => { window.location.replace("/products/community"); return null; }}</Route>
          <Route path="/marketing/affiliates" component={AffiliatesPage} />
          {/* Legacy email marketing redirect */}
          <Route path="/lms/email-marketing">{() => { window.location.replace("/marketing/email"); return null; }}</Route>

          {/* ── Sales ── */}
          <Route path="/sales/orders" component={OrdersPage} />
          <Route path="/sales/subscriptions" component={SubscriptionsPage} />
          <Route path="/sales/group-orders" component={GroupOrdersPage} />
          <Route path="/sales/coupons" component={CouponsPage} />
          <Route path="/sales/invoices" component={InvoicesPage} />
          <Route path="/sales/revenue-partners" component={RevenuePartnersPage} />
          <Route path="/sales/order-bumps" component={OrderBumpsPage} />
          <Route path="/sales/order-bumps/:id" component={OrderBumpEditorPage} />

          {/* ── Analytics ── */}
          <Route path="/analytics/revenue" component={RevenueAnalyticsPage} />
          <Route path="/analytics/engagement" component={EngagementAnalyticsPage} />
          <Route path="/analytics/marketing" component={MarketingAnalyticsPage} />
          <Route path="/analytics/custom-reports" component={CustomReportsPage} />
          <Route path="/analytics/organization" component={OrgAnalyticsPage} />
          <Route path="/analytics-hub" component={RevenueAnalyticsPage} />
          {/* Legacy analytics redirects */}
          <Route path="/analytics" component={AnalyticsPage} />
          <Route path="/lms/analytics" component={LmsAnalyticsPage} />
          <Route path="/lms/activity" component={StudentLogReportsPage} />

          {/* ── Integrations ── */}
          <Route path="/integrations" component={IntegrationsPage} />
          <Route path="/integrations/api" component={ApiPage} />
          <Route path="/integrations/webhooks" component={WebhooksPage} />
          <Route path="/integrations/claude" component={ClaudeIntegrationPage} />
          <Route path="/integrations/canva" component={CanvaIntegrationPage} />

          {/* ── Profile ── */}
          <Route path="/profile" component={ProfilePage} />
          <Route path="/billing" component={BillingPage} />
          <Route path="/support" component={SupportPage} />

          {/* ── Platform Admin ── */}
          <Route path="/admin/orgs" component={AdminOrgsPage} />
          <Route path="/admin/orgs/merge" component={OrgMergePage} />
          <Route path="/admin/sharing-monitor" component={SharingMonitorPage} />
          <Route path="/admin/users" component={AdminUsersPage} />
          <Route path="/admin/permissions" component={AdminPermissionsPage} />
          <Route path="/admin/settings" component={AdminSettingsPage} />
          <Route path="/platform-admin" component={PlatformAdminPage} />

          {/* ── Cohort learner routes (accessible from admin shell too) ── */}
          <Route path="/cohort/:courseId/assignment/:assignmentId" component={AssignmentDetail} />
          <Route path="/cohort/:courseId/replay/:recordingId" component={CohortReplay} />
          <Route path="/cohort/:courseId" component={CohortSchedule} />

          {/* ── Misc / Legacy ── */}
          <Route path="/upload">{() => { window.location.replace("/media-library#library"); return null; }}</Route>
          <Route path="/files">{() => { window.location.replace("/media-library#library"); return null; }}</Route>
          <Route path="/files/:id" component={FileDetailPage} />
          <Route path="/quizzes">{() => { window.location.replace("/media-library#quizzes"); return null; }}</Route>
          <Route path="/play/:id" component={PlayerPage} />
          <Route path="/quizzes/new" component={QuizBuilderPage} />
          <Route path="/quizzes/:id/edit" component={QuizBuilderPage} />
          <Route path="/quizzes/:id/play" component={QuizPlayerPage} />
          <Route path="/quizzes/:id/results/:attemptId" component={QuizResultsPage} />
          <Route path="/quizzes/:id/analytics" component={QuizResultsPage} />
          <Route path="/lms/my-courses" component={MyCoursesPage} />
          <Route path="/lms/my-certificates" component={MyCertificatesPage} />
          <Route path="/lms/branding" component={BrandingPage} />
          <Route path="/lms/page-builder/:pageId" component={PageBuilderPage} />
          <Route path="/lms/courses/:courseId/page-builder" component={PageBuilderPage} />
          <Route path="/lms/courses/:courseId/thank-you-builder" component={PageBuilderPage} />
          <Route path="/lms/courses/:courseId/landing-builder">{() => <LandingPageBuilder />}</Route>
          {/* Legacy alias — CourseBuilderPage still navigates to /admin/lms/:courseId/landing-builder */}
          <Route path="/admin/lms/:courseId/landing-builder">{() => <LandingPageBuilder />}</Route>
          <Route path="/lms/school/landing-builder">{() => <OrgLandingPageEditor />}</Route>
          <Route path="/admin/downloads/:productId/page-builder" component={PageBuilderPage} />
          <Route path="/admin/downloads/:productId/landing-builder">{() => <DownloadLandingPageBuilder />}</Route>
          <Route path="/admin/products/:productId/landing-builder">{() => <ProductLandingPageBuilder />}</Route>
          <Route path="/lms/webinars/:webinarId/page-builder" component={PageBuilderPage} />
          <Route path="/lms/custom-pages" component={CustomPagesPage} />
          <Route path="/lms/settings" component={OrgSettingsPage} />
          <Route path="/learn/:courseId" component={CoursePlayerPage} />
          <Route path="/learn/:courseId/lesson/:lessonId" component={CoursePlayerPage} />

          {/* ── Platform Admin routes ── */}
          <Route path="/admin/lms">{() => <Suspense fallback={null}><LMSAdminPage /></Suspense>}</Route>
          <Route path="/admin/notifications">{() => <Suspense fallback={null}><AdminNotificationsPage /></Suspense>}</Route>
          <Route path="/admin/lesson-comments">{() => <Suspense fallback={null}><AdminLessonComments /></Suspense>}</Route>
          <Route path="/admin/users/:userId">{() => <Suspense fallback={null}><AdminUserDetailPage /></Suspense>}</Route>
          <Route path="/admin/discount-codes" component={CouponsPage} />
          <Route path="/admin/fulfillment">{() => <Suspense fallback={null}><FulfillmentAdminPage /></Suspense>}</Route>
          <Route path="/admin/product-analytics">{() => <Suspense fallback={null}><ProductAnalyticsPage /></Suspense>}</Route>
          <Route path="/admin/user-analytics">{() => <Suspense fallback={null}><UserAnalyticsPage /></Suspense>}</Route>
          <Route path="/admin/media-repository">{() => <Suspense fallback={null}><MediaRepositoryPage /></Suspense>}</Route>
          <Route path="/admin/general-forms/analytics-dashboard">{() => <Suspense fallback={null}><GeneralFormAnalyticsDashboard /></Suspense>}</Route>
          <Route path="/admin/general-forms/:id">{() => <Suspense fallback={null}><GeneralFormBuilderPage /></Suspense>}</Route>
          <Route path="/admin/general-forms">{() => <Suspense fallback={null}><GeneralFormBuilderPage /></Suspense>}</Route>
          <Route path="/admin/contacts">{() => <Suspense fallback={null}><ContactsAdminPage /></Suspense>}</Route>
          <Route path="/admin/widgets">{() => <Suspense fallback={null}><WidgetManagerPage /></Suspense>}</Route>
          <Route path="/admin/printful">{() => <Suspense fallback={null}><PrintfulAdminPage /></Suspense>}</Route>
          <Route path="/admin/printify">{() => <Suspense fallback={null}><PrintifyAdminPage /></Suspense>}</Route>
          <Route path="/admin/lms/site-pages/:pageId/edit">{() => <Suspense fallback={null}><SitePageBuilderPage /></Suspense>}</Route>
          <Route path="/admin/lms/site-pages">{() => <Suspense fallback={null}><SitePagesAdminPage /></Suspense>}</Route>
          <Route path="/admin/bundles/:bundleId/landing-builder">{() => <Suspense fallback={null}><BundleLandingPageBuilder /></Suspense>}</Route>
          <Route path="/admin/downloads/:productId/checkout-editor">{() => <Suspense fallback={null}><CheckoutPageEditorPage /></Suspense>}</Route>
          <Route path="/admin/downloads/analytics">{() => <Suspense fallback={null}><DownloadAnalyticsPage /></Suspense>}</Route>

          {/* Org linking — must be in AdminRouter so main domain links work */}
          <Route path="/link-organization" component={LinkOrganizationPage} />
          <Route path="/org-link/accept" component={LinkOrganizationPage} />
          <Route path="/create-organization" component={CreateOrganizationPage} />
          {/* 404 */}
          <Route path="/404" component={NotFound} />
          <Route component={NotFound} />
        </Switch>
    </DashboardLayout>
  );
}


/**
 * SubdomainSchoolRouter
 * When the app is accessed via an organization subdomain (e.g. academy.course360.app),
 * serve both the learner portal AND the admin dashboard for org admins.
 */
function SubdomainSchoolRouter({ subdomain }: { subdomain: string }) {
  const isCourse360Learn = subdomain === "learn";
  const schoolSubdomain = isCourse360Learn ? "teach" : subdomain;
  const { user, loading } = useAuth();
  const { data: orgs, isLoading: orgsLoading } = trpc.orgs.myOrgs.useQuery(undefined, {
    enabled: isCourse360Learn && !!user,
  });
  const canAccessCourse360Learn = !isCourse360Learn ||
    user?.role === "site_owner" ||
    user?.role === "site_admin" ||
    (orgs ?? []).some((org: any) => org.role === "org_admin" || org.role === "org_super_admin");

  if (isCourse360Learn && (loading || (!!user && orgsLoading))) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">Loading...</div>;
  }

  if (isCourse360Learn && !user) {
    return <LoginPage />;
  }

  if (isCourse360Learn && !canAccessCourse360Learn) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
        <div className="max-w-md rounded-2xl border bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">Course360™ Learn is for organization administrators</h1>
          <p className="mt-2 text-sm text-slate-500">
            Sign in with an organization administrator account to access Course360™ platform tutorials and FAQs.
          </p>
          <button
            className="mt-5 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-700"
            onClick={() => { window.location.href = "/login"; }}
          >
            Sign in
          </button>
        </div>
      </div>
    );
  }

  return (
      <Switch>
        {/* Auth works on subdomains */}
        <Route path="/login" component={LoginPage} />
        <Route path="/connect/claude/:requestId" component={ConnectClaudePage} />
        <Route path="/register" component={RegisterPage} />
        <Route path="/forgot-password" component={ForgotPasswordPage} />
        <Route path="/reset-password" component={ResetPasswordPage} />
        <Route path="/verify-email" component={VerifyEmailPage} />
        <Route path="/magic-link/verify" component={MagicLinkVerifyPage} />

        {/* ── Admin dashboard routes (org_admin / org_super_admin) ── */}
        {/* These are served inside DashboardLayout on the subdomain */}
        <Route path="/lms">{() => <DashboardLayout><LmsDashboardPage /></DashboardLayout>}</Route>
        <Route path="/lms/dashboard">{() => <DashboardLayout><LmsDashboardPage /></DashboardLayout>}</Route>
        <Route path="/lms/courses">{() => <DashboardLayout><CoursesPage /></DashboardLayout>}</Route>
        <Route path="/lms/courses/new" component={CourseEditorPage} />
        <Route path="/lms/courses/:id/curriculum" component={CourseEditorPage} />
        <Route path="/lms/courses/:id/settings" component={CourseEditorPage} />
        <Route path="/lms/courses/:id/pricing" component={CourseEditorPage} />
        <Route path="/lms/courses/:id/sales_page" component={CourseEditorPage} />
        <Route path="/lms/courses/:id/drip" component={CourseEditorPage} />
        <Route path="/lms/courses/:id/after_purchase" component={CourseEditorPage} />
        <Route path="/lms/courses/:id" component={CourseEditorPage} />
        <Route path="/members/users">{() => <DashboardLayout><MembersPage /></DashboardLayout>}</Route>
        <Route path="/members/organization-accounts">{() => <DashboardLayout><OrganizationAccountsPage /></DashboardLayout>}</Route>
        <Route path="/members/groups">{() => <DashboardLayout><GroupsPage /></DashboardLayout>}</Route>
        <Route path="/members/certificates">{() => <DashboardLayout><MemberCertificatesPage /></DashboardLayout>}</Route>
        <Route path="/members/discussions">{() => <DashboardLayout><DiscussionsPage /></DashboardLayout>}</Route>
        <Route path="/members/assignments">{() => <DashboardLayout><AssignmentsPage /></DashboardLayout>}</Route>
        <Route path="/members">{() => { window.location.replace("/members/users"); return null; }}</Route>
        <Route path="/admin/downloads">{() => <DashboardLayout><DigitalProductsPage /></DashboardLayout>}</Route>
        <Route path="/admin/downloads/new">{() => <DigitalProductEditorPage />}</Route>
        <Route path="/admin/downloads/:id">{() => <DigitalProductEditorPage />}</Route>
        <Route path="/lms/webinars">{() => <DashboardLayout><WebinarsPage /></DashboardLayout>}</Route>
        <Route path="/lms/webinars/:id/edit">{() => <WebinarEditorPage />}</Route>
        <Route path="/products/memberships">{() => <DashboardLayout><MembershipsPage /></DashboardLayout>}</Route>
        <Route path="/products/memberships/:id/page-builder">{() => <Suspense fallback={null}><MembershipPageBuilder /></Suspense>}</Route>
          <Route path="/products/memberships/:id/edit">{() => <MembershipEditorPage />}</Route>
        <Route path="/products/bundles">{() => <DashboardLayout><BundlesPage /></DashboardLayout>}</Route>
        <Route path="/lms/cme">{() => <CmeManagementPage />}</Route>
        <Route path="/lms/forms">{() => <DashboardLayout><FormsPage /></DashboardLayout>}</Route>
        <Route path="/lms/forms/:id/responses">{() => <DashboardLayout><FormResponsesPage /></DashboardLayout>}</Route>
        <Route path="/lms/forms/:id/analytics">{() => <DashboardLayout><FormAnalyticsPage /></DashboardLayout>}</Route>
        <Route path="/lms/forms/:id">{() => <DashboardLayout><FormBuilderPage /></DashboardLayout>}</Route>
        <Route path="/products/community">{() => <DashboardLayout><CommunityPage /></DashboardLayout>}</Route>
        <Route path="/products/community/:hubId/manage">{() => <DashboardLayout><CommunityManagePage /></DashboardLayout>}</Route>
        <Route path="/products/categories">{() => <DashboardLayout><CategoriesPage /></DashboardLayout>}</Route>
        <Route path="/media-library">{() => <DashboardLayout><MediaLibraryPage /></DashboardLayout>}</Route>
        <Route path="/marketing/website">{() => <DashboardLayout><WebsitePage /></DashboardLayout>}</Route>
        <Route path="/marketing/email">{() => <EmailCampaignDashboard />}</Route>
        <Route path="/marketing/email-automations" component={EmailWorkflowPage} />
        <Route path="/marketing/newsletter">{() => <NewsletterSubscribersPage />}</Route>
        <Route path="/marketing/funnels/:id/steps/:stepId/design" component={Funnel360VisualPage} />
        <Route path="/marketing/funnels/:id">{() => <FunnelBuilderPage />}</Route>
        <Route path="/marketing/funnels">{() => <DashboardLayout><FunnelsPage /></DashboardLayout>}</Route>
        <Route path="/marketing/affiliates">{() => <DashboardLayout><AffiliatesPage /></DashboardLayout>}</Route>
        <Route path="/marketing">{() => { window.location.replace("/marketing/website"); return null; }}</Route>
        <Route path="/sales/orders">{() => <DashboardLayout><OrdersPage /></DashboardLayout>}</Route>
        <Route path="/sales/subscriptions">{() => <DashboardLayout><SubscriptionsPage /></DashboardLayout>}</Route>
        <Route path="/sales/coupons">{() => <DashboardLayout><CouponsPage /></DashboardLayout>}</Route>
        <Route path="/sales/invoices">{() => <DashboardLayout><InvoicesPage /></DashboardLayout>}</Route>
        <Route path="/sales">{() => { window.location.replace("/sales/orders"); return null; }}</Route>
        <Route path="/blueprints/marketplace">{() => <DashboardLayout><BlueprintMarketplacePage /></DashboardLayout>}</Route>
        <Route path="/blueprints/installed">{() => <DashboardLayout><InstalledBlueprintsPage /></DashboardLayout>}</Route>
        <Route path="/blueprints/manage">{() => <DashboardLayout><ManageBlueprintsPage /></DashboardLayout>}</Route>
        <Route path="/blueprints/referrals">{() => <DashboardLayout><BlueprintReferralDashboard /></DashboardLayout>}</Route>
        <Route path="/blueprints/purchase-success">{() => <BlueprintPurchaseSuccessPage />}</Route>
        <Route path="/blueprints">{() => { window.location.replace("/blueprints/marketplace"); return null; }}</Route>
        <Route path="/analytics/revenue">{() => <DashboardLayout><RevenueAnalyticsPage /></DashboardLayout>}</Route>
        <Route path="/analytics/engagement">{() => <DashboardLayout><EngagementAnalyticsPage /></DashboardLayout>}</Route>
        <Route path="/analytics">{() => <DashboardLayout><RevenueAnalyticsPage /></DashboardLayout>}</Route>
        <Route path="/lms/analytics">{() => <DashboardLayout><LmsAnalyticsPage /></DashboardLayout>}</Route>
        <Route path="/lms/activity">{() => <DashboardLayout><StudentLogReportsPage /></DashboardLayout>}</Route>
        <Route path="/integrations">{() => <DashboardLayout><IntegrationsPage /></DashboardLayout>}</Route>
        <Route path="/integrations/api">{() => <DashboardLayout><ApiPage /></DashboardLayout>}</Route>
        <Route path="/integrations/webhooks">{() => <DashboardLayout><WebhooksPage /></DashboardLayout>}</Route>
        <Route path="/integrations/claude">{() => <DashboardLayout><ClaudeIntegrationPage /></DashboardLayout>}</Route>
        <Route path="/integrations/canva">{() => <DashboardLayout><CanvaIntegrationPage /></DashboardLayout>}</Route>
        <Route path="/integrations/thinkific">{() => <DashboardLayout><ThinkificImportPage /></DashboardLayout>}</Route>
        <Route path="/integrations/teachable">{() => <DashboardLayout><TeachableImportPage /></DashboardLayout>}</Route>
        <Route path="/integrations/kajabi">{() => <DashboardLayout><KajabiImportPage /></DashboardLayout>}</Route>
        <Route path="/profile">{() => <DashboardLayout><ProfilePage /></DashboardLayout>}</Route>
        <Route path="/billing">{() => <DashboardLayout><BillingPage /></DashboardLayout>}</Route>
        <Route path="/support">{() => <DashboardLayout><SupportPage /></DashboardLayout>}</Route>
        <Route path="/lms/branding">{() => <DashboardLayout><BrandingPage /></DashboardLayout>}</Route>
        <Route path="/lms/settings">{() => <DashboardLayout><OrgSettingsPage /></DashboardLayout>}</Route>
        <Route path="/lms/my-courses">{() => <DashboardLayout><MyCoursesPage /></DashboardLayout>}</Route>
        <Route path="/lms/my-certificates">{() => <DashboardLayout><MyCertificatesPage /></DashboardLayout>}</Route>
        <Route path="/lms/custom-pages">{() => <DashboardLayout><CustomPagesPage /></DashboardLayout>}</Route>
        <Route path="/lms/page-builder/:pageId" component={PageBuilderPage} />
        <Route path="/lms/courses/:courseId/page-builder" component={PageBuilderPage} />
        <Route path="/lms/courses/:courseId/thank-you-builder" component={PageBuilderPage} />
        <Route path="/lms/courses/:courseId/landing-builder">{() => <LandingPageBuilder />}</Route>
        {/* Legacy alias — CourseBuilderPage still navigates to /admin/lms/:courseId/landing-builder */}
        <Route path="/admin/lms/:courseId/landing-builder">{() => <LandingPageBuilder />}</Route>
        <Route path="/lms/school/landing-builder">{() => <OrgLandingPageEditor />}</Route>
        <Route path="/admin/downloads/:productId/page-builder" component={PageBuilderPage} />
        <Route path="/admin/downloads/:productId/landing-builder">{() => <DownloadLandingPageBuilder />}</Route>
        <Route path="/admin/products/:productId/landing-builder">{() => <ProductLandingPageBuilder />}</Route>
        <Route path="/lms/webinars/:webinarId/page-builder" component={PageBuilderPage} />
        {/* ── Missing admin routes (added to match main router) ── */}
        <Route path="/lms/manage/:tab">{() => <DashboardLayout><CourseBuilderPage /></DashboardLayout>}</Route>
        <Route path="/lms/manage">{() => <DashboardLayout><CourseBuilderPage /></DashboardLayout>}</Route>
        <Route path="/lms/teach-games">{() => <DashboardLayout><TeachGamesPage /></DashboardLayout>}</Route>
        <Route path="/teach-games/host/:sessionId">{() => <DashboardLayout><TeachGameHostPage /></DashboardLayout>}</Route>
        <Route path="/teach-games/join/:joinCode" component={TeachGamePlayPage} />
        <Route path="/lms/downloads">{() => <DashboardLayout><DigitalDownloadsAdminPage /></DashboardLayout>}</Route>
        <Route path="/lms/webinars/reports">{() => <DashboardLayout><WebinarReportsPage /></DashboardLayout>}</Route>
        <Route path="/lms/members">{() => { window.location.replace("/members/users"); return null; }}</Route>
        <Route path="/lms/email-marketing">{() => { window.location.replace("/marketing/email"); return null; }}</Route>
        <Route path="/marketing/email/:campaignId/edit">{(params) => <EmailCampaignEditor campaignId={Number(params.campaignId)} />}</Route>
        <Route path="/marketing/social">{() => <DashboardLayout><SocialContentGeneratorPage /></DashboardLayout>}</Route>
        <Route path="/marketing/funnels/:funnelId/pages/:pageId/edit">{() => <FunnelPageEditor />}</Route>
        <Route path="/marketing/widgets">{() => <DashboardLayout><WidgetsPage /></DashboardLayout>}</Route>
        <Route path="/admin/funnels/:funnelId/pages/:pageId/edit">{() => <FunnelPageEditor />}</Route>
        <Route path="/admin/funnels/:funnelId">{() => <FunnelBuilder />}</Route>
        <Route path="/admin/funnels">{() => <FunnelBuilder />}</Route>
        <Route path="/admin/downloads/reports">{() => <DashboardLayout><DigitalDownloadsReportsPage /></DashboardLayout>}</Route>
        <Route path="/admin/community">{() => { window.location.replace("/products/community"); return null; }}</Route>
        <Route path="/admin/widgets">{() => { window.location.replace("/marketing/widgets"); return null; }}</Route>
        {/* ── New admin routes ── */}
        <Route path="/admin/lms">{() => <Suspense fallback={null}><LMSAdminPage /></Suspense>}</Route>
        <Route path="/admin/notifications">{() => <Suspense fallback={null}><AdminNotificationsPage /></Suspense>}</Route>
        <Route path="/admin/lesson-comments">{() => <Suspense fallback={null}><AdminLessonComments /></Suspense>}</Route>
        <Route path="/admin/users/:userId">{() => <Suspense fallback={null}><AdminUserDetailPage /></Suspense>}</Route>
        <Route path="/admin/discount-codes">{() => <DashboardLayout><CouponsPage /></DashboardLayout>}</Route>
        <Route path="/admin/fulfillment">{() => <Suspense fallback={null}><FulfillmentAdminPage /></Suspense>}</Route>
        <Route path="/admin/product-analytics">{() => <Suspense fallback={null}><ProductAnalyticsPage /></Suspense>}</Route>
        <Route path="/admin/user-analytics">{() => <Suspense fallback={null}><UserAnalyticsPage /></Suspense>}</Route>
        <Route path="/admin/media-repository">{() => <Suspense fallback={null}><MediaRepositoryPage /></Suspense>}</Route>
        <Route path="/admin/general-forms/analytics-dashboard">{() => <Suspense fallback={null}><GeneralFormAnalyticsDashboard /></Suspense>}</Route>
        <Route path="/admin/general-forms/:id">{() => <Suspense fallback={null}><GeneralFormBuilderPage /></Suspense>}</Route>
        <Route path="/admin/general-forms">{() => <Suspense fallback={null}><GeneralFormBuilderPage /></Suspense>}</Route>
        <Route path="/admin/contacts">{() => <Suspense fallback={null}><ContactsAdminPage /></Suspense>}</Route>
        <Route path="/admin/printful">{() => <Suspense fallback={null}><PrintfulAdminPage /></Suspense>}</Route>
        <Route path="/admin/printify">{() => <Suspense fallback={null}><PrintifyAdminPage /></Suspense>}</Route>
        <Route path="/admin/bookvault">{() => <Suspense fallback={null}><BookvaultAdminPage /></Suspense>}</Route>
        <Route path="/admin/lms/site-pages/:pageId/edit">{() => <Suspense fallback={null}><SitePageBuilderPage /></Suspense>}</Route>
        <Route path="/admin/lms/site-pages">{() => <Suspense fallback={null}><SitePagesAdminPage /></Suspense>}</Route>
        <Route path="/admin/bundles/:bundleId/landing-builder">{() => <Suspense fallback={null}><BundleLandingPageBuilder /></Suspense>}</Route>
        <Route path="/admin/downloads/:productId/checkout-editor">{() => <Suspense fallback={null}><CheckoutPageEditorPage /></Suspense>}</Route>
        <Route path="/admin/downloads/analytics">{() => <Suspense fallback={null}><DownloadAnalyticsPage /></Suspense>}</Route>
        <Route path="/products/bundles/:id/edit">{() => <BundleEditorPage />}</Route>
        <Route path="/products/physical">{() => <DashboardLayout><PhysicalProductsAdmin /></DashboardLayout>}</Route>
        <Route path="/products/workshops">{() => <DashboardLayout><WorkshopsPage /></DashboardLayout>}</Route>
        <Route path="/members/group-manager">{() => <DashboardLayout><div className="p-4 sm:p-6 max-w-5xl mx-auto"><MyTeamPage embedded /></div></DashboardLayout>}</Route>
        <Route path="/sales/group-orders">{() => <DashboardLayout><GroupOrdersPage /></DashboardLayout>}</Route>
        <Route path="/sales/order-bumps/:id" component={OrderBumpEditorPage} />
        <Route path="/sales/order-bumps">{() => <DashboardLayout><OrderBumpsPage /></DashboardLayout>}</Route>
        <Route path="/sales/revenue-partners">{() => <DashboardLayout><RevenuePartnersPage /></DashboardLayout>}</Route>
        <Route path="/analytics/marketing">{() => <DashboardLayout><MarketingAnalyticsPage /></DashboardLayout>}</Route>
        <Route path="/analytics/custom-reports">{() => <DashboardLayout><CustomReportsPage /></DashboardLayout>}</Route>
        <Route path="/analytics/organization">{() => <DashboardLayout><OrgAnalyticsPage /></DashboardLayout>}</Route>
        <Route path="/analytics-hub">{() => <DashboardLayout><RevenueAnalyticsPage /></DashboardLayout>}</Route>
        <Route path="/quizzes/new" component={QuizBuilderPage} />
        <Route path="/quizzes/:id/edit" component={QuizBuilderPage} />
        <Route path="/quizzes/:id/play" component={QuizPlayerPage} />
        <Route path="/quizzes/:id/results/:attemptId" component={QuizResultsPage} />
        <Route path="/quizzes/:id/analytics" component={QuizResultsPage} />
        <Route path="/quizzes">{() => { window.location.replace("/media-library#quizzes"); return null; }}</Route>
        <Route path="/question-bank/import" component={QuestionBankImportPage} />
        <Route path="/question-bank" component={QuestionBankPage} />
        <Route path="/cohort/:courseId/assignment/:assignmentId" component={AssignmentDetail} />
        <Route path="/cohort/:courseId/replay/:recordingId" component={CohortReplay} />
        <Route path="/cohort/:courseId" component={CohortSchedule} />
        <Route path="/settings">{() => { window.location.replace("/lms/settings"); return null; }}</Route>
        <Route path="/products">{() => { window.location.replace("/lms/manage"); return null; }}</Route>
        <Route path="/upload">{() => { window.location.replace("/media-library#library"); return null; }}</Route>
        <Route path="/files/:id" component={FileDetailPage} />
        <Route path="/files">{() => { window.location.replace("/media-library#library"); return null; }}</Route>
        <Route path="/record">{() => { window.location.replace("/media-library#record-edit"); return null; }}</Route>
        <Route path="/play/:id" component={PlayerPage} />
        <Route path="/learn/education-library" component={Course360EducationLibraryPage} />

        {/* ── Learner / public routes ── */}
        <Route path="/learn/:courseId/overview" component={CourseOverviewPage} />
        <Route path="/learn/:courseId/lesson/:lessonId" component={CoursePlayerPage} />
        <Route path="/learn/:courseId" component={CoursePlayerPage} />
        <Route path="/my-courses" component={SchoolMyCoursesPage} />
        <Route path="/education-library" component={Course360EducationLibraryPage} />
        <Route path="/collections/:id" component={Course360CollectionPage} />
        <Route path="/collections" component={Course360EducationLibraryPage} />
        <Route path="/profile" component={SchoolProfilePage} />
        <Route path="/my-certificates">{() => <DashboardLayout><MyCertificatesPage /></DashboardLayout>}</Route>
        <Route path="/my-receipts">{() => <DashboardLayout><MyReceiptsPage /></DashboardLayout>}</Route>
        <Route path="/courses/:courseId/thank-you" component={ThankYouPage} />
        <Route path="/courses/:slug/player/quiz/:quizId/attempt/:attemptId/lesson/:lessonId" component={CourseQuizResultsPage} />
        <Route path="/courses/:slug/player" component={CoursePlayer} />
        <Route path="/courses/:slug" component={CourseLanding} />
        <Route path="/community/:hubId" component={CommunityLearnerPage} />
        <Route path="/embed/:id" component={EmbedPage} />
        <Route path="/webinar/:slug/register" component={WebinarRegisterPage} />
        <Route path="/webinar/:slug/watch" component={WebinarWatchPage} />
        <Route path="/product/:slug" component={PublicPhysicalProductSalesPage} />
        <Route path="/products/:slug" component={PublicPhysicalProductSalesPage} />
        <Route path="/downloads/:slug/files" component={DownloadProductPage} />
        <Route path="/downloads/:slug" component={DownloadProductPage} />
        <Route path="/memberships/:id" component={MembershipPublicPage} />
        <Route path="/shop/:slug" component={DigitalProductSalesPage} />
        <Route path="/checkout/complete" component={CheckoutCompletePage} />
        <Route path="/checkout/:contentType/:slug" component={HostedCheckoutPage} />
        <Route path="/group-signup" component={GroupSignupPage} />
        <Route path="/group-invite" component={GroupInvitePage} />
        <Route path="/my-team">{() => <MyTeamPage />}</Route>
        <Route path="/forms/:orgSlug/:slug" component={FormPlayerPage} />
        <Route path="/forms/:slug" component={FormPlayerPage} />
        <Route path="/quiz/:shareToken" component={PublicQuizPlayerPage} />
        <Route path="/p/:slug" component={PublicPagePage} />
        <Route path="/funnel/:funnelSlug/:pageSlug" component={PublicFunnelPage} />
        <Route path="/policies/:orgSlug" component={OrgPoliciesPage} />
        <Route path="/policies" component={OrgPoliciesPage} />
        <Route path="/terms" component={OrgPoliciesPage} />
        <Route path="/privacy" component={OrgPoliciesPage} />
        <Route path="/help" component={HelpPage} />

        {/* Link Organization — must be before catch-all so it doesn't fall through to school page */}
        <Route path="/link-organization" component={LinkOrganizationPage} />
        <Route path="/org-link/accept" component={LinkOrganizationPage} />
        <Route path="/create-organization" component={CreateOrganizationPage} />
        {/* Default: show landing page if published, otherwise fall back to SchoolPage */}
        <Route>{() => <OrgLandingPage subdomainOrg={schoolSubdomain} fallback={<SchoolPage subdomainOrg={schoolSubdomain} />} />}</Route>
      </Switch>
  );
}

// Full-screen product editors — no sidebar, no DashboardLayout
function FullScreenEditorRouter() {
  return (
    <Switch>
      <Route path="/lms/courses/new" component={CourseEditorPage} />
      <Route path="/lms/courses/:id/curriculum" component={CourseEditorPage} />
      <Route path="/lms/courses/:id/settings" component={CourseEditorPage} />
      <Route path="/lms/courses/:id/pricing" component={CourseEditorPage} />
      <Route path="/lms/courses/:id/sales_page" component={CourseEditorPage} />
      <Route path="/lms/courses/:id/drip" component={CourseEditorPage} />
      <Route path="/lms/courses/:id/after_purchase" component={CourseEditorPage} />
      <Route path="/lms/courses/:id/thank-you-builder" component={PageBuilderPage} />
      <Route path="/lms/courses/:id/page-builder" component={PageBuilderPage} />
      <Route path="/lms/courses/:courseId/landing-builder">{() => <LandingPageBuilder />}</Route>
      <Route path="/lms/courses/:id" component={CourseEditorPage} />
      <Route path="/admin/downloads/new">{() => <DigitalProductEditorPage />}</Route>
      <Route path="/admin/downloads/:id">{() => <DigitalProductEditorPage />}</Route>
      <Route path="/lms/webinars/:id/edit">{() => <WebinarEditorPage />}</Route>
      <Route path="/products/memberships/:id/page-builder">{() => <Suspense fallback={null}><MembershipPageBuilder /></Suspense>}</Route>
          <Route path="/products/memberships/:id/edit">{() => <MembershipEditorPage />}</Route>
      <Route path="/create-organization" component={CreateOrganizationPage} />
      <Route path="/link-organization" component={LinkOrganizationPage} />
      <Route path="/org-link/accept" component={LinkOrganizationPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function Course360GuestPurchaseRouter() {
  return <Switch><Route path="/guest-purchase/checkout/:contentType/:slug" component={Course360GuestPurchaseCheckout} /><Route path="/guest-purchase/review" component={Course360GuestPurchaseReview} /><Route path="/guest-purchase/pending" component={Course360GuestPurchasePending} /><Route path="/guest-purchase/downloads/:purchaseId" component={Course360GuestPurchaseDownloads} /><Route component={NotFound} /></Switch>;
}
function Router() {
  if(window.location.pathname.startsWith("/guest-purchase/"))return <Course360GuestPurchaseRouter />;
  // If running on an org subdomain, serve the school portal directly
  const subdomain = getSubdomain();
  if (subdomain) {
    // Blueprint referral subdomains: a non-organization Course360 subdomain can resolve to a blueprint.
    // We optimistically render BlueprintLandingPage; if the slug is actually an org,
    // the SubdomainSchoolRouter handles it. We detect blueprint subdomains by checking
    // if the subdomain starts with "bp-" prefix OR by querying the landing page endpoint.
    // For simplicity, we render BlueprintLandingPage first and fall back to school portal
    // if the blueprint query returns NOT_FOUND. The BlueprintLandingPage handles this gracefully.
    // However, to avoid breaking existing org subdomains, we use a URL param hint:
    // blueprint referral links always include ?ref=1 in the URL they generate.
    // Special platform subdomains — not org school portals
    if (subdomain === "studio-app") {
      return <Course360PrivateToolRoute pathname={window.location.pathname} forcedApp="studio"><StudioDashboard /></Course360PrivateToolRoute>;
    }
    const isBlueprintReferral = window.location.search.includes('ref=1') || 
      window.location.pathname === '/' && window.location.search.includes('blueprint');
    if (isBlueprintReferral) {
      return <BlueprintLandingPage slug={subdomain} />;
    }
    return (
      <SubdomainThemeProvider subdomain={subdomain}>
        <SubdomainSchoolRouter subdomain={subdomain} />
      </SubdomainThemeProvider>
    );
  }

  const path = window.location.pathname;

  // Full-screen product editors — no sidebar/DashboardLayout
  const isFullScreenEditor =
    /^\/admin\/downloads\/(new|\d+)$/.test(path) ||
    /^\/lms\/webinars\/\d+\/edit$/.test(path) ||
    /^\/products\/memberships\/\d+\/edit$/.test(path) ||
    /^\/lms\/courses\/(new|\d+)/.test(path);
  if (isFullScreenEditor) {
    return <FullScreenEditorRouter />;
  }

  const isBare =
    path === "/" ||
    path === "/education-library" ||
    path === "/collections" || path.startsWith("/collections/") ||
    path.startsWith("/embed/") ||
    path.startsWith("/widget/") ||
    path.startsWith("/learn/") ||
    path.startsWith("/teach-games/join/") ||
    path === "/group-signup" || path === "/group-invite" || path === "/my-team" ||
    path.startsWith("/school") ||
    path.startsWith("/p/") ||
    path.startsWith("/funnel/") ||
    path.startsWith("/webinar/") ||
    path.startsWith("/shop/") ||
    path.startsWith("/downloads/") ||
    path.startsWith("/forms/") ||
    // window.location.pathname omits the query string. Nested auth routes such
    // as /magic-link/verify must remain outside DashboardLayout so they can
    // redeem a session before any authenticated route evaluates.
    AUTH_PATHS.some((p) => path === p || path.startsWith(`${p}/`)) ||
    path.startsWith("/quiz-creator") ||
    path.startsWith("/quiz-creator-app") ||
    path.startsWith("/quiz-creator-pro") ||
    path.startsWith("/studio") ||
    path.startsWith("/studio-pro") ||
    path.startsWith("/creator") ||
    path.startsWith("/policies") ||
    path === "/terms" ||
    path === "/privacy" ||
    path === "/help" ||
    path.startsWith("/community/") ||
    path.startsWith("/courses/") ||
    path.startsWith("/cme-disclosure/") ||
    path.startsWith("/quiz/");
  return isBare ? <BareRouter /> : <AdminRouter />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <UploadQueueProvider>
            <Toaster richColors position="top-right" />
            <Router />
            <UploadQueuePanel />
          </UploadQueueProvider>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
