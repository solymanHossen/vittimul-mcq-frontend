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
  FilterPopover,
  FilterSearchInput,
  FilterSegmentGroup,
  FilterToolbar,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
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
import {
  BookOpen,
  Flame,
  Medal,
  Swords,
  Trophy,
  Users,
  Zap,
} from "lucide-react"

const DEFAULT_TRACK_TABS = [
  { value: "ALL", label: "All Tracks" },
  { value: "BCS", label: "BCS" },
  { value: "BANK", label: "BANK" },
  { value: "NTRCA", label: "NTRCA" },
  { value: "PRIMARY", label: "PRIMARY" },
] as const

const EMPTY_ENTRIES: LeaderboardEntry[] = []

type LeaderboardSort = "points" | "accuracy" | "streak"

function getRankVisual(index: number) {
  if (index === 0) {
    return {
      borderClass: "border-t-4 border-t-warning",
      numberClass: "text-warning",
      badgeClass: "border-warning/30 bg-warning-subtle text-warning",
      avatarClass: "bg-warning-subtle text-warning",
    }
  }
  if (index === 1) {
    return {
      borderClass: "border-t-4 border-t-primary",
      numberClass: "text-accent-text",
      badgeClass: "border-primary/25 bg-accent text-accent-text",
      avatarClass: "bg-accent text-accent-text",
    }
  }
  return {
    borderClass: "border-t-4 border-t-border",
    numberClass: "text-muted-foreground",
    badgeClass: "border-border bg-muted text-foreground",
    avatarClass: "bg-muted text-foreground",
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
      { value: "ALL", label: "All Tracks" },
    ]
    for (const cat of categories) {
      const code = cat.code.trim()
      if (!code || seen.has(code)) continue
      seen.add(code)
      dynamic.push({ value: code, label: cat.name })
    }
    return dynamic.slice(0, 7)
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
          b.entry.accuracy - a.entry.accuracy ||
          b.entry.points - a.entry.points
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

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <h1 className="sr-only">Leaderboard</h1>

      {leaderboardQuery.isError && (
        <QueryErrorAlert
          title="Could not load leaderboard"
          description="Ranking data is temporarily unavailable. Please retry."
          onRetry={() => void leaderboardQuery.refetch()}
        />
      )}

      {/* Unified Filter Toolbar */}
      <FilterToolbar
        aria-label="Filter leaderboard"
        chips={activeChips}
        onResetAll={resetAllFilters}
      >
        <FilterSegmentGroup
          value={track}
          onValueChange={setTrack}
          ariaLabel="Ranking track"
          options={trackOptions}
        />

        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-xl xl:justify-end">
          <FilterSearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search learner or track..."
            ariaLabel="Search leaderboard learners"
          />

          <FilterPopover
            open={filtersOpen}
            onOpenChange={setFiltersOpen}
            activeCount={activeFacetCount}
            title="Filter Rankings"
            onClear={() => {
              setMinAccuracy("ALL")
              setSortBy("points")
            }}
          >
            <FilterField label="Minimum Accuracy">
              <Select value={minAccuracy} onValueChange={setMinAccuracy}>
                <SelectTrigger
                  aria-label="Filter by minimum accuracy"
                  className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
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
                  className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                >
                  <SelectValue placeholder="Total Points" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="points">Total Points (Rank)</SelectItem>
                    <SelectItem value="accuracy">Highest Accuracy</SelectItem>
                    <SelectItem value="streak">Longest Streak</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </FilterField>
          </FilterPopover>
        </div>
      </FilterToolbar>

      {/* Bold Personal KPI Strip */}
      <section
        aria-label="Your ranking"
        className="grid grid-cols-2 gap-4 xl:grid-cols-4"
      >
        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col justify-between gap-3 p-4 sm:p-5"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-extrabold text-muted-foreground">
              Your Rank
            </span>
            <Trophy
              className="size-5 shrink-0 text-warning"
              aria-hidden="true"
            />
          </div>
          <p className="font-display text-3xl leading-none font-extrabold tracking-tight text-warning tabular-nums sm:text-4xl">
            {currentUserRank == null ? "—" : `#${currentUserRank}`}
          </p>
        </div>

        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col justify-between gap-3 p-4 sm:p-5"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-extrabold text-muted-foreground">
              Total Points
            </span>
            <Zap
              className="size-5 shrink-0 text-accent-text"
              aria-hidden="true"
            />
          </div>
          <div className="flex flex-wrap items-baseline gap-1.5">
            <p className="font-display text-3xl leading-none font-extrabold tracking-tight text-accent-text tabular-nums sm:text-4xl">
              {(currentUserEntry?.points ?? 0).toLocaleString()}
            </p>
            <span className="text-sm font-extrabold text-muted-foreground">
              pts
            </span>
          </div>
        </div>

        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col justify-between gap-3 p-4 sm:p-5"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-extrabold text-muted-foreground">
              Exams Taken
            </span>
            <BookOpen
              className="size-5 shrink-0 text-success"
              aria-hidden="true"
            />
          </div>
          <p className="font-display text-3xl leading-none font-extrabold tracking-tight text-success tabular-nums sm:text-4xl">
            {currentUserEntry?.examsTaken ?? 0}
          </p>
        </div>

        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex min-w-0 flex-col justify-between gap-3 p-4 sm:p-5"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-sm font-extrabold text-muted-foreground">
              Battles Won
            </span>
            <Swords
              className="size-5 shrink-0 text-foreground"
              aria-hidden="true"
            />
          </div>
          <p className="font-display text-3xl leading-none font-extrabold tracking-tight text-foreground tabular-nums sm:text-4xl">
            {currentUserEntry?.battlesWon ?? 0}
          </p>
        </div>
      </section>

      {loading ? (
        <div className="flex flex-col gap-5" role="status" aria-busy="true">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-36 rounded-lg" />
            ))}
          </div>
          <Skeleton className="h-96 rounded-lg" />
        </div>
      ) : (
        <>
          {/* Top 3 Podium Cards */}
          {topThree.length > 0 && (
            <section
              aria-label="Top three learners"
              className="grid grid-cols-1 gap-4 md:grid-cols-3"
            >
              {topThree.map((entry, idx) => {
                const visual = getRankVisual(idx)
                const isMe = entry.userId === currentUserEntry?.userId
                return (
                  <article
                    key={entry.userId}
                    className={cn(
                      CARD_SURFACE_CLASS,
                      "flex min-w-0 flex-col justify-between gap-4 p-4 sm:p-5",
                      visual.borderClass,
                      isMe && "bg-accent/35"
                    )}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar className="size-11 shrink-0 rounded-md after:rounded-md">
                          <AvatarFallback
                            className={cn(
                              "rounded-md text-sm font-extrabold",
                              visual.avatarClass
                            )}
                          >
                            {getInitials(entry.name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Badge
                              variant="outline"
                              className={cn(
                                "rounded-sm px-2 py-0.5 text-xs font-extrabold tabular-nums sm:text-sm",
                                visual.badgeClass
                              )}
                            >
                              #{idx + 1}
                            </Badge>
                            {isMe && (
                              <Badge
                                variant="accent"
                                className="rounded-sm px-2 py-0.5 text-xs font-extrabold"
                              >
                                You
                              </Badge>
                            )}
                          </div>
                          <h2 className="mt-1 truncate font-display text-lg font-extrabold text-foreground sm:text-xl">
                            {entry.name}
                          </h2>
                        </div>
                      </div>

                      <div className="shrink-0 text-right tabular-nums">
                        <p className="font-display text-2xl leading-none font-extrabold text-foreground sm:text-3xl">
                          {entry.points.toLocaleString()}
                        </p>
                        <p className="mt-1 text-sm font-bold text-muted-foreground">
                          pts
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/75 pt-4 text-sm font-semibold text-muted-foreground tabular-nums sm:text-base">
                      <span>{entry.track}</span>
                      <div className="flex items-center gap-3">
                        <span className="font-extrabold text-foreground">
                          {entry.accuracy}% acc
                        </span>
                        {entry.streakDays > 0 && (
                          <span className="inline-flex items-center gap-1 font-extrabold text-warning">
                            <Flame className="size-4" aria-hidden="true" />
                            {entry.streakDays}d
                          </span>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </section>
          )}

          {/* Full Rankings Table */}
          <section
            aria-label="Full leaderboard rankings"
            className={cn(CARD_SURFACE_CLASS, "flex min-w-0 flex-col gap-4 p-4 sm:p-5")}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <Medal
                  className="size-6 shrink-0 text-accent-text"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
                <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                  Rankings
                </h2>
              </div>
              <div className="flex items-center gap-2 text-sm font-extrabold text-muted-foreground tabular-nums sm:text-base">
                <Users className="size-4" aria-hidden="true" />
                <span>{totalLearners.toLocaleString()} learners</span>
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
              <div className="overflow-x-auto border-t border-border/75 pt-2">
                <Table
                  className="table-fixed"
                  aria-label={`${track === "ALL" ? "All tracks" : track} rankings`}
                >
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-18 px-3 py-3 text-sm font-extrabold text-muted-foreground sm:w-20">
                        Rank
                      </TableHead>
                      <TableHead className="px-3 py-3 text-sm font-extrabold text-muted-foreground">
                        Learner
                      </TableHead>
                      <TableHead className="hidden w-36 py-3 text-sm font-extrabold text-muted-foreground sm:table-cell">
                        Track
                      </TableHead>
                      <TableHead className="hidden w-28 py-3 text-right text-sm font-extrabold text-muted-foreground md:table-cell">
                        Accuracy
                      </TableHead>
                      <TableHead className="w-28 px-3 py-3 text-right text-sm font-extrabold text-muted-foreground sm:w-32">
                        Points
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRankedEntries.map(({ entry, rankIndex }) => {
                      const isMe = entry.userId === currentUserEntry?.userId
                      const visual = getRankVisual(rankIndex)
                      return (
                        <TableRow
                          key={entry.userId}
                          className={cn(
                            "transition-[background-color] duration-150 ease-out hover:bg-muted/35",
                            isMe && "bg-accent/50 hover:bg-accent/65"
                          )}
                        >
                          <TableCell className="px-3 py-3.5 font-display text-base font-extrabold tabular-nums sm:text-lg">
                            <span
                              className={cn(
                                rankIndex < 3
                                  ? visual.numberClass
                                  : "text-muted-foreground"
                              )}
                            >
                              #{String(rankIndex + 1).padStart(2, "0")}
                            </span>
                          </TableCell>
                          <TableCell className="px-3 py-3.5">
                            <div className="flex min-w-0 items-center gap-3">
                              <Avatar className="hidden size-9 shrink-0 rounded-md after:rounded-md sm:flex">
                                <AvatarFallback
                                  className={cn(
                                    "rounded-md text-xs font-extrabold",
                                    rankIndex < 3
                                      ? visual.avatarClass
                                      : "bg-muted text-foreground"
                                  )}
                                >
                                  {getInitials(entry.name)}
                                </AvatarFallback>
                              </Avatar>
                              <div className="flex min-w-0 flex-wrap items-center gap-2">
                                <span className="min-w-0 truncate text-sm font-extrabold text-foreground sm:text-base">
                                  {entry.name}
                                </span>
                                {isMe && (
                                  <Badge
                                    variant="accent"
                                    className="rounded-sm px-2 py-0.5 text-xs font-extrabold"
                                  >
                                    You
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell
                            className="hidden truncate py-3.5 text-sm font-semibold text-muted-foreground sm:table-cell sm:text-base"
                            title={entry.track}
                          >
                            {entry.track}
                          </TableCell>
                          <TableCell className="hidden py-3.5 text-right text-sm font-extrabold tabular-nums md:table-cell sm:text-base">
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
                          <TableCell className="px-3 py-3.5 text-right font-display text-base font-extrabold text-foreground tabular-nums sm:text-lg">
                            {entry.points.toLocaleString()}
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
