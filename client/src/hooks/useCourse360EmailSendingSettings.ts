import { useEffect, useRef, useState } from "react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";

type Provider = "sendgrid" | "smtp_com";

/** Mounted under an actor+school key; stored credentials are never returned. */
export function useCourse360EmailSendingSettings(actorId: number, orgId: number, isCurrent: () => boolean) {
  const utils = trpc.useUtils();
  const [provider, setProvider] = useState<Provider>("sendgrid");
  const [fromName, setFromName] = useState("");
  const [fromEmail, setFromEmail] = useState("");
  const [ownKey, setOwnKey] = useState("");
  const [smtpComApiKey, setSmtpComApiKey] = useState("");
  const [smtpComChannel, setSmtpComChannel] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [whiteLabelTransactional, setWhiteLabelTransactional] = useState(false);
  const [showSmtpKey, setShowSmtpKey] = useState(false);
  const [initialized, setInitialized] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const current = () => mounted.current && isCurrent();
  const query = trpc.emailCampaign.sending.get.useQuery({ orgId }, {
    enabled: current(), staleTime: 0, refetchOnMount: "always", retry: false, placeholderData: undefined,
  });
  const verified = current() && !query.isLoading && !query.isFetching && !query.isError && query.isFetchedAfterMount
    && query.data?.actorId === actorId && query.data.orgId === orgId;
  useEffect(() => {
    if (!verified || initialized || !query.data) return;
    setProvider(query.data.provider);
    setFromName(query.data.customSenderName);
    setFromEmail(query.data.customSenderEmail);
    setSmtpComChannel(query.data.smtpComChannel);
    setWhiteLabelTransactional(query.data.whiteLabelTransactional);
    setInitialized(true);
  }, [verified, initialized, query.data]);
  const clearSecrets = () => { setOwnKey(""); setSmtpComApiKey(""); setShowKey(false); setShowSmtpKey(false); };
  const refresh = () => utils.emailCampaign.sending.get.invalidate({ orgId });
  const updateMutation = trpc.emailCampaign.sending.update.useMutation({
    onSuccess: () => {
      if (!current()) return;
      clearSecrets();
      toast.success("Email settings saved");
      void refresh();
    },
    onError: () => { if (current()) toast.error("Unable to save email settings. Check your provider details and try again."); },
  });
  // Keep the existing explicit removal operation; blank inputs never remove keys.
  const clearMutation = trpc.emailCampaigns.emailSettings.update.useMutation({
    onSuccess: () => { if (current()) { setOwnKey(""); setShowKey(false); toast.success("SendGrid key removed"); void refresh(); } },
    onError: () => { if (current()) toast.error("Unable to remove the SendGrid key. Please retry."); },
  });
  const validation = trpc.emailCampaign.sending.validate.useMutation({
    onSuccess: result => { if (current()) toast.success(result.message); },
    onError: () => { if (current()) toast.error("Saved provider settings could not be validated. Check your credentials and sender configuration."); },
  });
  const busy = updateMutation.isPending || clearMutation.isPending || validation.isPending;
  const ready = verified && initialized && !busy;
  const handleSave = () => {
    if (!ready || !current()) return;
    updateMutation.mutate({ orgId, provider, customSenderName: fromName.trim(), customSenderEmail: fromEmail.trim(), smtpComChannel: smtpComChannel.trim(), whiteLabelTransactional,
      ...(ownKey.trim() ? { ownSendGridKey: ownKey.trim() } : {}),
      ...(smtpComApiKey.trim() ? { smtpComApiKey: smtpComApiKey.trim() } : {}),
    });
  };
  const handleClearKey = () => {
    if (!ready || !current() || !query.data?.hasOwnSendGridKey) return;
    clearMutation.mutate({ orgId, clearOwnSendGridKey: true });
  };
  return { provider, setProvider, fromName, setFromName, fromEmail, setFromEmail, ownKey, setOwnKey, showKey, setShowKey,
    smtpComApiKey, setSmtpComApiKey, smtpComChannel, setSmtpComChannel, showSmtpKey, setShowSmtpKey,
    whiteLabelTransactional, setWhiteLabelTransactional,
    settings: verified ? query.data : undefined, query, verified, initialized, ready, busy, updateMutation, handleSave, handleClearKey,
    validateSaved: () => { if (ready && current()) validation.mutate({ orgId }); }, validation,
  };
}
