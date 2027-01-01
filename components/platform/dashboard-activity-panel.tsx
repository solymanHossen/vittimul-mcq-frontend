"use client"

import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"
import { useEffect, useRef, useState, type KeyboardEvent } from "react"
import Link from "next/link"
import {
  ArrowUpRight,
  BarChart3,
  ChevronRight,
  History,
  Swords,
  Trophy,
} from "lucide-react"
import { cn, getInitials } from "@/lib/utils"
import type { DailyOutputPoint, LeaderboardEntry } from "@/types/domain"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"

interface DashboardActivityPanelProps {
  dailyOutput: DailyOutputPoint[]
  dailyGoal: number
  outputDays: "7" | "14" | "30"
  onOutputDaysChange: (value: "7" | "14" | "30") => void
  topLeaderboard: LeaderboardEntry[]
  currentUserEntry?: LeaderboardEntry
  rank?: number
  recentFeed: Array<{
    id: string
    type: "EXAM" | "BATTLE"
    title: string
    detail: string
    timestampMs: number
    href: string
  }>
  loading?: boolean
  unavailable?: boolean
}

export function DashboardActivityPanel({
  dailyOutput,
  dailyGoal,
  outputDays,
  onOutputDaysChange,
  topLeaderboard,
  currentUserEntry,
  rank,
  recentFeed,
  loading = false,
  unavailable = false,
}: DashboardActivityPanelProps) {
  const [metric, setMetric] = useState<"questions" | "minutes">("questions")
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const chartViewport = useRef<HTMLDivElement>(null)
  const dayButtons = useRef<Array<HTMLButtonElement | null>>([])
  const activePoint =
    dailyOutput.find((point) => point.dateIso === selectedDate) ??
    dailyOutput.at(-1)
  const activeIndex = dailyOutput.findIndex(
    (point) => point.dateIso === activePoint?.dateIso
  )
  const totalQuestions = dailyOutput.reduce(
    (sum, point) => sum + point.questionsSolved,
    0
  )
  const totalMinutes = dailyOutput.reduce(
    (sum, point) => sum + point.minutesStudied,
    0
  )
  const total = metric === "questions" ? totalQuestions : totalMinutes
  const maximum = Math.max(
    1,
    metric === "questions" ? dailyGoal : 0,
    ...dailyOutput.map((point) =>
      metric === "questions" ? point.questionsSolved : point.minutesStudied
    )
  )
  const chartScale = Math.ceil(maximum * 1.15)
  const hasActivity = totalQuestions > 0 || totalMinutes > 0

  useEffect(() => {
    const viewport = chartViewport.current
    const selected = dayButtons.current[activeIndex]
    if (!viewport || !selected) return
    const rightEdge = selected.offsetLeft + selected.offsetWidth
    if (rightEdge > viewport.scrollLeft + viewport.clientWidth) {
      viewport.scrollLeft = rightEdge - viewport.clientWidth
    } else if (selected.offsetLeft < viewport.scrollLeft) {
      viewport.scrollLeft = selected.offsetLeft
    }
  }, [activeIndex, dailyOutput])

  function moveDay(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex = index
    if (event.key === "ArrowRight")
      nextIndex = Math.min(dailyOutput.length - 1, index + 1)
    else if (event.key === "ArrowLeft") nextIndex = Math.max(0, index - 1)
    else if (event.key === "Home") nextIndex = 0
    else if (event.key === "End") nextIndex = dailyOutput.length - 1
    else return
    event.preventDefault()
    setSelectedDate(dailyOutput[nextIndex].dateIso)
    dayButtons.current[nextIndex]?.focus()
  }

  return (
    <section
      aria-label="Activity and rankings"
      className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]"
    >
      <div
        className={cn(CARD_SURFACE_CLASS, "flex min-w-0 flex-col p-4")}
        aria-busy={loading}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold tracking-tight">Daily Output</h2>
          <ToggleGroup
            type="single"
            value={metric}
            onValueChange={(value) => {
              if (value) setMetric(value as "questions" | "minutes")
            }}
            aria-label="Daily output metric"
            className="gap-0 rounded-xl bg-muted/60 p-1"
          >
            <ToggleGroupItem
              value="questions"
              className="h-11 min-w-12 rounded-lg px-3 text-sm font-bold data-[state=on]:bg-surface-elevated data-[state=on]:text-foreground data-[state=on]:shadow-xs"
            >
              Qs
            </ToggleGroupItem>
            <ToggleGroupItem
              value="minutes"
              className="h-11 min-w-12 rounded-lg px-3 text-sm font-bold data-[state=on]:bg-surface-elevated data-[state=on]:text-foreground data-[state=on]:shadow-xs"
            >
              Min
            </ToggleGroupItem>
          </ToggleGroup>
        </div>

        <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[1.75rem] leading-none font-extrabold tracking-tight tabular-nums sm:text-[2rem]">
              {unavailable ? "—" : total.toLocaleString()}
              <span className="text-sm font-bold tracking-normal text-muted-foreground">
                {metric === "questions" ? "questions" : "minutes"}
              </span>
            </p>
            <p className="mt-1 text-xs font-bold text-muted-foreground">
              {unavailable
                ? "Activity unavailable"
                : metric === "minutes"
                  ? `${totalMinutes.toLocaleString()} min total`
                  : `${outputDays} days`}
            </p>
          </div>
          <ToggleGroup
            type="single"
            value={outputDays}
            onValueChange={(value) => {
              if (!value) return
              setSelectedDate(null)
              onOutputDaysChange(value as "7" | "14" | "30")
            }}
            aria-label="Select daily output range"
            className="gap-0 rounded-xl bg-muted/35 p-1"
          >
            {(["7", "14", "30"] as const).map((days) => (
              <ToggleGroupItem
                key={days}
                value={days}
                className="h-11 min-w-11 rounded-lg px-3 text-sm font-bold text-muted-foreground data-[state=on]:bg-accent data-[state=on]:text-accent-text"
              >
                {days}D
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        {unavailable ? (
          <div className="flex min-h-28 flex-1 items-center justify-center gap-3 text-muted-foreground">
            <BarChart3 className="size-5" aria-hidden="true" />
            <p className="text-sm">Use Retry to refresh.</p>
          </div>
        ) : (
          <>
            <div
              className={cn(
                "mt-4 min-w-0 transition-opacity motion-reduce:transition-none",
                loading && "opacity-50"
              )}
            >
              <div className="mb-2 flex items-center justify-between gap-3 text-xs font-semibold text-muted-foreground">
                <span>{chartScale}</span>
                {metric === "questions" && (
                  <span className="flex items-center gap-1.5 text-success">
                    <span
                      className="w-3 border-t border-dashed border-success"
                      aria-hidden="true"
                    />
                    Goal {dailyGoal}Q
                  </span>
                )}
              </div>
              <div
                ref={chartViewport}
                className="max-w-full overflow-x-auto overscroll-x-contain pb-1"
              >
                <div
                  className="relative flex h-32 items-end sm:h-36"
                  style={{ minWidth: `${dailyOutput.length * 44}px` }}
                  role="group"
                  aria-label={`Daily ${metric} chart for last ${outputDays} days`}
                >
                  <div
                    className="pointer-events-none absolute inset-x-0 top-0 bottom-8 flex flex-col justify-between"
                    aria-hidden="true"
                  >
                    <div className="border-t border-dashed border-border/70" />
                    <div className="border-t border-dashed border-border/70" />
                    <div className="border-t border-border" />
                  </div>
                  {metric === "questions" && (
                    <div
                      className="pointer-events-none absolute inset-x-0 top-0 bottom-8"
                      aria-hidden="true"
                    >
                      <div
                        className="absolute inset-x-0 border-t border-dashed border-success/50"
                        style={{ bottom: `${(dailyGoal / chartScale) * 100}%` }}
                      />
                    </div>
                  )}
                  {dailyOutput.map((point, index) => {
                    const value =
                      metric === "questions"
                        ? point.questionsSolved
                        : point.minutesStudied
                    const selected = activePoint?.dateIso === point.dateIso
                    return (
                      <button
                        key={point.dateIso}
                        ref={(node) => {
                          dayButtons.current[index] = node
                        }}
                        type="button"
                        aria-pressed={selected}
                        aria-label={`${point.dateIso}: ${point.questionsSolved} questions, ${point.minutesStudied} minutes`}
                        tabIndex={selected ? 0 : -1}
                        onKeyDown={(event) => moveDay(event, index)}
                        onFocus={() => setSelectedDate(point.dateIso)}
                        onClick={() => setSelectedDate(point.dateIso)}
                        className="group relative flex h-full min-w-11 flex-1 flex-col items-center rounded-lg px-2 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                      >
                        <span
                          className="relative flex w-full flex-1 items-end justify-center"
                          aria-hidden="true"
                        >
                          <span
                            className={cn(
                              "relative w-full max-w-9 rounded-t-lg transition-[height,background-color] duration-300 motion-reduce:transition-none",
                              selected
                                ? "bg-primary"
                                : "bg-primary/25 group-hover:bg-primary/50"
                            )}
                            style={{
                              height:
                                value > 0
                                  ? `${Math.max(3, (value / chartScale) * 100)}%`
                                  : "3px",
                            }}
                          >
                            {selected && value > 0 && (
                              <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-xs font-bold text-accent-text tabular-nums">
                                {value}
                              </span>
                            )}
                          </span>
                        </span>
                        <span
                          className={cn(
                            "flex h-8 shrink-0 items-end text-xs font-semibold tabular-nums",
                            selected
                              ? "font-bold text-accent-text"
                              : "text-muted-foreground"
                          )}
                          aria-hidden="true"
                        >
                          {point.dayLabel}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>
            {activePoint && (
              <div
                className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3 text-xs font-semibold"
                aria-live="polite"
                aria-atomic="true"
              >
                <span className="text-muted-foreground">
                  {activePoint.dateIso}
                </span>
                <span className="flex items-center gap-3 tabular-nums">
                  <span className="font-bold">
                    {activePoint.questionsSolved} Qs
                  </span>
                  <span className="text-muted-foreground">
                    {activePoint.minutesStudied} min
                  </span>
                </span>
              </div>
            )}
            {!hasActivity && (
              <Link
                href="/quick-practice"
                className="mt-2 inline-flex min-h-11 items-center gap-2 self-start rounded-lg text-sm font-bold text-accent-text outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                Start your first practice
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Link>
            )}
          </>
        )}
        {loading && (
          <span className="sr-only" role="status">
            <Spinner /> Updating activity
          </span>
        )}
      </div>

      <div className={cn(CARD_SURFACE_CLASS, "flex min-w-0 flex-col p-4")} >
        <div className="mb-2 flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold tracking-tight">Leaderboard</h2>
          <Button
            asChild
            variant="ghost"
            className="size-11 shrink-0 rounded-xl text-muted-foreground"
          >
            <Link href="/leaderboard" aria-label="View full leaderboard">
              <ArrowUpRight className="size-5" aria-hidden="true" />
            </Link>
          </Button>
        </div>
        <Tabs defaultValue="ranks" className="flex flex-1 flex-col gap-3">
          <TabsList className="grid min-h-13 w-full grid-cols-2 rounded-xl border-0 bg-muted/60 p-1">
            <TabsTrigger
              value="ranks"
              className="h-11 rounded-lg text-sm font-bold"
            >
              Top 3
            </TabsTrigger>
            <TabsTrigger
              value="recent"
              className="h-11 rounded-lg text-sm font-bold"
            >
              Recent
            </TabsTrigger>
          </TabsList>
          <TabsContent value="ranks" className="flex flex-1 flex-col gap-3">
            {unavailable ? (
              <div className="flex min-h-28 flex-1 items-center justify-center text-sm text-muted-foreground">
                Rankings unavailable
              </div>
            ) : topLeaderboard.length === 0 ? (
              <div className="flex min-h-28 flex-1 flex-col items-center justify-center gap-3 text-center">
                <Trophy
                  className="size-7 text-muted-foreground"
                  aria-hidden="true"
                />
                <p className="text-base font-bold">No rankings yet</p>
                <Link
                  href="/exams"
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm text-accent-text outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  Take a test{" "}
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </Link>
              </div>
            ) : (
              <ol className="flex flex-col divide-y divide-border/60">
                {topLeaderboard.slice(0, 3).map((entry, index) => (
                  <li
                    key={entry.userId}
                    className="flex min-w-0 items-center gap-3 py-2.5 first:pt-1"
                  >
                    <span
                      className={cn(
                        "w-3 shrink-0 text-sm font-bold tabular-nums",
                        index === 0 ? "text-warning" : "text-muted-foreground"
                      )}
                    >
                      {index + 1}
                    </span>
                    <Avatar className="size-9 shrink-0 rounded-full after:rounded-full">
                      <AvatarFallback
                        className={cn(
                          "rounded-full text-sm font-bold",
                          index === 0
                            ? "bg-warning-subtle text-warning"
                            : "bg-muted text-muted-foreground"
                        )}
                      >
                        {getInitials(entry.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{entry.name}</p>
                      <p className="mt-0.5 text-xs font-medium text-muted-foreground">
                        {entry.accuracy}% accuracy
                      </p>
                    </div>
                    <span className="shrink-0 text-base font-extrabold tracking-tight tabular-nums">
                      {entry.points.toLocaleString()}
                      <span className="ml-1 text-xs font-medium text-muted-foreground">
                        pts
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
            {!unavailable && currentUserEntry && (
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 rounded-xl bg-accent/60 p-3">
                <div className="flex items-center gap-2">
                  <span className="text-lg font-extrabold tracking-tight text-accent-text tabular-nums">
                    #{rank ?? "—"}
                  </span>
                  <span className="text-xs font-semibold text-muted-foreground">
                    You
                  </span>
                </div>
                <span className="text-sm font-extrabold text-accent-text tabular-nums">
                  {currentUserEntry.points.toLocaleString()} pts
                </span>
              </div>
            )}
          </TabsContent>
          <TabsContent value="recent" className="flex flex-1 flex-col">
            {recentFeed.length === 0 ? (
              <div className="flex min-h-28 flex-1 flex-col items-center justify-center gap-3 text-center">
                <History
                  className="size-7 text-muted-foreground"
                  aria-hidden="true"
                />
                <p className="text-base font-bold">No recent activity</p>
              </div>
            ) : (
              <ul className="flex flex-col divide-y divide-border/60">
                {recentFeed.map((item) => (
                  <li key={item.id}>
                    <Link
                      href={item.href}
                      className="group flex min-h-14 items-center gap-3 rounded-xl py-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span
                        className={cn(
                          "flex size-9 shrink-0 items-center justify-center rounded-xl",
                          item.type === "BATTLE"
                            ? "bg-warning-subtle text-warning"
                            : "bg-accent text-accent-text"
                        )}
                      >
                        {item.type === "BATTLE" ? (
                          <Swords className="size-5" aria-hidden="true" />
                        ) : (
                          <History className="size-5" aria-hidden="true" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-bold transition-colors group-hover:text-accent-text">
                          {item.title}
                        </span>
                        <span className="mt-1 block truncate text-xs font-medium text-muted-foreground">
                          {item.detail}
                        </span>
                      </span>
                      <ChevronRight
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </section>
  )
}
