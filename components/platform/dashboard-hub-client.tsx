"use client"

import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"
import { useMemo, useRef, useState, useSyncExternalStore } from "react"
import { Controller, useWatch } from "react-hook-form"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn } from "@/lib/utils"
import { useZodForm } from "@/hooks/use-zod-form"
import {
  dashboardCustomizePracticeFormSchema,
  type DashboardCustomizePracticeFormValues,
} from "@/lib/validators/forms"
import {
  DashboardStatusBar,
  MAX_DAILY_GOAL,
  MIN_DAILY_GOAL,
} from "@/components/platform/dashboard-status-bar"
import { DashboardActivityPanel } from "@/components/platform/dashboard-activity-panel"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type {
  DailyOutputPoint,
  Exam,
  LeaderboardEntry,
  TodayAgendaSummary,
  Topic,
  TopicMastery,
} from "@/types/domain"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardHeader, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCheck,
  ChevronRight,
  Layers,
  Play,
  RefreshCw,
  Settings2,
  Target,
} from "lucide-react"

interface AttemptSummary {
  id: string
  examId?: string
  examTitle: string
  status?: string
  finalScoreCenti: number
  totalCorrect: number
  totalWrong: number
  totalSkipped: number
}

interface RecentActivityItem {
  id: string
  type: "EXAM" | "BATTLE"
  title: string
  detail: string
  timestampMs: number
  href: string
}

interface WorkspaceSummaryData {
  xp?: number
  streakDays?: number
  accuracy?: number
  rank?: number
  liveExamCount?: number
  dailyOutput?: DailyOutputPoint[]
  topLeaderboard?: LeaderboardEntry[]
  currentUserEntry?: LeaderboardEntry
  recentActivities?: RecentActivityItem[]
  todayAgenda?: TodayAgendaSummary
}

const EMPTY_ATTEMPTS: AttemptSummary[] = []
const EMPTY_MASTERY: TopicMastery[] = []
const EMPTY_TOPICS: Topic[] = []
const EMPTY_SUMMARY: WorkspaceSummaryData = {}

const DAILY_GOAL_STORAGE_KEY = "vittimul_daily_question_goal"
const DAILY_GOAL_EVENT = "vittimul-daily-goal-change"
const SPRINT_PRESETS = [5, 10, 25] as const
const QUICK_TEST_COUNTS = [5, 10, 15, 25] as const
const DEFAULT_DAILY_GOAL = 25

function readStoredDailyGoal(): number {
  if (typeof window === "undefined") return DEFAULT_DAILY_GOAL
  try {
    const raw = Number(window.localStorage.getItem(DAILY_GOAL_STORAGE_KEY))
    return Number.isFinite(raw) &&
      raw >= MIN_DAILY_GOAL &&
      raw <= MAX_DAILY_GOAL
      ? Math.round(raw)
      : DEFAULT_DAILY_GOAL
  } catch {
    return DEFAULT_DAILY_GOAL
  }
}

function subscribeDailyGoal(callback: () => void) {
  if (typeof window === "undefined") return () => {}
  const onStorage = (event: StorageEvent) => {
    if (event.key === DAILY_GOAL_STORAGE_KEY) callback()
  }
  window.addEventListener("storage", onStorage)
  window.addEventListener(DAILY_GOAL_EVENT, callback)
  return () => {
    window.removeEventListener("storage", onStorage)
    window.removeEventListener(DAILY_GOAL_EVENT, callback)
  }
}

function persistDailyGoal(nextGoal: number) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(DAILY_GOAL_STORAGE_KEY, String(nextGoal))
    window.dispatchEvent(new Event(DAILY_GOAL_EVENT))
  } catch {
    // Ignore storage quota / private-mode errors safely.
  }
}

