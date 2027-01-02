"use client"

import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"
import { useMemo, useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { cn, getInitials } from "@/lib/utils"
import type { LeaderboardEntry } from "@/types/domain"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { EmptyState } from "@/components/ui/empty-state"
import { QueryErrorAlert } from "@/components/ui/query-error-alert"
import {
  FilterField,
  FilterSegmentGroup,
  UnifiedFilterBar,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
import { PageHeader } from "@/components/ui/page-header"
import { Progress } from "@/components/ui/progress"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Crown, Trophy } from "lucide-react"

const DEFAULT_TRACK_TABS = [
  { value: "ALL", label: "Overall" },
  { value: "BCS", label: "BCS" },
  { value: "BANK", label: "BANK" },
  { value: "NTRCA", label: "NTRCA" },
  { value: "PRIMARY", label: "PRIMARY" },
] as const

const EMPTY_ENTRIES: LeaderboardEntry[] = []

type LeaderboardSort = "points" | "accuracy" | "streak"

function getPodiumStyle(rankIndex: number) {
  if (rankIndex === 0) {
    return {
      cardClass:
        "border-warning/60 ring-1 ring-warning/30 shadow-md md:order-2 md:-translate-y-1",
      badgeClass: "border-warning/30 bg-warning-subtle text-warning",
      avatarClass: "size-14 after:border-warning/30",
      avatarFallbackClass: "bg-warning-subtle text-warning text-base",
    }
  }
  if (rankIndex === 1) {
    return {
      cardClass: "md:order-1",
      badgeClass: "border-border bg-muted text-foreground",
      avatarClass: "size-12 after:border-border",
      avatarFallbackClass: "bg-muted text-foreground text-sm",
    }
  }
  return {
    cardClass: "md:order-3",
    badgeClass: "border-primary/20 bg-accent text-accent-text",
    avatarClass: "size-12 after:border-primary/20",
    avatarFallbackClass: "bg-accent text-accent-text text-sm",
  }
}

export function LeaderboardClient() {
  const { categories } = useWorkspaceCategory()
  const [track, setTrack] = useState<string>("ALL")
  const [searchQuery, setSearchQuery] = useState("")
  const [minAccuracy, setMinAccuracy] = useState("ALL")
  const [sortBy, setSortBy] = useState<LeaderboardSort>("points")
  const [filtersOpen, setFiltersOpen] = useState(false)

  const trackOptions = useMemo(() => {
    if (!categories || categories.length === 0) {
      return [...DEFAULT_TRACK_TABS]
    }
    const seen = new Set<string>(["ALL"])
    const dynamic: Array<{ value: string; label: string }> = [
      { value: "ALL", label: "Overall" },
    ]
    for (const cat of categories) {
      const code = cat.code.trim()
      if (!code || seen.has(code)) continue
      seen.add(code)
      dynamic.push({ value: code, label: cat.name })
    }
    return dynamic.slice(0, 6)
  }, [categories])

  const leaderboardQuery = useQuery({
    queryKey: [...queryKeys.leaderboard.all, track] as const,
    queryFn: async ({ signal }) => {
      const res = await api.get<{
        totalLearners: number
        entries: LeaderboardEntry[]
        currentUserRank: number
        currentUserEntry: LeaderboardEntry
      }>(`/leaderboard?track=${encodeURIComponent(track)}`, { signal })
      return res.data
    },
    placeholderData: keepPreviousData,
  })

  const entries = leaderboardQuery.data?.entries ?? EMPTY_ENTRIES
  const totalLearners = leaderboardQuery.data?.totalLearners ?? 0
  const currentUserRank = leaderboardQuery.data?.currentUserRank ?? null
  const currentUserEntry = leaderboardQuery.data?.currentUserEntry ?? null
  const loading = leaderboardQuery.isPending && !leaderboardQuery.data

  const rankedEntries = useMemo(
    () => entries.map((entry, idx) => ({ entry, rankIndex: idx })),
    [entries]
  )

  const filteredRankedEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const minAccNum = minAccuracy === "ALL" ? 0 : Number(minAccuracy)
    const list = rankedEntries.filter(({ entry }) => {
      if (minAccNum > 0 && entry.accuracy < minAccNum) return false
      if (!q) return true
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.track.toLowerCase().includes(q)
      )
    })

    if (sortBy === "accuracy") {
      return [...list].sort(
        (a, b) =>
          b.entry.accuracy - a.entry.accuracy || b.entry.points - a.entry.points
      )
    }
    if (sortBy === "streak") {
      return [...list].sort(
        (a, b) =>
          b.entry.streakDays - a.entry.streakDays ||
          b.entry.points - a.entry.points
      )
    }
    return list
  }, [rankedEntries, searchQuery, minAccuracy, sortBy])

  const topThree = entries.slice(0, 3)

  const standingInfo = useMemo(() => {
    if (!currentUserEntry) return null
    const entryIndex = entries.findIndex(
      (e) => e.userId === currentUserEntry.userId
    )
    const displayRank =
      currentUserRank ?? (entryIndex >= 0 ? entryIndex + 1 : null)
    if (displayRank == null) return null

    const aboveEntry =
      displayRank > 1 && displayRank - 2 < entries.length
        ? entries[displayRank - 2]
        : null
    const deltaPts = aboveEntry
      ? Math.max(0, aboveEntry.points - currentUserEntry.points)
      : null
    const targetPoints = aboveEntry?.points || entries[0]?.points || 0
    const progressPct =
      displayRank === 1
        ? 100
        : targetPoints > 0
          ? Math.min(
              100,
              Math.max(
                0,
                Math.round((currentUserEntry.points / targetPoints) * 100)
              )
            )
          : 0
    const activeTrackLabel =
      track === "ALL"
        ? "Overall"
        : (trackOptions.find((t) => t.value === track)?.label ?? track)

    return {
      displayRank,
      aboveEntry,
      deltaPts,
      progressPct,
      activeTrackLabel,
    }
  }, [currentUserEntry, currentUserRank, entries, track, trackOptions])

  const activeFacetCount = [
    minAccuracy !== "ALL",
    sortBy !== "points",
  ].filter(Boolean).length

  const activeChips: ActiveFilterChip[] = []
  if (track !== "ALL") {
    activeChips.push({
      key: "track",
      label: `Track: ${track}`,
      onClear: () => setTrack("ALL"),
    })
  }
  if (minAccuracy !== "ALL") {
    activeChips.push({
      key: "minAccuracy",
      label: `Accuracy ≥ ${minAccuracy}%`,
      onClear: () => setMinAccuracy("ALL"),
    })
  }
  if (sortBy !== "points") {
    activeChips.push({
      key: "sortBy",
      label: sortBy === "accuracy" ? "Sorted by Accuracy" : "Sorted by Streak",
      onClear: () => setSortBy("points"),
    })
  }
  if (searchQuery.trim()) {
    activeChips.push({
      key: "search",
      label: `Search: "${searchQuery.trim()}"`,
      onClear: () => setSearchQuery(""),
    })
  }

  const resetAllFilters = () => {
    setTrack("ALL")
    setSearchQuery("")
    setMinAccuracy("ALL")
    setSortBy("points")
  }

  const isFilteredTable =
    Boolean(searchQuery.trim()) || minAccuracy !== "ALL" || sortBy !== "points"
  const tableEntries =
    !isFilteredTable && filteredRankedEntries.length > 3
      ? filteredRankedEntries.slice(3)
      : filteredRankedEntries

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <PageHeader
        title="Leaderboard"
        subtitle="Compare accuracy, streaks, and total XP across aspirants."
        actions={
          <FilterSegmentGroup
            value={track}
            onValueChange={setTrack}
            ariaLabel="Ranking track"
            options={trackOptions}
          />
        }
      />

      {leaderboardQuery.isError && (
        <QueryErrorAlert
          title="Could not load leaderboard"
          description="Ranking data is temporarily unavailable. Please retry."
          onRetry={() => void leaderboardQuery.refetch()}
        />
      )}

      {loading ? (
        <div className="flex flex-col gap-5" role="status" aria-busy="true">
          <Skeleton className="h-20 rounded-[20px]" />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-44 rounded-[20px]" />
            ))}
          </div>
          <Skeleton className="h-96 rounded-[20px]" />
        </div>
      ) : (
        <>
          {/* Your Standing Progress Banner */}
          {currentUserEntry && standingInfo && (
            <section
              aria-label="Your standing"
              className={cn(
                CARD_SURFACE_CLASS,
                "flex flex-col gap-3.5 border-primary/30 px-5 py-4 sm:flex-row sm:items-center sm:gap-4"
              )}
            >
              <Avatar className="size-10 rounded-full after:rounded-full after:border-transparent">
                <AvatarFallback className="rounded-full bg-accent text-xs font-extrabold text-accent-text">
                  {getInitials(currentUserEntry.name)}
                </AvatarFallback>
              </Avatar>

              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display text-sm font-extrabold tracking-tight text-foreground sm:text-base">
                    Your Standing: #{standingInfo.displayRank}{" "}
                    {standingInfo.activeTrackLabel}
                  </p>
                  {standingInfo.displayRank > 1 &&
                  standingInfo.deltaPts !== null ? (
                    <Badge variant="accent" className="tabular-nums">
                      {standingInfo.deltaPts.toLocaleString()} pts behind #
                      {standingInfo.displayRank - 1}
                    </Badge>
                  ) : (
                    <Badge variant="warning">Leading the board</Badge>
                  )}
                </div>
                <Progress
                  value={standingInfo.progressPct}
                  label="Progress toward next rank"
                  className="h-2 rounded-full"
                />
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2.5 sm:justify-end">
                <span className="font-display text-lg font-extrabold tracking-tight text-accent-text tabular-nums sm:text-xl">
                  {currentUserEntry.points.toLocaleString()} pts
                </span>
                <Badge variant="success" className="tabular-nums">
                  {currentUserEntry.accuracy}% acc
                </Badge>
              </div>
            </section>
          )}

          {/* Top 3 Podium Row: #2 left, #1 elevated center, #3 right */}
          {topThree.length > 0 && (
            <section
              aria-label="Top three learners"
              className="grid grid-cols-1 items-stretch gap-4 pt-1 md:grid-cols-3"
            >
              {topThree.map((entry, idx) => {
                const style = getPodiumStyle(idx)
                const isMe = entry.userId === currentUserEntry?.userId
                return (
                  <article
                    key={entry.userId}
                    className={cn(
                      CARD_SURFACE_CLASS,
                      "flex min-w-0 flex-col items-center justify-center gap-2 px-5 py-6 text-center",
                      style.cardClass,
                      isMe && idx !== 0 && "bg-accent/35"
                    )}
                  >
                    <div className="flex items-center gap-1.5">
                      {idx === 0 && (
                        <Crown
                          className="size-4 text-warning"
                          strokeWidth={2.2}
                          aria-hidden="true"
                        />
                      )}
                      <Badge
                        variant="outline"
                        className={cn("tabular-nums", style.badgeClass)}
                      >
                        #{idx + 1}
                      </Badge>
                      {isMe && <Badge variant="accent">You</Badge>}
                    </div>

                    <Avatar
                      className={cn(
                        "mt-1 rounded-full after:rounded-full",
                        style.avatarClass
                      )}
                    >
                      <AvatarFallback
                        className={cn(
                          "rounded-full font-extrabold",
                          style.avatarFallbackClass
                        )}
                      >
                        {getInitials(entry.name)}
                      </AvatarFallback>
                    </Avatar>

                    <h2 className="mt-1 max-w-full truncate font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                      {entry.name}
                    </h2>

                    <p className="font-display text-2xl leading-none font-extrabold tracking-tight text-accent-text tabular-nums sm:text-[26px]">
                      {entry.points.toLocaleString()} pts
                    </p>

                    <p className="text-xs font-semibold text-muted-foreground tabular-nums">
                      {entry.accuracy}% accuracy
                    </p>
                  </article>
                )
              })}
            </section>
          )}

          {/* Full Rankings Table Card */}
          <section
            aria-label="Full leaderboard rankings"
            className={cn(
              CARD_SURFACE_CLASS,
              "flex min-w-0 flex-col gap-4 p-4 sm:p-5"
            )}
          >
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-base font-extrabold text-foreground">
                  Rankings
                </span>
                <Badge variant="outline" className="tabular-nums">
                  {totalLearners.toLocaleString()} learners
                </Badge>
                {currentUserRank != null && (
                  <Badge variant="accent" className="tabular-nums">
                    Your rank #{currentUserRank}
                  </Badge>
                )}
                {currentUserEntry && (
                  <Badge variant="secondary" className="tabular-nums">
                    {currentUserEntry.examsTaken} exams
                  </Badge>
                )}
                {currentUserEntry && (
                  <Badge variant="warning" className="tabular-nums">
                    {currentUserEntry.battlesWon} battles won
                  </Badge>
                )}
              </div>

              <div className="w-full min-w-0 flex-1 lg:max-w-md">
                <UnifiedFilterBar
                  aria-label="Filter leaderboard rankings"
                  chips={activeChips}
                  onResetAll={resetAllFilters}
                  search={{
                    value: searchQuery,
                    onChange: setSearchQuery,
                    placeholder: "Search learner or track...",
                    ariaLabel: "Search leaderboard learners",
                  }}
                  filters={{
                    open: filtersOpen,
                    onOpenChange: setFiltersOpen,
                    activeCount: activeFacetCount,
                    title: "Filter Rankings",
                    mobileDescription:
                      "Filter by minimum accuracy or change ranking sort.",
                    onClear: () => {
                      setMinAccuracy("ALL")
                      setSortBy("points")
                    },
                    content: (
                      <>
                        <FilterField label="Minimum Accuracy">
                          <Select
                            value={minAccuracy}
                            onValueChange={setMinAccuracy}
                          >
                            <SelectTrigger
                              aria-label="Filter by minimum accuracy"
                              className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-semibold text-foreground"
                            >
                              <SelectValue placeholder="Any Accuracy" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                <SelectItem value="ALL">Any Accuracy</SelectItem>
                                <SelectItem value="50">50% and above</SelectItem>
                                <SelectItem value="70">70% and above</SelectItem>
                                <SelectItem value="85">85% and above</SelectItem>
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        </FilterField>

                        <FilterField label="Sort Rankings">
                          <Select
                            value={sortBy}
                            onValueChange={(v) => setSortBy(v as LeaderboardSort)}
                          >
                            <SelectTrigger
                              aria-label="Sort rankings"
                              className="h-10 w-full rounded-xl border-border bg-surface-elevated px-3 text-sm font-semibold text-foreground"
                            >
                              <SelectValue placeholder="Total Points" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectGroup>
                                <SelectItem value="points">
                                  Total Points (Rank)
                                </SelectItem>
                                <SelectItem value="accuracy">
                                  Highest Accuracy
                                </SelectItem>
                                <SelectItem value="streak">
                                  Longest Streak
                                </SelectItem>
                              </SelectGroup>
                            </SelectContent>
                          </Select>
                        </FilterField>
                      </>
                    ),
                  }}
                />
              </div>
            </div>

            {filteredRankedEntries.length === 0 ? (
              <EmptyState
                icon={<Trophy aria-hidden="true" />}
                title={
                  entries.length === 0
                    ? "No rankings yet"
                    : "No learners match your filters"
                }
                description={
                  entries.length === 0
                    ? "Complete a model test or 1v1 battle to claim a spot on the leaderboard."
                    : "Try clearing your search or lowering the minimum accuracy filter."
                }
                className="border-0 bg-transparent px-2 py-8"
              />
            ) : (
              <div className="overflow-x-auto">
                <Table
                  aria-label={`${track === "ALL" ? "Overall" : track} rankings`}
                >
                  <TableHeader className="sr-only">
                    <TableRow>
                      <TableHead>Rank</TableHead>
                      <TableHead>Learner</TableHead>
                      <TableHead>Accuracy</TableHead>
                      <TableHead>Streak</TableHead>
                      <TableHead>Exams</TableHead>
                      <TableHead>Points</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {tableEntries.map(({ entry, rankIndex }) => {
                      const isMe = entry.userId === currentUserEntry?.userId
                      return (
                        <TableRow
                          key={entry.userId}
                          className={cn(
                            "border-border/45 transition-colors hover:bg-muted/35",
                            isMe && "bg-accent/60 hover:bg-accent/75"
                          )}
                        >
                          <TableCell className="w-16 text-sm font-bold text-muted-foreground tabular-nums">
                            #{rankIndex + 1}
                          </TableCell>
                          <TableCell className="min-w-48">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <Avatar className="size-8 rounded-full after:rounded-full after:border-transparent">
                                <AvatarFallback
                                  className={cn(
                                    "rounded-full text-xs font-extrabold",
                                    isMe
                                      ? "bg-primary text-primary-foreground"
                                      : "bg-muted text-muted-foreground"
                                  )}
                                >
                                  {getInitials(entry.name)}
                                </AvatarFallback>
                              </Avatar>
                              {isMe && <Badge variant="accent">You</Badge>}
                              <span
                                className={cn(
                                  "truncate text-sm font-extrabold",
                                  isMe
                                    ? "text-accent-text"
                                    : "text-foreground"
                                )}
                              >
                                {entry.name}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-right text-sm font-bold tabular-nums">
                            <span
                              className={cn(
                                entry.accuracy >= 70
                                  ? "text-success"
                                  : entry.accuracy >= 40
                                    ? "text-warning"
                                    : "text-destructive-text"
                              )}
                            >
                              {entry.accuracy}%
                            </span>
                          </TableCell>
                          <TableCell className="hidden text-right text-xs font-bold text-warning tabular-nums sm:table-cell">
                            {entry.streakDays}d streak
                          </TableCell>
                          <TableCell className="hidden text-right text-xs font-semibold text-muted-foreground tabular-nums md:table-cell">
                            {entry.examsTaken} exams
                          </TableCell>
                          <TableCell
                            className={cn(
                              "w-28 text-right font-display text-sm font-extrabold tabular-nums sm:w-32",
                              isMe ? "text-accent-text" : "text-foreground"
                            )}
                          >
                            {entry.points.toLocaleString()} pts
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
