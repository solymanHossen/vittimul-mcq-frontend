"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { toast } from "sonner"
import api from "@/lib/api"
import { cn } from "@/lib/utils"
import { useZodForm } from "@/hooks/use-zod-form"
import {
  dailyGoalFormSchema,
  type DailyGoalFormValues,
} from "@/lib/validators/forms"
import type { DailyOutputPoint, Exam } from "@/types/domain"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Popover,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Progress } from "@/components/ui/progress"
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
  const [dhakaTodayIso] = useState(() =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(
      new Date()
    )
  )

  const [liveTab, setLiveTab] = useState<"LIVE" | "UPCOMING">("LIVE")
  const [showAllCategories, setShowAllCategories] = useState(false)
  const goalForm = useZodForm<DailyGoalFormValues>(dailyGoalFormSchema, {
    defaultValues: { goal: String(dailyGoal) },
  })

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
    goalForm.clearErrors()
    onUpdateGoal(clamped)
    goalForm.setValue("goal", String(clamped), { shouldValidate: true })
    toast.success(`Daily goal updated to ${clamped} questions`)
    if (closeAfter) {
      setGoalOpen(false)
    }
  }

  const handleStepGoal = (delta: number) => {
    const parsed = Number(goalForm.getValues("goal"))
    const base = Number.isFinite(parsed) && parsed > 0 ? parsed : dailyGoal
    goalForm.clearErrors("goal")
    const next = clampDailyGoal(base + delta)
    goalForm.setValue("goal", String(next), { shouldValidate: true })
  }

  const handleSaveCustomGoal = (values: DailyGoalFormValues) => {
    applyGoal(Number(values.goal), true)
  }

  const presetValue = DAILY_GOAL_PRESETS.includes(
    dailyGoal as (typeof DAILY_GOAL_PRESETS)[number]
  )
    ? String(dailyGoal)
    : ""

  const controlClass =
    "h-11 gap-2 rounded-xl border-border/75 bg-surface-elevated px-3 text-sm font-bold shadow-none transition-colors hover:border-primary/30 hover:bg-accent/50 data-[state=open]:border-primary/30 data-[state=open]:bg-accent/50"
  const popoverClass =
    "max-h-(--radix-popover-content-available-height) w-[min(22rem,calc(100vw-2rem))] gap-5 overflow-y-auto rounded-2xl p-5"

  return (
    <div
      className="flex flex-wrap items-center gap-2"
      aria-label="Live study status controls"
    >
      <Popover open={streakOpen} onOpenChange={setStreakOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            aria-label={`Study streak: ${streakDays} days`}
            className={controlClass}
          >
            <Flame className="size-4 text-warning" aria-hidden="true" />
            <span className="tabular-nums">{streakDays}d streak</span>
            <ChevronDown
              className="size-3.5 text-muted-foreground"
              aria-hidden="true"
            />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className={popoverClass}>
          <div className="flex items-center justify-between gap-3">
            <PopoverHeader>
              <PopoverTitle className="text-lg font-extrabold tracking-tight">
                Study Streak
              </PopoverTitle>
            </PopoverHeader>
            <Badge
              variant="outline"
              className={cn(
                "shrink-0 rounded-full px-2.5 py-1 text-xs font-medium",
                streakSafeToday
                  ? "border-success/25 bg-success-subtle text-success"
                  : "border-border bg-muted text-muted-foreground"
              )}
            >
              {streakSafeToday
                ? "Active today"
                : streakAtRisk
                  ? "Keep it going"
                  : "Start today"}
            </Badge>
          </div>
          <div className="flex items-end justify-between gap-3 rounded-2xl bg-muted/45 p-4">
            <p className="text-5xl font-semibold tracking-tight text-warning tabular-nums">
              {streakDays}
              <span className="ml-2 text-base font-normal text-muted-foreground">
                {streakDays === 1 ? "day" : "days"}
              </span>
            </p>
            <span className="pb-1 text-sm text-muted-foreground">
              {activeDaysInWindow}/{lastSevenDays.length} active
            </span>
          </div>
          <div
            className="grid grid-cols-7 gap-1.5"
            aria-label="Recent study days"
          >
            {lastSevenDays.map((day) => {
              const active = day.questionsSolved > 0
              const isToday = day.dateIso === dhakaTodayIso
              return (
                <div
                  key={day.dateIso}
                  aria-label={`${day.dateIso}: ${day.questionsSolved} questions`}
                  className={cn(
                    "flex flex-col items-center gap-2 rounded-xl py-2.5",
                    isToday ? "bg-accent/60" : "bg-muted/30"
                  )}
                >
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {day.dayLabel}
                  </span>
                  <span
                    className={cn(
                      "flex size-6 items-center justify-center rounded-full",
                      active
                        ? "bg-success-subtle text-success"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {active ? (
                      <Check className="size-3.5" aria-hidden="true" />
                    ) : (
                      <span
                        className="size-1.5 rounded-full bg-current opacity-40"
                        aria-hidden="true"
                      />
                    )}
                  </span>
                </div>
              )
            })}
          </div>
          <div className="grid grid-cols-2 gap-4 border-t border-border/60 pt-4">
            <div>
              <p className="text-sm text-muted-foreground">Best day</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {bestDaySolved}
                <span className="ml-1 text-sm font-normal text-muted-foreground">
                  Qs
                </span>
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Study time</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {windowMinutes}
                <span className="ml-1 text-sm font-normal text-muted-foreground">
                  min
                </span>
              </p>
            </div>
          </div>
          {streakSafeToday ? (
            <Button
              asChild
              variant="outline"
              className="h-11 w-full justify-between rounded-xl font-medium"
            >
              <Link
                href="/analytics"
                aria-label="View Consistency Analytics"
                onClick={() => setStreakOpen(false)}
              >
                <BarChart2 className="size-4" aria-hidden="true" />
                Analytics
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <Button
              type="button"
              disabled={launchingKey !== null}
              onClick={() => {
                setStreakOpen(false)
                void onLaunchPractice("streak_sprint", {
                  maxQuestions: 5,
                  title: "5-Question Streak Sprint",
                })
              }}
              className="h-11 w-full justify-between rounded-xl font-medium"
            >
              {launchingKey === "streak_sprint" ? (
                <Spinner />
              ) : (
                <Zap className="size-4" aria-hidden="true" />
              )}
              Practice 5 questions
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          )}
        </PopoverContent>
      </Popover>

      <Popover
        open={liveOpen}
        onOpenChange={(open) => {
          setLiveOpen(open)
          if (open) setShowAllCategories(false)
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            aria-label={`Live exams: ${displayedLiveCount} active`}
            className={controlClass}
          >
            <Radio
              className="size-4 text-destructive-text"
              aria-hidden="true"
            />
            <span className="tabular-nums">
              {displayedLiveCount > 0
                ? `${displayedLiveCount} Live`
                : "Live exams"}
            </span>
            <ChevronDown
              className="size-3.5 text-muted-foreground"
              aria-hidden="true"
            />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className={popoverClass}>
          <PopoverHeader>
            <PopoverTitle className="text-lg font-extrabold tracking-tight">
              Live exams
            </PopoverTitle>
            {effectiveTrack !== "ALL" && (
              <span className="text-sm text-muted-foreground">
                {effectiveTrack}
              </span>
            )}
          </PopoverHeader>
          <Tabs
            value={liveTab}
            onValueChange={(value) => setLiveTab(value as "LIVE" | "UPCOMING")}
            className="gap-4"
          >
            <TabsList className="grid h-13 w-full grid-cols-2 rounded-xl border-0 bg-muted/60 p-1">
              <TabsTrigger
                value="LIVE"
                className="h-11 rounded-lg text-sm font-medium"
              >
                Live
                {typeof liveTabCounts?.live === "number" && (
                  <span className="tabular-nums">({liveTabCounts.live})</span>
                )}
              </TabsTrigger>
              <TabsTrigger
                value="UPCOMING"
                className="h-11 rounded-lg text-sm font-medium"
              >
                Upcoming
                {typeof liveTabCounts?.upcoming === "number" && (
                  <span className="tabular-nums">
                    ({liveTabCounts.upcoming})
                  </span>
                )}
              </TabsTrigger>
            </TabsList>
            {liveExamsQuery.isError ? (
              <Alert variant="destructive">
                <AlertDescription className="flex items-center justify-between gap-3 text-sm">
                  <span>Could not load exams.</span>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11 rounded-xl px-3"
                    onClick={() => void liveExamsQuery.refetch()}
                  >
                    Retry
                  </Button>
                </AlertDescription>
              </Alert>
            ) : liveExamsQuery.isPending && !liveExamsQuery.data ? (
              <div className="space-y-2" role="status">
                <span className="sr-only">Loading live exams…</span>
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-20 rounded-xl" />
                ))}
              </div>
            ) : (
              <TabsContent
                value={liveTab}
                className="m-0"
                aria-busy={liveExamsQuery.isFetching}
              >
                {liveExams.length === 0 ? (
                  <Empty className="rounded-xl border-0 bg-muted/30 px-4 py-6">
                    <EmptyHeader>
                      <EmptyTitle className="text-base font-medium">
                        No {liveTab === "LIVE" ? "live" : "upcoming"} exams
                      </EmptyTitle>
                    </EmptyHeader>
                    {effectiveTrack !== "ALL" && (
                      <Button
                        type="button"
                        variant="outline"
                        className="h-11 rounded-xl"
                        onClick={() => setShowAllCategories(true)}
                      >
                        Show All Categories
                      </Button>
                    )}
                  </Empty>
                ) : (
                  <ul className="divide-y divide-border/60">
                    {liveExams.map((exam) => {
                      const isInProgress = inProgressExamIds.has(exam.id)
                      const questionTotal =
                        exam.questionCount ?? exam.questionIds?.length ?? 0
                      return (
                        <li key={exam.id}>
                          <Link
                            href={`/exams/${exam.id}`}
                            onClick={() => setLiveOpen(false)}
                            className="group flex min-h-20 items-center gap-3 rounded-xl p-3 transition-colors hover:bg-muted/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="line-clamp-2 text-base leading-snug font-medium">
                                {exam.title}
                              </p>
                              <p className="mt-1.5 text-sm text-muted-foreground tabular-nums">
                                {questionTotal} Qs · {exam.durationMin} min
                              </p>
                            </div>
                            <span
                              className={cn(
                                "shrink-0 rounded-full px-2.5 py-1 text-xs font-medium",
                                isInProgress
                                  ? "bg-accent text-accent-text"
                                  : "bg-muted text-muted-foreground"
                              )}
                            >
                              {isInProgress
                                ? "Resume"
                                : liveTab === "LIVE"
                                  ? "Start"
                                  : "View"}
                            </span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </TabsContent>
            )}
          </Tabs>
          <Button
            asChild
            variant="outline"
            className="h-11 w-full justify-between rounded-xl font-medium"
          >
            <Link href="/exams" onClick={() => setLiveOpen(false)}>
              All exams
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </PopoverContent>
      </Popover>

      <Popover
        open={goalOpen}
        onOpenChange={(open) => {
          setGoalOpen(open)
          if (open) {
            goalForm.reset({ goal: String(dailyGoal) })
          }
        }}
      >
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            aria-label="Adjust daily question goal"
            className={controlClass}
          >
            {goalReached ? (
              <CheckCircle2
                className="size-4 text-success"
                aria-hidden="true"
              />
            ) : (
              <Target
                className="size-4 text-muted-foreground"
                aria-hidden="true"
              />
            )}
            <span className="tabular-nums">
              Goal {todaySolved}/{dailyGoal}
            </span>
            <ChevronDown
              className="size-3.5 text-muted-foreground"
              aria-hidden="true"
            />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className={popoverClass}>
          <PopoverHeader>
            <PopoverTitle className="text-lg font-extrabold tracking-tight">
              Daily Question Goal
            </PopoverTitle>
          </PopoverHeader>
          <div className="space-y-4 rounded-2xl bg-muted/45 p-4">
            <div className="flex items-end justify-between gap-3">
              <p className="text-4xl font-semibold tracking-tight tabular-nums">
                {todaySolved}
                <span className="ml-1 text-base font-normal text-muted-foreground">
                  / {dailyGoal}
                </span>
              </p>
              <span
                className={cn(
                  "pb-1 text-sm",
                  goalReached ? "text-success" : "text-muted-foreground"
                )}
              >
                {goalReached ? "Completed" : `${remainingQuestions} left`}
              </span>
            </div>
            <Progress
              value={goalPct}
              label="Daily goal progress"
              className="h-2 rounded-full"
              indicatorClassName={goalReached ? "bg-success" : "bg-primary"}
            />
            <p className="text-sm text-muted-foreground tabular-nums">
              {todayMinutes} min today
            </p>
          </div>
          <ToggleGroup
            type="single"
            value={presetValue}
            onValueChange={(value) => {
              if (value) applyGoal(Number(value), false)
            }}
            aria-label="Daily question target presets"
            className="grid w-full grid-cols-4 gap-2"
          >
            {DAILY_GOAL_PRESETS.map((preset) => (
              <ToggleGroupItem
                key={preset}
                value={String(preset)}
                variant="outline"
                className="h-11 rounded-xl px-0 text-base font-medium tabular-nums data-[state=on]:border-primary/35 data-[state=on]:bg-accent data-[state=on]:text-accent-text"
              >
                {preset}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <form
            onSubmit={goalForm.handleSubmit(handleSaveCustomGoal, (errs) => {
              if (errs.goal?.message) {
                toast.error(errs.goal.message)
              }
            })}
            noValidate
          >
            <FieldGroup className="gap-2">
              <Field
                className="gap-2"
                data-invalid={
                  Boolean(goalForm.formState.errors.goal) || undefined
                }
              >
                <FieldLabel
                  htmlFor="custom-daily-goal"
                  className="text-sm font-medium text-muted-foreground"
                >
                  Custom target
                </FieldLabel>
                <div className="flex items-center gap-2">
                  <InputGroup className="h-12 min-w-0 flex-1 rounded-xl border-border bg-surface-elevated">
                    <InputGroupAddon align="inline-start" className="pl-0.5">
                      <InputGroupButton
                        size="icon-sm"
                        className="size-11 rounded-lg"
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
                      step={1}
                      inputMode="numeric"
                      aria-invalid={
                        Boolean(goalForm.formState.errors.goal) || undefined
                      }
                      aria-describedby={
                        goalForm.formState.errors.goal
                          ? "daily-goal-error"
                          : undefined
                      }
                      className="min-w-0 text-center text-lg font-medium tabular-nums"
                      {...goalForm.register("goal")}
                    />
                    <InputGroupAddon align="inline-end" className="pr-0.5">
                      <InputGroupButton
                        size="icon-sm"
                        className="size-11 rounded-lg"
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
                    className="h-12 shrink-0 rounded-xl px-4 font-medium"
                  >
                    Save
                  </Button>
                </div>
                <FieldError
                  id="daily-goal-error"
                  errors={[goalForm.formState.errors.goal]}
                />
              </Field>
            </FieldGroup>
          </form>
          <Button
            type="button"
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
            className="h-12 w-full justify-between rounded-xl text-base font-medium"
          >
            {launchingKey === "goal_sprint" ? (
              <Spinner />
            ) : (
              <Zap className="size-4" aria-hidden="true" />
            )}
            {goalReached
              ? `Bonus ${nextGoalBatch}Q Sprint`
              : `Practice Next ${nextGoalBatch} Qs`}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </PopoverContent>
      </Popover>
    </div>
  )
}
