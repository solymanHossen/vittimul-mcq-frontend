"use client"

import { useEffect, useState } from "react"
import api from "@/lib/api"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import type { LeaderboardEntry } from "@/types/domain"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ChevronRight,
  Crown,
  FileCheck2,
  Hexagon,
  Swords,
  Building2,
} from "lucide-react"

const TRACK_TABS = [
  "ALL",
  "BCS",
  "DU Science",
  "BANK",
  "Medical",
  "NTRCA",
] as const

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase()
  }
  return name.slice(0, 2).toUpperCase()
}

export function LeaderboardClient() {
  const [track, setTrack] = useState<string>("ALL")
  const [entries, setEntries] = useState<LeaderboardEntry[]>([])
  const [totalLearners, setTotalLearners] = useState(1008)
  const [currentUserRank, setCurrentUserRank] = useState(1)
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
        setTotalLearners(res.data.totalLearners ?? 1008)
        setCurrentUserRank(res.data.currentUserRank ?? 1)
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

  const topThree = entries.slice(0, 3)
  const rest = entries.slice(3)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Leaderboard"
        title="Progress worth celebrating."
        description="See how learners are progressing, explore your exam track, and keep your own next step in focus."
      />
      <Tabs value={track} onValueChange={setTrack}>
        <TabsList className="h-auto flex-wrap gap-1 rounded-full p-1">
          {TRACK_TABS.map((item) => (
            <TabsTrigger
              key={item}
              value={item}
              className="rounded-full px-4 py-1.5 text-xs font-medium"
            >
              {item === "ALL" ? "Global Ranking" : item}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {loading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Skeleton className="h-[520px] rounded-3xl lg:col-span-8" />
          <Skeleton className="h-[520px] rounded-3xl lg:col-span-4" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="rounded-3xl lg:col-span-8">
            <CardHeader>
              <CardTitle className="text-lg font-medium">
                Top Performers
              </CardTitle>
              <CardDescription className="text-sm">
                Top {totalLearners.toLocaleString()} active learners
                {track !== "ALL" ? ` in ${track}` : ""}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-8">
              {entries.length === 0 && (
                <EmptyState
                  title="There’s room for your progress here."
                  description="Complete an exam or challenge to start building your ranking."
                />
              )}
              {topThree.length > 0 && (
                <div className="grid grid-cols-3 items-end gap-4 pt-4 text-center">
                  {[topThree[1], topThree[0], topThree[2]].map((entry, idx) => {
                    if (!entry) return <div key={idx} />
                    const rank = idx === 1 ? 1 : idx === 0 ? 2 : 3
                    return (
                      <div
                        key={entry.userId}
                        className="flex flex-col items-center gap-2"
                      >
                        {rank === 1 && (
                          <Crown className="size-5 text-foreground" />
                        )}
                        <div className="relative">
                          <Avatar
                            className={
                              rank === 1
                                ? "size-20 border-2 border-border"
                                : "size-14 border-2 border-border"
                            }
                          >
                            <AvatarFallback
                              className={
                                rank === 1
                                  ? "bg-primary text-lg font-medium text-primary-foreground"
                                  : "bg-secondary text-sm font-medium text-foreground"
                              }
                            >
                              {getInitials(entry.name)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="absolute -bottom-2 left-1/2 flex size-6 -translate-x-1/2 items-center justify-center rounded-full border-2 border-card bg-foreground text-xs font-medium text-background">
                            {rank}
                          </span>
                        </div>
                        <div className="mt-2 w-full">
                          <p className="truncate text-base font-medium text-foreground">
                            {entry.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {entry.points} points
                          </p>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}

              {rest.length > 0 && (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-12">#</TableHead>
                      <TableHead>Aspirant</TableHead>
                      <TableHead className="hidden sm:table-cell">
                        Track
                      </TableHead>
                      <TableHead className="hidden text-right sm:table-cell">
                        Accuracy
                      </TableHead>
                      <TableHead className="text-right">Points</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rest.map((entry, idx) => {
                      const rank = idx + 4
                      const isMe = entry.userId === currentUserEntry?.userId
                      return (
                        <TableRow
                          key={entry.userId}
                          className={isMe ? "bg-secondary/60" : undefined}
                        >
                          <TableCell className="font-mono text-xs font-medium text-muted-foreground">
                            {rank}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <Avatar className="size-8">
                                <AvatarFallback className="bg-secondary text-xs font-medium">
                                  {getInitials(entry.name)}
                                </AvatarFallback>
                              </Avatar>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-foreground">
                                  {entry.name}
                                </span>
                                {isMe && (
                                  <Badge
                                    variant="default"
                                    className="rounded-full text-xs"
                                  >
                                    You
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="hidden sm:table-cell">
                            <Badge
                              variant="outline"
                              className="rounded-full text-xs"
                            >
                              {entry.track}
                            </Badge>
                          </TableCell>
                          <TableCell className="hidden text-right font-mono text-xs text-muted-foreground sm:table-cell">
                            {entry.accuracy}%
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm font-medium">
                            {entry.points} pts
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <aside className="flex flex-col gap-4 lg:col-span-4">
            <Card className="rounded-3xl bg-accent text-accent-foreground">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium opacity-80">
                    Your Position
                  </p>
                  <Crown className="size-5 opacity-70" />
                </div>
                <div className="mt-5 flex items-center gap-4">
                  <Avatar className="size-14 border border-accent-foreground/20">
                    <AvatarFallback className="bg-card/60 text-lg font-medium text-accent-foreground">
                      {currentUserEntry
                        ? getInitials(currentUserEntry.name)
                        : "YO"}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="text-xs opacity-75">Rank</p>
                    <p className="text-3xl font-medium tracking-tight">
                      #{currentUserRank}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-3xl">
              <CardContent className="flex items-center gap-4 p-5">
                <span className="flex size-11 items-center justify-center rounded-2xl bg-secondary text-foreground">
                  <Hexagon className="size-5" />
                </span>
                <div>
                  <p className="text-xl font-medium text-foreground">
                    {currentUserEntry?.points ?? 0}
                  </p>
                  <p className="text-xs text-muted-foreground">Points</p>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-3xl">
              <CardContent className="flex items-center gap-4 p-5">
                <span className="flex size-11 items-center justify-center rounded-2xl bg-secondary text-foreground">
                  <FileCheck2 className="size-5" />
                </span>
                <div>
                  <p className="text-xl font-medium text-foreground">
                    {currentUserEntry?.examsTaken ?? 0}
                  </p>
                  <p className="text-xs text-muted-foreground">Exams Taken</p>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-3xl">
              <CardContent className="flex items-center gap-4 p-5">
                <span className="flex size-11 items-center justify-center rounded-2xl bg-secondary text-foreground">
                  <Swords className="size-5" />
                </span>
                <div>
                  <p className="text-xl font-medium text-foreground">
                    {currentUserEntry?.battlesWon ?? 0}
                  </p>
                  <p className="text-xs text-muted-foreground">Battles Won</p>
                </div>
              </CardContent>
            </Card>

            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setTrack((prev) => (prev === "ALL" ? "BCS" : "ALL"))
              }
              className="h-auto w-full justify-between gap-3 rounded-3xl border-border bg-card p-5 text-left hover:bg-secondary/40"
            >
              <div className="flex items-center gap-3.5">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-secondary text-foreground">
                  <Building2 className="size-5" />
                </span>
                <div>
                  <p className="text-sm font-medium text-foreground">
                    {track === "ALL"
                      ? "Check Track / University Ranking"
                      : "Switch Back to Global Ranking"}
                  </p>
                  <p className="text-xs font-normal text-muted-foreground">
                    {track === "ALL"
                      ? "Filter leaderboard by target unit"
                      : `Currently viewing ${track}`}
                  </p>
                </div>
              </div>
              <ChevronRight className="size-4 text-muted-foreground" />
            </Button>
          </aside>
        </div>
      )}
    </div>
  )
}
