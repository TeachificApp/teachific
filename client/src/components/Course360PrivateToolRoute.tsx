import type { ReactNode } from "react";
import { useAuth } from "@/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { getLoginUrl } from "@/const";
import { course360PrivateToolRoute } from "@/lib/course360PrivateToolRoutes";
import type { Course360PrivateTool } from "@shared/course360PublicOffering";
import { Course360PrivateToolPaymentRequest } from "./Course360PrivateToolPaymentRequest";

export function Course360PrivateToolUnavailable({ message, retry, signIn }: { message?: string; retry?: () => void; signIn?: string }) {
  return <main className="min-h-screen bg-[#0b1d35] text-white flex items-center justify-center p-6">
    <section className="w-full max-w-xl space-y-5 rounded-2xl border border-[#24abbc]/30 p-6 sm:p-8" aria-labelledby="private-tool-heading">
      <p className="text-sm font-semibold text-[#4ad9e0]">Course360™</p>
      <h1 id="private-tool-heading" className="text-2xl font-bold">Administrator-managed access</h1>
      <p>{message || "This tool is not available for public registration, purchase or upgrade. A platform administrator can enable access in your school profile."}</p>
      <div className="flex flex-wrap gap-3">
        {signIn && <a href={signIn} className="rounded-lg bg-[#24abbc] px-4 py-3 font-semibold text-[#0b1d35]">Sign in</a>}
        {retry && <button type="button" onClick={retry} className="rounded-lg bg-[#24abbc] px-4 py-3 font-semibold text-[#0b1d35]">Check access again</button>}
        <a href="/" className="rounded-lg border border-white/30 px-4 py-3">LMS plans</a>
        <a href="/quiz-creator-pro" className="rounded-lg border border-white/30 px-4 py-3">Quiz Creator add-on</a>
      </div>
      <p className="text-sm text-white/70">Existing projects and billing records are preserved.</p>
      <a href="https://www.soundmedianow.com" target="_blank" rel="noreferrer" className="inline-block text-sm text-white/70 underline">Designed by SoundMedia, Inc.</a>
    </section>
  </main>;
}

function EnabledProfileTool({ app, children }: { app: Course360PrivateTool; children: ReactNode }) {
  const { user, loading } = useAuth();
  const status = trpc.billing.getAppSubscription.useQuery({ product: app, mode: "web" }, {
    enabled: !!user, retry: false, staleTime: 0, refetchOnMount: "always", refetchOnWindowFocus: true, refetchInterval: 30_000,
  });
  if (loading || (!!user && status.isLoading)) return <div role="status" className="min-h-screen bg-[#0b1d35] text-white p-8">Checking profile access…</div>;
  if (!user) return <Course360PrivateToolUnavailable signIn={getLoginUrl(window.location.pathname + window.location.search)} />;
  if (status.error) return <Course360PrivateToolUnavailable message={status.error.message} retry={() => { void status.refetch(); }} />;
  const access = status.data;
  const validSchool = !!access?.orgId && Number.isSafeInteger(access.orgId) && access.orgId > 0;
  if (access?.paymentRequired === true && access.profileMode === "payment_required" && validSchool && !access.isActive) {
    return <Course360PrivateToolPaymentRequest key={`${app}:${access.orgId}`} app={app} orgId={access.orgId!} retry={() => { void status.refetch(); }} />;
  }
  const enabled = access?.profileMode === "complimentary" ? access.hasManualGrant : access?.profileMode === "payment_required" && access.isPaid && !access.paymentRequired;
  if (!access?.isActive || !enabled || access.tier !== "web" || !validSchool) {
    return <Course360PrivateToolUnavailable message={access?.reason || undefined} retry={() => { void status.refetch(); }} />;
  }
  return <>{children}</>;
}

/** The old route declarations and product implementations remain mounted only after approval. */
export function Course360PrivateToolRoute({ pathname, forcedApp, children }: { pathname: string; forcedApp?: Course360PrivateTool; children: ReactNode }) {
  const route = course360PrivateToolRoute(pathname, forcedApp);
  if (!route || route.recovery) return <>{children}</>;
  if (route.sales) return <Course360PrivateToolUnavailable />;
  return <EnabledProfileTool key={route.app} app={route.app}>{children}</EnabledProfileTool>;
}
