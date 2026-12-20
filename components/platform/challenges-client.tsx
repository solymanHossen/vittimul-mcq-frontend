"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type {
  BattleMatch,
  Exam,
  FriendChallenge,
  QuestionOption,
  Subject,
  Topic,
} from "@/types/domain"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Progress } from "@/components/ui/progress"
import { Slider } from "@/components/ui/slider"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { ThumbsUp, Copy, Check, Swords, Trophy } from "lucide-react"

interface MnemonicItem {
  id: string
  questionId: string
  authorName: string
  content: string
  upvotesCount: number
  upvotedByMe: boolean
  status: string
}

interface ActiveBattleQuestion {
  id: string
  statement: string
  explanation: string
  options: QuestionOption[]
}

interface ActiveBattleState {
  battleId: string
  opponent: { name: string; handle: string }
  subjectName: string
  topicName: string
  questions: ActiveBattleQuestion[]
  currentIndex: number
  userScore: number
  opponentScore: number
  selectedKey: string | null
  finished: boolean
  recordedMatch?: BattleMatch
}

interface ChallengesClientProps {
  currentUserName?: string
}

const EMPTY_CHALLENGES: FriendChallenge[] = []
const EMPTY_EXAMS: Exam[] = []
const EMPTY_MNEMONICS: MnemonicItem[] = []
const EMPTY_MATCHES: BattleMatch[] = []
const EMPTY_SUBJECTS: Subject[] = []
const EMPTY_TOPICS: Topic[] = []

