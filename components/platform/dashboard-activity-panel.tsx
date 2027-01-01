"use client"

import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"
import { useEffect, useRef, useState, type KeyboardEvent } from "react"
import Link from "next/link"
import { ArrowUpRight, BarChart3, History, Swords, Trophy } from "lucide-react"
import { cn, getInitials } from "@/lib/utils"
import type { DailyOutputPoint, LeaderboardEntry } from "@/types/domain"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Spinner } from "@/components/ui/spinner"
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
  focusTopicsSlot?: React.ReactNode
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
  focusTopicsSlot,
  loading = false,
  unavailable = false,
}: DashboardActivityPanelProps) {
  const [metric, setMetric] = useState<"questions" | "minutes">("questions")
  const [rightTab, setRightTab] = useState<"ranks" | "recent">("ranks")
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
      className={cn(
        "grid min-w-0 gap-4",
        focusTopicsSlot
          ? "lg:grid-cols-2 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1fr)]"
          : "xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]"
      )}
    >
      {/* Daily Output Card */}
      <div
        className={cn(
          CARD_SURFACE_CLASS,
          "flex min-w-0 flex-col justify-between gap-3 p-5"
        )}
        aria-busy={loading}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground">
              Daily Output
            </h2>
            <span className="text-[13px] font-extrabold text-accent-text tabular-nums">
              {unavailable
                ? "—"
                : `${total.toLocaleString()} ${metric === "questions" ? "Qs" : "min"}`}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <ToggleGroup
              type="single"
              value={metric}
              onValueChange={(value) => {
                if (value) setMetric(value as "questions" | "minutes")
              }}
              aria-label="Daily output metric"
              className="gap-0.5 rounded-[9px] bg-muted p-0.5"
            >
              <ToggleGroupItem
                value="questions"
                className="h-7 min-w-8 rounded-[7px] px-2 text-[11px] font-bold text-muted-foreground data-[state=on]:bg-surface-elevated data-[state=on]:font-extrabold data-[state=on]:text-foreground data-[state=on]:shadow-2xs"
              >
                Qs
              </ToggleGroupItem>
              <ToggleGroupItem
                value="minutes"
                className="h-7 min-w-8 rounded-[7px] px-2 text-[11px] font-bold text-muted-foreground data-[state=on]:bg-surface-elevated data-[state=on]:font-extrabold data-[state=on]:text-foreground data-[state=on]:shadow-2xs"
              >
                Min
              </ToggleGroupItem>
            </ToggleGroup>
            <ToggleGroup
              type="single"
              value={outputDays}
              onValueChange={(value) => {
                if (!value) return
                setSelectedDate(null)
                onOutputDaysChange(value as "7" | "14" | "30")
              }}
              aria-label="Select daily output range"
              className="gap-0.5 rounded-[9px] bg-muted p-0.5"
            >
              {(["7", "14", "30"] as const).map((days) => (
                <ToggleGroupItem
                  key={days}
                  value={days}
                  className="h-7 min-w-8 rounded-[7px] px-2 text-[11px] font-bold text-muted-foreground data-[state=on]:bg-surface-elevated data-[state=on]:font-extrabold data-[state=on]:text-foreground data-[state=on]:shadow-2xs"
                >
                  {days}D
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
        </div>

        {unavailable ? (
          <div className="flex min-h-32 flex-1 items-center justify-center gap-2 text-muted-foreground">
            <BarChart3 className="size-5" aria-hidden="true" />
            <p className="text-sm font-semibold">Activity unavailable</p>
          </div>
        ) : (
          <>
            <div
              className={cn(
                "min-w-0 flex-1 transition-opacity motion-reduce:transition-none",
                loading && "opacity-50"
              )}
            >
              <div
                ref={chartViewport}
                className="max-w-full overflow-x-auto overscroll-x-contain pb-1"
              >
                <div
                  className="relative flex h-40 items-end pt-5"
                  style={{ minWidth: `${dailyOutput.length * 40}px` }}
                  role="group"
                  aria-label={`Daily ${metric} chart for last ${outputDays} days`}
                >
                  <div
                    className="pointer-events-none absolute inset-x-0 top-5 bottom-7 flex flex-col justify-end"
                    aria-hidden="true"
                  >
                    <div className="border-t border-border" />
                  </div>
                  {metric === "questions" && (
                    <div
                      className="pointer-events-none absolute inset-x-0 top-5 bottom-7"
                      aria-hidden="true"
                    >
                      <div
                        className="absolute inset-x-0 border-t border-dashed border-success/70"
                        style={{ bottom: `${(dailyGoal / chartScale) * 100}%` }}
                      >
                        <span className="absolute -top-4 left-0 text-[10.5px] font-bold text-success">
                          {dailyGoal}Q goal
                        </span>
                      </div>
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
                        className="group relative flex h-full min-w-10 flex-1 flex-col items-center rounded-lg px-1 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                      >
                        <span
                          className="relative flex w-full flex-1 items-end justify-center"
                          aria-hidden="true"
                        >
                          <span
                            className={cn(
                              "relative w-full max-w-8 rounded-t-[8px] transition-[height,background-color] duration-300 motion-reduce:transition-none",
                              selected
                                ? "bg-primary"
                                : "bg-primary/18 group-hover:bg-primary/40"
                            )}
                            style={{
                              height:
                                value > 0
                                  ? `${Math.max(4, (value / chartScale) * 100)}%`
                                  : "4px",
                            }}
                          >
                            {selected && value > 0 && (
                              <span className="absolute -top-4.5 left-1/2 -translate-x-1/2 text-[11px] font-extrabold text-accent-text tabular-nums">
                                {value}
                              </span>
                            )}
                          </span>
                        </span>
                        <span
                          className={cn(
                            "flex h-7 shrink-0 items-end text-[11px] font-bold tabular-nums",
                            selected
                              ? "font-extrabold text-accent-text"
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
                className="flex flex-wrap items-center justify-between gap-2 text-xs"
                aria-live="polite"
                aria-atomic="true"
              >
                <span className="font-bold text-muted-foreground">
                  {activePoint.dateIso}
                </span>
                <span className="flex items-center gap-3 font-extrabold text-foreground tabular-nums">
                  <span>{activePoint.questionsSolved} Qs</span>
                  <span className="text-muted-foreground">
                    {activePoint.minutesStudied} min
                  </span>
                </span>
              </div>
            )}
            {!hasActivity && (
              <Link
                href="/quick-practice"
                className="inline-flex items-center gap-1.5 self-start text-xs font-extrabold text-accent-text underline-offset-4 hover:underline"
              >
                Start your first practice
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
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

      {/* Focus Topics Slot (exact Dashboard v3 middle column) */}
      {focusTopicsSlot}

      {/* Leaderboard Card */}
      <div
        className={cn(
          CARD_SURFACE_CLASS,
          "flex min-w-0 flex-col justify-between gap-3 p-5"
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground">
            {rightTab === "ranks" ? "Leaderboard" : "Recent Activity"}
          </h2>
          <div className="flex items-center gap-2">
            {recentFeed.length > 0 && (
              <div
                role="tablist"
                aria-label="Leaderboard view"
                className="inline-flex rounded-[8px] bg-muted p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === "ranks"}
                  onClick={() => setRightTab("ranks")}
                  className={cn(
                    "rounded-[6px] px-2 py-0.5 text-[11px] font-bold transition-colors",
                    rightTab === "ranks"
                      ? "bg-surface-elevated font-extrabold text-foreground shadow-2xs"
                      : "text-muted-foreground"
                  )}
                >
                  Top 3
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === "recent"}
                  onClick={() => setRightTab("recent")}
                  className={cn(
                    "rounded-[6px] px-2 py-0.5 text-[11px] font-bold transition-colors",
                    rightTab === "recent"
                      ? "bg-surface-elevated font-extrabold text-foreground shadow-2xs"
                      : "text-muted-foreground"
                  )}
                >
                  Recent
                </button>
              </div>
            )}
            <Link
              href="/leaderboard"
              className="text-xs font-bold text-accent-text underline-offset-4 hover:underline"
            >
              View all
            </Link>
          </div>
        </div>

        {rightTab === "ranks" ? (
          <>
            {unavailable ? (
              <div className="flex min-h-28 flex-1 items-center justify-center text-sm font-semibold text-muted-foreground">
                Rankings unavailable
              </div>
            ) : topLeaderboard.length === 0 ? (
              <div className="flex min-h-28 flex-1 flex-col items-center justify-center gap-2 text-center">
                <Trophy
                  className="size-6 text-muted-foreground/70"
                  aria-hidden="true"
                />
                <p className="text-sm font-bold text-foreground">
                  No rankings yet
                </p>
                <Link
                  href="/exams"
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-accent-text underline-offset-4 hover:underline"
                >
                  Take a test
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            ) : (
              <ol className="flex flex-1 flex-col justify-center gap-1.5">
                {topLeaderboard.slice(0, 3).map((entry, index) => (
                  <li
                    key={entry.userId}
                    className="flex min-w-0 items-center gap-2.5 py-1"
                  >
                    <span
                      className={cn(
                        "w-3 shrink-0 text-[13px] font-extrabold tabular-nums",
                        index === 0 ? "text-warning" : "text-muted-foreground"
                      )}
                    >
                      {index + 1}
                    </span>
                    <Avatar className="size-8 shrink-0 rounded-full after:hidden">
                      <AvatarFallback
                        className={cn(
                          "rounded-full text-[11px] font-extrabold",
                          index === 0
                            ? "bg-warning-subtle text-warning"
                            : "bg-muted text-muted-foreground"
                        )}
                      >
                        {getInitials(entry.name)}
                      </AvatarFallback>
                    </Avatar>
                    <p className="min-w-0 flex-1 truncate text-[13.5px] font-bold text-foreground">
                      {entry.name}
                    </p>
                    <span className="shrink-0 text-[13.5px] font-extrabold text-foreground tabular-nums">
                      {entry.points.toLocaleString()}
                    </span>
                  </li>
                ))}
              </ol>
            )}

            {!unavailable && currentUserEntry && (
              <div className="flex items-center justify-between gap-2 rounded-[11px] bg-accent px-3 py-2 text-[13px] font-extrabold text-accent-text tabular-nums">
                <span>#{rank ?? "—"} You</span>
                <span>{currentUserEntry.points.toLocaleString()} pts</span>
              </div>
            )}
          </>
        ) : (
          <ul className="flex flex-1 flex-col gap-2">
            {recentFeed.slice(0, 4).map((item) => (
              <li key={item.id}>
                <Link
                  href={item.href}
                  className="group flex items-center gap-2.5 rounded-xl bg-background px-2.5 py-2 transition-colors hover:bg-muted/70"
                >
                  <span
                    className={cn(
                      "flex size-7 shrink-0 items-center justify-center rounded-lg",
                      item.type === "BATTLE"
                        ? "bg-warning-subtle text-warning"
                        : "bg-accent text-accent-text"
                    )}
                  >
                    {item.type === "BATTLE" ? (
                      <Swords className="size-3.5" aria-hidden="true" />
                    ) : (
                      <History className="size-3.5" aria-hidden="true" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] font-bold text-foreground group-hover:text-accent-text">
                      {item.title}
                    </span>
                    <span className="block truncate text-[11px] font-semibold text-muted-foreground">
                      {item.detail}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
