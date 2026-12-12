import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Puzzle, Zap, Bot, Mail, Palette, Key, Webhook, Download } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useOrgScope } from "@/hooks/useOrgScope";

function Status({ on, label }: { on: boolean; label?: string }) {
  return on ? <Badge className="text-xs bg-emerald-600 hover:bg-emerald-600">{label ?? "Connected"}</Badge> : <Badge variant="outline" className="text-xs">{label ?? "Not connected"}</Badge>;
}

export default function IntegrationsPage() {
  const { orgId } = useOrgScope();
  const overview = trpc.schoolIntegrations.overview.useQuery({ orgId: orgId ?? undefined }, { enabled: !!orgId, retry: false });
  const sendTest = trpc.schoolIntegrations.email.sendTest.useMutation({
    onSuccess: r => toast.success(`Test email sent to ${r.sentTo} through ${r.provider}. Check your inbox.`),
    onError: e => toast.error(e.message),
  });
  const o = overview.data;

  const cards = [
    {
      key: "zapier", icon: Zap, name: "Zapier", category: "Automation",
      description: "Connect this school's own Zapier account: trigger Zaps on enrollments, completions, orders, forms and new members, and enroll students from other apps.",
      status: <Status on={(o?.zapier.subscriptions ?? 0) > 0} label={(o?.zapier.subscriptions ?? 0) > 0 ? `${o!.zapier.subscriptions} active` : undefined} />,
      action: <Button asChild size="sm" className="w-full"><Link href="/integrations/webhooks">Set up Zapier</Link></Button>,
    },
    {
      key: "claude", icon: Bot, name: "Claude", category: "AI assistant",
      description: "Add Course360™ as a connector in this school's claude.ai so Claude can read your courses and students, draft new courses and enroll students.",
      status: <Status on={(o?.claude.connections ?? 0) > 0} label={(o?.claude.connections ?? 0) > 0 ? `${o!.claude.connections} connected` : undefined} />,
      action: <Button asChild size="sm" className="w-full"><Link href="/integrations/claude">Connect Claude</Link></Button>,
    },
    {
      key: "email", icon: Mail, name: "SendGrid / SMTP.com", category: "Email",
      description: "Send this school's emails from its own SendGrid or SMTP.com account and sender address.",
      status: <Status on={!!o?.email.configured} label={o?.email.configured ? `${o.email.provider === "smtp_com" ? "SMTP.com" : "SendGrid"} ready` : "Not set up"} />,
      action: <div className="flex gap-2">
        <Button asChild size="sm" variant={o?.email.configured ? "outline" : "default"} className="flex-1"><Link href="/lms/settings?tab=email">{o?.email.configured ? "Settings" : "Set up email"}</Link></Button>
        {o?.email.configured && <Button size="sm" className="flex-1" disabled={sendTest.isPending} onClick={() => sendTest.mutate({ orgId: orgId ?? undefined })}>{sendTest.isPending ? "Sending…" : "Send test email"}</Button>}
      </div>,
    },
    {
      key: "canva", icon: Palette, name: "Canva", category: "Content",
      description: "Connect this school's Canva account and turn Canva designs (presentations, guides, workbooks) into courses.",
      status: o && !o.canva.configured ? <Badge variant="outline" className="text-xs">Needs platform setup</Badge> : <Status on={!!o?.canva.connected} label={o?.canva.connected && o.canva.displayName ? `Connected as ${o.canva.displayName}` : undefined} />,
      action: <Button asChild size="sm" className="w-full"><Link href="/integrations/canva">{o?.canva.connected ? "Import from Canva" : "Connect Canva"}</Link></Button>,
    },
    {
      key: "api", icon: Key, name: "API keys", category: "Developers",
      description: "Keys for this school only. Used by the Course360™ Zapier app, Claude Code and your own scripts.",
      status: <Status on={(o?.zapier.apiKeys ?? 0) > 0} label={(o?.zapier.apiKeys ?? 0) > 0 ? `${o!.zapier.apiKeys} active` : "None yet"} />,
      action: <Button asChild size="sm" variant="outline" className="w-full"><Link href="/integrations/api">Manage keys</Link></Button>,
    },
    {
      key: "webhooks", icon: Webhook, name: "Webhooks", category: "Developers",
      description: "Send real-time school events to any URL (including Zapier “Catch Hook”).",
      status: null,
      action: <Button asChild size="sm" variant="outline" className="w-full"><Link href="/integrations/webhooks">Manage webhooks</Link></Button>,
    },
    {
      key: "import", icon: Download, name: "Import from Thinkific, Teachable or Kajabi", category: "Migration",
      description: "Bring courses and students over from another course platform.",
      status: null,
      action: <div className="flex gap-2">
        <Button asChild size="sm" variant="outline" className="flex-1"><Link href="/integrations/thinkific">Thinkific</Link></Button>
        <Button asChild size="sm" variant="outline" className="flex-1"><Link href="/integrations/teachable">Teachable</Link></Button>
        <Button asChild size="sm" variant="outline" className="flex-1"><Link href="/integrations/kajabi">Kajabi</Link></Button>
      </div>,
    },
  ];

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Puzzle className="h-6 w-6 text-primary" />Integrations</h1>
        <p className="text-muted-foreground mt-0.5">
          Connect {o?.schoolName ? <strong>{o.schoolName}</strong> : "your school"} with its own accounts. Every connection belongs to this school only.
        </p>
      </div>
      {overview.error && <Card className="border-amber-200 bg-amber-50/50"><CardContent className="py-4 text-sm">{overview.error.message}</CardContent></Card>}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map(c => (
          <Card key={c.key} className="hover:shadow-sm transition-shadow flex flex-col">
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-muted flex items-center justify-center"><c.icon className="h-5 w-5 text-primary" /></div>
                  <div>
                    <CardTitle className="text-base">{c.name}</CardTitle>
                    <Badge variant="outline" className="text-xs mt-0.5">{c.category}</Badge>
                  </div>
                </div>
                {c.status}
              </div>
            </CardHeader>
            <CardContent className="flex flex-col flex-1 gap-3">
              <CardDescription className="text-xs flex-1">{c.description}</CardDescription>
              {c.action}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
