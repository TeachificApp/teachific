import { useState, useEffect, useRef } from "react";
import { trpc } from "@/lib/trpc";
import { COURSE360_PRICES } from "@shared/course360Pricing";
import { formatCourse360Dollars } from "@shared/course360PriceDisplay";
import { useCourse360CheckoutConsent } from "@/hooks/useCourse360CheckoutConsent";
import { Course360CheckoutConsent } from "@/components/Course360CheckoutConsent";
import { isCourse360StripeCheckoutUrl } from "@/components/Course360CrossToolCheckout";
import type { Course360CheckoutAcknowledgement } from "@shared/course360CheckoutConsent";
import {
  canChangeCourse360Subscription,
  safeCourse360PostCheckoutPath,
} from "@/lib/course360BillingRouting";
import { useAuth } from "@/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import {
  CreditCard, Check, Crown, Zap, Rocket, Building2,
  ArrowUpRight, AlertCircle, CheckCircle2, Clock, ExternalLink, Send,
} from "lucide-react";

type PlanTier = "free" | "starter" | "builder" | "pro" | "enterprise";

const PLAN_META: Record<PlanTier, {
  name: string;
  icon: React.ElementType;
  color: string;
  gradient: string;
  monthlyPrice: number | null;
  annualPrice: number | null;
  description: string;
  features: string[];
  highlight?: boolean;
}> = {
  free: {
    name: "Free",
    icon: Zap,
    color: "text-slate-500",
    gradient: "from-slate-100 to-slate-50",
    monthlyPrice: 0,
    annualPrice: 0,
    description: "Get started with the basics",
    features: [
      "1 admin, 1 member",
      "1 course",
      "100 MB file storage",
      "Admin is the only instructor",
      "No community",
    ],
  },
  starter: {
    name: "Starter",
    icon: Zap,
    color: "text-blue-500",
    gradient: "from-blue-50 to-blue-50/30",
    monthlyPrice: COURSE360_PRICES.starter.monthly,
    annualPrice: COURSE360_PRICES.starter.annual,
    description: "Perfect for small teams getting started",
    features: [
      "14-day trial, then automatically converts to paid",
      "1 admin, 3 members",
      "5 courses",
      "500 MB file storage",
      "1 instructor role",
      "1 membership tier",
      "3% transaction fee",
    ],
  },
  builder: {
    name: "Builder",
    icon: Rocket,
    color: "text-[var(--org-primary)]",
    gradient: "from-[color:color-mix(in_srgb,var(--org-primary)_12%,transparent)] to-[color:color-mix(in_srgb,var(--org-primary)_4%,transparent)]",
    monthlyPrice: COURSE360_PRICES.builder.monthly,
    annualPrice: COURSE360_PRICES.builder.annual,
    description: "Scale your learning platform",
    highlight: true,
    features: [
      "1 admin, 500 members",
      "20 courses, 1 community",
      "500 GB file storage",
      "3 instructor roles",
      "3 membership tiers",
      "Custom domain",
      "1% transaction fee",
    ],
  },
  pro: {
    name: "Pro",
    icon: Crown,
    color: "text-amber-500",
    gradient: "from-amber-50 to-amber-50/30",
    monthlyPrice: COURSE360_PRICES.pro.monthly,
    annualPrice: COURSE360_PRICES.pro.annual,
    description: "For serious learning businesses",
    features: [
      "3 admins, 10,000 members",
      "50 courses, 3 communities",
      "1 TB file storage",
      "10 instructor roles",
      "Email marketing",
      "White-label branding",
      "No transaction fees",
      "Group registrations",
      "10 membership tiers",
      "Affiliate platform",
      "SSO + Revenue Share",
      "Custom CSS + domain",
    ],
  },
  enterprise: {
    name: "Enterprise",
    icon: Building2,
    color: "text-emerald-500",
    gradient: "from-emerald-50 to-emerald-50/30",
    monthlyPrice: null,
    annualPrice: null,
    description: "Unlimited scale, custom pricing",
    features: [
      "Unlimited admins & members",
      "Unlimited courses & communities",
      "5 TB file storage",
      "Unlimited instructor roles",
      "All Pro features included",
      "Custom onboarding team",
      "Dedicated support",
    ],
  },
};

