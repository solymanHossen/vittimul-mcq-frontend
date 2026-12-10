"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import api, { ApiError } from "@/lib/api"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type { Exam, FriendChallenge } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Swords,
  ThumbsUp,
  Trophy,
  Plus,
  Copy,
  Check,
  Sparkles,
} from "lucide-react"

interface MnemonicItem {
  id: string
  questionId: string
  authorName: string
  content: string
  upvotesCount: number
  upvotedByMe: boolean
  status: string
}

export function ChallengesClient() {
  const [challenges, setChallenges] = useState<FriendChallenge[]>([])
  const [exams, setExams] = useState<Exam[]>([])
  const [mnemonics, setMnemonics] = useState<MnemonicItem[]>([])
  const [inviteCode, setInviteCode] = useState("")
  const [selectedExamId, setSelectedExamId] = useState("")
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  const reload = async () => {
    const [chRes, mnRes, exRes] = await Promise.all([
      api.get<{ challenges: FriendChallenge[] }>("/challenges"),
      api.get<{ mnemonics: MnemonicItem[] }>("/mnemonics"),
      api.get<{ exams: Exam[] }>("/exams"),
    ])
    setChallenges(chRes.data.challenges)
    setMnemonics(mnRes.data.mnemonics)
    setExams(exRes.data.exams)
    if (!selectedExamId && exRes.data.exams[0]) {
      setSelectedExamId(exRes.data.exams[0].id)
    }
  }

  useEffect(() => {
    let active = true
    async function init() {
      try {
        const [chRes, mnRes, exRes] = await Promise.all([
          api.get<{ challenges: FriendChallenge[] }>("/challenges"),
          api.get<{ mnemonics: MnemonicItem[] }>("/mnemonics"),
          api.get<{ exams: Exam[] }>("/exams"),
        ])
        if (!active) return
        setChallenges(chRes.data.challenges)
        setMnemonics(mnRes.data.mnemonics)
        setExams(exRes.data.exams)
        if (exRes.data.exams[0]) setSelectedExamId(exRes.data.exams[0].id)
      } finally {
        if (active) setLoading(false)
      }
    }
    void init()
    return () => {
      active = false
    }
  }, [])

  const createChallenge = async () => {
    if (!selectedExamId) return
    setCreating(true)
    setError("")
    setMessage("")
    try {
      const { data } = await api.post<{ challenge: FriendChallenge }>(
        "/challenges",
        { examId: selectedExamId }
      )
      setMessage(
        `Challenge room created! Share code: ${data.challenge.inviteCode}`
      )
      await reload()
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not create challenge."
      )
    } finally {
      setCreating(false)
    }
  }

  const joinChallenge = async () => {
    if (!inviteCode.trim()) return
    setError("")
    setMessage("")
    try {
      const { data } = await api.post<{ challenge: FriendChallenge }>(
        `/challenges/${encodeURIComponent(inviteCode.trim())}/join`
      )
      setMessage(`Joined challenge: ${data.challenge.examTitle}`)
      setInviteCode("")
      await reload()
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not join room.")
    }
  }

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard?.writeText(code)
      setCopiedCode(code)
      setTimeout(() => setCopiedCode(null), 1500)
    } catch {
      // Clipboard unavailable
    }
  }

  const toggleVote = async (id: string) => {
    await api.post(`/mnemonics/${id}/vote`)
    await reload()
  }

  if (loading) {
    return (
      <div className="space-y-6" aria-label="Loading challenges">
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {message && (
        <Alert className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
          <AlertDescription className="font-semibold">{message}</AlertDescription>
        </Alert>
      )}

      {/* Join or Create Challenge Row */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card className="border-border/70 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-extrabold">
              <Swords className="h-4 w-4 text-primary" /> Join by Invite Code
            </CardTitle>
            <CardDescription className="text-xs">
              Enter a friend&apos;s room code (try{" "}
              <code className="font-mono font-bold">BCS47LIVE</code>).
            </CardDescription>
          </CardHeader>
          <CardContent className="flex gap-2">
            <Input
              placeholder="e.g. BCS47LIVE"
              aria-label="Challenge invite code"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
            />
            <Button onClick={() => void joinChallenge()} className="font-bold">
              Join Room
            </Button>
          </CardContent>
        </Card>

        <Card className="border-border/70 shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-extrabold">
              <Plus className="h-4 w-4 text-primary" /> Host New Challenge
            </CardTitle>
            <CardDescription className="text-xs">
              Create a private head-to-head room on an identical exam revision.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex gap-2">
            <select
              aria-label="Select exam for challenge"
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="h-9 flex-1 rounded-lg border border-input bg-background px-3 text-xs font-medium"
            >
              {exams.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.title}
                </option>
              ))}
            </select>
            <Button
              onClick={() => void createChallenge()}
              disabled={creating || !selectedExamId}
              className="font-bold"
            >
              {creating ? "Creating..." : "Create"}
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Challenge Rooms Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {challenges.map((c) => (
          <Card key={c.id} className="border-border/70 shadow-xs">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Badge variant="default" className="font-mono">
                    {c.inviteCode}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => void copyCode(c.inviteCode)}
                    aria-label={`Copy invite code ${c.inviteCode}`}
                    className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    {copiedCode === c.inviteCode ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
                <Badge
                  variant={c.status === "OPEN" ? "live" : "outline"}
                  dot={c.status === "OPEN"}
                >
                  {c.status}
                </Badge>
              </div>
              <CardTitle className="pt-1 text-sm font-bold">
                {c.examTitle}
              </CardTitle>
              <CardDescription className="text-xs">
                Host: {c.hostName} · {c.entries.length} submitted
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {c.entries.slice(0, 3).map((e, idx) => (
                <div
                  key={e.userId}
                  className="flex items-center justify-between rounded-lg bg-secondary/50 px-3 py-1.5 text-xs"
                >
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Trophy className="h-3.5 w-3.5 text-amber-500" /> #{idx + 1}{" "}
                    {e.displayName}
                  </span>
                  <span className="font-mono font-bold text-primary">
                    {formatCentiMarks(e.finalScoreCenti)} pts
                  </span>
                </div>
              ))}
              {c.status === "OPEN" && (
                <Link href={`/exams/${c.examId}?challengeId=${c.id}`}>
                  <Button size="sm" className="mt-1 w-full font-bold">
                    Compete Now
                  </Button>
                </Link>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Community Mnemonics */}
      <Card className="border-border/70 shadow-xs">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg font-extrabold">
            <Sparkles className="h-4 w-4 text-primary" /> Community Memory
            Mnemonics
          </CardTitle>
          <CardDescription className="text-xs">
            High-retention Bangla & English tricks upvoted by candidates.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {mnemonics.map((m) => (
            <div
              key={m.id}
              className="flex items-start justify-between gap-4 rounded-2xl border border-border/70 bg-background/60 p-4 transition-colors hover:border-primary/30"
            >
              <div className="space-y-1.5">
                <p className="text-sm leading-relaxed text-foreground">
                  {m.content}
                </p>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>By {m.authorName}</span>
                  <Badge variant="outline" className="text-[10px]">
                    {m.status}
                  </Badge>
                </div>
              </div>
              <Button
                size="sm"
                variant={m.upvotedByMe ? "default" : "outline"}
                aria-label={`Upvote mnemonic by ${m.authorName}`}
                onClick={() => void toggleVote(m.id)}
                className="shrink-0 gap-1.5 font-bold"
              >
                <ThumbsUp className="h-3.5 w-3.5" />
                {m.upvotesCount}
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