export function DashboardHubClient() {
  const router = useRouter()
  const {
    categories,
    selectedCode: selectedTrack,
    setSelectedCode,
  } = useWorkspaceCategory()

  const dailyGoal = useSyncExternalStore(
    subscribeDailyGoal,
    readStoredDailyGoal,
    () => DEFAULT_DAILY_GOAL
  )

  const [outputDays, setOutputDays] = useState<"7" | "14" | "30">("7")
  const [mountNowMs] = useState(() => Date.now())
  const [selectedWeakTopicId, setSelectedWeakTopicId] = useState<string | null>(
    null
  )
  const launchLock = useRef(false)
  const [practiceFocus, setPracticeFocus] = useState<"MIXED" | "WEAKEST">(
    "MIXED"
  )
  const [launchError, setLaunchError] = useState<string | null>(null)
  const [sprintCount, setSprintCount] = useState<number>(10)
  const [launchingKey, setLaunchingKey] = useState<string | null>(null)
  const [quickTestOpen, setQuickTestOpen] = useState(false)
  const quickTestForm = useZodForm<DashboardCustomizePracticeFormValues>(
    dashboardCustomizePracticeFormSchema,
    {
      defaultValues: {
        mode: "MIXED",
        topicId: "",
        questionCount: 10,
      },
    }
  )
  const watchedQuickTestMode = useWatch({
    control: quickTestForm.control,
    name: "mode",
  })

  const attemptsQuery = useQuery({
    queryKey: queryKeys.attempts.all,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
    queryFn: async ({ signal }) => {
      const res = await api.get<{ attempts: AttemptSummary[] }>("/attempts", {
        signal,
      })
      return res.data.attempts ?? []
    },
  })

  const curriculumQuery = useQuery({
    queryKey: queryKeys.curriculum.list({}),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
    queryFn: async ({ signal }) => {
      const res = await api.get<{
        topics?: Topic[]
        topicMastery: TopicMastery[]
      }>("/curriculum", { signal })
      return res.data
    },
  })

  const reviewsQuery = useQuery({
    queryKey: queryKeys.reviews.all,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
    queryFn: async ({ signal }) => {
      const res = await api.get<{ dueCount?: number; cards?: unknown[] }>(
        "/reviews",
        { signal }
      )
      return res.data
    },
  })

  const summaryQuery = useQuery({
    queryKey: queryKeys.workspaceSummary(
      false,
      selectedTrack !== "ALL" ? selectedTrack : undefined,
      Number(outputDays)
    ),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams()
      if (selectedTrack !== "ALL") params.set("track", selectedTrack)
      if (outputDays !== "7") params.set("days", outputDays)
      const qs = params.toString()
      const res = await api.get<WorkspaceSummaryData>(
        qs ? `/workspace/summary?${qs}` : "/workspace/summary",
        { signal }
      )
      return res.data ?? EMPTY_SUMMARY
    },
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    refetchOnMount: "always",
  })

  const attempts = attemptsQuery.data ?? EMPTY_ATTEMPTS
  const mastery = curriculumQuery.data?.topicMastery ?? EMPTY_MASTERY
  const availableTopics = curriculumQuery.data?.topics ?? EMPTY_TOPICS
  const dueCount = reviewsQuery.data?.dueCount ?? 0
  const summary = summaryQuery.data ?? EMPTY_SUMMARY

  const loading =
    (attemptsQuery.isPending && !attemptsQuery.data) ||
    (reviewsQuery.isPending && !reviewsQuery.data) ||
    (curriculumQuery.isPending && !curriculumQuery.data) ||
    (summaryQuery.isPending && !summaryQuery.data)
  const hasLoadError =
    attemptsQuery.isError ||
    summaryQuery.isError ||
    reviewsQuery.isError ||
    curriculumQuery.isError

  const refreshing =
    attemptsQuery.isFetching ||
    reviewsQuery.isFetching ||
    curriculumQuery.isFetching ||
    summaryQuery.isFetching
  const refreshDashboard = () => {
    void Promise.all([
      attemptsQuery.refetch(),
      reviewsQuery.refetch(),
      curriculumQuery.refetch(),
      summaryQuery.refetch(),
    ])
  }
  const metrics = useMemo(() => {
    const completed = attempts.filter(
      (attempt) => attempt.status !== "IN_PROGRESS"
    )
    const answered = completed.reduce(
      (sum, attempt) => sum + attempt.totalCorrect + attempt.totalWrong,
      0
    )
    const correct = completed.reduce(
      (sum, attempt) => sum + attempt.totalCorrect,
      0
    )
    return {
      totalAttempts: completed.length,
      bestScore: completed.length
        ? Math.max(...completed.map((attempt) => attempt.finalScoreCenti))
        : 0,
      answered,
      accuracy: answered ? Math.round((correct / answered) * 100) : 0,
    }
  }, [attempts])

  const unfinishedAttempt = useMemo(
    () =>
      attempts.find((a) => a.status === "IN_PROGRESS" && Boolean(a.examId)) ??
      null,
    [attempts]
  )

  const inProgressExamIds = useMemo(() => {
    const ids = new Set<string>()
    for (const attempt of attempts) {
      if (attempt.status === "IN_PROGRESS" && attempt.examId) {
        ids.add(attempt.examId)
      }
    }
    return ids
  }, [attempts])

  const weakTopics = useMemo(() => {
    return mastery
      .filter((m) => m.totalAnswered > 0 && m.masteryScore < 70)
      .sort((a, b) => a.masteryScore - b.masteryScore)
      .slice(0, 3)
  }, [mastery])

  const activeWeakTopic = useMemo(() => {
    if (weakTopics.length === 0) return null
    return (
      weakTopics.find((t) => t.topicId === selectedWeakTopicId) ?? weakTopics[0]
    )
  }, [weakTopics, selectedWeakTopicId])

  const recentFeed = useMemo<RecentActivityItem[]>(() => {
    if (summary.recentActivities && summary.recentActivities.length > 0) {
      return summary.recentActivities.slice(0, 4)
    }
    return attempts
      .filter((a) => Boolean(a.examId))
      .slice(0, 4)
      .map((a, index) => ({
        id: a.id,
        type: "EXAM" as const,
        title: a.examTitle,
        detail:
          a.status === "IN_PROGRESS"
            ? "In progress"
            : `${a.totalCorrect}/${a.totalCorrect + a.totalWrong + a.totalSkipped} correct · ${formatCentiMarks(a.finalScoreCenti)} pts`,
        timestampMs: index,
        href: `/exams/${a.examId}`,
      }))
  }, [summary.recentActivities, attempts])

  const handleLaunchPractice = async (
    key: string,
    payload: {
      topicId?: string
      maxQuestions: number
      title: string
      onSuccess?: () => void
    }
  ) => {
    if (launchLock.current) return
    launchLock.current = true
    setLaunchError(null)
    setLaunchingKey(key)
    try {
      const res = await api.post<{ exam: Exam }>("/exams", {
        mode: "CUSTOM_PRACTICE",
        topicId: payload.topicId,
        maxQuestions: payload.maxQuestions,
        title: payload.title,
      })
      payload.onSuccess?.()
      router.push(`/exams/${res.data.exam.id}`)
    } catch (error) {
      const message =
        error instanceof ApiError
          ? error.message
          : "Practice could not start. Try again."
      setLaunchError(message)
      toast.error(message)
    } finally {
      launchLock.current = false
      setLaunchingKey(null)
    }
  }

  if (loading) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label="Loading dashboard"
        className="flex flex-col gap-3"
      >
        <span className="sr-only">Loading dashboard…</span>
        <Skeleton className="h-9 w-48 rounded-lg" />
        <Skeleton className="h-11 w-72 max-w-full rounded-xl" />
        <div className="grid gap-3 lg:grid-cols-[1.6fr_1fr]">
          <Skeleton className="h-56 rounded-2xl" />
          <Skeleton className="h-56 rounded-2xl" />
        </div>
        <Skeleton className="h-20 rounded-2xl" />
        <div className="grid gap-3 lg:grid-cols-2">
          <Skeleton className="h-52 rounded-2xl" />
          <Skeleton className="h-52 rounded-2xl" />
        </div>
      </div>
    )
  }

  const getDhakaIso = (offsetDays = 0) => {
    const shifted = new Date(mountNowMs + 6 * 60 * 60 * 1000)
    shifted.setUTCDate(shifted.getUTCDate() - offsetDays)
    return shifted.toISOString().slice(0, 10)
  }
  const todayDhakaIso = getDhakaIso(0)

  const dailyOutput: DailyOutputPoint[] = summary.dailyOutput?.length
    ? summary.dailyOutput
    : Array.from({ length: Number(outputDays) }, (_, index) => {
        const iso = getDhakaIso(Number(outputDays) - 1 - index)
        return {
          dayLabel: iso.slice(8, 10),
          dateIso: iso,
          questionsSolved: 0,
          accuracy: 0,
          minutesStudied: 0,
        }
      })
  const todayPoint = dailyOutput.find(
    (point) => point.dateIso === todayDhakaIso
  )
  const todaySolved = todayPoint?.questionsSolved ?? 0
  const todayMinutes = todayPoint?.minutesStudied ?? 0
  const summaryUnavailable = summaryQuery.isError && !summaryQuery.data
  const reviewsUnavailable = reviewsQuery.isError && !reviewsQuery.data
  const streakDays =
    summary.streakDays ?? summary.currentUserEntry?.streakDays ?? 0
  const displayAccuracy = metrics.answered ? metrics.accuracy : summary.accuracy
  const goalReached = !summaryUnavailable && todaySolved >= dailyGoal
  const goalPercent = Math.min(100, Math.round((todaySolved / dailyGoal) * 100))
  const effectiveFocus = activeWeakTopic ? practiceFocus : "MIXED"
  const practiceTopic = effectiveFocus === "WEAKEST" ? activeWeakTopic : null
  const performanceMetrics = [
    {
      label: "Total Points",
      value: summaryUnavailable ? "—" : (summary.xp ?? 0).toLocaleString(),
      href: "/leaderboard",
    },
    {
      label: "Accuracy",
      value: displayAccuracy === undefined ? "—" : `${displayAccuracy}%`,
      href: "/analytics",
    },
    {
      label: "Best Score",
      value: metrics.totalAttempts ? formatCentiMarks(metrics.bestScore) : "—",
      href: "/exams",
    },
    {
      label: "Due Reviews",
      value: reviewsUnavailable ? "—" : dueCount.toLocaleString(),
      href: "/practice",
    },
  ]

  return (
    <div className="flex min-w-0 flex-col gap-3 sm:gap-4">
      <header className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1
            aria-label="Your learning dashboard"
            className="text-2xl font-extrabold tracking-tight sm:text-3xl"
          >
            Dashboard
          </h1>
          <div className="flex items-center gap-2">
            <Select value={selectedTrack} onValueChange={setSelectedCode}>
              <SelectTrigger
                aria-label="Leaderboard track"
                className="h-11 w-32 rounded-xl sm:w-48"
              >
                <SelectValue placeholder="All Tracks" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectLabel>Leaderboard track</SelectLabel>
                  <SelectItem value="ALL">All Tracks</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category.id} value={category.code}>
                      {category.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <Button
              variant="outline"
              size="icon-lg"
              aria-label="Refresh dashboard"
              disabled={refreshing}
              onClick={refreshDashboard}
              className="rounded-xl"
            >
              {refreshing ? <Spinner /> : <RefreshCw aria-hidden="true" />}
            </Button>
          </div>
        </div>
        <DashboardStatusBar
          streakDays={streakDays}
          liveExamCount={summary.liveExamCount ?? 0}
          todaySolved={todaySolved}
          todayMinutes={todayMinutes}
          dailyGoal={dailyGoal}
          dailyOutput={dailyOutput}
          selectedTrack={selectedTrack}
          inProgressExamIds={inProgressExamIds}
          launchingKey={launchingKey}
          onUpdateGoal={persistDailyGoal}
          onLaunchPractice={handleLaunchPractice}
        />
        {summary.todayAgenda && summary.todayAgenda.totalLiveExams > 0 && (
          <div
            className={cn(
              CARD_SURFACE_CLASS,
              "flex flex-wrap items-center justify-between gap-3 border-primary/20 px-4 py-3 text-xs font-bold sm:px-5 sm:text-sm"
            )}
          >
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 tabular-nums">
              <span className="font-extrabold text-accent-text">
                Today&apos;s Live Agenda:
              </span>
              <span className="text-foreground">
                <strong>{summary.todayAgenda.totalLiveExams}</strong> Exams (
                {summary.todayAgenda.remainingLiveExams} remaining)
              </span>
              <span className="text-muted-foreground">
                {summary.todayAgenda.totalMarks} marks ·{" "}
                {summary.todayAgenda.totalDurationMin}m
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                asChild
                variant="outline"
                size="xs"
                className="h-8 rounded-lg px-2.5 text-xs font-extrabold"
              >
                <Link href="/exams?tab=routine">Routine</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="xs"
                className="h-8 rounded-lg px-2.5 text-xs font-extrabold"
              >
                <Link href="/practice?view=wrong">Wrong Bank</Link>
              </Button>
              <Button
                asChild
                variant="outline"
                size="xs"
                className="h-8 rounded-lg px-2.5 text-xs font-extrabold"
              >
                <Link href="/study-materials?view=knowledge">Dynamic Info</Link>
              </Button>
            </div>
          </div>
        )}
      </header>
      <span role="status" aria-live="polite" className="sr-only">
        {launchingKey
          ? "Starting practice…"
          : refreshing
            ? "Updating dashboard…"
            : ""}
      </span>
      {hasLoadError && (
        <Alert variant="destructive">
          <AlertDescription className="flex items-center justify-between gap-3">
            <span>Some data is unavailable.</span>
            <Button
              variant="outline"
              size="lg"
              disabled={refreshing}
              onClick={refreshDashboard}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <section
        aria-label="Today's practice"
        className="grid gap-3 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"
      >
        <Card className="gap-3 rounded-2xl border-primary/20 py-3 sm:py-4">
          <CardHeader className="flex flex-row items-center justify-between px-4">
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Practice
            </h2>
            <Button
              variant="ghost"
              size="icon-lg"
              aria-label="Customize practice"
              className="rounded-xl"
              disabled={launchingKey !== null}
              onClick={() => {
                setLaunchError(null)
                quickTestForm.reset({
                  mode: effectiveFocus,
                  topicId: availableTopics[0]?.id ?? "",
                  questionCount: sprintCount,
                })
                setQuickTestOpen(true)
              }}
            >
              <Settings2 aria-hidden="true" />
            </Button>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-3 px-4">
            <ToggleGroup
              type="single"
              value={effectiveFocus}
              onValueChange={(value) => {
                if (value) setPracticeFocus(value as "MIXED" | "WEAKEST")
              }}
              disabled={launchingKey !== null}
              aria-label="Practice focus"
              className="grid w-full grid-cols-2 gap-1 rounded-xl bg-muted/60 p-1"
            >
              <ToggleGroupItem
                value="MIXED"
                className="h-11 rounded-lg text-sm font-bold data-[state=on]:bg-surface-elevated data-[state=on]:text-foreground data-[state=on]:shadow-xs"
              >
                All topics
              </ToggleGroupItem>
              <ToggleGroupItem
                value="WEAKEST"
                disabled={!activeWeakTopic}
                className="h-11 rounded-lg text-sm font-bold data-[state=on]:bg-surface-elevated data-[state=on]:text-foreground data-[state=on]:shadow-xs"
              >
                Weak topics
              </ToggleGroupItem>
            </ToggleGroup>
            {practiceTopic && (
              <p className="line-clamp-2 text-sm font-bold text-accent-text">
                {practiceTopic.topicName}
              </p>
            )}
            <ToggleGroup
              type="single"
              value={String(sprintCount)}
              onValueChange={(value) => {
                if (value) setSprintCount(Number(value))
              }}
              disabled={launchingKey !== null}
              aria-label="Instant sprint question count"
              className="grid w-full grid-cols-3 gap-2"
            >
              {SPRINT_PRESETS.map((count) => (
                <ToggleGroupItem
                  key={count}
                  value={String(count)}
                  aria-label={`${count}Q`}
                  className="h-12 rounded-xl border border-border text-xl font-extrabold tabular-nums data-[state=on]:border-primary/40 data-[state=on]:bg-accent data-[state=on]:text-accent-text sm:h-14 sm:text-2xl"
                >
                  {count}
                  <span className="text-xs font-semibold">Q</span>
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <Button
              size="lg"
              disabled={launchingKey !== null}
              aria-label="Start practice sprint"
              onClick={() =>
                void handleLaunchPractice("instant_sprint", {
                  topicId: practiceTopic?.topicId,
                  maxQuestions: sprintCount,
                  title: practiceTopic
                    ? `${practiceTopic.topicName} (${sprintCount} Qs)`
                    : `Instant ${sprintCount}-Question Sprint`,
                })
              }
              className="mt-auto h-11 w-full rounded-xl text-sm font-bold"
            >
              {launchingKey === "instant_sprint" ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Play data-icon="inline-start" aria-hidden="true" />
              )}
              {launchingKey === "instant_sprint"
                ? "Starting…"
                : "Start practice"}
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Button>
            {launchError && !quickTestOpen && (
              <p role="alert" className="text-sm text-destructive-text">
                {launchError}
              </p>
            )}
          </CardContent>
        </Card>
        <Card className="gap-3 rounded-2xl py-3 sm:py-4">
          <CardHeader className="px-4">
            <h2 className="text-lg font-extrabold sm:text-xl">
              Today&apos;s goal
            </h2>
          </CardHeader>
          <CardContent className="flex flex-1 items-center justify-center gap-4 px-4">
            {summaryUnavailable ? (
              <p className="py-4 text-sm font-semibold text-muted-foreground">
                Progress unavailable
              </p>
            ) : (
              <div
                className="relative size-28 shrink-0 sm:size-32"
                role="progressbar"
                aria-label="Daily question goal"
                aria-valuemin={0}
                aria-valuemax={dailyGoal}
                aria-valuenow={Math.min(dailyGoal, todaySolved)}
                aria-valuetext={`${todaySolved} of ${dailyGoal} questions solved`}
              >
                <svg
                  viewBox="0 0 120 120"
                  className="size-full -rotate-90"
                  aria-hidden="true"
                >
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="7"
                    className="text-muted"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="7"
                    strokeLinecap="round"
                    pathLength="100"
                    strokeDasharray={`${goalPercent} 100`}
                    className={cn(
                      "motion-safe:transition-[stroke-dasharray] motion-safe:duration-500",
                      goalReached ? "text-success" : "text-primary"
                    )}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-4xl font-extrabold tracking-tight tabular-nums">
                    {todaySolved}
                  </span>
                  <span className="mt-0.5 text-sm font-semibold text-muted-foreground">
                    / {dailyGoal}
                  </span>
                  {goalReached && (
                    <CheckCheck
                      className="mt-1 size-5 text-success"
                      aria-label="Goal completed"
                    />
                  )}
                </div>
              </div>
            )}
            <dl className="grid min-w-0 flex-1 grid-cols-1 gap-3 text-left">
              <div>
                <dt className="text-sm font-semibold text-muted-foreground">
                  Study time
                </dt>
                <dd className="mt-0.5 text-xl font-extrabold tabular-nums">
                  {summaryUnavailable ? "—" : todayMinutes}
                  <span className="ml-1 text-xs font-semibold">min</span>
                </dd>
              </div>
              <div>
                <dt className="text-sm font-semibold text-muted-foreground">
                  Remaining
                </dt>
                <dd className="mt-0.5 text-xl font-extrabold tabular-nums">
                  {summaryUnavailable
                    ? "—"
                    : Math.max(0, dailyGoal - todaySolved)}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </section>

      <section
        aria-label="Performance metrics"
        className={cn(
          CARD_SURFACE_CLASS,
          "grid grid-cols-2 gap-x-4 gap-y-4 px-4 py-3 sm:grid-cols-4 sm:py-4"
        )}
      >
        {performanceMetrics.map((metric) => (
          <Link
            key={metric.label}
            href={metric.href}
            className="group flex min-w-0 items-center justify-between gap-2 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-muted-foreground">
                {metric.label}
              </h2>
              <p className="mt-1 text-2xl font-extrabold tracking-tight tabular-nums sm:text-3xl">
                {metric.value}
              </p>
            </div>
            <ChevronRight
              className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
              aria-hidden="true"
            />
          </Link>
        ))}
      </section>

      <section
        aria-label="Learning overview"
        className="grid gap-3 lg:grid-cols-2"
      >
        <Card className="gap-3 rounded-2xl py-3 sm:py-4">
          <CardHeader className="flex flex-row items-center justify-between px-4">
            <h2 className="text-lg font-extrabold sm:text-xl">Focus topics</h2>
            <Target
              className="size-5 text-muted-foreground"
              aria-hidden="true"
            />
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-3 px-4">
            {activeWeakTopic ? (
              <>
                <ToggleGroup
                  type="single"
                  orientation="vertical"
                  value={activeWeakTopic.topicId}
                  onValueChange={(value) => {
                    if (value) setSelectedWeakTopicId(value)
                  }}
                  disabled={launchingKey !== null}
                  aria-label="Weak topics to inspect"
                  className="w-full gap-1"
                >
                  {weakTopics.map((topic, index) => (
                    <ToggleGroupItem
                      key={topic.topicId}
                      value={topic.topicId}
                      aria-label={`#${index + 1} ${topic.masteryScore}% ${topic.topicName}`}
                      className="h-auto min-h-12 w-full justify-start gap-2.5 rounded-lg border border-transparent px-2.5 py-2 text-left whitespace-normal data-[state=on]:border-primary/25 data-[state=on]:bg-accent/50"
                    >
                      <span
                        className={cn(
                          "flex size-5 shrink-0 items-center justify-center rounded-full border",
                          topic.topicId === activeWeakTopic.topicId
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border"
                        )}
                      >
                        {topic.topicId === activeWeakTopic.topicId && (
                          <Check className="size-3" aria-hidden="true" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1 text-sm font-bold">
                        {topic.topicName}
                      </span>
                      <span className="text-lg font-extrabold text-warning tabular-nums">
                        {topic.masteryScore}%
                      </span>
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                <Button
                  variant="outline"
                  size="lg"
                  className="mt-auto h-11 w-full rounded-xl text-sm font-bold"
                  disabled={launchingKey !== null}
                  aria-label={`Practice 10 questions on ${activeWeakTopic.topicName}`}
                  onClick={() =>
                    void handleLaunchPractice(
                      `weak_${activeWeakTopic.topicId}`,
                      {
                        topicId: activeWeakTopic.topicId,
                        maxQuestions: 10,
                        title: `${activeWeakTopic.topicName} (10 Qs)`,
                      }
                    )
                  }
                >
                  {launchingKey === `weak_${activeWeakTopic.topicId}` ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <Play data-icon="inline-start" aria-hidden="true" />
                  )}
                  Practice 10 questions
                  <ArrowRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              </>
            ) : (
              <Empty className="flex-1 border-0 p-2">
                <EmptyHeader>
                  <EmptyTitle>
                    {curriculumQuery.isError
                      ? "Topics unavailable"
                      : "No focus topics yet"}
                  </EmptyTitle>
                  <EmptyDescription>
                    {curriculumQuery.isError
                      ? "Refresh to try again."
                      : "Complete a practice to see your focus topics."}
                  </EmptyDescription>
                </EmptyHeader>
                <Button asChild size="lg" variant="outline">
                  <Link href="/quick-practice">
                    Practice
                    <ArrowRight data-icon="inline-end" aria-hidden="true" />
                  </Link>
                </Button>
              </Empty>
            )}
          </CardContent>
        </Card>
        <Card className="gap-0 rounded-2xl py-0">
          <CardContent className="flex flex-1 flex-col px-4">
            <Link
              href={
                unfinishedAttempt?.examId
                  ? `/exams/${unfinishedAttempt.examId}`
                  : "/study-materials"
              }
              aria-label={
                unfinishedAttempt ? "Resume unfinished exam" : "Study materials"
              }
              className="group flex min-h-24 flex-1 items-center gap-3 rounded-xl py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text">
                <BookOpen className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-extrabold">Continue Learning</h2>
                <p className="mt-1 line-clamp-2 text-sm font-semibold text-muted-foreground">
                  {unfinishedAttempt?.examTitle ?? "Study materials"}
                </p>
              </div>
              <ArrowRight
                className="size-5 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
                aria-hidden="true"
              />
            </Link>
            <Separator />
            <Link
              href="/practice"
              aria-label={
                dueCount > 0
                  ? `Review ${dueCount} questions`
                  : "Open spaced review"
              }
              className="group flex min-h-24 flex-1 items-center gap-3 rounded-xl py-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning-subtle text-warning">
                <Layers className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-lg font-extrabold">Spaced Review</h2>
                <p className="mt-1 text-sm font-semibold text-muted-foreground">
                  {reviewsUnavailable
                    ? "Review status unavailable."
                    : dueCount > 0
                      ? `${dueCount} questions due`
                      : "Caught up on reviews"}
                </p>
              </div>
              <span className="shrink-0 text-2xl font-extrabold tracking-tight tabular-nums">
                {reviewsUnavailable ? (
                  "—"
                ) : dueCount > 0 ? (
                  dueCount
                ) : (
                  <CheckCheck
                    className="size-6 text-success"
                    aria-label="Reviews cleared"
                  />
                )}
              </span>
            </Link>
          </CardContent>
        </Card>
      </section>
      <DashboardActivityPanel
        dailyOutput={dailyOutput}
        dailyGoal={dailyGoal}
        outputDays={outputDays}
        onOutputDaysChange={setOutputDays}
        topLeaderboard={summary.topLeaderboard ?? []}
        currentUserEntry={summary.currentUserEntry}
        rank={summary.rank}
        recentFeed={recentFeed}
        loading={summaryQuery.isFetching}
        unavailable={summaryUnavailable}
      />

      <Dialog open={quickTestOpen} onOpenChange={setQuickTestOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-3xl p-6 sm:max-w-md sm:p-6 [&>[data-slot=dialog-close]]:size-11">
          <DialogHeader>
            <DialogTitle>Customize practice</DialogTitle>
            <DialogDescription className="sr-only">
              Choose a focus and question count.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              void quickTestForm.handleSubmit(async (values) => {
                const topic =
                  values.mode === "WEAKEST" && activeWeakTopic
                    ? {
                        id: activeWeakTopic.topicId,
                        name: activeWeakTopic.topicName,
                      }
                    : values.mode === "TOPIC"
                      ? availableTopics.find(
                          (item) =>
                            item.id ===
                            (values.topicId || availableTopics[0]?.id)
                        )
                      : undefined
                await handleLaunchPractice("modal_quick_test", {
                  topicId: topic?.id,
                  maxQuestions: values.questionCount,
                  title: topic
                    ? `${topic.name} (${values.questionCount} Qs)`
                    : `Quick Practice (${values.questionCount} Qs)`,
                  onSuccess: () => setQuickTestOpen(false),
                })
              })(event)
            }}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup>
              <Field>
                <FieldLabel>Focus</FieldLabel>
                <Controller
                  control={quickTestForm.control}
                  name="mode"
                  render={({ field }) => (
                    <ToggleGroup
                      type="single"
                      value={field.value}
                      onValueChange={(value) => {
                        if (value) field.onChange(value)
                      }}
                      disabled={launchingKey !== null}
                      aria-label="Custom practice focus"
                      className="grid w-full grid-cols-3 gap-2"
                    >
                      <ToggleGroupItem
                        value="MIXED"
                        className="min-h-12 rounded-xl border border-border data-[state=on]:border-primary/40 data-[state=on]:bg-accent"
                      >
                        All topics
                      </ToggleGroupItem>
                      <ToggleGroupItem
                        value="WEAKEST"
                        disabled={!activeWeakTopic}
                        className="min-h-12 rounded-xl border border-border data-[state=on]:border-primary/40 data-[state=on]:bg-accent"
                      >
                        Weak area
                      </ToggleGroupItem>
                      <ToggleGroupItem
                        value="TOPIC"
                        disabled={!availableTopics.length}
                        className="min-h-12 rounded-xl border border-border data-[state=on]:border-primary/40 data-[state=on]:bg-accent"
                      >
                        By topic
                      </ToggleGroupItem>
                    </ToggleGroup>
                  )}
                />
              </Field>
              {watchedQuickTestMode === "WEAKEST" && activeWeakTopic && (
                <p className="text-base font-medium">
                  {activeWeakTopic.topicName}
                </p>
              )}
              {watchedQuickTestMode === "TOPIC" &&
                availableTopics.length > 0 && (
                  <Field>
                    <FieldLabel htmlFor="practice-topic">Topic</FieldLabel>
                    <Controller
                      control={quickTestForm.control}
                      name="topicId"
                      render={({ field }) => (
                        <Select
                          value={field.value || availableTopics[0]?.id}
                          onValueChange={field.onChange}
                          disabled={launchingKey !== null}
                        >
                          <SelectTrigger
                            id="practice-topic"
                            aria-label="Choose practice topic"
                            className="h-12 w-full rounded-xl"
                          >
                            <SelectValue placeholder="Choose topic" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {availableTopics.map((topic) => (
                                <SelectItem key={topic.id} value={topic.id}>
                                  {topic.name}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      )}
                    />
                  </Field>
                )}
              <Field>
                <FieldLabel>Questions</FieldLabel>
                <Controller
                  control={quickTestForm.control}
                  name="questionCount"
                  render={({ field }) => (
                    <ToggleGroup
                      type="single"
                      value={String(field.value)}
                      onValueChange={(value) => {
                        if (value) field.onChange(Number(value))
                      }}
                      disabled={launchingKey !== null}
                      aria-label="Quick test question count"
                      className="grid w-full grid-cols-4 gap-2"
                    >
                      {QUICK_TEST_COUNTS.map((count) => (
                        <ToggleGroupItem
                          key={count}
                          value={String(count)}
                          aria-label={`${count} Qs`}
                          className="h-14 rounded-xl border border-border text-xl data-[state=on]:border-primary/40 data-[state=on]:bg-accent"
                        >
                          {count}
                        </ToggleGroupItem>
                      ))}
                    </ToggleGroup>
                  )}
                />
              </Field>
            </FieldGroup>
            {launchError && (
              <Alert variant="destructive">
                <AlertDescription>{launchError}</AlertDescription>
              </Alert>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={launchingKey !== null}
                onClick={() => setQuickTestOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="lg"
                disabled={
                  launchingKey !== null ||
                  (watchedQuickTestMode === "WEAKEST" && !activeWeakTopic) ||
                  (watchedQuickTestMode === "TOPIC" && !availableTopics.length)
                }
              >
                {launchingKey === "modal_quick_test" ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Play data-icon="inline-start" aria-hidden="true" />
                )}
                {launchingKey === "modal_quick_test"
                  ? "Starting…"
                  : "Start practice"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