const STATUS_CONFIG = {
  active: { label: "Active", icon: CheckCircle2, color: "text-green-600", bg: "bg-green-50" },
  trialing: { label: "Trial", icon: Clock, color: "text-blue-600", bg: "bg-blue-50" },
  past_due: { label: "Past Due", icon: AlertCircle, color: "text-red-600", bg: "bg-red-50" },
  cancelled: { label: "Cancelled", icon: AlertCircle, color: "text-slate-500", bg: "bg-slate-50" },
  incomplete: { label: "Incomplete", icon: AlertCircle, color: "text-amber-600", bg: "bg-amber-50" },
};

export default function BillingPage() {
  const [annual, setAnnual] = useState(false);
  const [loadingPlan, setLoadingPlan] = useState<string | null>(null);
  const [enterpriseOpen, setEnterpriseOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [changePlanOpen, setChangePlanOpen] = useState(false);
  const [pendingPlan, setPendingPlan] = useState<"starter" | "builder" | "pro" | null>(null);
  const [checkoutPlan, setCheckoutPlan] = useState<"starter" | "builder" | "pro" | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const reviewLock = useRef(false);
  const consent = useCourse360CheckoutConsent(checkoutPlan ? { target: "school", product: "platform", selection: checkoutPlan, interval: annual ? "annual" : "monthly", origin: window.location.origin } : null);
  const [enterpriseForm, setEnterpriseForm] = useState({
    teamSize: "",
    message: "",
  });

  const { user } = useAuth();
  const {
    data: subscription,
    isLoading,
    error: subscriptionError,
  } = trpc.billing.getSubscription.useQuery();

  // Handle Stripe redirect query params
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("success") === "1") {
      const plan = params.get("plan");
      const trialStarted = params.get("trial") === "1";
      // A return URL is not proof of payment or webhook fulfillment.
      toast.info(
        plan && trialStarted
          ? `Checkout returned for ${plan}. Your trial will appear once billing confirmation is received.`
          : "Checkout returned. Billing confirmation may take a moment."
      );
      let postTrialPath: string | null = null;
      try {
        postTrialPath = localStorage.getItem("course360_post_trial_path");
        localStorage.removeItem("course360_post_trial_path");
      } catch {}
      window.history.replaceState({}, "", window.location.pathname);
      const safePath = safeCourse360PostCheckoutPath(postTrialPath);
      if (safePath)
        window.setTimeout(() => window.location.assign(safePath), 500);
    } else if (params.get("cancelled") === "1") {
      toast.info("Checkout cancelled. You can upgrade anytime.");
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  const createCheckout = trpc.billing.createCheckoutSession.useMutation({
    onSuccess: data => {
      if (isCourse360StripeCheckoutUrl(data.url)) {
        window.location.assign(data.url);
        toast.info("Redirecting to Stripe checkout...");
      } else { setReviewError("Secure checkout returned an unsafe destination. No navigation occurred."); }
    },
    onError: err => {
      toast.error(err.message);
      setReviewError(err.message);
      setLoadingPlan(null);
    },
    onSettled: () => setLoadingPlan(null),
  });

  const createPortal = trpc.billing.createPortalSession.useMutation({
    onSuccess: data => {
      if (data.url) {
        window.open(data.url, "_blank", "noopener,noreferrer");
        toast.info("Opening billing portal...");
      }
    },
    onError: err => toast.error(err.message),
  });

  const contactEnterprise = trpc.billing.contactEnterprise.useMutation({
    onSuccess: () => {
      toast.success("Inquiry sent! We'll be in touch shortly.");
      setEnterpriseOpen(false);
      setEnterpriseForm({ teamSize: "", message: "" });
    },
    onError: err => toast.error(err.message),
  });

  const utils = trpc.useUtils();

  const changePlan = trpc.billing.changePlan.useMutation({
    onSuccess: data => {
      if (data.paymentActionRequired || !data.success)
        toast.warning(
          "Payment requires attention. Please open Manage Billing to resolve it."
        );
      else if (data.scheduled)
        toast.success(
          `Plan change scheduled for ${data.effectiveAt ? new Date(data.effectiveAt).toLocaleDateString() : "the next billing cycle"}. Your current plan remains available until then.`
        );
      else
        toast.success(
          data.isUpgrade
            ? "Plan upgraded successfully!"
            : "Your plan is already selected."
        );
      utils.billing.getSubscription.invalidate();
      setLoadingPlan(null);
      setChangePlanOpen(false);
    },
    onError: err => {
      toast.error(err.message);
      setLoadingPlan(null);
    },
  });

  const cancelSub = trpc.billing.cancelSubscription.useMutation({
    onSuccess: data => {
      const date = data.currentPeriodEnd
        ? new Date(data.currentPeriodEnd).toLocaleDateString()
        : "the end of your billing period";
      if (data.success)
        toast.success(
          `Cancellation scheduled. You'll retain access until ${date}.`
        );
      else
        toast.warning(
          "Stripe has not confirmed cancellation. Please review Manage Billing."
        );
      utils.billing.getSubscription.invalidate();
      setCancelOpen(false);
    },
    onError: err => toast.error(err.message),
  });

  const reactivateSub = trpc.billing.reactivateSubscription.useMutation({
    onSuccess: data => {
      if (data.success && !data.paymentActionRequired)
        toast.success(
          "Subscription reactivated! Your plan will continue as normal."
        );
      else
        toast.warning(
          "Please review the subscription's payment and cancellation status in Manage Billing."
        );
      utils.billing.getSubscription.invalidate();
    },
    onError: err => toast.error(err.message),
  });

  const handleUpgrade = (plan: "starter" | "builder" | "pro") => {
    // If already subscribed, use changePlan (in-place upgrade/downgrade)
    if (!subscription?.canManageBilling) {
      toast.error("Only admins of the active school can manage billing.");
      return;
    }
    if (canChangeCourse360Subscription(subscription)) {
      setPendingPlan(plan);
      setChangePlanOpen(true);
      return;
    }
    // First-time subscriber: go to Stripe checkout
    setCheckoutPlan(plan); setReviewError(null);
  };

  const submitReviewedCheckout = async () => {
    if (!checkoutPlan || reviewLock.current || !consent.accepted || !subscription?.canManageBilling) return;
    reviewLock.current = true;
    setReviewBusy(true); setReviewError(null); setLoadingPlan(checkoutPlan);
    try {
      const billingAcknowledgement = await consent.prepare();
      const submit = createCheckout.mutateAsync as (input: { plan: "starter" | "builder" | "pro"; interval: "monthly" | "annual"; origin: string; billingAcknowledgement: Course360CheckoutAcknowledgement }) => ReturnType<typeof createCheckout.mutateAsync>;
      await submit({ plan: checkoutPlan, interval: annual ? "annual" : "monthly", origin: window.location.origin, billingAcknowledgement });
    } catch (error) { setReviewError(error instanceof Error ? error.message : "Checkout terms could not be confirmed."); }
    finally { reviewLock.current = false; setReviewBusy(false); setLoadingPlan(null); }
  };

  const handlePortal = () => {
    createPortal.mutate({ origin: window.location.origin });
  };

  const canManageBilling = subscription?.canManageBilling ?? false;
  const hasChangeableSubscription =
    canChangeCourse360Subscription(subscription);
  const currentPlan = (subscription?.plan ?? "free") as PlanTier;
  const statusInfo = STATUS_CONFIG[subscription?.status as keyof typeof STATUS_CONFIG] ?? STATUS_CONFIG.active;
  const StatusIcon = statusInfo.icon;

  // The Free tier remains a supported legacy entitlement, but is not an offer
  // for new subscriptions or a selectable billing option.
  const plans: PlanTier[] = ["starter", "builder", "pro", "enterprise"];

  return (
    <div className="p-6 space-y-8 max-w-6xl">
      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
            <CreditCard className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Billing & Plans</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              Manage your Course360™ subscription and payment methods.
            </p>
          </div>
        </div>
        {canManageBilling && subscription?.stripeCustomerId && (
          <Button variant="outline" className="gap-2 shrink-0" onClick={handlePortal} disabled={createPortal.isPending}>
            <ExternalLink className="h-4 w-4" />
            {createPortal.isPending ? "Opening..." : "Manage Billing"}
          </Button>
        )}
      </div>

      {subscriptionError && (
        <p role="alert" className="text-sm text-destructive">
          Billing information is unavailable: {subscriptionError.message}.
          Please retry before making changes.
        </p>
      )}
      {!isLoading && subscription && !canManageBilling && (
        <p className="text-sm text-muted-foreground">
          Only administrators of the active school can manage its billing.
        </p>
      )}

      {/* Current Plan Status */}
      {!isLoading && subscription && (
        <Card className={`border-2 ${currentPlan !== "free" ? "border-primary/30" : "border-border"}`}>
          <CardContent className="pt-5 pb-5">
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-4">
                {(() => {
                  const meta = PLAN_META[currentPlan];
                  const Icon = meta.icon;
                  return (
                    <div className={`p-3 rounded-xl bg-gradient-to-br ${meta.gradient}`}>
                      <Icon className={`h-6 w-6 ${meta.color}`} />
                    </div>
                  );
                })()}
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-lg">{currentPlan === "free" ? "Legacy Access" : `${PLAN_META[currentPlan].name} Plan`}</h3>
                    <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${statusInfo.bg} ${statusInfo.color}`}>
                      <StatusIcon className="h-3 w-3" />
                      {statusInfo.label}
                    </div>
                  </div>
                  {hasChangeableSubscription &&
                    subscription.currentPeriodEnd && (
                      <p className="text-sm text-muted-foreground">
                        {subscription.cancelAtPeriodEnd
                          ? `Cancels on ${new Date(subscription.currentPeriodEnd).toLocaleDateString()}`
                          : `Renews on ${new Date(subscription.currentPeriodEnd).toLocaleDateString()}`}
                      </p>
                    )}
                  {subscription.pendingChange && (
                    <p className="text-sm text-muted-foreground">
                      Scheduled: {subscription.pendingChange.plan} (
                      {subscription.pendingChange.interval}) from{" "}
                      {new Date(
                        subscription.pendingChange.effectiveAt
                      ).toLocaleDateString()}
                      . Your current plan remains unchanged until then.
                    </p>
                  )}
                  {currentPlan === "free" && (
                    <p className="text-sm text-muted-foreground">Legacy access is retained for this organization. Choose a paid plan to update your subscription.</p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {canManageBilling &&
                  hasChangeableSubscription &&
                  !subscription.cancelAtPeriodEnd && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-red-600 border-red-200 hover:bg-red-50 hover:border-red-300"
                      onClick={() => setCancelOpen(true)}
                      disabled={cancelSub.isPending}
                    >
                      Cancel Plan
                    </Button>
                  )}
                {canManageBilling &&
                  hasChangeableSubscription &&
                  subscription.cancelAtPeriodEnd && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-green-600 border-green-200 hover:bg-green-50"
                      onClick={() => reactivateSub.mutate()}
                      disabled={reactivateSub.isPending}
                    >
                      {reactivateSub.isPending
                        ? "Reactivating..."
                        : "Reactivate Plan"}
                    </Button>
                  )}
                {canManageBilling && subscription.stripeCustomerId && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-red-600 border-red-200 hover:bg-red-50 hover:border-red-300"
                    onClick={() => setCancelOpen(true)}
                    disabled={cancelSub.isPending}
                  >
                    Cancel Plan
                  </Button>
                )}
                {subscription.stripeSubscriptionId && subscription.cancelAtPeriodEnd && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-green-600 border-green-200 hover:bg-green-50"
                    onClick={() => reactivateSub.mutate()}
                    disabled={reactivateSub.isPending}
                  >
                    {reactivateSub.isPending ? "Reactivating..." : "Reactivate Plan"}
                  </Button>
                )}
                {subscription.stripeCustomerId && (
                  <Button variant="outline" size="sm" onClick={handlePortal} disabled={createPortal.isPending}>
                    <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                    Payment Methods
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Billing Toggle */}
      <div className="flex items-center justify-center gap-4">
        <Label htmlFor="billing-toggle" className={!annual ? "font-semibold" : "text-muted-foreground"}>
          Monthly
        </Label>
        <Switch id="billing-toggle" checked={annual} onCheckedChange={setAnnual} />
        <Label htmlFor="billing-toggle" className={annual ? "font-semibold" : "text-muted-foreground"}>
          Annual
          <Badge variant="secondary" className="ml-2 text-xs text-green-700 bg-green-100">Billed upfront</Badge>
        </Label>
      </div>

      {/* Plan Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        {plans.map(tier => {
          const meta = PLAN_META[tier];
          const Icon = meta.icon;
          const isCurrent =
            currentPlan === tier &&
            (!subscription?.stripeSubscriptionId || hasChangeableSubscription);
          const sameInterval =
            subscription?.billingInterval == null ||
            subscription.billingInterval === (annual ? "annual" : "monthly");
          const price = annual ? meta.annualPrice : meta.monthlyPrice;
          const isEnterprise = tier === "enterprise";
          const isDowngrade = plans.indexOf(tier) < plans.indexOf(currentPlan);

          return (
            <Card
              key={tier}
              className={`relative flex flex-col transition-all duration-200 ${
                meta.highlight
                  ? "border-primary shadow-md ring-1 ring-primary/20"
                  : isCurrent
                  ? "border-primary/40 bg-primary/5"
                  : "hover:border-primary/30 hover:shadow-sm"
              }`}
            >
              {meta.highlight && !isCurrent && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge className="bg-primary text-primary-foreground text-xs px-3">Most Popular</Badge>
                </div>
              )}
              {isCurrent && (
                <div className="absolute -top-3 left-1/2 -translate-x-1/2">
                  <Badge variant="secondary" className="text-xs px-3">Current Plan</Badge>
                </div>
              )}
              <CardHeader className="pb-3 pt-6">
                <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${meta.gradient} flex items-center justify-center mb-2`}>
                  <Icon className={`h-5 w-5 ${meta.color}`} />
                </div>
                <CardTitle className="text-base">{meta.name}</CardTitle>
                <CardDescription className="text-xs">{meta.description}</CardDescription>
                <div className="pt-1">
                  {price === null ? (
                    <span className="text-xl font-bold">Custom</span>
                  ) : price === 0 ? (
                    <span className="text-xl font-bold">Free</span>
                  ) : (
                    <div>
                      <span className="text-2xl font-bold">{formatCourse360Dollars(price)}</span>
                      <span className="text-xs text-muted-foreground ml-1">/{annual ? "yr" : "mo"}</span>
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="flex-1 flex flex-col gap-4">
                <ul className="space-y-1.5 flex-1">
                  {meta.features.map((f, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                      <Check className="h-3.5 w-3.5 text-green-500 shrink-0 mt-0.5" />
                      {f}
                    </li>
                  ))}
                </ul>
                <div className="pt-2">
                  {isCurrent && sameInterval ? (
                    <Button variant="outline" size="sm" className="w-full" disabled>
                      Current Plan
                    </Button>
                  ) : isEnterprise ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full gap-1"
                      onClick={() => setEnterpriseOpen(true)}
                    >
                      Contact Sales
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </Button>
                  ) : isDowngrade ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full text-muted-foreground"
                      onClick={() => handleUpgrade(tier as "starter" | "builder" | "pro")}
                      disabled={
                        !canManageBilling ||
                        loadingPlan === tier ||
                        createCheckout.isPending ||
                        changePlan.isPending
                      }
                    >
                      {loadingPlan === tier ? "Loading..." : "Downgrade"}
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      className="w-full gap-1"
                      variant={meta.highlight ? "default" : "outline"}
                      onClick={() =>
                        handleUpgrade(tier as "starter" | "builder" | "pro")
                      }
                      disabled={
                        !canManageBilling ||
                        loadingPlan === tier ||
                        createCheckout.isPending ||
                        changePlan.isPending
                      }
                    >
                      {loadingPlan === tier
                        ? "Loading..."
                        : hasChangeableSubscription
                          ? "Switch to this plan"
                          : subscription?.introductoryTrialAvailable
                            ? "Start 14-Day Trial"
                            : "Subscribe"}
                      {loadingPlan !== tier && (
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Test Mode Notice */}
      {subscription?.paymentMode === "test" && (
        <Card className="border-amber-200 bg-amber-50/50">
          <CardContent className="pt-4 pb-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
              <div className="text-sm">
                <p className="font-medium text-amber-800">Test Mode Active</p>
                <p className="text-amber-700 mt-0.5">
                  Use card{" "}
                  <code className="bg-amber-100 px-1 rounded font-mono text-xs">
                    4242 4242 4242 4242
                  </code>{" "}
                  with any future expiry and CVC to test payments. Live payments
                  require your Stripe live keys to be configured in Settings →
                  Payment.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Enterprise inquiry dialog */}
      <Dialog open={enterpriseOpen} onOpenChange={setEnterpriseOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-primary" />
              Enterprise Plan Inquiry
            </DialogTitle>
            <DialogDescription>
              Tell us about your organisation and we'll prepare a custom quote.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="teamSize">Team size</Label>
              <Select
                value={enterpriseForm.teamSize}
                onValueChange={v =>
                  setEnterpriseForm(f => ({ ...f, teamSize: v }))
                }
              >
                <SelectTrigger id="teamSize">
                  <SelectValue placeholder="Select team size" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10-50">10 – 50 members</SelectItem>
                  <SelectItem value="51-200">51 – 200 members</SelectItem>
                  <SelectItem value="201-1000">201 – 1,000 members</SelectItem>
                  <SelectItem value="1001+">1,000+ members</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="enterpriseMsg">Tell us about your needs</Label>
              <Textarea
                id="enterpriseMsg"
                placeholder="Custom integrations, onboarding requirements, SLA needs…"
                rows={4}
                value={enterpriseForm.message}
                onChange={e =>
                  setEnterpriseForm(f => ({ ...f, message: e.target.value }))
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEnterpriseOpen(false)}>Cancel</Button>
            <Button
              onClick={() => contactEnterprise.mutate({
                orgId: subscription?.orgId ?? 0,
                orgName: subscription?.orgName ?? "",
                contactName: user?.name ?? "",
                contactEmail: user?.email ?? "",
                ...enterpriseForm,
              })}
              disabled={
                !canManageBilling ||
                contactEnterprise.isPending ||
                !enterpriseForm.teamSize
              }
            >
              {contactEnterprise.isPending ? "Sending…" : "Send Inquiry"}
              <Send className="ml-2 h-3.5 w-3.5" />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel Plan Confirmation Dialog */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <AlertCircle className="h-5 w-5" />
              Cancel Your Plan?
            </DialogTitle>
            <DialogDescription className="pt-1">
              Your subscription will remain active until the end of your current billing period
              {subscription?.currentPeriodEnd ? (
                <strong> ({new Date(subscription.currentPeriodEnd).toLocaleDateString()})</strong>
              ) : null}. After that, paid-plan access will end unless you reactivate your subscription.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800 space-y-1">
            <p className="font-medium">You will lose access to:</p>
            <ul className="list-disc list-inside space-y-0.5 text-amber-700">
              <li>Additional members, courses, and communities</li>
              <li>White-label branding and custom domain</li>
              <li>Email marketing and advanced features</li>
            </ul>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setCancelOpen(false)}>Keep My Plan</Button>
            <Button
              variant="destructive"
              onClick={() => cancelSub.mutate()}
              disabled={cancelSub.isPending}
            >
              {cancelSub.isPending ? "Cancelling..." : "Yes, Cancel Plan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Change Plan Confirmation Dialog */}
      <Dialog open={changePlanOpen} onOpenChange={setChangePlanOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Confirm Plan Change</DialogTitle>
            <DialogDescription>
              {pendingPlan &&
                (() => {
                  const PLAN_ORDER: Record<string, number> = {
                    starter: 1,
                    builder: 2,
                    pro: 3,
                  };
                  const currentPlanName = (subscription?.plan ??
                    "free") as string;
                  const isUp =
                    (PLAN_ORDER[pendingPlan] ?? 0) >
                    (PLAN_ORDER[currentPlanName] ?? 0);
                  const intervalChanged =
                    subscription?.billingInterval != null &&
                    subscription.billingInterval !==
                      (annual ? "annual" : "monthly");
                  const targetMeta = PLAN_META[pendingPlan];
                  const price = annual
                    ? targetMeta.annualPrice
                    : targetMeta.monthlyPrice;
                  return (
                    <span>
                      {isUp && !intervalChanged
                        ? `You're upgrading to the ${targetMeta.name} plan (${formatCourse360Dollars(price!)}/${annual ? "yr, billed upfront" : "mo"}). Your card will be charged a prorated amount today.`
                        : `You're changing to the ${targetMeta.name} plan (${formatCourse360Dollars(price!)}/${annual ? "yr, billed upfront" : "mo"}). The change takes effect at the end of your current billing period.`}
                    </span>
                  );
                })()}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setChangePlanOpen(false)}>Cancel</Button>
            <Button
              onClick={() => {
                if (!pendingPlan) return;
                setLoadingPlan(pendingPlan);
                changePlan.mutate({ plan: pendingPlan, interval: annual ? "annual" : "monthly" });
              }}
              disabled={changePlan.isPending}
            >
              {changePlan.isPending ? "Processing..." : "Confirm Change"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={checkoutPlan !== null} onOpenChange={open => { if (!open && !reviewLock.current) setCheckoutPlan(null); }}>
        <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto" showCloseButton={!reviewBusy} onEscapeKeyDown={event => { if (reviewLock.current) event.preventDefault(); }} onInteractOutside={event => { if (reviewLock.current) event.preventDefault(); }}>
          <DialogHeader><DialogTitle>Review your school subscription Checkout</DialogTitle><DialogDescription>This starts a subscription for your selected school, not a school student purchase or an existing paid-plan change.</DialogDescription></DialogHeader>
          <Course360CheckoutConsent consent={consent} disabled={reviewBusy} />
          {reviewError && <p role="alert" className="text-red-800 text-sm">{reviewError}</p>}
          <DialogFooter className="gap-2"><Button variant="outline" disabled={reviewBusy} onClick={() => setCheckoutPlan(null)}>Cancel / retain current billing</Button><Button disabled={reviewBusy || consent.loading || !consent.accepted} onClick={() => void submitReviewedCheckout()}>{reviewBusy ? "Checking reviewed terms…" : "Continue to reviewed Stripe Checkout"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>

      <Separator />

      <div className="text-center text-sm text-muted-foreground">
        All plans include core LMS features. Upgrade to unlock more members, courses, and advanced capabilities.
        {" "}
        <a href="mailto:support@course360.app" className="text-primary hover:underline">Contact support</a>
      </div>
    </div>
  );
}
