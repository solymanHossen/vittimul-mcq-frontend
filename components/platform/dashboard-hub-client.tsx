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
import type {
  PreparationItem,
  PreparationListResponse,
} from "@/types/preparation"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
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
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  AlertCircle,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Bot,
  Calendar,
  CheckCheck,
  ClipboardList,
  Layers,
  Pin,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Target,
  Timer,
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

function getDhakaGreeting(nowMs: number) {
  const hour = new Date(nowMs + 6 * 60 * 60 * 1000).getUTCHours()
  if (hour < 12) return "Good morning"
  if (hour < 17) return "Good afternoon"
  return "Good evening"
}

export function DashboardHubClient() {
  const router = useRouter()
  const { selectedCode: selectedTrack } = useWorkspaceCategory()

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

  const preparationQuery = useQuery({
    queryKey: queryKeys.preparation.list({
      kind: "ALL",
      status: "active",
      page: 1,
    }),
    queryFn: async ({ signal }) => {
      const res = await api.get<PreparationListResponse>(
        "/preparation?kind=ALL&status=active&page=1&pageSize=3",
        { signal }
      )
      return res.data
    },
    staleTime: 60 * 1000,
  })
  const activePreparationItems = (preparationQuery.data?.items ?? []).filter(
    (item) => item.available !== false
  )
  const totalPreparationActive = preparationQuery.data?.counts
    ? Math.max(
        0,
        preparationQuery.data.counts.all -
          preparationQuery.data.counts.completed
      )
    : 0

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
      mode?: "CUSTOM_PRACTICE" | "FIX_IT_CUSTOM"
      subjectId?: string
      topicId?: string
      difficulty?: number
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
        mode: payload.mode ?? "CUSTOM_PRACTICE",
        subjectId: payload.subjectId,
        topicId: payload.topicId,
        difficulty: payload.difficulty,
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
        className="flex flex-col gap-4"
      >
        <span className="sr-only">Loading dashboard…</span>
        <Skeleton className="h-9 w-64 rounded-xl" />
        <div className="grid grid-cols-2 gap-3.5 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-[18px]" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-[1.2fr_0.95fr_1.05fr]">
          <Skeleton className="h-60 rounded-[20px]" />
          <Skeleton className="h-60 rounded-[20px]" />
          <Skeleton className="h-60 rounded-[20px]" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-[1.25fr_1fr_1fr]">
          <Skeleton className="h-64 rounded-[20px]" />
          <Skeleton className="h-64 rounded-[20px]" />
          <Skeleton className="h-64 rounded-[20px]" />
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
  const remainingGoal = Math.max(0, dailyGoal - todaySolved)
  const summaryUnavailable = summaryQuery.isError && !summaryQuery.data
  const reviewsUnavailable = reviewsQuery.isError && !reviewsQuery.data
  const streakDays =
    summary.streakDays ?? summary.currentUserEntry?.streakDays ?? 0
  const displayAccuracy = metrics.answered ? metrics.accuracy : summary.accuracy
  const goalReached = !summaryUnavailable && todaySolved >= dailyGoal
  const goalPercent = Math.min(100, Math.round((todaySolved / dailyGoal) * 100))
  const effectiveFocus = activeWeakTopic ? practiceFocus : "MIXED"
  const practiceTopic = effectiveFocus === "WEAKEST" ? activeWeakTopic : null
  const firstName = summary.currentUserEntry?.name?.split(" ")[0]
  const liveCount = summary.liveExamCount ?? 0
  const nextGoalBatch = goalReached
    ? 10
    : Math.max(5, Math.min(remainingGoal, 15))

  // Smooth continuous SVG arc math (exact, zero dash-array glitches)
  const ringR = 50
  const ringC = 2 * Math.PI * ringR
  const ringOffset = ringC * (1 - goalPercent / 100)

  const statTiles = [
    {
      label: "Total Points",
      shortLabel: "Points",
      value: summaryUnavailable ? "—" : (summary.xp ?? 0).toLocaleString(),
      sub: summaryUnavailable ? "Unavailable" : "Total XP",
      href: "/leaderboard",
      icon: Award,
      chipClass: "bg-accent text-accent-text",
      subClass: "text-accent-text",
    },
    {
      label: "Accuracy",
      shortLabel: "Accuracy",
      value: displayAccuracy === undefined ? "—" : `${displayAccuracy}%`,
      sub: `${metrics.answered} answered`,
      href: "/analytics",
      icon: Target,
      chipClass: "bg-success-subtle text-success",
      subClass: "text-success",
    },
    {
      label: "Best Score",
      shortLabel: "Best score",
      value: metrics.totalAttempts ? formatCentiMarks(metrics.bestScore) : "—",
      sub: "Out of 100",
      href: "/exams",
      icon: BarChart3,
      chipClass: "",
      chipStyle: {
        backgroundColor: "color-mix(in srgb, var(--chart-5) 12%, transparent)",
        color: "var(--chart-5)",
      },
      subClass: "",
      subStyle: { color: "var(--chart-5)" },
    },
    {
      label: "Due Reviews",
      shortLabel: "Due reviews",
      value: reviewsUnavailable ? "—" : dueCount.toLocaleString(),
      sub: dueCount > 0 ? "Ready for recall" : "All caught up",
      href: "/practice",
      icon: Layers,
      chipClass: "bg-warning-subtle text-warning",
      subClass: "text-warning",
    },
  ]

  const focusTopicsCard = (
    <div
      className={cn(
        CARD_SURFACE_CLASS,
        "flex min-w-0 flex-col justify-between gap-3.5 p-5"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground">
          Focus Topics
        </h2>
        <span className="text-xs font-bold text-warning">Weakest</span>
      </div>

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
            className="flex w-full flex-col gap-2"
          >
            {weakTopics.map((topic, index) => {
              const selected = topic.topicId === activeWeakTopic.topicId
              return (
                <ToggleGroupItem
                  key={topic.topicId}
                  value={topic.topicId}
                  aria-label={`#${index + 1} ${topic.masteryScore}% ${topic.topicName}`}
                  className={cn(
                    "flex h-auto w-full flex-col items-stretch gap-1.5 rounded-xl px-2 py-1.5 text-left whitespace-normal transition-colors",
                    selected
                      ? "bg-accent/70 hover:bg-accent"
                      : "bg-transparent hover:bg-muted/60"
                  )}
                >
                  <span className="flex w-full items-center justify-between gap-2">
                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-bold text-foreground">
                      {topic.topicName}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 text-[13.5px] font-extrabold tabular-nums",
                        selected ? "text-accent-text" : "text-warning"
                      )}
                    >
                      {topic.masteryScore}%
                    </span>
                  </span>
                  <span className="block h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <span
                      className={cn(
                        "block h-full rounded-full transition-[width] duration-300",
                        selected ? "bg-primary" : "bg-warning"
                      )}
                      style={{ width: `${Math.max(4, topic.masteryScore)}%` }}
                    />
                  </span>
                </ToggleGroupItem>
              )
            })}
          </ToggleGroup>

          <button
            type="button"
            disabled={launchingKey !== null}
            aria-label={`Practice 10 questions on ${activeWeakTopic.topicName}`}
            onClick={() =>
              void handleLaunchPractice(`weak_${activeWeakTopic.topicId}`, {
                topicId: activeWeakTopic.topicId,
                maxQuestions: 10,
                title: `${activeWeakTopic.topicName} (10 Qs)`,
              })
            }
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-[11px] bg-accent text-[12.5px] font-extrabold text-accent-text transition-colors hover:bg-primary hover:text-primary-foreground disabled:opacity-55"
          >
            {launchingKey === `weak_${activeWeakTopic.topicId}` ? (
              <Spinner className="size-3.5" />
            ) : (
              <Play className="size-3.5" aria-hidden="true" />
            )}
            <span>Practice Weakest (10 Qs)</span>
          </button>
        </>
      ) : (
        <Empty className="flex-1 border-0 p-2">
          <EmptyHeader>
            <EmptyTitle className="text-sm font-extrabold">
              {curriculumQuery.isError
                ? "Topics unavailable"
                : "No focus topics yet"}
            </EmptyTitle>
            <EmptyDescription className="text-xs">
              {curriculumQuery.isError
                ? "Refresh to try again."
                : "Complete a practice to see weak topics."}
            </EmptyDescription>
          </EmptyHeader>
          <Button asChild size="sm" variant="outline" className="rounded-xl">
            <Link href="/quick-practice">Start practice</Link>
          </Button>
        </Empty>
      )}
    </div>
  )

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {/* Compact Greeting + Status Strip */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1
            aria-label="Your learning dashboard"
            className="font-display text-2xl leading-tight font-extrabold tracking-tight text-foreground sm:text-[26px]"
          >
            {getDhakaGreeting(mountNowMs)}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          {liveCount > 0 && (
            <Link
              href="/exams"
              className="inline-flex items-center rounded-full bg-destructive-subtle px-2.5 py-1 text-[11.5px] font-bold text-destructive-text transition-opacity hover:opacity-85"
            >
              {liveCount} live {liveCount === 1 ? "exam" : "exams"} today
            </Link>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <DashboardStatusBar
            streakDays={streakDays}
            liveExamCount={liveCount}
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
          <Link
            href="/exams?tab=routine"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface-elevated px-3 text-[12.5px] font-bold text-foreground transition-colors hover:bg-muted"
          >
            <Calendar className="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span>Routine</span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Refresh dashboard"
            disabled={refreshing}
            onClick={refreshDashboard}
            className="size-9 rounded-full border border-border bg-surface-elevated text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            {refreshing ? (
              <Spinner className="size-3.5" />
            ) : (
              <RefreshCw className="size-3.5" aria-hidden="true" />
            )}
          </Button>
        </div>
      </header>

      <span role="status" aria-live="polite" className="sr-only">
        {launchingKey
          ? "Starting practice…"
          : refreshing
            ? "Updating dashboard…"
            : ""}
      </span>

      {hasLoadError && (
        <Alert variant="destructive" className="rounded-2xl">
          <AlertDescription className="flex items-center justify-between gap-3">
            <span>Some data is unavailable.</span>
            <Button
              variant="outline"
              size="sm"
              disabled={refreshing}
              onClick={refreshDashboard}
              className="rounded-xl"
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {/* Row 1: 4 Compact Smooth Stat Tiles */}
      <section
        aria-label="Performance metrics"
        className="grid grid-cols-2 gap-3.5 xl:grid-cols-4"
      >
        {statTiles.map((tile) => {
          const Icon = tile.icon
          return (
            <Link
              key={tile.label}
              href={tile.href}
              aria-label={tile.label}
              className={cn(
                CARD_SURFACE_CLASS,
                "group flex min-w-0 flex-col items-start gap-2.5 rounded-[18px] p-3 transition-[border-color,box-shadow] duration-150 hover:border-primary/35 hover:shadow-md md:flex-row md:items-center md:gap-3.5 md:px-4.5 md:py-4"
              )}
            >
              <span
                style={tile.chipStyle}
                className={cn(
                  "flex size-10 shrink-0 items-center justify-center rounded-xl sm:size-11",
                  tile.chipClass
                )}
              >
                <Icon className="size-[19px]" strokeWidth={1.85} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold wrap-anywhere text-muted-foreground md:truncate">
                  {tile.shortLabel}
                </p>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="font-display text-2xl leading-none font-extrabold tracking-tight text-foreground tabular-nums sm:text-[26px]">
                    {tile.value}
                  </span>
                  <span
                    style={tile.subStyle}
                    className={cn(
                      "hidden truncate text-[11.5px] font-bold sm:inline",
                      tile.subClass
                    )}
                  >
                    {tile.sub}
                  </span>
                </div>
              </div>
            </Link>
          )
        })}
      </section>

      {/* Row 2: 3-Column Action Bento (Quick Practice | Today's Goal | Up Next + 3 shortcuts) */}
      <section
        aria-label="Today's practice"
        className="grid gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.95fr)_minmax(0,1.05fr)]"
      >
        {/* Col 1: Quick Practice */}
        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col justify-between gap-3.5 p-5"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground">
              Quick Practice
            </h2>
            <button
              type="button"
              aria-label="Customize practice"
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
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12.5px] font-bold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
            >
              <SlidersHorizontal className="size-3.5" aria-hidden="true" />
              <span>Customize</span>
            </button>
          </div>

          <ToggleGroup
            type="single"
            value={effectiveFocus}
            onValueChange={(value) => {
              if (value) setPracticeFocus(value as "MIXED" | "WEAKEST")
            }}
            disabled={launchingKey !== null}
            aria-label="Practice focus"
            className="grid w-full grid-cols-2 gap-1 rounded-xl bg-muted p-1"
          >
            <ToggleGroupItem
              value="MIXED"
              className="h-9 rounded-[9px] text-[13px] font-bold text-muted-foreground data-[state=on]:bg-surface-elevated data-[state=on]:font-extrabold data-[state=on]:text-foreground data-[state=on]:shadow-2xs"
            >
              All topics
            </ToggleGroupItem>
            <ToggleGroupItem
              value="WEAKEST"
              disabled={!activeWeakTopic}
              className="h-9 rounded-[9px] text-[13px] font-bold text-muted-foreground data-[state=on]:bg-surface-elevated data-[state=on]:font-extrabold data-[state=on]:text-foreground data-[state=on]:shadow-2xs"
            >
              Weak topics
            </ToggleGroupItem>
          </ToggleGroup>

          <ToggleGroup
            type="single"
            value={String(sprintCount)}
            onValueChange={(value) => {
              if (value) setSprintCount(Number(value))
            }}
            disabled={launchingKey !== null}
            aria-label="Instant sprint question count"
            className="grid w-full grid-cols-3 gap-2.5"
          >
            {SPRINT_PRESETS.map((count) => {
              const isSelected = sprintCount === count
              return (
                <ToggleGroupItem
                  key={count}
                  value={String(count)}
                  aria-label={`${count}Q`}
                  className={cn(
                    "flex h-16 flex-col items-center justify-center gap-0.5 rounded-[13px] border text-foreground transition-colors",
                    isSelected
                      ? "border-2 border-primary bg-accent text-accent-text data-[state=on]:border-primary data-[state=on]:bg-accent data-[state=on]:text-accent-text"
                      : "border-border bg-background hover:bg-muted/70"
                  )}
                >
                  <span className="font-display text-lg leading-none font-extrabold tabular-nums">
                    {count} Qs
                  </span>
                  {count === 10 && (
                    <span className="text-[10.5px] leading-none font-bold text-primary">
                      Best pace
                    </span>
                  )}
                </ToggleGroupItem>
              )
            })}
          </ToggleGroup>

          {practiceTopic && (
            <p className="truncate text-xs font-bold text-accent-text">
              Focus: {practiceTopic.topicName}
            </p>
          )}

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
            className="h-11 w-full rounded-[13px] bg-primary text-[14.5px] font-extrabold text-primary-foreground shadow-[0_8px_18px_-6px_rgba(0,111,188,0.3)] hover:bg-primary/92"
          >
            {launchingKey === "instant_sprint" ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <Play data-icon="inline-start" className="size-4" aria-hidden="true" />
            )}
            <span>
              {launchingKey === "instant_sprint"
                ? "Starting…"
                : `Start ${sprintCount}Q Sprint`}
            </span>
          </Button>
          {launchError && !quickTestOpen && (
            <p role="alert" className="text-xs font-semibold text-destructive-text">
              {launchError}
            </p>
          )}
        </div>

        {/* Col 2: Today's Goal (smooth continuous SVG arc ring) */}
        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col justify-between gap-3.5 p-5"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground">
              Today&apos;s Goal
            </h2>
            <span className="text-xs font-bold text-accent-text">
              {goalReached ? "Done" : `${goalPercent}%`}
            </span>
          </div>

          <div className="flex items-center justify-center gap-5">
            {summaryUnavailable ? (
              <p className="py-6 text-sm font-semibold text-muted-foreground">
                Progress unavailable
              </p>
            ) : (
              <div
                className="relative size-32 shrink-0"
                role="progressbar"
                aria-label="Daily question goal"
                aria-valuemin={0}
                aria-valuemax={dailyGoal}
                aria-valuenow={Math.min(dailyGoal, todaySolved)}
                aria-valuetext={`${todaySolved} of ${dailyGoal} questions solved`}
              >
                <svg
                  viewBox="0 0 124 124"
                  className="size-full -rotate-90"
                  aria-hidden="true"
                >
                  <circle
                    cx="62"
                    cy="62"
                    r={ringR}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="12"
                    className="text-muted"
                  />
                  {goalPercent > 0 && (
                    <circle
                      cx="62"
                      cy="62"
                      r={ringR}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="12"
                      strokeLinecap="round"
                      strokeDasharray={ringC}
                      strokeDashoffset={ringOffset}
                      className={cn(
                        "transition-[stroke-dashoffset] duration-500 motion-reduce:transition-none",
                        goalReached ? "text-success" : "text-primary"
                      )}
                    />
                  )}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-display text-3xl leading-none font-extrabold tracking-tight text-foreground tabular-nums">
                    {todaySolved}
                  </span>
                  <span className="mt-1 text-[11.5px] font-bold text-muted-foreground">
                    of {dailyGoal} Qs
                  </span>
                  {goalReached && (
                    <CheckCheck
                      className="mt-0.5 size-4 text-success"
                      aria-label="Goal completed"
                    />
                  )}
                </div>
              </div>
            )}

            <dl className="flex min-w-0 flex-1 flex-col gap-2.5">
              <div>
                <dt className="text-[11.5px] font-bold text-muted-foreground">
                  Study time
                </dt>
                <dd className="font-display text-[17px] leading-tight font-extrabold text-foreground tabular-nums">
                  {summaryUnavailable ? "—" : `${todayMinutes} min`}
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] font-bold text-muted-foreground">
                  Remaining
                </dt>
                <dd className="font-display text-[17px] leading-tight font-extrabold text-foreground tabular-nums">
                  {summaryUnavailable ? "—" : `${remainingGoal} Qs`}
                </dd>
              </div>
              <div>
                <dt className="text-[11.5px] font-bold text-muted-foreground">
                  Progress
                </dt>
                <dd className="font-display text-[17px] leading-tight font-extrabold text-foreground tabular-nums">
                  {summaryUnavailable ? "—" : `${goalPercent}%`}
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex items-center justify-between gap-2 rounded-[11px] bg-background px-3 py-2.5 text-[12.5px]">
            <span className="font-bold text-muted-foreground">
              {goalReached
                ? "Daily goal completed"
                : `${remainingGoal} Qs left today`}
            </span>
            <button
              type="button"
              disabled={launchingKey !== null}
              onClick={() =>
                void handleLaunchPractice("goal_quick_cta", {
                  maxQuestions: nextGoalBatch,
                  title: goalReached
                    ? `Bonus ${nextGoalBatch}-Question Sprint`
                    : `Daily Goal Practice (${nextGoalBatch} Qs)`,
                })
              }
              className="font-extrabold text-accent-text underline-offset-4 hover:underline disabled:opacity-50"
            >
              {goalReached ? `Bonus ${nextGoalBatch}Q` : `Practice ${nextGoalBatch}Q`}
            </button>
          </div>
        </div>

        {/* Col 3: Up Next + 3 compact shortcut chips */}
        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col justify-between gap-3 p-5 lg:col-span-2 xl:col-span-1"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground">
              Up Next
            </h2>
            <Link
              href="/exams"
              className="text-xs font-bold text-accent-text underline-offset-4 hover:underline"
            >
              View all
            </Link>
          </div>

          <div className="flex flex-col gap-2.5">
            <Link
              href={
                unfinishedAttempt?.examId
                  ? `/exams/${unfinishedAttempt.examId}`
                  : "/exams"
              }
              aria-label={
                unfinishedAttempt ? "Resume unfinished exam" : "Open live exams"
              }
              className="group flex items-center gap-3 rounded-[14px] bg-background p-3 transition-colors hover:bg-muted/80"
            >
              <span className="flex size-9.5 shrink-0 items-center justify-center rounded-xl bg-destructive-subtle text-destructive-text">
                <Timer className="size-4.5" strokeWidth={1.85} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] leading-tight font-extrabold text-foreground">
                  {unfinishedAttempt?.examTitle ?? "Live Model Tests"}
                </p>
                <p className="mt-0.5 truncate text-[11.5px] font-bold text-muted-foreground">
                  {unfinishedAttempt
                    ? "In progress exam"
                    : liveCount > 0
                      ? `${liveCount} active right now`
                      : "Browse scheduled exams"}
                </p>
              </div>
              <span className="shrink-0 rounded-[10px] bg-primary px-3 py-1.5 text-xs font-extrabold text-primary-foreground">
                {unfinishedAttempt ? "Resume" : "Open"}
              </span>
            </Link>

            <Link
              href="/practice"
              aria-label={
                dueCount > 0
                  ? `Review ${dueCount} questions`
                  : "Open spaced review"
              }
              className="group flex items-center gap-3 rounded-[14px] bg-background p-3 transition-colors hover:bg-muted/80"
            >
              <span className="flex size-9.5 shrink-0 items-center justify-center rounded-xl bg-warning-subtle text-warning">
                <Layers className="size-4.5" strokeWidth={1.85} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13.5px] leading-tight font-extrabold text-foreground">
                  Spaced Review
                </p>
                <p className="mt-0.5 truncate text-[11.5px] font-bold text-muted-foreground">
                  {reviewsUnavailable
                    ? "Status unavailable"
                    : dueCount > 0
                      ? `${dueCount} cards ready`
                      : "All caught up"}
                </p>
              </div>
              <span className="shrink-0 rounded-[10px] border border-border bg-surface-elevated px-3 py-1.5 text-xs font-extrabold text-foreground">
                Review
              </span>
            </Link>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <Link
              href="/practice?view=wrong"
              className="flex items-center justify-center gap-1.5 rounded-xl bg-destructive-subtle/80 px-2 py-2.5 text-[11.5px] font-extrabold text-destructive-text transition-opacity hover:opacity-85"
            >
              <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Wrong Bank</span>
            </Link>
            <Link
              href="/study-materials"
              className="flex items-center justify-center gap-1.5 rounded-xl bg-accent px-2 py-2.5 text-[11.5px] font-extrabold text-accent-text transition-opacity hover:opacity-85"
            >
              <BookOpen className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Notes</span>
            </Link>
            <Link
              href="/ai-tutor"
              style={{
                backgroundColor:
                  "color-mix(in srgb, var(--chart-5) 12%, transparent)",
                color: "var(--chart-5)",
              }}
              className="flex items-center justify-center gap-1.5 rounded-xl px-2 py-2.5 text-[11.5px] font-extrabold transition-opacity hover:opacity-85"
            >
              <Bot className="size-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">AI Tutor</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Personal Preparation Queue (shown when the student has active saved items) */}
      {activePreparationItems.length > 0 && (
        <section
          aria-label="আমার প্রস্তুতি থেকে পরবর্তী কাজ"
          className={cn(
            CARD_SURFACE_CLASS,
            "flex flex-col gap-3 p-4 sm:p-5"
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-text">
                <ClipboardList className="size-4" aria-hidden="true" />
              </span>
              <h2 className="font-display text-base font-extrabold tracking-tight text-foreground sm:text-lg">
                আমার প্রস্তুতি
              </h2>
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-bold text-muted-foreground tabular-nums">
                {totalPreparationActive} বাকি
              </span>
            </div>
            <Link
              href="/preparation"
              className="inline-flex items-center gap-1 text-xs font-bold text-accent-text underline-offset-4 hover:underline sm:text-sm"
            >
              সব দেখুন
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {activePreparationItems.slice(0, 3).map((item: PreparationItem) => {
              const liveHint =
                item.kind === "EXAM" && item.live?.inProgressAttemptId
                  ? "চলমান পরীক্ষা"
                  : item.kind === "EXAM" && (item.live?.attemptCount ?? 0) > 0
                    ? `${item.live!.attemptCount} বার দেওয়া হয়েছে`
                    : item.kind === "REVIEW" &&
                        typeof item.live?.dueCards === "number"
                      ? `${item.live.dueCards} বাকি · ${item.live.newCards ?? 0} নতুন`
                      : item.kind === "MISTAKES" &&
                          typeof item.live?.mistakeCount === "number"
                        ? `${item.live.mistakeCount} ভুল প্রশ্ন`
                        : typeof item.live?.masteryPercent === "number"
                          ? `${item.live.masteryPercent}% দক্ষতা`
                          : item.subtitle ?? ""

              const isPracticeAction =
                item.kind === "PRACTICE" || item.kind === "MISTAKES"
              const isLaunching = launchingKey === `prep_${item.id}`

              return (
                <div
                  key={item.id}
                  className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-border/60 bg-background px-3.5 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      {item.pinned && (
                        <Pin
                          className="size-3 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                      )}
                      <p className="truncate text-sm font-extrabold text-foreground">
                        {item.title}
                      </p>
                    </div>
                    {liveHint && (
                      <p className="mt-0.5 truncate text-xs font-semibold text-muted-foreground tabular-nums">
                        {liveHint}
                      </p>
                    )}
                  </div>
                  {isPracticeAction ? (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={launchingKey !== null}
                      onClick={() =>
                        void handleLaunchPractice(`prep_${item.id}`, {
                          mode:
                            item.kind === "MISTAKES"
                              ? "FIX_IT_CUSTOM"
                              : "CUSTOM_PRACTICE",
                          subjectId: item.subjectId,
                          topicId: item.topicId,
                          difficulty: item.difficulty,
                          maxQuestions: item.questionCount ?? 15,
                          title: item.title,
                        })
                      }
                      className="h-8 shrink-0 rounded-lg px-2.5 text-xs font-bold"
                    >
                      {isLaunching ? "..." : "শুরু"}
                    </Button>
                  ) : (
                    <Button
                      asChild
                      size="xs"
                      variant="outline"
                      className="h-8 shrink-0 rounded-lg px-2.5 text-xs font-bold"
                    >
                      <Link href={item.href}>খুলুন</Link>
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      )}

      {/* Row 3: 3-Column Insights Bento (Daily Output | Focus Topics | Leaderboard) */}
      <DashboardActivityPanel
        dailyOutput={dailyOutput}
        dailyGoal={dailyGoal}
        outputDays={outputDays}
        onOutputDaysChange={setOutputDays}
        topLeaderboard={summary.topLeaderboard ?? []}
        currentUserEntry={summary.currentUserEntry}
        rank={summary.rank}
        recentFeed={recentFeed}
        focusTopicsSlot={focusTopicsCard}
        loading={summaryQuery.isFetching}
        unavailable={summaryUnavailable}
      />

      {/* Customize Practice Dialog */}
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
