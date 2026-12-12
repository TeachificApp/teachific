import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/hooks/useAuth";
import { getLoginUrl } from "@/const";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";
import { CheckCircle, Loader2, ShoppingCart, Users } from "lucide-react";

const money = (value: number) => value.toLocaleString(undefined, { style: "currency", currency: "USD" });

/** Public page on a school's site where a group admin signs up their group. */
export default function GroupSignupPage() {
  const { user, loading: authLoading } = useAuth();
  const { data: page, isLoading } = trpc.groupSeats.signup.page.useQuery();
  const [form, setForm] = useState({ groupName: "", organizationName: "", contactPhone: "", website: "", seats: 5, notes: "" });
  const [courseIds, setCourseIds] = useState<number[]>([]);
  const [done, setDone] = useState<null | "active" | "pending">(null);
  const submit = trpc.groupSeats.signup.submit.useMutation({
    onSuccess: (res) => setDone(res.status as "active" | "pending"),
    onError: (e) => toast.error(e.message),
  });
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [key]: key === "seats" ? Number(e.target.value) : e.target.value });

  if (isLoading || authLoading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  if (!page) return null;

  if (done) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
        <Card className="max-w-md w-full text-center">
          <CardHeader>
            <CheckCircle className="h-10 w-10 text-emerald-600 mx-auto" />
            <CardTitle>{done === "active" ? "Your group is ready" : "Thanks, your request is in"}</CardTitle>
            <CardDescription>
              {done === "active"
                ? "You're the group admin. Go to My Team to hand out seats."
                : `${page.schoolName} will review your group and email you when it's approved.`}
            </CardDescription>
          </CardHeader>
          <CardContent><Button className="w-full" onClick={() => { window.location.href = "/my-team"; }}>Go to My Team</Button></CardContent>
        </Card>
      </div>
    );
  }

  const offers = page.teamOffers ?? [];
  return (
    <div className="min-h-screen bg-muted/30">
      <div className="max-w-3xl mx-auto p-4 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <Users className="h-10 w-10 text-primary mx-auto" />
          <h1 className="text-3xl font-bold">{page.headline}</h1>
          <p className="text-muted-foreground max-w-xl mx-auto whitespace-pre-line">{page.description}</p>
        </div>

        {offers.length > 0 && (
          <Card>
            <CardHeader><CardTitle className="text-lg">Buy seats for your team</CardTitle><CardDescription>Pay once for the whole group. You become the group admin and hand out the seats you bought.</CardDescription></CardHeader>
            <CardContent className="space-y-2">
              {offers.map((offer: any) => (
                <div key={offer.optionId} className="flex flex-wrap items-center gap-3 rounded-md border p-3">
                  <div className="flex-1 min-w-[200px]">
                    <p className="font-medium">{offer.courseTitle}</p>
                    <p className="text-xs text-muted-foreground">
                      {offer.label} · {offer.minSeats ?? 2}–{offer.maxSeats ?? 100} seats
                      {offer.perSeatPrice != null ? ` · ${money(offer.perSeatPrice)} per seat` : offer.price ? ` · ${money(offer.price)}` : ""}
                    </p>
                  </div>
                  <Button size="sm" onClick={() => { window.location.href = offer.checkoutPath; }}><ShoppingCart className="h-4 w-4 mr-1" /> Buy seats</Button>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {!page.available ? (
          offers.length === 0 && <Card><CardContent className="py-10 text-center text-muted-foreground">Group sign-up isn't open at {page.schoolName} right now. Please contact the school.</CardContent></Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">{offers.length ? "Or request seats" : "Request seats for your group"}</CardTitle>
              <CardDescription>{page.autoApprove ? "Your group is set up as soon as you send this." : `${page.schoolName} reviews each request and emails you when it's approved.`}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {!user ? (
                <div className="text-center space-y-3 py-4">
                  <p className="text-sm text-muted-foreground">Sign in or create an account first. You'll be the group admin.</p>
                  <Button onClick={() => { window.location.href = getLoginUrl("/group-signup"); }}>Sign in to continue</Button>
                </div>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">Signed in as {user.email}. You'll be the group admin.</p>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5"><Label>Group name</Label><Input value={form.groupName} onChange={set("groupName")} placeholder="e.g. Riverside Clinic team" /></div>
                    <div className="space-y-1.5"><Label>Organization</Label><Input value={form.organizationName} onChange={set("organizationName")} /></div>
                    <div className="space-y-1.5"><Label>Phone</Label><Input value={form.contactPhone} onChange={set("contactPhone")} /></div>
                    <div className="space-y-1.5"><Label>Website</Label><Input value={form.website} onChange={set("website")} /></div>
                  </div>
                  <div className="space-y-1.5 max-w-[220px]">
                    <Label>How many seats? (up to {page.maxSeats})</Label>
                    <Input type="number" min={1} max={page.maxSeats} value={form.seats} onChange={set("seats")} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Courses</Label>
                    <div className="rounded-md border divide-y">
                      {page.courses.map((course: any) => (
                        <label key={course.id} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer">
                          <Checkbox checked={courseIds.includes(course.id)} onCheckedChange={(checked) => setCourseIds(checked ? [...courseIds, course.id] : courseIds.filter((id) => id !== course.id))} />
                          {course.title}
                        </label>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5"><Label>Anything the school should know?</Label><Textarea rows={3} value={form.notes} onChange={set("notes")} /></div>
                  <Button
                    className="w-full"
                    disabled={!form.groupName.trim() || form.seats < 1 || form.seats > page.maxSeats || !courseIds.length || submit.isPending}
                    onClick={() => submit.mutate({ ...form, courseIds, organizationName: form.organizationName || undefined, contactPhone: form.contactPhone || undefined, website: form.website || undefined, notes: form.notes || undefined })}
                  >{submit.isPending ? "Sending…" : page.autoApprove ? "Create my group" : "Send request"}</Button>
                </>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
