"use client"

import { useEffect, useState } from "react"
import api from "@/lib/api"
import type { LeaderboardEntry } from "@/types/domain"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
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

const TRACK_TABS = ["ALL", "BCS", "DU Science", "BANK", "Medical", "NTRCA"] as const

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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        {TRACK_TABS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setTrack(item)}
            className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              track === item
                ? "bg-primary text-primary-foreground"
                : "bg-secondary text-secondary-foreground hover:bg-accent"
            }`}
          >
            {item === "ALL" ? "Global Ranking" : item}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Skeleton className="h-[520px] rounded-3xl lg:col-span-8" />
          <Skeleton className="h-[520px] rounded-3xl lg:col-span-4" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Top Performers Podium & List (Screenshot #15 Business Logic) */}
          <Card className="rounded-3xl lg:col-span-8">
            <CardHeader>
              <CardTitle className="text-lg font-semibold">
                Top Performers
              </CardTitle>
              <CardDescription className="text-xs">
                Top {totalLearners.toLocaleString()} active learners
                {track !== "ALL" ? ` in ${track}` : ""}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-8">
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
                          <Crown className="h-5 w-5 text-foreground" />
                        )}
                        <div
                          className={`relative flex items-center justify-center rounded-full border-2 border-border font-bold ${
                            rank === 1
                              ? "h-20 w-20 bg-primary text-lg text-primary-foreground"
                              : "h-15 w-15 bg-secondary text-sm text-foreground"
                          }`}
                        >
                          {getInitials(entry.name)}
                          <span className="absolute -bottom-2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-card bg-foreground text-[11px] font-bold text-background">
                            {rank}
                          </span>
                        </div>
                        <div className="mt-1 w-full">
                          <p className="truncate text-sm font-semibold text-foreground">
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

              <div className="divide-y divide-border border-t border-border">
                {rest.map((entry, idx) => {
                  const rank = idx + 4
                  const isMe = entry.userId === currentUserEntry?.userId
                  return (
                    <div
                      key={entry.userId}
                      className={`flex items-center justify-between gap-4 px-3 py-3.5 ${
                        isMe ? "rounded-2xl bg-secondary/70" : ""
                      }`}
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <span className="w-6 text-center font-mono text-xs font-semibold text-muted-foreground">
                          {rank}
                        </span>
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-foreground">
                          {getInitials(entry.name)}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-semibold text-foreground">
                              {entry.name}
                            </p>
                            {isMe && (
                              <Badge
                                variant="default"
                                className="rounded-full text-[10px]"
                              >
                                You
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {entry.track} · {entry.accuracy}% accuracy
                          </p>
                        </div>
                      </div>

                      <span className="shrink-0 font-mono text-sm font-semibold text-foreground">
                        {entry.points} pts
                      </span>
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          {/* Right Position & Stats Sidebar */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="rounded-3xl bg-primary p-6 text-primary-foreground shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium opacity-80">Your Position</p>
                <Crown className="h-5 w-5 opacity-70" />
              </div>
              <div className="mt-5 flex items-center gap-4">
                <span className="flex h-14 w-14 items-center justify-center rounded-full border border-primary-foreground/25 bg-primary-foreground/15 text-lg font-bold">
                  {currentUserEntry
                    ? getInitials(currentUserEntry.name)
                    : "YO"}
                </span>
                <div>
                  <p className="text-xs opacity-75">Rank</p>
                  <p className="text-3xl font-bold tracking-tight">
                    #{currentUserRank}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-3xl border border-border bg-card p-5">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-secondary text-foreground">
                <Hexagon className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xl font-bold text-foreground">
                  {currentUserEntry?.points ?? 0}
                </p>
                <p className="text-xs text-muted-foreground">Points</p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-3xl border border-border bg-card p-5">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-secondary text-foreground">
                <FileCheck2 className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xl font-bold text-foreground">
                  {currentUserEntry?.examsTaken ?? 0}
                </p>
                <p className="text-xs text-muted-foreground">Exams Taken</p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-3xl border border-border bg-card p-5">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-secondary text-foreground">
                <Swords className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xl font-bold text-foreground">
                  {currentUserEntry?.battlesWon ?? 0}
                </p>
                <p className="text-xs text-muted-foreground">Battles Won</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                setTrack((prev) => (prev === "ALL" ? "DU Science" : "ALL"))
              }
              className="flex w-full items-center justify-between gap-3 rounded-3xl border border-border bg-card p-5 text-left transition-colors hover:bg-secondary/40"
            >
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-secondary text-foreground">
                  <Building2 className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {track === "ALL"
                      ? "Check Track / University Ranking"
                      : "Switch Back to Global Ranking"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {track === "ALL"
                      ? "Filter leaderboard by target unit"
                      : `Currently viewing ${track}`}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>
          </aside>
        </div>
      )}
    </div>
  )
}
