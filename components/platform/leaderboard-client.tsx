"use client"

import { useState } from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn, getInitials } from "@/lib/utils"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import type { LeaderboardEntry } from "@/types/domain"
import { Badge } from "@/components/ui/badge"
import { StatCard } from "@/components/ui/stat-card"
import { Skeleton } from "@/components/ui/skeleton"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  BookOpen,
  Flame,
  Medal,
  Swords,
  Trophy,
  Users,
  Zap,
} from "lucide-react"

const TRACK_TABS = [
  "ALL",
  "BCS",
  "DU Science",
  "BANK",
  "Medical",
  "NTRCA",
] as const

function getRankVisual(index: number) {
  if (index === 0) {
    return {
      borderClass: "border-l-4 border-l-warning",
      numberClass: "text-warning",
      badgeClass: "border-warning/30 bg-warning-subtle text-warning",
      avatarClass: "bg-warning-subtle text-warning",
    }
  }
  if (index === 1) {
    return {
      borderClass: "border-l-4 border-l-primary",
      numberClass: "text-accent-text",
      badgeClass: "border-primary/25 bg-accent text-accent-text",
      avatarClass: "bg-accent text-accent-text",
    }
  }
  return {
    borderClass: "border-l-4 border-l-border",
    numberClass: "text-muted-foreground",
    badgeClass: "border-border bg-muted text-foreground",
    avatarClass: "bg-muted text-foreground",
  }
}

