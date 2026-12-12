import { useEffect, useState, type ReactNode } from "react";
import { useParams } from "wouter";
import { Clock3, Gamepad2, Trophy, Users } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type SavedPlayer = { participantId: number; participantToken: string };

/** The player's seat survives a page refresh (joining is only open in the lobby). */
function playerStorageKey(joinCode: string) {
  return `teach-game-player:${joinCode.toUpperCase()}`;
}
function loadPlayer(joinCode: string): SavedPlayer | null {
  try {
    const raw = sessionStorage.getItem(playerStorageKey(joinCode));
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed.participantId === "number" && typeof parsed.participantToken === "string" ? parsed : null;
  } catch { return null; }
}

function useSecondsLeft(startedAt: string | null | undefined, limitSeconds: number | null | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!startedAt || !limitSeconds) return;
    const timer = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(timer);
  }, [startedAt, limitSeconds]);
  if (!startedAt || !limitSeconds) return null;
  return Math.max(0, Math.ceil((new Date(startedAt).getTime() + limitSeconds * 1000 - now) / 1000));
}

export default function TeachGamePlayPage() {
  const { joinCode = "" } = useParams<{ joinCode: string }>();
  const [displayName, setDisplayName] = useState("");
  const [player, setPlayer] = useState<SavedPlayer | null>(() => loadPlayer(joinCode));
  const [answeredQuestionId, setAnsweredQuestionId] = useState<number | null>(null);
  const { data, isLoading } = trpc.teachGames.getPublicSession.useQuery(
    { joinCode, participantToken: player?.participantToken },
    { enabled: Boolean(joinCode), refetchInterval: 1_000, retry: false },
  );
  const joinSession = trpc.teachGames.joinSession.useMutation({
    onSuccess: (result) => {
      const saved = { participantId: result.participantId, participantToken: result.participantToken };
      try { sessionStorage.setItem(playerStorageKey(joinCode), JSON.stringify(saved)); } catch { /* private mode */ }
      setPlayer(saved);
      toast.success("You joined the game");
    },
    onError: (error) => toast.error(error.message),
  });
  const submitAnswer = trpc.teachGames.submitAnswer.useMutation({
    onSuccess: (result) => { if (!result.accepted) toast.message("Your first answer was already recorded."); },
    onError: (error) => toast.error(error.message),
  });
  useEffect(() => { setAnsweredQuestionId(null); }, [data?.question?.id]);
  // A saved seat from an earlier game with the same code no longer exists: start over.
  useEffect(() => {
    if (player && data && !data.me) {
      try { sessionStorage.removeItem(playerStorageKey(joinCode)); } catch { /* ignore */ }
      setPlayer(null);
    }
  }, [player, data, joinCode]);
  const secondsLeft = useSecondsLeft(data?.session.questionStartedAt, data?.question?.timeLimitSeconds);

  if (isLoading) return <div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Opening Teach game…</div>;
  if (!data) return <div className="flex min-h-screen items-center justify-center p-4"><Card className="w-full max-w-md"><CardContent className="py-12 text-center"><Gamepad2 className="mx-auto h-10 w-10 text-[var(--org-primary)]" /><h1 className="mt-4 text-lg font-semibold">Game not found</h1><p className="mt-1 text-sm text-muted-foreground">Check the join code with the game host.</p></CardContent></Card></div>;
  const { session, game, question, me, leaderboard } = data;
  const timeUp = secondsLeft === 0;

  let body: ReactNode;
  if (!player || !me) {
    body = session.status !== "lobby"
      ? <Card><CardContent className="py-12 text-center"><Users className="mx-auto h-9 w-9 text-[var(--org-primary)]" /><h2 className="mt-4 font-semibold">This game has already started</h2><p className="mt-1 text-sm text-muted-foreground">Ask the host to open a new game to join.</p></CardContent></Card>
      : <Card><CardHeader><CardTitle>Join the lobby</CardTitle><CardDescription>{session.participantCount} participant{session.participantCount === 1 ? "" : "s"} waiting</CardDescription></CardHeader><CardContent className="space-y-4"><div className="space-y-2"><Label htmlFor="participant-name">Display name {session.allowAnonymous ? "(optional)" : ""}</Label><Input id="participant-name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder={session.allowAnonymous ? "Leave blank for an automatic name" : "Your display name"} /></div><Button className="w-full org-primary-button" disabled={joinSession.isPending || (!session.allowAnonymous && !displayName.trim())} onClick={() => joinSession.mutate({ joinCode, displayName: displayName.trim() || undefined })}>Join game</Button></CardContent></Card>;
  } else if (session.status === "lobby") {
    body = <Card><CardContent className="py-12 text-center"><Users className="mx-auto h-9 w-9 text-[var(--org-primary)]" /><h2 className="mt-4 font-semibold">You are in the lobby, {me.displayName}</h2><p className="mt-1 text-sm text-muted-foreground">{session.participantCount} player{session.participantCount === 1 ? "" : "s"} so far. The host will start the game shortly.</p></CardContent></Card>;
  } else if (session.status === "ended") {
    body = <Card><CardContent className="space-y-4 py-10 text-center"><Trophy className="mx-auto h-10 w-10 text-[var(--org-primary)]" /><div><h2 className="font-semibold">Game complete</h2><p className="mt-1 text-sm text-muted-foreground">You scored <strong className="text-[var(--org-primary)]">{me.totalScore}</strong> points{me.finalRank ? ` and finished #${me.finalRank}` : ""}.</p></div>{leaderboard && leaderboard.length > 0 && <div className="mx-auto max-w-sm space-y-2 text-left">{leaderboard.map((row, index) => <div key={index} className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"><span><span className="mr-2 text-muted-foreground">{index + 1}</span>{row.displayName}</span><strong className="text-[var(--org-primary)]">{row.totalScore}</strong></div>)}</div>}</CardContent></Card>;
  } else if (question) {
    const answered = answeredQuestionId === question.id;
    body = <Card><CardHeader><div className="flex items-center justify-between gap-3"><CardDescription>Question {session.questionNumber} of {session.totalQuestions}</CardDescription>{secondsLeft !== null && <span className={`inline-flex items-center gap-1 text-sm font-semibold ${secondsLeft <= 5 ? "text-destructive" : "text-[var(--org-primary)]"}`}><Clock3 className="h-4 w-4" />{secondsLeft}s</span>}</div><CardTitle className="text-xl leading-snug">{question.question}</CardTitle></CardHeader><CardContent className="space-y-3">{question.mediaUrl && (question.mediaType === "image" || question.mediaType === "gif") && <img src={question.mediaUrl} alt="Question media" className="max-h-72 w-full rounded-xl object-contain" />}{question.mediaUrl && question.mediaType === "video" && <video src={question.mediaUrl} controls className="max-h-72 w-full rounded-xl" />}{question.options.map((option: string, index: number) => <Button key={index} variant="outline" disabled={answered || timeUp || submitAnswer.isPending} className="h-auto w-full justify-start whitespace-normal py-3 text-left hover:border-[color-mix(in_srgb,var(--org-primary)_35%,transparent)] hover:bg-[color-mix(in_srgb,var(--org-primary)_10%,transparent)]" onClick={() => { setAnsweredQuestionId(question.id); submitAnswer.mutate({ sessionId: session.id, participantId: player.participantId, participantToken: player.participantToken, questionId: question.id, selectedAnswer: index }); }}><span className="mr-3 font-semibold text-[var(--org-primary)]">{String.fromCharCode(65 + index)}</span>{option}</Button>)}{answered ? <p className="pt-2 text-center text-sm text-muted-foreground">Answer recorded. Waiting for the next question…</p> : timeUp ? <p className="pt-2 text-center text-sm text-muted-foreground">Time's up. Waiting for the next question…</p> : null}<p className="text-center text-xs text-muted-foreground">Your score: {me.totalScore}</p></CardContent></Card>;
  } else {
    body = <Card><CardContent className="py-12 text-center text-sm text-muted-foreground">Waiting for the next question…</CardContent></Card>;
  }

  return <main className="min-h-screen bg-[color-mix(in_srgb,var(--org-primary)_6%,transparent)] p-4 sm:p-8"><div className="mx-auto max-w-2xl space-y-6"><div className="text-center"><Gamepad2 className="mx-auto h-9 w-9 text-[var(--org-primary)]" /><h1 className="mt-3 text-2xl font-bold">{game?.title ?? "Teach Game"}</h1><p className="mt-1 text-sm text-muted-foreground">Live knowledge game</p></div>{body}</div></main>;
}
