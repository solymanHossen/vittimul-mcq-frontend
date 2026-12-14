"use client"

import { useEffect, useState } from "react"
import api from "@/lib/api"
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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

const TRACK_TABS = [
  "ALL",
  "BCS",
  "DU Science",
  "BANK",
  "Medical",
  "NTRCA",
] as const

export function LeaderboardClient() {
  const [track, setTrack] = useState<string>("ALL")
  const [entries, setEntries] = useState<LeaderboardEntry[]>([])
  const [totalLearners, setTotalLearners] = useState(0)
  const [currentUserRank, setCurrentUserRank] = useState<number | null>(null)
  const [currentUserEntry, setCurrentUserEntry] =
    useState<LeaderboardEntry | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      try {
        const res = await api.get<{
          totalLearners: number
          entries: LeaderboardEntry[]
          currentUserRank: number
          currentUserEntry: LeaderboardEntry
        }>(`/leaderboard?track=${encodeURIComponent(track)}`)
        if (!active) return
        setEntries(res.data.entries ?? [])
        setTotalLearners(res.data.totalLearners ?? 0)
        setCurrentUserRank(res.data.currentUserRank ?? null)
        setCurrentUserEntry(res.data.currentUserEntry ?? null)
      } catch {
        if (active) setEntries([])
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [track])

  return (
    <div className="flex min-w-0 flex-col gap-6 sm:gap-8">
      <PageHeader title="Leaderboard" />
      <section
        aria-label="Your ranking"
        className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4"
      >
        <StatCard
          label="Your Rank"
          value={currentUserRank == null ? "—" : `#${currentUserRank}`}
        />
        <StatCard label="Points" value={currentUserEntry?.points ?? 0} />
        <StatCard
          label="Exams Taken"
          value={currentUserEntry?.examsTaken ?? 0}
        />
        <StatCard
          label="Battles Won"
          value={currentUserEntry?.battlesWon ?? 0}
        />
      </section>
      <Tabs value={track} onValueChange={setTrack}>
        <TabsList
          className="h-auto flex-wrap justify-start"
          aria-label="Ranking track"
        >
          {TRACK_TABS.map((item) => (
            <TabsTrigger key={item} value={item}>
              {item === "ALL" ? "All tracks" : item}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {loading ? (
        <Skeleton className="h-96 rounded-3xl" />
      ) : (
        <Card className="min-w-0 border-border/50">
          <CardHeader className="flex flex-wrap items-center justify-between gap-3 sm:flex-row">
            <CardTitle>Rankings</CardTitle>
            <Badge variant="secondary">
              {totalLearners.toLocaleString()} learners
            </Badge>
          </CardHeader>
          <CardContent className="px-4 sm:px-7">
            {entries.length === 0 ? (
              <EmptyState title="No rankings yet" />
            ) : (
              <Table
                className="table-fixed"
                aria-label={`${track === "ALL" ? "All tracks" : track} rankings`}
              >
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-12 px-2 sm:w-16 sm:px-4">
                      Rank
                    </TableHead>
                    <TableHead className="px-2 sm:px-4">Learner</TableHead>
                    <TableHead className="hidden w-28 sm:table-cell">
                      Track
                    </TableHead>
                    <TableHead className="hidden w-24 text-right md:table-cell">
                      Accuracy
                    </TableHead>
                    <TableHead className="w-20 px-2 text-right sm:w-28 sm:px-4">
                      Points
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {entries.map((entry, index) => {
                    const isMe = entry.userId === currentUserEntry?.userId
                    return (
                      <TableRow
                        key={entry.userId}
                        className={cn(isMe && "bg-accent/30")}
                      >
                        <TableCell className="px-2 text-sm text-muted-foreground tabular-nums sm:px-4">
                          {index + 1}
                        </TableCell>
                        <TableCell className="px-2 sm:px-4">
                          <div className="flex min-w-0 items-center gap-3">
                            <Avatar className="hidden size-10 shrink-0 sm:flex">
                              <AvatarFallback>
                                {getInitials(entry.name)}
                              </AvatarFallback>
                            </Avatar>
                            <span className="min-w-0 text-sm font-medium wrap-anywhere whitespace-normal sm:text-base">
                              {entry.name}
                              {isMe && (
                                <span className="ml-2 text-xs font-normal text-primary">
                                  You
                                </span>
                              )}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell
                          className="hidden truncate sm:table-cell"
                          title={entry.track}
                        >
                          {entry.track}
                        </TableCell>
                        <TableCell className="hidden text-right tabular-nums md:table-cell">
                          {entry.accuracy}%
                        </TableCell>
                        <TableCell className="px-2 text-right font-medium tabular-nums sm:px-4">
                          {entry.points}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
