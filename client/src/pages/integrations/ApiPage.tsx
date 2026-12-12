import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { toast } from "sonner";
import { Key, Plus, Copy, Trash2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useOrgScope } from "@/hooks/useOrgScope";

export default function ApiPage() {
  const { orgId } = useOrgScope();
  const keys = trpc.schoolIntegrations.apiKeys.list.useQuery({ orgId: orgId ?? undefined }, { enabled: !!orgId, retry: false });
  const [show, setShow] = useState(false);
  const [name, setName] = useState("");
  const [created, setCreated] = useState<string | null>(null);
  const create = trpc.schoolIntegrations.apiKeys.create.useMutation({
    onSuccess: r => { setCreated(r.key); setName(""); keys.refetch(); },
    onError: e => toast.error(e.message),
  });
  const revoke = trpc.schoolIntegrations.apiKeys.revoke.useMutation({
    onSuccess: () => { keys.refetch(); toast.success("Key revoked. Anything using it stops working now."); },
    onError: e => toast.error(e.message),
  });
  const base = "https://course360.app/api/v1";
  const copy = (v: string) => { navigator.clipboard.writeText(v); toast.success("Copied"); };

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Key className="h-6 w-6 text-primary" />API Keys</h1>
          <p className="text-muted-foreground mt-0.5">Keys belong to this school only. Use them to connect the Course360™ Zapier app, Claude Code, or your own tools.</p>
        </div>
        <Button className="gap-2" onClick={() => { setCreated(null); setShow(true); }} disabled={!orgId}><Plus className="h-4 w-4" />New API Key</Button>
      </div>
      <Card>
        <CardHeader><CardTitle className="text-base">Using a key</CardTitle><CardDescription>Send it as <code className="text-xs bg-muted px-1 rounded">Authorization: Bearer &lt;key&gt;</code></CardDescription></CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex items-center gap-2"><span className="text-muted-foreground w-28 shrink-0">REST API</span><code className="text-xs bg-muted px-2 py-1 rounded truncate">{base}</code><Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => copy(base)}><Copy className="h-3 w-3" /></Button></div>
          <p className="text-xs text-muted-foreground">Endpoints: <code>GET /me</code>, <code>GET /courses</code>, <code>GET /members?q=</code>, <code>POST /enrollments</code> {"{ course_id, email, name }"}, <code>GET /triggers/:event</code>, <code>POST /hooks</code> {"{ target_url, event }"}, <code>DELETE /hooks/:id</code>.</p>
        </CardContent>
      </Card>
      {keys.error && <p className="text-sm text-destructive">{keys.error.message}</p>}
      <div className="grid gap-3">
        {keys.data?.length === 0 && <p className="text-sm text-muted-foreground">No API keys yet.</p>}
        {keys.data?.map(k => (
          <Card key={k.id}>
            <CardContent className="py-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-medium text-sm">{k.name}</p>
                <code className="text-xs bg-muted px-2 py-0.5 rounded font-mono">{k.keyPreview}</code>
                <p className="text-xs text-muted-foreground mt-1">Created {new Date(k.createdAt).toLocaleDateString()} · Last used {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : "never"}</p>
              </div>
              <Button variant="ghost" size="sm" className="text-destructive" disabled={revoke.isPending} onClick={() => { if (confirm(`Revoke "${k.name}"? Zaps or tools using it will stop working.`)) revoke.mutate({ orgId: orgId ?? undefined, id: k.id }); }}><Trash2 className="h-4 w-4" /></Button>
            </CardContent>
          </Card>
        ))}
      </div>
      <Dialog open={show} onOpenChange={setShow}>
        <DialogContent>
          <DialogHeader><DialogTitle>{created ? "Copy your new key" : "New API Key"}</DialogTitle>
            {created && <DialogDescription>This is the only time the full key is shown.</DialogDescription>}
          </DialogHeader>
          {created ? (
            <div className="space-y-3 py-2">
              <div className="flex items-center gap-2"><code className="text-xs bg-muted p-2 rounded break-all flex-1">{created}</code><Button size="sm" variant="outline" onClick={() => copy(created)}><Copy className="h-4 w-4" /></Button></div>
            </div>
          ) : (
            <div className="space-y-2 py-2"><Label>Key name</Label><Input value={name} onChange={e => setName(e.target.value)} placeholder="Zapier" /></div>
          )}
          <DialogFooter>
            {created ? <Button onClick={() => setShow(false)}>Done</Button> : <>
              <Button variant="outline" onClick={() => setShow(false)}>Cancel</Button>
              <Button disabled={!name.trim() || create.isPending} onClick={() => create.mutate({ orgId: orgId ?? undefined, name })}>{create.isPending ? "Creating…" : "Create key"}</Button>
            </>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
