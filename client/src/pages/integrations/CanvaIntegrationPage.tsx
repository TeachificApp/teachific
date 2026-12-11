import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { toast } from "sonner";
import { Palette, Search, Unplug, Download } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useOrgScope } from "@/hooks/useOrgScope";

type Design = { id: string; title: string; thumbnailUrl: string | null; pageCount: number | null };

const MODES = [
  { value: "pages", label: "One lesson per page", help: "Each page becomes its own lesson and looks exactly like your design." },
  { value: "single", label: "One lesson with every page", help: "All pages in a single lesson, top to bottom." },
  { value: "editable", label: "Editable lesson (AI)", help: "AI turns the design into editable text, cards and images. Needs the AI Course Generator." },
] as const;

export default function CanvaIntegrationPage() {
  const { orgId } = useOrgScope();
  const scope = { orgId: orgId ?? undefined };
  const status = trpc.schoolIntegrations.canva.status.useQuery(scope, { enabled: !!orgId, retry: false });
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [cursor, setCursor] = useState<string | undefined>();
  const designs = trpc.schoolIntegrations.canva.designs.useQuery({ ...scope, query: search || undefined, continuation: cursor }, { enabled: !!orgId && !!status.data?.connected, retry: false });
  const [all, setAll] = useState<Design[]>([]);
  useEffect(() => { if (designs.data) setAll(prev => cursor ? [...prev, ...designs.data.designs] : designs.data.designs); }, [designs.data]); // eslint-disable-line react-hooks/exhaustive-deps
  const [picked, setPicked] = useState<Design | null>(null);
  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<(typeof MODES)[number]["value"]>("pages");

  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get("canva");
    if (!result) return;
    const messages: Record<string, string> = { connected: "Canva connected.", cancelled: "Canva connection cancelled.", expired: "That Canva sign-in expired. Try again.", failed: "Canva didn't finish connecting. Try again." };
    (result === "connected" ? toast.success : toast.error)(messages[result] ?? "Canva connection finished.");
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const connect = trpc.schoolIntegrations.canva.connect.useMutation({ onSuccess: r => { window.location.href = r.url; }, onError: e => toast.error(e.message) });
  const disconnect = trpc.schoolIntegrations.canva.disconnect.useMutation({ onSuccess: () => { setAll([]); status.refetch(); toast.success("Canva disconnected"); }, onError: e => toast.error(e.message) });
  const importDesign = trpc.schoolIntegrations.canva.importDesign.useMutation({
    onSuccess: r => { setPicked(null); toast.success(`Created a draft course with ${r.lessons} lesson${r.lessons === 1 ? "" : "s"}.`, { action: { label: "Open", onClick: () => { window.location.href = `/lms/courses/${r.courseId}`; } } }); },
    onError: e => toast.error(e.message),
  });

  const s = status.data;
  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 max-w-6xl mx-auto">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Palette className="h-6 w-6 text-primary" />Canva</h1>
          <p className="text-muted-foreground mt-0.5">Connect this school's own Canva account and turn designs into courses.</p>
        </div>
        {s?.connected && <Button variant="outline" size="sm" className="gap-1" onClick={() => disconnect.mutate(scope)} disabled={disconnect.isPending}><Unplug className="h-4 w-4" />Disconnect{s.displayName ? ` ${s.displayName}` : ""}</Button>}
      </div>

      {status.error && <p className="text-sm text-destructive">{status.error.message}</p>}
      {s && !s.configured && (
        <Card className="border-amber-200 bg-amber-50/50"><CardContent className="py-4 text-sm space-y-1">
          <p className="font-medium">Canva needs a one-time platform setup.</p>
          <p className="text-muted-foreground">The Course360™ owner creates a Canva Connect integration, adds the redirect URL <code className="bg-muted px-1 rounded">{s.redirectUri}</code>, and sets CANVA_CLIENT_ID and CANVA_CLIENT_SECRET. After that, every school connects its own Canva account here.</p>
        </CardContent></Card>
      )}
      {s?.configured && !s.connected && (
        <Card><CardHeader><CardTitle className="text-base">Connect Canva</CardTitle><CardDescription>You'll sign in to Canva and allow Course360™ to read your designs. Only this school uses the connection.</CardDescription></CardHeader>
          <CardContent><Button onClick={() => connect.mutate({ ...scope, returnUrl: `${window.location.origin}/integrations/canva` })} disabled={connect.isPending}>{connect.isPending ? "Opening Canva…" : "Connect Canva"}</Button></CardContent>
        </Card>
      )}
      {s?.connected && (
        <>
          <form className="flex gap-2" onSubmit={e => { e.preventDefault(); setCursor(undefined); setSearch(query); }}>
            <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input className="pl-9" placeholder="Search your Canva designs" value={query} onChange={e => setQuery(e.target.value)} /></div>
            <Button type="submit" variant="outline">Search</Button>
          </form>
          {designs.error && <p className="text-sm text-destructive">{designs.error.message}</p>}
          {designs.isLoading && !all.length && <p className="text-sm text-muted-foreground">Loading designs…</p>}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {all.map(d => (
              <Card key={d.id} className="overflow-hidden flex flex-col">
                <div className="aspect-video bg-muted">{d.thumbnailUrl && <img src={d.thumbnailUrl} alt="" className="w-full h-full object-cover" />}</div>
                <CardContent className="p-3 flex flex-col gap-2 flex-1">
                  <p className="text-sm font-medium line-clamp-2 flex-1">{d.title}</p>
                  {d.pageCount != null && <p className="text-xs text-muted-foreground">{d.pageCount} page{d.pageCount === 1 ? "" : "s"}</p>}
                  <Button size="sm" className="gap-1" onClick={() => { setPicked(d); setTitle(d.title); setMode("pages"); }}><Download className="h-4 w-4" />Import as course</Button>
                </CardContent>
              </Card>
            ))}
          </div>
          {designs.data?.continuation && <Button variant="outline" onClick={() => setCursor(designs.data!.continuation!)} disabled={designs.isFetching}>Load more</Button>}
        </>
      )}

      <Dialog open={!!picked} onOpenChange={open => { if (!open && !importDesign.isPending) setPicked(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Import “{picked?.title}”</DialogTitle><DialogDescription>Creates a new draft course. Nothing is shown to students until you publish it.</DialogDescription></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1"><Label>Course title</Label><Input value={title} onChange={e => setTitle(e.target.value)} /></div>
            <RadioGroup value={mode} onValueChange={v => setMode(v as typeof mode)} className="space-y-2">
              {MODES.map(m => (
                <label key={m.value} className="flex items-start gap-2 cursor-pointer"><RadioGroupItem value={m.value} className="mt-1" /><span><span className="text-sm font-medium">{m.label}</span><span className="block text-xs text-muted-foreground">{m.help}</span></span></label>
              ))}
            </RadioGroup>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPicked(null)} disabled={importDesign.isPending}>Cancel</Button>
            <Button disabled={!title.trim() || importDesign.isPending} onClick={() => picked && importDesign.mutate({ ...scope, designId: picked.id, title, mode })}>{importDesign.isPending ? "Importing… (up to a minute)" : "Import"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <p className="text-xs text-muted-foreground">Imported courses appear under <Link href="/lms/courses" className="underline">Courses</Link> as drafts.</p>
    </div>
  );
}