export function ChallengesClient({
  currentUserName = "You",
}: ChallengesClientProps) {
  const queryClient = useQueryClient()
  const [inviteCode, setInviteCode] = useState("")
  const [selectedExamIdState, setSelectedExamId] = useState("")
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  const [setupOpen, setSetupOpen] = useState(false)
  const [battleSubjectId, setBattleSubjectId] = useState("ALL")
  const [battlePart, setBattlePart] = useState("All Parts")
  const [battleTopicId, setBattleTopicId] = useState("ALL")
  const [battleQuestionCount, setBattleQuestionCount] = useState(15)
  const [matching, setMatching] = useState(false)
  const [activeBattle, setActiveBattle] = useState<ActiveBattleState | null>(
    null
  )

  const challengesQuery = useQuery({
    queryKey: queryKeys.challenges.all,
    queryFn: async ({ signal }) => {
      const res = await api.get<{ challenges: FriendChallenge[] }>(
        "/challenges",
        { signal }
      )
      return res.data.challenges ?? []
    },
  })

  const mnemonicsQuery = useQuery({
    queryKey: queryKeys.mnemonics.all,
    queryFn: async ({ signal }) => {
      const res = await api.get<{ mnemonics: MnemonicItem[] }>("/mnemonics", {
        signal,
      })
      return res.data.mnemonics ?? []
    },
  })

  const examsQuery = useQuery({
    queryKey: queryKeys.exams.list({}),
    queryFn: async ({ signal }) => {
      const res = await api.get<{ exams: Exam[] }>("/exams", { signal })
      return res.data.exams ?? []
    },
  })

  const battlesQuery = useQuery({
    queryKey: ["battles"] as const,
    queryFn: async ({ signal }) => {
      const res = await api.get<{ matches: BattleMatch[] }>("/battles", {
        signal,
      })
      return res.data.matches ?? []
    },
  })

  const curriculumQuery = useQuery({
    queryKey: queryKeys.curriculum.list({}),
    queryFn: async ({ signal }) => {
      const res = await api.get<{ subjects: Subject[]; topics: Topic[] }>(
        "/curriculum",
        { signal }
      )
      return res.data
    },
  })

  const challenges = challengesQuery.data ?? EMPTY_CHALLENGES
  const mnemonics = mnemonicsQuery.data ?? EMPTY_MNEMONICS
  const exams = examsQuery.data ?? EMPTY_EXAMS
  const matches = battlesQuery.data ?? EMPTY_MATCHES
  const subjects = curriculumQuery.data?.subjects ?? EMPTY_SUBJECTS
  const topics = curriculumQuery.data?.topics ?? EMPTY_TOPICS
  const selectedExamId = selectedExamIdState || exams[0]?.id || ""
  const loading =
    (challengesQuery.isPending && !challengesQuery.data) ||
    (examsQuery.isPending && !examsQuery.data)

  const reload = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.challenges.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.mnemonics.all }),
      queryClient.invalidateQueries({ queryKey: queryKeys.exams.all }),
      queryClient.invalidateQueries({ queryKey: ["battles"] }),
    ])
  }

  const filteredBattleTopics = useMemo(() => {
    if (battleSubjectId === "ALL") return topics
    return topics.filter((t) => t.subjectId === battleSubjectId)
  }, [topics, battleSubjectId])

  const startMatchmaking = async () => {
    setMatching(true)
    setError("")
    try {
      const { data } = await api.post<{
        battleId: string
        opponent: { name: string; handle: string }
        subjectName: string
        topicName: string
        questions: ActiveBattleQuestion[]
      }>("/battles", {
        action: "START",
        subjectId: battleSubjectId !== "ALL" ? battleSubjectId : undefined,
        topicId: battleTopicId !== "ALL" ? battleTopicId : undefined,
        questionCount: battleQuestionCount,
      })
      setSetupOpen(false)
      setActiveBattle({
        battleId: data.battleId,
        opponent: data.opponent,
        subjectName: data.subjectName,
        topicName: data.topicName,
        questions: data.questions,
        currentIndex: 0,
        userScore: 0,
        opponentScore: 0,
        selectedKey: null,
        finished: false,
      })
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to start matchmaking right now."
      )
    } finally {
      setMatching(false)
    }
  }

  const answerBattleQuestion = async (optionKey: string) => {
    if (!activeBattle || activeBattle.selectedKey || activeBattle.finished) {
      return
    }
    const q = activeBattle.questions[activeBattle.currentIndex]
    if (!q) return

    const correctOpt = q.options.find((o) => o.isCorrect)
    const userGotIt = correctOpt?.optionKey === optionKey
    const seed =
      (q.id.charCodeAt(q.id.length - 1) ?? 1) +
      (activeBattle.battleId.charCodeAt(activeBattle.battleId.length - 1) ??
        2) +
      activeBattle.currentIndex
    const opponentGotIt = seed % 3 !== 0

    const nextUserScore = activeBattle.userScore + (userGotIt ? 1 : 0)
    const nextOpponentScore =
      activeBattle.opponentScore + (opponentGotIt ? 1 : 0)
    const isLast =
      activeBattle.currentIndex >= activeBattle.questions.length - 1

    setActiveBattle({
      ...activeBattle,
      selectedKey: optionKey,
      userScore: nextUserScore,
      opponentScore: nextOpponentScore,
    })

    if (isLast) {
      try {
        const { data } = await api.post<{ match: BattleMatch }>("/battles", {
          action: "COMPLETE",
          opponentName: activeBattle.opponent.name,
          opponentHandle: activeBattle.opponent.handle,
          subjectName: activeBattle.subjectName,
          topicName: activeBattle.topicName,
          questionCount: activeBattle.questions.length,
          userScore: nextUserScore,
          opponentScore: nextOpponentScore,
        })
        setActiveBattle((prev) =>
          prev ? { ...prev, finished: true, recordedMatch: data.match } : null
        )
        queryClient.setQueryData<BattleMatch[]>(["battles"], (prev) => [
          data.match,
          ...(prev ?? []),
        ])
      } catch {
        setActiveBattle((prev) => (prev ? { ...prev, finished: true } : null))
      }
    }
  }

  const nextBattleQuestion = () => {
    setActiveBattle((prev) =>
      prev
        ? { ...prev, currentIndex: prev.currentIndex + 1, selectedKey: null }
        : null
    )
  }

  const createChallenge = async () => {
    if (!selectedExamId) return
    setCreating(true)
    setError("")
    setMessage("")
    try {
      const { data } = await api.post<{ challenge: FriendChallenge }>(
        "/challenges",
        { examId: selectedExamId }
      )
      setMessage(`Challenge created. Invite code: ${data.challenge.inviteCode}`)
      await reload()
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not create challenge."
      )
    } finally {
      setCreating(false)
    }
  }

  const joinChallenge = async () => {
    if (!inviteCode.trim()) return
    setError("")
    setMessage("")
    try {
      const { data } = await api.post<{ challenge: FriendChallenge }>(
        `/challenges/${encodeURIComponent(inviteCode.trim())}/join`
      )
      setMessage(`Joined challenge: ${data.challenge.examTitle}`)
      setInviteCode("")
      await reload()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not join room.")
    }
  }

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard?.writeText(code)
      setCopiedCode(code)
      setTimeout(() => setCopiedCode(null), 1500)
    } catch {
      // Clipboard unavailable
    }
  }

  const toggleVote = async (id: string) => {
    await api.post(`/mnemonics/${id}/vote`)
    await reload()
  }

  if (loading) {
    return (
      <div className="flex flex-col gap-6" aria-label="Loading challenges">
        <Skeleton className="h-56 w-full rounded-3xl" />
        <Skeleton className="h-44 w-full rounded-3xl" />
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-6 sm:gap-8">
      <PageHeader title="Battle Arena" />
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {message && (
        <Alert className="bg-secondary text-foreground">
          <AlertDescription className="font-medium">{message}</AlertDescription>
        </Alert>
      )}

      {/* 1v1 Live Battle Arena Stage + Recent Matches */}
      <section className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        <Card className="min-w-0 border-border/50 xl:col-span-8">
          <CardHeader>
            <CardTitle>1v1 Battle</CardTitle>
          </CardHeader>
          <CardContent>
            {activeBattle ? (
              activeBattle.finished ? (
                <div className="flex flex-col items-center gap-5 py-4 text-center">
                  <Badge
                    variant="default"
                    className="rounded-full px-4 py-1 text-xs"
                  >
                    {activeBattle.userScore > activeBattle.opponentScore
                      ? "VICTORY"
                      : activeBattle.userScore < activeBattle.opponentScore
                        ? "DEFEAT"
                        : "DRAW"}
                  </Badge>
                  <h2 className="text-3xl font-medium tracking-tight">
                    {activeBattle.userScore} — {activeBattle.opponentScore}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {currentUserName} vs {activeBattle.opponent.name} ·{" "}
                    {activeBattle.subjectName}
                    {activeBattle.recordedMatch
                      ? ` · +${activeBattle.recordedMatch.xpEarned} XP earned`
                      : ""}
                  </p>
                  <div className="flex flex-wrap justify-center gap-3">
                    <Button
                      className="rounded-full"
                      onClick={() => {
                        setActiveBattle(null)
                        setSetupOpen(true)
                      }}
                    >
                      Play Again
                    </Button>
                    <Button
                      variant="outline"
                      className="rounded-full"
                      onClick={() => setActiveBattle(null)}
                    >
                      Back to Arena
                    </Button>
                  </div>
                </div>
              ) : (
                (() => {
                  const q = activeBattle.questions[activeBattle.currentIndex]
                  if (!q) return null
                  const progressPct = Math.round(
                    ((activeBattle.currentIndex + 1) /
                      activeBattle.questions.length) *
                      100
                  )
                  return (
                    <div className="flex flex-col gap-5">
                      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-secondary/50 px-4 py-4 text-sm">
                        <div>
                          <p className="font-medium text-foreground">
                            {currentUserName}
                          </p>
                          <p className="font-mono text-xs text-muted-foreground">
                            Score: {activeBattle.userScore}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className="rounded-full font-mono"
                        >
                          Q{activeBattle.currentIndex + 1}/
                          {activeBattle.questions.length}
                        </Badge>
                        <div className="text-right">
                          <p className="font-medium text-foreground">
                            {activeBattle.opponent.name}
                          </p>
                          <p className="font-mono text-xs text-muted-foreground">
                            Score: {activeBattle.opponentScore}
                          </p>
                        </div>
                      </div>

                      <Progress value={progressPct} label="Battle progress" />

                      <p className="text-lg leading-relaxed wrap-anywhere text-pretty font-medium text-foreground">
                        {q.statement}
                      </p>

                      <div className="grid grid-cols-1 gap-3 2xl:grid-cols-2">
                        {q.options.map((opt) => {
                          const isSelected =
                            activeBattle.selectedKey === opt.optionKey
                          const revealed = Boolean(activeBattle.selectedKey)
                          return (
                            <Button
                              key={opt.optionKey}
                              type="button"
                              variant={
                                revealed && opt.isCorrect
                                  ? "default"
                                  : isSelected
                                    ? "destructive"
                                    : "outline"
                              }
                              disabled={revealed}
                              onClick={() =>
                                void answerBattleQuestion(opt.optionKey)
                              }
                              className="h-auto min-h-14 justify-start gap-3 rounded-2xl px-5 py-4 text-left whitespace-normal"
                            >
                              <span className="font-mono text-xs font-medium">
                                {opt.optionKey}.
                              </span>
                              <span>{opt.label}</span>
                            </Button>
                          )
                        })}
                      </div>

                      {activeBattle.selectedKey && (
                        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-border bg-secondary/40 p-4 sm:flex-row sm:items-center">
                          <SafeRichText
                            as="p"
                            className="text-sm leading-relaxed wrap-anywhere text-pretty text-muted-foreground"
                            content={q.explanation}
                          />
                          <Button
                            size="sm"
                            className="shrink-0 rounded-full"
                            onClick={nextBattleQuestion}
                          >
                            Next Question
                          </Button>
                        </div>
                      )}
                    </div>
                  )
                })()
              )
            ) : (
              <div className="flex min-h-32 items-center">
                <Button
                  type="button"
                  size="lg"
                  onClick={() => setSetupOpen(true)}
                >
                  <Swords data-icon="inline-start" />
                  Start Matchmaking
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0 border-border/50 xl:col-span-4">
          <CardHeader>
            <CardTitle className="text-base font-medium">
              Recent Matches
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {matches.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Trophy className="mb-2 size-6 text-muted-foreground" />
                <p className="text-sm font-medium text-foreground">
                  No recent matches
                </p>
              </div>
            ) : (
              matches.slice(0, 5).map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-secondary/40 px-3.5 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      vs {m.opponentName}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {m.subjectName} · {m.userScore}-{m.opponentScore}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge
                      variant={m.outcome === "WIN" ? "default" : "outline"}
                      className="rounded-full text-xs"
                    >
                      {m.outcome}
                    </Badge>
                    <span className="font-mono text-xs text-muted-foreground">
                      +{m.xpEarned}
                    </span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </section>

      {/* Friend Challenge Rooms */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Card className="border-border/50">
          <CardHeader>
            <CardTitle>Join by Invite Code</CardTitle>
          </CardHeader>
          <CardContent className="flex min-w-0 flex-col gap-3 2xl:flex-row">
            <Input
              placeholder="e.g. BCS47LIVE"
              aria-label="Challenge invite code"
              className="rounded-full"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
            />
            <Button
              onClick={() => void joinChallenge()}
              className="w-full rounded-full sm:w-auto"
            >
              Join Room
            </Button>
          </CardContent>
        </Card>

        <Card className="border-border/50">
          <CardHeader>
            <CardTitle>Create Challenge Room</CardTitle>
          </CardHeader>
          <CardContent className="flex min-w-0 flex-col gap-3 2xl:flex-row">
            <Select value={selectedExamId} onValueChange={setSelectedExamId}>
              <SelectTrigger
                aria-label="Select exam for challenge"
                className="h-11 w-full flex-1 rounded-full"
              >
                <SelectValue placeholder="Choose an exam" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {exams.map((exam) => (
                    <SelectItem key={exam.id} value={exam.id}>
                      {exam.title}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <Button
              onClick={() => void createChallenge()}
              disabled={creating || !selectedExamId}
              className="w-full rounded-full sm:w-auto"
            >
              {creating ? "Creating..." : "Create"}
            </Button>
          </CardContent>
        </Card>
      </div>

      {challenges.length > 0 && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {challenges.map((c) => (
            <Card key={c.id} className="border-border/50">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="default" className="rounded-full font-mono">
                      {c.inviteCode}
                    </Badge>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => void copyCode(c.inviteCode)}
                      aria-label={`Copy invite code ${c.inviteCode}`}
                      className="size-8 rounded-full"
                    >
                      {copiedCode === c.inviteCode ? (
                        <Check className="size-4" />
                      ) : (
                        <Copy className="size-4" />
                      )}
                    </Button>
                  </div>
                  <Badge
                    variant={c.status === "OPEN" ? "secondary" : "outline"}
                    className="rounded-full"
                  >
                    {c.status}
                  </Badge>
                </div>
                <CardTitle className="pt-2">{c.examTitle}</CardTitle>
                <CardDescription>
                  Host: {c.hostName} · {c.entries.length} submitted
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                {c.entries.slice(0, 3).map((e, idx) => (
                  <div
                    key={e.userId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-secondary/60 px-4 py-3 text-sm"
                  >
                    <span className="font-medium">
                      #{idx + 1} {e.displayName}
                    </span>
                    <span className="font-mono font-medium text-foreground">
                      {formatCentiMarks(e.finalScoreCenti)} pts
                    </span>
                  </div>
                ))}
                {c.status === "OPEN" && (
                  <Button
                    asChild
                    size="lg"
                    className="mt-1 w-full rounded-full"
                  >
                    <Link href={`/exams/${c.examId}?challengeId=${c.id}`}>
                      Compete Now
                    </Link>
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Community Mnemonics Vault */}
      {mnemonics.length > 0 && (
        <Card className="border-border/50">
          <CardHeader>
            <CardTitle>Community Mnemonics</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {mnemonics.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-border/60 p-5"
              >
                <div className="flex flex-col gap-2">
                  <p className="text-base leading-relaxed text-foreground">
                    {m.content}
                  </p>
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span>By {m.authorName}</span>
                    <Badge variant="outline">{m.status}</Badge>
                  </div>
                </div>
                <Button
                  variant={m.upvotedByMe ? "default" : "outline"}
                  aria-label={`Upvote mnemonic by ${m.authorName}`}
                  onClick={() => void toggleVote(m.id)}
                  className="shrink-0 rounded-full"
                >
                  <ThumbsUp data-icon="inline-start" />
                  {m.upvotesCount}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Battle setup */}
      <Dialog open={setupOpen} onOpenChange={setSetupOpen}>
        <DialogContent className="rounded-3xl sm:max-w-md">
          <DialogHeader>
            <DialogTitle>1v1 Battle Matchmaking</DialogTitle>
          </DialogHeader>

          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label className="text-sm">Subject Selection</Label>
                <Select
                  value={battleSubjectId}
                  onValueChange={(v) => {
                    setBattleSubjectId(v)
                    setBattleTopicId("ALL")
                  }}
                >
                  <SelectTrigger className="h-10 w-full rounded-full text-xs">
                    <SelectValue placeholder="All Subjects" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="ALL">All Subjects</SelectItem>
                      {subjects.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label className="text-sm">Subject Part</Label>
                <Select value={battlePart} onValueChange={setBattlePart}>
                  <SelectTrigger className="h-10 w-full rounded-full text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="All Parts">All Parts</SelectItem>
                      <SelectItem value="1st Paper">1st Paper</SelectItem>
                      <SelectItem value="2nd Paper">2nd Paper</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label className="text-sm">Chapter / Topic</Label>
              <Select value={battleTopicId} onValueChange={setBattleTopicId}>
                <SelectTrigger className="h-10 w-full rounded-full text-xs">
                  <SelectValue placeholder="All Chapters" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="ALL">All Chapters</SelectItem>
                    {filteredBattleTopics.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-2.5 pt-1">
              <div className="flex items-center justify-between text-xs">
                <Label className="text-sm">Number of Questions</Label>
                <span className="font-mono text-base font-medium text-foreground">
                  {battleQuestionCount}
                </span>
              </div>
              <Slider
                min={5}
                max={100}
                step={5}
                value={[battleQuestionCount]}
                onValueChange={(vals) => setBattleQuestionCount(vals[0] ?? 15)}
              />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>5</span>
                <span>100</span>
              </div>
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              size="lg"
              className="h-11 w-full rounded-full font-medium"
              disabled={matching}
              onClick={() => void startMatchmaking()}
            >
              {matching ? "Finding Opponent..." : "Start Matchmaking"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
