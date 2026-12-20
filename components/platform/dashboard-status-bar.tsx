"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import api from "@/lib/api"
import { cn } from "@/lib/utils"
import type { DailyOutputPoint, Exam } from "@/types/domain"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  ArrowRight,
  BarChart2,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Flame,
  Minus,
  Plus,
  Radio,
  Target,
  Zap,
} from "lucide-react"

export const DAILY_GOAL_PRESETS = [15, 25, 50, 100] as const
export const MIN_DAILY_GOAL = 5
export const MAX_DAILY_GOAL = 300

interface ExamsCatalogPayload {
  exams: Exam[]
  counts?: {
    live: number
    upcoming: number
    all: number
  }
}

export interface DashboardStatusBarProps {
  streakDays: number
  liveExamCount: number
  todaySolved: number
  todayMinutes: number
  dailyGoal: number
  dailyOutput: DailyOutputPoint[]
  selectedTrack: string
  inProgressExamIds: Set<string>
  launchingKey: string | null
  onUpdateGoal: (nextGoal: number) => void
  onLaunchPractice: (
    key: string,
    payload: { maxQuestions: number; title: string }
  ) => Promise<void>
}

function clampDailyGoal(value: number): number {
  if (!Number.isFinite(value)) return 25
  return Math.max(MIN_DAILY_GOAL, Math.min(MAX_DAILY_GOAL, Math.round(value)))
}