export function LeaderboardClient() {
  const [track, setTrack] = useState<string>("ALL")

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

  const entries = leaderboardQuery.data?.entries ?? []
  const totalLearners = leaderboardQuery.data?.totalLearners ?? 0
  const currentUserRank = leaderboardQuery.data?.currentUserRank ?? null
  const currentUserEntry = leaderboardQuery.data?.currentUserEntry ?? null
  const loading = leaderboardQuery.isPending && !leaderboardQuery.data

  const topThree = entries.slice(0, 3)

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <PageHeader
        title="Leaderboard"
        subtitle="সারা দেশের পরীক্ষার্থীদের সাথে নিজের পয়েন্ট, অ্যাকিউরেসি ও অবস্থান দেখো"
        icon={<Trophy strokeWidth={2.2} />}
        badge={
          <Badge
            variant="outline"
            className="rounded-sm border-primary/25 bg-accent text-xs font-extrabold text-accent-text tabular-nums"
          >
            {totalLearners.toLocaleString()} learners
          </Badge>
        }
      />

      <section
        aria-label="Your ranking"
        className="grid grid-cols-2 gap-2.5 xl:grid-cols-4"
      >
        <StatCard
          label="Your Rank"
          value={currentUserRank == null ? "—" : `#${currentUserRank}`}
          icon={<Trophy />}
          tone="warning"
        />
        <StatCard
          label="Total Points"
          value={(currentUserEntry?.points ?? 0).toLocaleString()}
          unit="pts"
          icon={<Zap />}
          tone="primary"
        />
        <StatCard
          label="Exams Taken"
          value={currentUserEntry?.examsTaken ?? 0}
          icon={<BookOpen />}
          tone="success"
        />
        <StatCard
          label="Battles Won"
          value={currentUserEntry?.battlesWon ?? 0}
          icon={<Swords />}
          tone="default"
        />
      </section>

      {/* Track Selector Tabs */}
      <Tabs value={track} onValueChange={setTrack}>
        <TabsList
          className="h-auto flex-wrap justify-start rounded-md"
          aria-label="Ranking track"
        >
          {TRACK_TABS.map((item) => (
            <TabsTrigger
              key={item}
              value={item}
              className="rounded-sm font-extrabold"
            >
              {item === "ALL" ? "All tracks" : item}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {loading ? (
        <div className="flex flex-col gap-3" role="status" aria-busy="true">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-24 rounded-lg" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-lg" />
        </div>
      ) : (
        <>
          {/* Compact Top 3 Podium Strip */}
          {topThree.length > 0 && (
            <section
              aria-label="Top three learners"
              className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
            >
              {topThree.map((entry, idx) => {
                const visual = getRankVisual(idx)
                const isMe = entry.userId === currentUserEntry?.userId
                return (
                  <div
                    key={entry.userId}
                    className={cn(
                      "flex min-w-0 items-center justify-between gap-3 rounded-lg border border-border bg-surface-elevated px-3.5 py-3 shadow-2xs",
                      visual.borderClass,
                      isMe && "bg-accent/35"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar className="size-9 shrink-0 rounded-md after:rounded-md">
                        <AvatarFallback
                          className={cn(
                            "rounded-md text-xs font-extrabold",
                            visual.avatarClass
                          )}
                        >
                          {getInitials(entry.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className={cn(
                              "rounded-sm px-1.5 py-0 text-xs font-extrabold tabular-nums",
                              visual.badgeClass
                            )}
                          >
                            #{idx + 1}
                          </Badge>
                          <p className="truncate text-sm font-extrabold text-foreground">
                            {entry.name}
                          </p>
                        </div>
                        <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs font-bold text-muted-foreground tabular-nums">
                          <span>{entry.accuracy}% acc</span>
                          {entry.streakDays > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-warning">
                              <Flame className="size-3" aria-hidden="true" />
                              {entry.streakDays}d
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right tabular-nums">
                      <p className="text-base font-extrabold text-foreground">
                        {entry.points.toLocaleString()}
                      </p>
                      <p className="text-xs font-bold text-muted-foreground">
                        pts
                      </p>
                    </div>
                  </div>
                )
              })}
            </section>
          )}

          {/* Full Rankings Table */}
          <Card className="min-w-0 rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 px-3.5 sm:px-4">
              <div className="flex min-w-0 items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <Medal
                    className="size-4"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                </span>
                <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
                  Rankings
                </CardTitle>
              </div>
              <CardAction className="self-center">
                <Badge
                  variant="outline"
                  className="rounded-sm text-xs font-extrabold tabular-nums"
                >
                  <Users className="size-3" aria-hidden="true" />
                  {totalLearners.toLocaleString()} learners
                </Badge>
              </CardAction>
            </CardHeader>
            <CardContent className="px-3.5 sm:px-4">
              {entries.length === 0 ? (
                <EmptyState
                  icon={<Trophy />}
                  title="No rankings yet"
                  description="Complete a model test or 1v1 battle to claim a spot on the leaderboard."
                  className="py-5"
                />
              ) : (
                <div className="overflow-x-auto rounded-md border border-border">
                  <Table
                    className="table-fixed"
                    aria-label={`${track === "ALL" ? "All tracks" : track} rankings`}
                  >
                    <TableHeader>
                      <TableRow className="bg-muted/45 hover:bg-muted/45">
                        <TableHead className="w-14 px-2.5 text-xs font-extrabold sm:w-16 sm:px-3">
                          Rank
                        </TableHead>
                        <TableHead className="px-2.5 text-xs font-extrabold sm:px-3">
                          Learner
                        </TableHead>
                        <TableHead className="hidden w-28 text-xs font-extrabold sm:table-cell">
                          Track
                        </TableHead>
                        <TableHead className="hidden w-24 text-right text-xs font-extrabold md:table-cell">
                          Accuracy
                        </TableHead>
                        <TableHead className="w-24 px-2.5 text-right text-xs font-extrabold sm:w-28 sm:px-3">
                          Points
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {entries.map((entry, index) => {
                        const isMe = entry.userId === currentUserEntry?.userId
                        const visual = getRankVisual(index)
                        return (
                          <TableRow
                            key={entry.userId}
                            className={cn(
                              "transition-[background-color] duration-150 ease-out hover:bg-muted/35",
                              isMe && "bg-accent/50 hover:bg-accent/65"
                            )}
                          >
                            <TableCell className="px-2.5 text-sm font-extrabold tabular-nums sm:px-3">
                              <span
                                className={cn(
                                  index < 3
                                    ? visual.numberClass
                                    : "text-muted-foreground"
                                )}
                              >
                                #{String(index + 1).padStart(2, "0")}
                              </span>
                            </TableCell>
                            <TableCell className="px-2.5 sm:px-3">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <Avatar className="hidden size-8 shrink-0 rounded-md after:rounded-md sm:flex">
                                  <AvatarFallback
                                    className={cn(
                                      "rounded-md text-xs font-extrabold",
                                      index < 3
                                        ? visual.avatarClass
                                        : "bg-muted text-foreground"
                                    )}
                                  >
                                    {getInitials(entry.name)}
                                  </AvatarFallback>
                                </Avatar>
                                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                  <span className="min-w-0 truncate text-sm font-extrabold text-foreground">
                                    {entry.name}
                                  </span>
                                  {isMe && (
                                    <Badge
                                      variant="outline"
                                      className="rounded-sm border-primary/25 bg-accent px-1.5 py-0 text-xs font-extrabold text-accent-text"
                                    >
                                      You
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            </TableCell>
                            <TableCell
                              className="hidden truncate text-xs font-bold text-muted-foreground sm:table-cell"
                              title={entry.track}
                            >
                              {entry.track}
                            </TableCell>
                            <TableCell className="hidden text-right text-sm font-extrabold tabular-nums md:table-cell">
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
                            <TableCell className="px-2.5 text-right text-sm font-extrabold text-foreground tabular-nums sm:px-3">
                              {entry.points.toLocaleString()}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
