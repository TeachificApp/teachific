/**
 * Per-item checkout terms settings: whether buyers see the school's terms
 * before checkout for this item, and its additional terms (school default,
 * custom for this item, or none). Saves on its own, independent of the editor.
 */
import { useEffect, useState } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ShieldCheck } from "lucide-react";
import {
  CHECKOUT_ADDITIONAL_TERMS_MAX_LENGTH,
  checkoutAdditionalTermsCategory,
  type CheckoutAdditionalTermsMode,
  type CheckoutTermsDisplayMode,
} from "@shared/checkoutTerms";

export type CheckoutTermsItemType =
  | "course" | "download" | "physical_product" | "webinar" | "membership" | "membership_plan" | "workshop" | "bundle" | "digital_bundle";

const ITEM_NOUN: Record<CheckoutTermsItemType, string> = {
  course: "course", download: "download", physical_product: "product", webinar: "webinar",
  membership: "membership", membership_plan: "membership plan", workshop: "workshop", bundle: "bundle",
  digital_bundle: "download bundle",
};

export default function CheckoutTermsOverrideCard({ contentType, contentId }: { contentType: CheckoutTermsItemType; contentId: number }) {
  const utils = trpc.useUtils();
  const enabled = Number.isInteger(contentId) && contentId > 0;
  const { data, isLoading } = trpc.checkoutTerms.getItemSettings.useQuery({ contentType, contentId }, { enabled });
  const [display, setDisplay] = useState<CheckoutTermsDisplayMode>("inherit");
  const [mode, setMode] = useState<CheckoutAdditionalTermsMode>("inherit");
  const [text, setText] = useState("");
  const [loadedFor, setLoadedFor] = useState<string | null>(null);

  const key = `${contentType}:${contentId}`;
  useEffect(() => {
    if (data && loadedFor !== key) {
      setDisplay(data.override.display);
      setMode(data.override.additionalTermsMode);
      setText(data.override.additionalTermsText);
      setLoadedFor(key);
    }
  }, [data, key, loadedFor]);

  const save = trpc.checkoutTerms.saveItemSettings.useMutation({
    onSuccess: () => {
      toast.success("Checkout terms saved");
      utils.checkoutTerms.getItemSettings.invalidate({ contentType, contentId });
    },
    onError: (e) => toast.error(e.message),
  });

  if (!enabled) return null;
  const noun = ITEM_NOUN[contentType];
  const category = checkoutAdditionalTermsCategory(contentType);
  const schoolExtra = category === "download" ? data?.school.downloadTerms : category === "product" ? data?.school.productTerms : "";
  const schoolExtraLabel = category === "download" ? "school's download terms" : category === "product" ? "school's product terms" : null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-muted-foreground" /> Terms Before Checkout
        </CardTitle>
        <CardDescription className="text-xs">
          By default this {noun} follows your school's policy settings (Settings → Site Policies). Override them here for this {noun} only.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="h-24 rounded-md bg-muted animate-pulse" />
        ) : (
          <>
            <div className="space-y-1.5">
              <Label className="text-xs">Terms of Service and Privacy Policy</Label>
              <Select value={display} onValueChange={(v) => setDisplay(v as CheckoutTermsDisplayMode)}>
                <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="inherit">Use school setting</SelectItem>
                  <SelectItem value="show">Always show before checkout</SelectItem>
                  <SelectItem value="hide">Don't show for this {noun}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Additional terms</Label>
              <Select value={mode} onValueChange={(v) => setMode(v as CheckoutAdditionalTermsMode)}>
                <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="inherit">{schoolExtraLabel ? `Use the ${schoolExtraLabel}` : "None (school default)"}</SelectItem>
                  <SelectItem value="custom">Custom terms for this {noun}</SelectItem>
                  <SelectItem value="none">No additional terms</SelectItem>
                </SelectContent>
              </Select>
              {mode === "inherit" && schoolExtraLabel && (
                <p className="text-xs text-muted-foreground whitespace-pre-wrap rounded-md bg-muted/40 p-2">
                  {schoolExtra?.trim() ? schoolExtra : `Your school has no ${category} terms yet. Add them under Settings → Site Policies.`}
                </p>
              )}
              {mode === "custom" && (
                <Textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={`Terms buyers must accept before buying this ${noun}`}
                  rows={4}
                  maxLength={CHECKOUT_ADDITIONAL_TERMS_MAX_LENGTH}
                  className="text-sm"
                />
              )}
            </div>

            <div className="flex justify-end">
              <Button
                size="sm"
                onClick={() => save.mutate({ contentType, contentId, display, additionalTermsMode: mode, additionalTermsText: text })}
                disabled={save.isPending}
              >
                {save.isPending ? "Saving…" : "Save checkout terms"}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