export function DashboardStatusBar({
  streakDays,
  liveExamCount,
  todaySolved,
  todayMinutes,
  dailyGoal,
  dailyOutput,
  selectedTrack,
  inProgressExamIds,
  launchingKey,
  onUpdateGoal,
  onLaunchPractice,
}: DashboardStatusBarProps) {
  const [streakOpen, setStreakOpen] = useState(false)
  const [liveOpen, setLiveOpen] = useState(false)
  const [goalOpen, setGoalOpen] = useState(false)

  const [liveTab, setLiveTab] = useState<"LIVE" | "UPCOMING">("LIVE")
  const [showAllCategories, setShowAllCategories] = useState(false)
  const [customGoalDraft, setCustomGoalDraft] = useState<string>(
    String(dailyGoal)
  )

  const effectiveTrack =
    !showAllCategories && selectedTrack !== "ALL" ? selectedTrack : "ALL"

  const liveExamsQuery = useQuery({
    queryKey: ["dashboard-live-popover", effectiveTrack, liveTab],
    enabled: liveOpen,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        tab: liveTab,
        pageSize: "4",
      })
      if (effectiveTrack !== "ALL") {
        params.set("track", effectiveTrack)
      }
      const res = await api.get<ExamsCatalogPayload>(
        `/exams?${params.toString()}`,
        { signal }
      )
      return res.data
    },
  })

  const lastSevenDays = useMemo(() => dailyOutput.slice(-7), [dailyOutput])
  const activeDaysInWindow = useMemo(
    () => lastSevenDays.filter((day) => day.questionsSolved > 0).length,
    [lastSevenDays]
  )
  const bestDaySolved = useMemo(
    () => Math.max(0, ...lastSevenDays.map((day) => day.questionsSolved)),
    [lastSevenDays]
  )
  const windowMinutes = useMemo(
    () => lastSevenDays.reduce((sum, day) => sum + day.minutesStudied, 0),
    [lastSevenDays]
  )

  const goalPct = Math.min(100, Math.round((todaySolved / dailyGoal) * 100))
  const goalReached = todaySolved >= dailyGoal
  const remainingQuestions = Math.max(0, dailyGoal - todaySolved)
  const nextGoalBatch = goalReached
    ? 10
    : Math.max(5, Math.min(remainingQuestions, 15))

  const streakSafeToday = todaySolved > 0
  const streakAtRisk = streakDays > 0 && !streakSafeToday

  const liveExams = liveExamsQuery.data?.exams ?? []
  const liveTabCounts = liveExamsQuery.data?.counts
  const displayedLiveCount = liveTabCounts?.live ?? liveExamCount

  const applyGoal = (rawGoal: number, closeAfter = false) => {
    const clamped = clampDailyGoal(rawGoal)
    onUpdateGoal(clamped)
    setCustomGoalDraft(String(clamped))
    toast.success(`Daily goal updated to ${clamped} questions`)
    if (closeAfter) {
      setGoalOpen(false)
    }
  }

  const handleStepGoal = (delta: number) => {
    const parsed = Number(customGoalDraft)
    const base = Number.isFinite(parsed) && parsed > 0 ? parsed : dailyGoal
    const next = clampDailyGoal(base + delta)
    setCustomGoalDraft(String(next))
  }

  const handleSaveCustomGoal = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const parsed = Number(customGoalDraft)
    if (
      !Number.isFinite(parsed) ||
      parsed < MIN_DAILY_GOAL ||
      parsed > MAX_DAILY_GOAL
    ) {
      toast.error(
        `Enter a goal between ${MIN_DAILY_GOAL} and ${MAX_DAILY_GOAL} questions.`
      )
      return
    }
    applyGoal(parsed, true)
  }

  const presetValue = DAILY_GOAL_PRESETS.includes(
    dailyGoal as (typeof DAILY_GOAL_PRESETS)[number]
  )
    ? String(dailyGoal)
    : ""

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      aria-label="Live study status controls"
    >
      {/* 1. Interactive Streak Popover */}
      <Popover open={streakOpen} onOpenChange={setStreakOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Study streak: ${streakDays} days`}
            className={cn(
              "h-9 rounded-md px-3 text-xs font-extrabold tabular-nums shadow-2xs sm:text-sm",
              streakDays > 0
                ? "border-warning/35 bg-warning-subtle/80 text-warning hover:border-warning/55 hover:bg-warning-subtle hover:text-warning"
                : "border-border bg-surface-elevated text-foreground hover:border-primary/40 hover:bg-muted/40"
            )}
          >
            <Flame data-icon="inline-start" aria-hidden="true" />
            <span>{streakDays}d streak</span>
            {streakAtRisk && (
              <span
                aria-hidden="true"
                className="size-2 rounded-full bg-warning"
              />
            )}
            <ChevronDown
              data-icon="inline-end"
              className="opacity-70"
              aria-hidden="true"
            />
          </Button>
        </PopoverTrigger>

        <PopoverContent align="end" className="w-80 gap-3 p-3.5">
          <div className="flex items-start justify-between gap-2">
            <PopoverHeader className="gap-0.5">
              <PopoverTitle className="font-display text-sm font-extrabold text-foreground">
                Study Streak
              </PopoverTitle>
              <PopoverDescription className="text-xs font-bold">
                Consistency builds exam-day recall.
              </PopoverDescription>
            </PopoverHeader>
            <Badge
              variant="outline"
              className={cn(
                "shrink-0 px-2 py-0.5 text-xs font-extrabold",
                streakSafeToday
                  ? "border-success/30 bg-success-subtle text-success"
                  : streakAtRisk
                    ? "border-warning/35 bg-warning-subtle text-warning"
                    : "border-border bg-muted text-muted-foreground"
              )}
            >
              {streakSafeToday
                ? "Active today"
                : streakAtRisk
                  ? "At risk"
                  : "Start today"}
            </Badge>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-md border border-border bg-muted/35 px-3 py-2.5">
            <div className="flex items-baseline gap-1.5">
              <span className="font-display text-2xl leading-none font-extrabold text-warning tabular-nums">
                {streakDays}
              </span>
              <span className="text-xs font-extrabold text-foreground">
                {streakDays === 1 ? "day" : "days"}
              </span>
            </div>
            <p className="text-right text-xs leading-snug font-bold text-muted-foreground">
              {streakSafeToday
                ? `${todaySolved} Qs solved today — safe!`
                : "Solve 1 question today to extend."}
            </p>
          </div>

          {/* 7-Day Activity Strip */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs font-extrabold text-muted-foreground">
              <span>Last {lastSevenDays.length} days</span>
              <span className="tabular-nums">
                {activeDaysInWindow}/{lastSevenDays.length} active
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {lastSevenDays.map((day, index) => {
                const isToday = index === lastSevenDays.length - 1
                const isActive = day.questionsSolved > 0
                return (
                  <div
                    key={day.dateIso}
                    className={cn(
                      "flex flex-col items-center gap-1 rounded-md border px-1 py-1.5 text-center",
                      isToday
                        ? "border-primary/45 bg-accent/55"
                        : "border-border bg-surface-elevated"
                    )}
                  >
                    <span className="text-xs leading-none font-extrabold text-muted-foreground tabular-nums">
                      {day.dayLabel}
                    </span>
                    <span
                      className={cn(
                        "flex size-5 items-center justify-center rounded-sm",
                        isActive
                          ? "bg-success-subtle text-success"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {isActive ? (
                        <Check
                          className="size-3"
                          strokeWidth={2.8}
                          aria-hidden="true"
                        />
                      ) : (
                        <span
                          aria-hidden="true"
                          className="size-1.5 rounded-full bg-muted-foreground/45"
                        />
                      )}
                    </span>
                    <span className="text-xs leading-none font-extrabold text-foreground tabular-nums">
                      {day.questionsSolved}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-center">
            <div className="rounded-md border border-border bg-surface-elevated px-2 py-1.5">
              <p className="text-xs font-bold text-muted-foreground">Best</p>
              <p className="text-sm font-extrabold text-foreground tabular-nums">
                {bestDaySolved}Q
              </p>
            </div>
            <div className="rounded-md border border-border bg-surface-elevated px-2 py-1.5">
              <p className="text-xs font-bold text-muted-foreground">Today</p>
              <p className="text-sm font-extrabold text-foreground tabular-nums">
                {todaySolved}Q
              </p>
            </div>
            <div className="rounded-md border border-border bg-surface-elevated px-2 py-1.5">
              <p className="text-xs font-bold text-muted-foreground">Time</p>
              <p className="text-sm font-extrabold text-foreground tabular-nums">
                {windowMinutes}m
              </p>
            </div>
          </div>

          {streakSafeToday ? (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-9 w-full text-xs font-extrabold sm:text-sm"
            >
              <Link href="/analytics" onClick={() => setStreakOpen(false)}>
                <BarChart2 data-icon="inline-start" aria-hidden="true" />
                View Consistency Analytics
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={launchingKey !== null}
              onClick={() => {
                setStreakOpen(false)
                void onLaunchPractice("streak_sprint", {
                  maxQuestions: 5,
                  title: "5-Question Streak Sprint",
                })
              }}
              className="h-9 w-full text-xs font-extrabold sm:text-sm"
            >
              {launchingKey === "streak_sprint" ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Zap data-icon="inline-start" aria-hidden="true" />
              )}
              {streakDays > 0
                ? "Protect Streak (5Q Sprint)"
                : "Start 5Q Streak Sprint"}
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Button>
          )}
        </PopoverContent>
      </Popover>

      {/* 2. Interactive Live Exams Quick-Join Popover */}
      <Popover
        open={liveOpen}
        onOpenChange={(open) => {
          setLiveOpen(open)
          if (open) {
            setShowAllCategories(false)
          }
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label={`Live exams: ${displayedLiveCount} active`}
            className={cn(
              "h-9 rounded-md px-3 text-xs font-extrabold tabular-nums shadow-2xs sm:text-sm",
              displayedLiveCount > 0
                ? "border-destructive/35 bg-destructive-subtle/80 text-destructive-text hover:border-destructive/55 hover:bg-destructive-subtle hover:text-destructive-text"
                : "border-border bg-surface-elevated text-foreground hover:border-primary/40 hover:bg-muted/40"
            )}
          >
            <Radio data-icon="inline-start" aria-hidden="true" />
            <span>
              {displayedLiveCount > 0
                ? `${displayedLiveCount} Live`
                : "Live Exams"}
            </span>
            <ChevronDown
              data-icon="inline-end"
              className="opacity-70"
              aria-hidden="true"
            />
          </Button>
        </PopoverTrigger>

        <PopoverContent align="end" className="w-84 gap-3 p-3.5 sm:w-96">
          <Tabs
            value={liveTab}
            onValueChange={(value) => setLiveTab(value as "LIVE" | "UPCOMING")}
            className="flex flex-col gap-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <PopoverHeader className="gap-0.5">
                <PopoverTitle className="font-display text-sm font-extrabold text-foreground">
                  Live Model Tests
                </PopoverTitle>
                <PopoverDescription className="text-xs font-bold">
                  {effectiveTrack !== "ALL"
                    ? `Filtered for ${effectiveTrack}`
                    : "All exam categories"}
                </PopoverDescription>
              </PopoverHeader>

              <TabsList className="min-h-7 shrink-0 rounded-md border border-border bg-muted/45 p-0.5">
                <TabsTrigger
                  value="LIVE"
                  className="min-h-6 rounded-sm px-2 py-0.5 text-xs font-extrabold data-[state=active]:bg-surface-elevated data-[state=active]:text-foreground data-[state=active]:shadow-2xs"
                >
                  Live
                  {typeof liveTabCounts?.live === "number" && (
                    <span className="tabular-nums">({liveTabCounts.live})</span>
                  )}
                </TabsTrigger>
                <TabsTrigger
                  value="UPCOMING"
                  className="min-h-6 rounded-sm px-2 py-0.5 text-xs font-extrabold data-[state=active]:bg-surface-elevated data-[state=active]:text-foreground data-[state=active]:shadow-2xs"
                >
                  Upcoming
                  {typeof liveTabCounts?.upcoming === "number" && (
                    <span className="tabular-nums">
                      ({liveTabCounts.upcoming})
                    </span>
                  )}
                </TabsTrigger>
              </TabsList>
            </div>

            {liveExamsQuery.isError ? (
              <Alert variant="destructive">
                <AlertDescription className="flex items-center justify-between gap-2 text-xs font-bold">
                  <span>Could not load exams right now.</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    className="font-extrabold"
                    onClick={() => void liveExamsQuery.refetch()}
                  >
                    Retry
                  </Button>
                </AlertDescription>
              </Alert>
            ) : liveExamsQuery.isPending && !liveExamsQuery.data ? (
              <div className="flex flex-col gap-2" role="status">
                <span className="sr-only">Loading live exams…</span>
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 rounded-md" />
                ))}
              </div>
            ) : (
              <TabsContent value={liveTab} className="flex flex-col gap-1.5">
                {liveExams.length === 0 ? (
                  <Empty className="border-0 py-3">
                    <EmptyHeader>
                      <EmptyTitle className="text-sm font-extrabold">
                        No {liveTab === "LIVE" ? "live" : "upcoming"} exams
                      </EmptyTitle>
                      <EmptyDescription className="text-xs font-bold">
                        {effectiveTrack !== "ALL"
                          ? `No ${liveTab.toLowerCase()} tests in ${effectiveTrack} right now.`
                          : "Check back soon or browse archived model tests."}
                      </EmptyDescription>
                    </EmptyHeader>
                    {effectiveTrack !== "ALL" && (
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        className="font-extrabold"
                        onClick={() => setShowAllCategories(true)}
                      >
                        Show All Categories
                      </Button>
                    )}
                  </Empty>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {liveExams.map((exam) => {
                      const isInProgress = inProgressExamIds.has(exam.id)
                      const questionTotal =
                        exam.questionCount ?? exam.questionIds?.length ?? 0
                      return (
                        <li key={exam.id}>
                          <Link
                            href={`/exams/${exam.id}`}
                            onClick={() => setLiveOpen(false)}
                            className="group flex items-center justify-between gap-2.5 rounded-md border border-border bg-muted/30 px-3 py-2 transition-colors duration-150 hover:border-primary/45 hover:bg-muted/60"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-extrabold text-foreground sm:text-sm">
                                {exam.title}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-bold text-muted-foreground tabular-nums">
                                <span>{questionTotal} Qs</span>
                                <span className="inline-flex items-center gap-1">
                                  <Clock
                                    className="size-3"
                                    aria-hidden="true"
                                  />
                                  {exam.durationMin}m
                                </span>
                                {exam.categoryCode && (
                                  <Badge
                                    variant="outline"
                                    className="h-4.5 px-1.5 py-0 text-xs font-extrabold"
                                  >
                                    {exam.categoryCode}
                                  </Badge>
                                )}
                              </div>
                            </div>
                            <Badge
                              className={cn(
                                "shrink-0 px-2 py-0.5 text-xs font-extrabold",
                                isInProgress
                                  ? "border border-primary/25 bg-accent text-accent-text"
                                  : liveTab === "LIVE"
                                    ? "border border-destructive/25 bg-destructive-subtle text-destructive-text"
                                    : "border border-border bg-surface-elevated text-foreground"
                              )}
                            >
                              {isInProgress
                                ? "Resume"
                                : liveTab === "LIVE"
                                  ? "Start"
                                  : "View"}
                            </Badge>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </TabsContent>
            )}
          </Tabs>

          <Separator />

          <Button
            asChild
            size="sm"
            className="h-9 w-full text-xs font-extrabold sm:text-sm"
          >
            <Link href="/exams" onClick={() => setLiveOpen(false)}>
              Explore All Live Exams
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Link>
          </Button>
        </PopoverContent>
      </Popover>

      {/* 3. Interactive Daily Goal Manager Popover */}
      <Popover
        open={goalOpen}
        onOpenChange={(open) => {
          setGoalOpen(open)
          if (open) {
            setCustomGoalDraft(String(dailyGoal))
          }
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Adjust daily question goal"
            className={cn(
              "h-9 gap-2 rounded-md border-border bg-surface-elevated px-3 text-xs font-extrabold text-foreground shadow-2xs hover:border-primary/45 hover:bg-muted/40 sm:text-sm",
              goalReached &&
                "border-success/40 bg-success-subtle/75 text-success hover:border-success/60 hover:bg-success-subtle hover:text-success"
            )}
          >
            {goalReached ? (
              <CheckCircle2
                data-icon="inline-start"
                className="text-success"
                aria-hidden="true"
              />
            ) : (
              <Target
                data-icon="inline-start"
                className="text-accent-text"
                aria-hidden="true"
              />
            )}
            <span className="tabular-nums">
              Goal {todaySolved}/{dailyGoal}
            </span>
            <span
              aria-hidden="true"
              className="hidden h-2 w-12 overflow-hidden rounded-sm bg-border sm:inline-block"
            >
              <span
                className={cn(
                  "block h-full rounded-sm transition-[width] duration-200 ease-out",
                  goalReached ? "bg-success" : "bg-primary"
                )}
                style={{ width: `${goalPct}%` }}
              />
            </span>
            <ChevronDown
              data-icon="inline-end"
              className="opacity-70"
              aria-hidden="true"
            />
          </Button>
        </PopoverTrigger>

        <PopoverContent align="end" className="w-80 gap-3 p-3.5">
          <div className="flex items-start justify-between gap-2">
            <PopoverHeader className="gap-0.5">
              <PopoverTitle className="font-display text-sm font-extrabold text-foreground">
                Daily Question Goal
              </PopoverTitle>
              <PopoverDescription className="text-xs font-bold">
                Set your target and finish today&apos;s quota.
              </PopoverDescription>
            </PopoverHeader>
            <Badge
              variant="outline"
              className={cn(
                "shrink-0 px-2 py-0.5 text-xs font-extrabold tabular-nums",
                goalReached
                  ? "border-success/30 bg-success-subtle text-success"
                  : "border-primary/25 bg-accent text-accent-text"
              )}
            >
              {goalReached ? "Completed" : `${goalPct}%`}
            </Badge>
          </div>

          {/* Progress Summary */}
          <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/35 p-2.5">
            <div className="flex items-baseline justify-between gap-2 tabular-nums">
              <div className="flex items-baseline gap-1">
                <span className="font-display text-xl leading-none font-extrabold text-foreground">
                  {todaySolved}
                </span>
                <span className="text-xs font-extrabold text-muted-foreground">
                  / {dailyGoal} Qs
                </span>
              </div>
              <span
                className={cn(
                  "text-xs font-extrabold",
                  goalReached ? "text-success" : "text-muted-foreground"
                )}
              >
                {goalReached
                  ? "Target achieved!"
                  : `${remainingQuestions} left today`}
              </span>
            </div>
            <Progress
              value={goalPct}
              label="Daily goal progress"
              className="h-2"
              indicatorClassName={goalReached ? "bg-success" : "bg-primary"}
            />
            <p className="text-xs font-bold text-muted-foreground tabular-nums">
              {todayMinutes} min studied today
            </p>
          </div>

          {/* Quick Presets */}
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-extrabold text-muted-foreground">
              Quick targets
            </span>
            <ToggleGroup
              type="single"
              value={presetValue}
              onValueChange={(value) => {
                if (!value) return
                applyGoal(Number(value), false)
              }}
              aria-label="Daily question target presets"
              className="grid w-full grid-cols-4 gap-1.5"
            >
              {DAILY_GOAL_PRESETS.map((preset) => (
                <ToggleGroupItem
                  key={preset}
                  value={String(preset)}
                  variant="outline"
                  size="sm"
                  className="h-8 rounded-md px-0 text-xs font-extrabold tabular-nums data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
                >
                  {preset}Q
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>

          {/* Custom Goal Stepper + Form */}
          <form onSubmit={handleSaveCustomGoal}>
            <FieldGroup className="gap-1.5">
              <Field className="gap-1.5">
                <FieldLabel
                  htmlFor="custom-daily-goal"
                  className="text-xs font-extrabold text-muted-foreground"
                >
                  Custom target ({MIN_DAILY_GOAL}–{MAX_DAILY_GOAL} Qs)
                </FieldLabel>
                <div className="flex items-center gap-1.5">
                  <InputGroup className="h-9 flex-1 rounded-md border-border bg-surface-elevated">
                    <InputGroupAddon align="inline-start">
                      <InputGroupButton
                        size="icon-xs"
                        aria-label="Decrease daily goal by 5"
                        onClick={() => handleStepGoal(-5)}
                      >
                        <Minus aria-hidden="true" />
                      </InputGroupButton>
                    </InputGroupAddon>
                    <InputGroupInput
                      id="custom-daily-goal"
                      type="number"
                      min={MIN_DAILY_GOAL}
                      max={MAX_DAILY_GOAL}
                      step={5}
                      inputMode="numeric"
                      value={customGoalDraft}
                      onChange={(event) =>
                        setCustomGoalDraft(event.target.value)
                      }
                      className="text-center text-sm font-extrabold tabular-nums"
                    />
                    <InputGroupAddon align="inline-end">
                      <InputGroupButton
                        size="icon-xs"
                        aria-label="Increase daily goal by 5"
                        onClick={() => handleStepGoal(5)}
                      >
                        <Plus aria-hidden="true" />
                      </InputGroupButton>
                    </InputGroupAddon>
                  </InputGroup>

                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    className="h-9 shrink-0 px-3 text-xs font-extrabold"
                  >
                    Save
                  </Button>
                </div>
              </Field>
            </FieldGroup>
          </form>

          <Separator />

          {/* One-Click Practice Remaining CTA */}
          <Button
            type="button"
            size="sm"
            disabled={launchingKey !== null}
            onClick={() => {
              setGoalOpen(false)
              void onLaunchPractice("goal_sprint", {
                maxQuestions: nextGoalBatch,
                title: goalReached
                  ? `Bonus ${nextGoalBatch}-Question Sprint`
                  : `Daily Goal Practice (${nextGoalBatch} Qs)`,
              })
            }}
            className="h-9 w-full text-xs font-extrabold sm:text-sm"
          >
            {launchingKey === "goal_sprint" ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <Zap data-icon="inline-start" aria-hidden="true" />
            )}
            {goalReached
              ? `Bonus ${nextGoalBatch}Q Sprint`
              : `Practice Next ${nextGoalBatch} Qs`}
            <ArrowRight data-icon="inline-end" aria-hidden="true" />
          </Button>
        </PopoverContent>
      </Popover>
    </div>
  )
}
