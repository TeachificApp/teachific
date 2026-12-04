import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Eye, EyeOff, Key } from "lucide-react";
import type { useCourse360EmailSendingSettings } from "@/hooks/useCourse360EmailSendingSettings";

type Model = ReturnType<typeof useCourse360EmailSendingSettings>;
export function Course360EmailProviderChoice({ model }: { model: Model }) {
  return <Card style={{ borderColor: "#24abbc" }}>
    <CardHeader>
      <CardTitle>Default campaign provider</CardTitle>
      <CardDescription>Connect SendGrid, SMTP.com, or both. Choose the default account used for this school's email campaigns. Your saved keys are kept when you change providers.</CardDescription>
    </CardHeader>
    <CardContent>
      <fieldset disabled={!model.ready} className="space-y-3">
        <legend className="sr-only">Default campaign provider</legend>
        <div className="flex flex-wrap gap-4">
          <label className="flex items-center gap-2 rounded-lg border px-4 py-3 cursor-pointer">
            <input type="radio" name="email-sending-provider" value="sendgrid" checked={model.provider === "sendgrid"} onChange={() => model.setProvider("sendgrid")} style={{ accentColor: "#24abbc" }} /> SendGrid
          </label>
          <label className="flex items-center gap-2 rounded-lg border px-4 py-3 cursor-pointer">
            <input type="radio" name="email-sending-provider" value="smtp_com" checked={model.provider === "smtp_com"} onChange={() => model.setProvider("smtp_com")} style={{ accentColor: "#24abbc" }} /> SMTP.com API
          </label>
        </div>
        <p className="text-xs text-muted-foreground">Both setup cards remain available below. Only the selected provider sends campaigns; there is no automatic fallback. Save before validating.</p>
      </fieldset>
    </CardContent>
  </Card>;
}

export function Course360TransactionalEmailCard({ model }: { model: Model }) {
  const selectedConnection = model.provider === "sendgrid" ? model.settings?.hasOwnSendGridKey
    : model.settings?.hasSmtpComKey && !!model.smtpComChannel.trim();
  const configuredSelectedConnection = model.settings?.provider === model.provider && model.settings?.isConfigured === true && !!selectedConnection;
  const canEnable = model.settings?.whiteLabelEligible === true && configuredSelectedConnection && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(model.fromEmail.trim());
  return <Card>
    <CardHeader>
      <CardTitle>Transactional email</CardTitle>
      <CardDescription>Transactional emails are sent by Course360™ unless you enable white-label transactional email.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-3">
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" style={{ accentColor: "#24abbc" }} checked={model.whiteLabelTransactional}
          disabled={!model.ready || (!model.whiteLabelTransactional && !canEnable)}
          onChange={event => model.setWhiteLabelTransactional(event.target.checked)} />
        <span>Enable white-label transactional email for this school's supported notifications</span>
      </label>
      <p className="text-xs text-muted-foreground">Off by default. When enabled, supported school-scoped notifications use your selected provider and sender identity. Platform account and authentication emails remain managed by Course360™.</p>
      {model.settings?.whiteLabelEligible !== true ? <p className="text-sm">White-label transactional email is available on Pro and Enterprise. Upgrade to enable it; saving provider details alone does not change your plan.</p>
        : !canEnable ? <p className="text-sm">Save the selected provider's connection and a verified From Email before enabling white-label transactional email.</p> : null}
      {model.settings?.whiteLabelActive && <p className="text-xs text-muted-foreground">White-label transactional email is active in the saved settings.</p>}
    </CardContent>
  </Card>;
}

export function Course360SmtpComCard({ model }: { model: Model }) {
  return <Card>
    <CardHeader>
      <CardTitle className="flex items-center gap-2"><Key className="h-5 w-5" /> Custom SMTP.com Account</CardTitle>
      <CardDescription>Connect using the SMTP.com API, not an SMTP username, password or host. Use an authenticated sending domain and a verified sender address.</CardDescription>
    </CardHeader>
    <CardContent className="space-y-4">
      {model.settings?.hasSmtpComKey && <p className="rounded-lg border p-3 text-sm" style={{ background: "#4ad9e01a", borderColor: "#24abbc" }}>An SMTP.com API key is configured. Enter a new key below to replace it.</p>}
      <div className="space-y-2">
        <Label htmlFor="smtpComApiKey">SMTP.com API Key</Label>
        <div className="relative">
          <Input id="smtpComApiKey" type={model.showSmtpKey ? "text" : "password"} value={model.smtpComApiKey} onChange={event => model.setSmtpComApiKey(event.target.value)} placeholder="Enter your SMTP.com API key" disabled={!model.ready} autoComplete="new-password" className="pr-10" />
          <button type="button" aria-label={model.showSmtpKey ? "Hide SMTP.com API key" : "Show SMTP.com API key"} aria-pressed={model.showSmtpKey} disabled={!model.ready} onClick={() => model.setShowSmtpKey(!model.showSmtpKey)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
            {model.showSmtpKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <p className="text-xs text-muted-foreground">Keys are encrypted at rest and never returned after saving. Leave either API key field blank to keep the saved key.</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="smtpComChannel">SMTP.com Channel</Label>
        <Input id="smtpComChannel" value={model.smtpComChannel} onChange={event => model.setSmtpComChannel(event.target.value)} placeholder="Your SMTP.com channel name" disabled={!model.ready} autoComplete="off" />
        <p className="text-xs text-muted-foreground">Enter the channel name configured in your SMTP.com account. Save it with your API key before validating.</p>
      </div>
    </CardContent>
  </Card>;
}
