import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Bot, Copy, Unplug } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useOrgScope } from "@/hooks/useOrgScope";

const TOOLS = [
  ["School overview", "headline numbers for your school"],
  ["List courses / Get course outline", "read courses, sections and lesson text"],
  ["Create a draft course", "build a full course with sections and lessons (saved as a draft for you to review)"],
  ["Add a section / Add a text lesson", "extend existing courses"],
  ["Find students / List enrollments", "look up students, progress and completions"],
  ["Enroll a student", "enroll someone by email (Claude asks you first)"],
];

export default function ClaudeIntegrationPage() {
  const { orgId } = useOrgScope();
  const status = trpc.schoolIntegrations.claude.status.useQuery({ orgId: orgId ?? undefined }, { enabled: !!orgId, retry: false });
  const disconnect = trpc.schoolIntegrations.claude.disconnect.useMutation({
    onSuccess: () => { status.refetch(); toast.success("Disconnected. That Claude account can no longer reach this school."); },
    onError: e => toast.error(e.message),
  });
  const mcpUrl = status.data?.mcpUrl ?? `${window.location.origin}/mcp`;
  const copy = (v: string) => { navigator.clipboard.writeText(v); toast.success("Copied"); };
  const claudeCode = `claude mcp add --transport http course360 ${mcpUrl}`;

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2"><Bot className="h-6 w-6 text-primary" />Claude</h1>
        <p className="text-muted-foreground mt-0.5">Connect this school to its own Claude account. Claude only sees the school you approve when you sign in.</p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Connect in claude.ai (or the Claude desktop / mobile app)</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          <ol className="list-decimal pl-5 space-y-1.5">
            <li>In Claude, open <strong>Settings → Connectors</strong> and choose <strong>Add custom connector</strong>.</li>
            <li>Give it any name (for example, your school name) and paste this URL:
              <div className="flex items-center gap-2 mt-1"><code className="text-xs bg-muted px-2 py-1 rounded break-all">{mcpUrl}</code><Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => copy(mcpUrl)}><Copy className="h-3.5 w-3.5" /></Button></div>
            </li>
            <li>Click <strong>Connect</strong>. Course360™ opens: sign in, choose this school and approve.</li>
            <li>In a chat, turn on the Course360™ connector and ask, for example, “Draft a 5-lesson course on wound care for new nurses”.</li>
          </ol>
          <p className="text-xs text-muted-foreground">On Team and Enterprise Claude plans, an owner adds the connector for the organization first; each person then connects it.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Claude Code</CardTitle><CardDescription>Run this, then use <code>/mcp</code> in Claude Code to sign in.</CardDescription></CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-center gap-2"><code className="text-xs bg-muted px-2 py-1 rounded break-all">{claudeCode}</code><Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => copy(claudeCode)}><Copy className="h-3.5 w-3.5" /></Button></div>
          <p className="text-xs text-muted-foreground">Scripts and the Claude API can use a school <Link href="/integrations/api" className="underline">API key</Link> as a bearer token instead.</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">What Claude can do</CardTitle></CardHeader>
        <CardContent><ul className="text-sm space-y-1">{TOOLS.map(([n, d]) => <li key={n}><strong>{n}</strong>: <span className="text-muted-foreground">{d}</span></li>)}</ul></CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">Connected Claude accounts</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {status.error && <p className="text-sm text-destructive">{status.error.message}</p>}
          {status.data?.connections.length === 0 && <p className="text-sm text-muted-foreground">None yet.</p>}
          {status.data?.connections.map(c => (
            <div key={c.grantId} className="flex items-center justify-between gap-3 border rounded-md p-3">
              <div className="text-sm"><p className="font-medium">{c.clientName}</p><p className="text-xs text-muted-foreground">Approved by {c.connectedBy || "an admin"} on {new Date(c.connectedAt).toLocaleDateString()}</p></div>
              <Button variant="outline" size="sm" className="gap-1" disabled={disconnect.isPending} onClick={() => disconnect.mutate({ orgId: orgId ?? undefined, grantId: c.grantId })}><Unplug className="h-4 w-4" />Disconnect</Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
