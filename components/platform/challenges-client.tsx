"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn } from "@/lib/utils"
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
import { StatCard } from "@/components/ui/stat-card"
import { EmptyState } from "@/components/ui/empty-state"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { Slider } from "@/components/ui/slider"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ArrowRight,
  BookMarked,
  Check,
  Copy,
  Flame,
  Hash,
  Plus,
  Swords,
  ThumbsUp,
  Trophy,
  Users,
  Zap,
} from "lucide-react"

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
  const [joining, setJoining] = useState(false)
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

  const battleSummary = useMemo(() => {
    const wins = matches.filter((m) => m.outcome === "WIN").length
    const xp = matches.reduce((sum, m) => sum + (m.xpEarned ?? 0), 0)
    const openRooms = challenges.filter((c) => c.status === "OPEN").length
    const winRate =
      matches.length > 0 ? Math.round((wins / matches.length) * 100) : 0
    return { wins, xp, openRooms, winRate }
  }, [matches, challenges])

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
    if (!inviteCode.trim() || joining) return
    setJoining(true)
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
    } finally {
      setJoining(false)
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
      <div
        className="flex flex-col gap-3"
        role="status"
        aria-label="Loading challenges"
        aria-busy="true"
      >
        <div className="flex items-center gap-3">
          <Skeleton className="size-11 rounded-lg" />
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-6 w-44 rounded-sm" />
            <Skeleton className="h-4 w-64 rounded-sm" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-18 rounded-lg" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
          <Skeleton className="h-56 rounded-lg xl:col-span-8" />
          <Skeleton className="h-56 rounded-lg xl:col-span-4" />
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <PageHeader
        title="Battle Arena"
        subtitle="১ বনাম ১ লাইভ কুইজ, ফ্রেন্ড চ্যালেঞ্জ রুম ও কমিউনিটি শর্টকাট নোট"
        icon={<Swords strokeWidth={2.2} />}
        badge={
          <Badge
            variant="outline"
            className="rounded-sm border-primary/25 bg-accent text-xs font-extrabold text-accent-text"
          >
            LIVE 1v1
          </Badge>
        }
        actions={
          <Button
            type="button"
            size="sm"
            className="h-9 rounded-md px-3.5 text-sm font-extrabold"
            onClick={() => setSetupOpen(true)}
          >
            <Swords data-icon="inline-start" aria-hidden="true" />
            Quick Battle
          </Button>
        }
      />

      {error && (
        <Alert variant="destructive" role="alert" className="rounded-lg">
          <AlertDescription className="font-bold">{error}</AlertDescription>
        </Alert>
      )}
      {message && (
        <Alert className="rounded-lg border-success/30 bg-success-subtle text-foreground">
          <AlertDescription className="font-bold text-success">
            {message}
          </AlertDescription>
        </Alert>
      )}

      {/* Compact Battle KPI Row */}
      <section
        aria-label="Battle statistics"
        className="grid grid-cols-2 gap-2.5 xl:grid-cols-4"
      >
        <StatCard
          label="Matches Played"
          value={matches.length}
          icon={<Swords />}
          tone="primary"
        />
        <StatCard
          label="Battles Won"
          value={battleSummary.wins}
          hint={
            matches.length > 0 ? `${battleSummary.winRate}% win rate` : "Play 1v1"
          }
          icon={<Trophy />}
          tone="warning"
        />
        <StatCard
          label="Battle XP"
          value={battleSummary.xp.toLocaleString()}
          unit="XP"
          icon={<Zap />}
          tone="success"
        />
        <StatCard
          label="Open Rooms"
          value={battleSummary.openRooms}
          icon={<Users />}
          tone="default"
        />
      </section>

      {/* 1v1 Live Battle Arena Stage + Recent Matches */}
      <section className="grid grid-cols-1 items-start gap-3 xl:grid-cols-12">
        <Card className="min-w-0 rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs xl:col-span-8">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 px-3.5 sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                <Swords className="size-4" strokeWidth={2.2} aria-hidden="true" />
              </span>
              <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
                1v1 Battle
              </CardTitle>
            </div>
            {activeBattle && !activeBattle.finished && (
              <CardAction className="self-center">
                <Badge
                  variant="outline"
                  className="rounded-sm border-primary/25 bg-accent font-mono text-xs font-extrabold text-accent-text tabular-nums"
                >
                  Q{activeBattle.currentIndex + 1}/
                  {activeBattle.questions.length}
                </Badge>
              </CardAction>
            )}
          </CardHeader>
          <CardContent className="px-3.5 sm:px-4">
            {activeBattle ? (
              activeBattle.finished ? (
                <div className="flex flex-col items-center gap-3.5 rounded-md border border-border bg-muted/30 px-4 py-5 text-center">
                  <Badge
                    variant={
                      activeBattle.userScore > activeBattle.opponentScore
                        ? "success"
                        : activeBattle.userScore < activeBattle.opponentScore
                          ? "destructive"
                          : "warning"
                    }
                    className="rounded-sm px-2.5 py-0.5 text-xs font-extrabold"
                  >
                    {activeBattle.userScore > activeBattle.opponentScore
                      ? "VICTORY"
                      : activeBattle.userScore < activeBattle.opponentScore
                        ? "DEFEAT"
                        : "DRAW"}
                  </Badge>
                  <h2 className="font-display text-3xl font-extrabold tracking-tight text-foreground tabular-nums">
                    {activeBattle.userScore} — {activeBattle.opponentScore}
                  </h2>
                  <p className="text-sm font-bold text-muted-foreground">
                    {currentUserName} vs {activeBattle.opponent.name} ·{" "}
                    {activeBattle.subjectName}
                    {activeBattle.recordedMatch
                      ? ` · +${activeBattle.recordedMatch.xpEarned} XP earned`
                      : ""}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-1">
                    <Button
                      size="sm"
                      className="rounded-md font-extrabold"
                      onClick={() => {
                        setActiveBattle(null)
                        setSetupOpen(true)
                      }}
                    >
                      <Swords data-icon="inline-start" aria-hidden="true" />
                      Play Again
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-md font-bold"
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
                    <div className="flex flex-col gap-3">
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-muted/40 px-3.5 py-2.5 text-sm">
                        <div className="min-w-0">
                          <p className="truncate font-extrabold text-foreground">
                            {currentUserName}
                          </p>
                          <p className="font-mono text-xs font-bold text-accent-text tabular-nums">
                            Score: {activeBattle.userScore}
                          </p>
                        </div>
                        <Badge
                          variant="outline"
                          className="rounded-sm border-border bg-surface-elevated font-mono text-xs font-extrabold tabular-nums"
                        >
                          {activeBattle.subjectName}
                        </Badge>
                        <div className="min-w-0 text-right">
                          <p className="truncate font-extrabold text-foreground">
                            {activeBattle.opponent.name}
                          </p>
                          <p className="font-mono text-xs font-bold text-muted-foreground tabular-nums">
                            Score: {activeBattle.opponentScore}
                          </p>
                        </div>
                      </div>

                      <Progress
                        value={progressPct}
                        label="Battle progress"
                        className="h-1.5 rounded-sm"
                      />

                      <p className="text-base leading-relaxed font-bold wrap-anywhere text-pretty text-foreground sm:text-lg">
                        {q.statement}
                      </p>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {q.options.map((opt) => {
                          const isSelected =
                            activeBattle.selectedKey === opt.optionKey
                          const revealed = Boolean(activeBattle.selectedKey)
                          const isCorrectRevealed = revealed && opt.isCorrect
                          const isWrongSelected =
                            revealed && isSelected && !opt.isCorrect

                          return (
                            <Button
                              key={opt.optionKey}
                              type="button"
                              variant="outline"
                              disabled={revealed}
                              onClick={() =>
                                void answerBattleQuestion(opt.optionKey)
                              }
                              className={cn(
                                "h-auto min-h-12 justify-start gap-2.5 rounded-md border px-3.5 py-2.5 text-left font-bold whitespace-normal transition-[background-color,border-color] duration-150 ease-out",
                                isCorrectRevealed
                                  ? "border-success/50 bg-success-subtle text-success opacity-100"
                                  : isWrongSelected
                                    ? "border-destructive/50 bg-destructive-subtle text-destructive-text opacity-100"
                                    : "border-border bg-surface-elevated text-foreground hover:border-primary/40 hover:bg-muted/40"
                              )}
                            >
                              <span className="flex size-6 shrink-0 items-center justify-center rounded-sm bg-muted font-mono text-xs font-extrabold text-foreground">
                                {opt.optionKey}
                              </span>
                              <span className="leading-snug">{opt.label}</span>
                            </Button>
                          )
                        })}
                      </div>

                      {activeBattle.selectedKey && (
                        <div className="flex flex-col items-start justify-between gap-2.5 rounded-md border border-border bg-muted/35 p-3 sm:flex-row sm:items-center">
                          <SafeRichText
                            as="p"
                            className="text-sm leading-relaxed font-medium wrap-anywhere text-pretty text-muted-foreground"
                            content={q.explanation}
                          />
                          <Button
                            size="sm"
                            className="shrink-0 rounded-md font-extrabold"
                            onClick={nextBattleQuestion}
                          >
                            Next Question
                            <ArrowRight
                              data-icon="inline-end"
                              aria-hidden="true"
                            />
                          </Button>
                        </div>
                      )}
                    </div>
                  )
                })()
              )
            ) : (
              <div className="flex flex-col justify-between gap-3 rounded-md border border-border border-l-4 border-l-primary bg-muted/30 p-3.5 sm:flex-row sm:items-center">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                    <Flame className="size-4.5" strokeWidth={2.2} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-foreground sm:text-base">
                      Ready for a Head-to-Head Sprint?
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-muted-foreground sm:text-sm">
                      বিষয় ও প্রশ্নের সংখ্যা বেছে নিয়ে তাৎক্ষণিক ১ বনাম ১ কুইজ শুরু করো এবং XP অর্জন করো।
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  className="h-10 shrink-0 rounded-md px-4 text-sm font-extrabold"
                  onClick={() => setSetupOpen(true)}
                >
                  <Swords data-icon="inline-start" aria-hidden="true" />
                  Start Matchmaking
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0 rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs xl:col-span-4">
          <CardHeader className="flex flex-row items-center justify-between gap-2 px-3.5 sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-warning-subtle text-warning">
                <Trophy className="size-4" strokeWidth={2.2} aria-hidden="true" />
              </span>
              <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
                Recent Matches
              </CardTitle>
            </div>
            {matches.length > 0 && (
              <CardAction className="self-center">
                <Badge
                  variant="outline"
                  className="rounded-sm text-xs font-extrabold tabular-nums"
                >
                  {matches.length}
                </Badge>
              </CardAction>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-2 px-3.5 sm:px-4">
            {matches.length === 0 ? (
              <EmptyState
                icon={<Trophy />}
                title="No recent matches"
                description="Start a 1v1 battle to record your score and earn XP."
                className="py-5"
              />
            ) : (
              matches.slice(0, 5).map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-2.5 rounded-md border border-border bg-muted/35 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-extrabold text-foreground">
                      vs {m.opponentName}
                    </p>
                    <p className="truncate text-xs font-bold text-muted-foreground tabular-nums">
                      {m.subjectName} · {m.userScore}-{m.opponentScore}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Badge
                      variant={
                        m.outcome === "WIN"
                          ? "success"
                          : m.outcome === "LOSS"
                            ? "destructive"
                            : "warning"
                      }
                      className="rounded-sm text-xs font-extrabold"
                    >
                      {m.outcome}
                    </Badge>
                    <span className="font-mono text-xs font-extrabold text-muted-foreground tabular-nums">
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
      <section
        aria-label="Friend challenge rooms"
        className="grid grid-cols-1 gap-3 xl:grid-cols-2"
      >
        <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
          <CardHeader className="flex flex-row items-center gap-2 px-3.5 sm:px-4">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
              <Hash className="size-4" strokeWidth={2.2} aria-hidden="true" />
            </span>
            <div>
              <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
                Join by Invite Code
              </CardTitle>
              <CardDescription className="text-xs font-semibold">
                বন্ধুর পাঠানো ইনভাইট কোড দিয়ে সরাসরি রুমে যোগ দাও
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="px-3.5 sm:px-4">
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void joinChallenge()
              }}
              className="flex min-w-0 flex-col gap-2.5 sm:flex-row"
            >
              <Input
                placeholder="e.g. BCS47LIVE"
                aria-label="Challenge invite code"
                className="h-10 flex-1 rounded-md border-border bg-surface-elevated font-mono text-sm font-bold"
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value)}
              />
              <Button
                type="submit"
                size="sm"
                disabled={joining}
                className="h-10 w-full rounded-md px-4 text-sm font-extrabold sm:w-auto"
              >
                {joining && <Spinner data-icon="inline-start" />}
                Join Room
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
          <CardHeader className="flex flex-row items-center gap-2 px-3.5 sm:px-4">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-success-subtle text-success">
              <Plus className="size-4" strokeWidth={2.2} aria-hidden="true" />
            </span>
            <div>
              <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
                Create Challenge Room
              </CardTitle>
              <CardDescription className="text-xs font-semibold">
                একটি মডেল টেস্ট নির্বাচন করে বন্ধুদের চ্যালেঞ্জ করো
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex min-w-0 flex-col gap-2.5 px-3.5 sm:flex-row sm:px-4">
            <Select value={selectedExamId} onValueChange={setSelectedExamId}>
              <SelectTrigger
                aria-label="Select exam for challenge"
                className="h-10 w-full flex-1 rounded-md text-sm font-bold"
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
              type="button"
              size="sm"
              onClick={() => void createChallenge()}
              disabled={creating || !selectedExamId}
              className="h-10 w-full rounded-md px-4 text-sm font-extrabold sm:w-auto"
            >
              {creating && <Spinner data-icon="inline-start" />}
              {creating ? "Creating..." : "Create"}
            </Button>
          </CardContent>
        </Card>
      </section>

      {challenges.length > 0 && (
        <section
          aria-label="Active challenge rooms"
          className="grid grid-cols-1 gap-3 xl:grid-cols-2"
        >
          {challenges.map((c) => (
            <Card
              key={c.id}
              className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs"
            >
              <CardHeader className="gap-2 px-3.5 sm:px-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant="default"
                      className="rounded-sm font-mono text-xs font-extrabold"
                    >
                      {c.inviteCode}
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon-xs"
                      onClick={() => void copyCode(c.inviteCode)}
                      aria-label={`Copy invite code ${c.inviteCode}`}
                      className="rounded-md"
                    >
                      {copiedCode === c.inviteCode ? <Check /> : <Copy />}
                    </Button>
                  </div>
                  <Badge
                    variant={c.status === "OPEN" ? "success" : "outline"}
                    className="rounded-sm text-xs font-extrabold"
                  >
                    {c.status}
                  </Badge>
                </div>
                <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
                  {c.examTitle}
                </CardTitle>
                <CardDescription className="text-xs font-bold">
                  Host: {c.hostName} · {c.entries.length} submitted
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 px-3.5 sm:px-4">
                {c.entries.slice(0, 3).map((e, idx) => (
                  <div
                    key={e.userId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/35 px-3 py-2 text-sm"
                  >
                    <span className="font-extrabold text-foreground">
                      #{idx + 1} {e.displayName}
                    </span>
                    <span className="font-mono font-extrabold text-accent-text tabular-nums">
                      {formatCentiMarks(e.finalScoreCenti)} pts
                    </span>
                  </div>
                ))}
                {c.status === "OPEN" && (
                  <Button
                    asChild
                    size="sm"
                    className="mt-1 h-9 w-full rounded-md text-sm font-extrabold"
                  >
                    <Link href={`/exams/${c.examId}?challengeId=${c.id}`}>
                      Compete Now
                      <ArrowRight data-icon="inline-end" aria-hidden="true" />
                    </Link>
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </section>
      )}

      {/* Community Mnemonics Vault */}
      {mnemonics.length > 0 && (
        <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
          <CardHeader className="flex flex-row items-center justify-between gap-2 px-3.5 sm:px-4">
            <div className="flex items-center gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                <BookMarked
                  className="size-4"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
                Community Mnemonics
              </CardTitle>
            </div>
            <CardAction className="self-center">
              <Badge
                variant="outline"
                className="rounded-sm text-xs font-extrabold tabular-nums"
              >
                {mnemonics.length} tips
              </Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="flex flex-col gap-2.5 px-3.5 sm:px-4">
            {mnemonics.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-md border border-border bg-muted/30 p-3 transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/45"
              >
                <div className="min-w-0 flex-1 flex-col gap-1.5">
                  <p className="text-sm leading-relaxed font-bold text-foreground sm:text-base">
                    {m.content}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2 text-xs font-bold text-muted-foreground">
                    <span>By {m.authorName}</span>
                    <Separator orientation="vertical" className="h-3" />
                    <Badge
                      variant="outline"
                      className="rounded-sm text-xs font-extrabold"
                    >
                      {m.status}
                    </Badge>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant={m.upvotedByMe ? "default" : "outline"}
                  aria-label={`Upvote mnemonic by ${m.authorName}`}
                  onClick={() => void toggleVote(m.id)}
                  className="h-8 shrink-0 rounded-md px-3 text-xs font-extrabold tabular-nums"
                >
                  <ThumbsUp data-icon="inline-start" aria-hidden="true" />
                  {m.upvotesCount}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Battle setup Dialog */}
      <Dialog open={setupOpen} onOpenChange={setSetupOpen}>
        <DialogContent className="rounded-lg sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                <Swords className="size-4" strokeWidth={2.2} aria-hidden="true" />
              </span>
              1v1 Battle Matchmaking
            </DialogTitle>
            <DialogDescription className="text-xs font-semibold">
              বিষয়, অধ্যায় ও প্রশ্নের সংখ্যা নির্বাচন করে ম্যাচ শুরু করো।
            </DialogDescription>
          </DialogHeader>

          <FieldGroup className="gap-3.5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel className="text-xs font-extrabold">
                  Subject Selection
                </FieldLabel>
                <Select
                  value={battleSubjectId}
                  onValueChange={(v) => {
                    setBattleSubjectId(v)
                    setBattleTopicId("ALL")
                  }}
                >
                  <SelectTrigger className="h-9 w-full rounded-md text-xs font-bold">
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
              </Field>

              <Field>
                <FieldLabel className="text-xs font-extrabold">
                  Subject Part
                </FieldLabel>
                <Select value={battlePart} onValueChange={setBattlePart}>
                  <SelectTrigger className="h-9 w-full rounded-md text-xs font-bold">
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
              </Field>
            </div>

            <Field>
              <FieldLabel className="text-xs font-extrabold">
                Chapter / Topic
              </FieldLabel>
              <Select value={battleTopicId} onValueChange={setBattleTopicId}>
                <SelectTrigger className="h-9 w-full rounded-md text-xs font-bold">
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
            </Field>

            <Field>
              <div className="flex items-center justify-between">
                <FieldLabel className="text-xs font-extrabold">
                  Number of Questions
                </FieldLabel>
                <Badge
                  variant="outline"
                  className="rounded-sm border-primary/25 bg-accent font-mono text-xs font-extrabold text-accent-text tabular-nums"
                >
                  {battleQuestionCount} Qs
                </Badge>
              </div>
              <Slider
                min={5}
                max={100}
                step={5}
                value={[battleQuestionCount]}
                onValueChange={(vals) => setBattleQuestionCount(vals[0] ?? 15)}
              />
              <div className="flex justify-between text-xs font-bold text-muted-foreground tabular-nums">
                <span>5</span>
                <span>100</span>
              </div>
            </Field>
          </FieldGroup>

          <DialogFooter className="pt-3">
            <Button
              type="button"
              size="sm"
              className="h-10 w-full rounded-md text-sm font-extrabold"
              disabled={matching}
              onClick={() => void startMatchmaking()}
            >
              {matching ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Swords data-icon="inline-start" aria-hidden="true" />
              )}
              {matching ? "Finding Opponent..." : "Start Matchmaking"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
