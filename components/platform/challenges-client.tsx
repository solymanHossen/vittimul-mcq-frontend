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
import { ThumbsUp, Copy, Check } from "lucide-react"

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
      setMessage(`Challenge created. Invite code: ${data.challenge.inviteCode}`)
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
        <Skeleton className="h-44 w-full rounded-3xl" />
        <Skeleton className="h-56 w-full rounded-3xl" />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {error && (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {message && (
        <Alert className="border-border bg-secondary text-foreground">
          <AlertDescription className="font-medium">{message}</AlertDescription>
        </Alert>
      )}

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Join by Invite Code</CardTitle>
            <CardDescription>
              Enter a room code to join a friend&apos;s exam.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <Input
              placeholder="e.g. BCS47LIVE"
              aria-label="Challenge invite code"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
            />
            <Button
              onClick={() => void joinChallenge()}
              className="w-full sm:w-auto"
            >
              Join Room
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Create Challenge Room</CardTitle>
            <CardDescription>
              Pick an exam and share the generated invite code.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row">
            <select
              aria-label="Select exam for challenge"
              value={selectedExamId}
              onChange={(e) => setSelectedExamId(e.target.value)}
              className="h-11 w-full min-w-0 flex-1 rounded-xl border border-input bg-background px-4 pr-9 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40"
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
              className="w-full sm:w-auto"
            >
              {creating ? "Creating..." : "Create"}
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {challenges.map((c) => (
          <Card key={c.id}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Badge variant="default" className="font-mono">
                    {c.inviteCode}
                  </Badge>
                  <button
                    type="button"
                    onClick={() => void copyCode(c.inviteCode)}
                    aria-label={`Copy invite code ${c.inviteCode}`}
                    className="rounded-full p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    {copiedCode === c.inviteCode ? (
                      <Check className="h-4 w-4 text-foreground" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                </div>
                <Badge variant={c.status === "OPEN" ? "secondary" : "outline"}>
                  {c.status}
                </Badge>
              </div>
              <CardTitle className="pt-2">{c.examTitle}</CardTitle>
              <CardDescription>
                Host: {c.hostName} · {c.entries.length} submitted
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {c.entries.slice(0, 3).map((e, idx) => (
                <div
                  key={e.userId}
                  className="flex items-center justify-between rounded-xl bg-secondary/60 px-4 py-2.5 text-sm"
                >
                  <span className="font-medium">
                    #{idx + 1} {e.displayName}
                  </span>
                  <span className="font-mono font-semibold text-foreground">
                    {formatCentiMarks(e.finalScoreCenti)} pts
                  </span>
                </div>
              ))}
              {c.status === "OPEN" && (
                <Link href={`/exams/${c.examId}?challengeId=${c.id}`} className="block pt-2">
                  <Button size="lg" className="w-full">
                    Compete Now
                  </Button>
                </Link>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Community Mnemonics</CardTitle>
          <CardDescription>
            Memory tricks shared and voted on by students.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {mnemonics.map((m) => (
            <div
              key={m.id}
              className="flex items-start justify-between gap-4 rounded-2xl border border-border bg-secondary/30 p-5"
            >
              <div className="space-y-2">
                <p className="text-base leading-relaxed text-foreground">
                  {m.content}
                </p>
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span>By {m.authorName}</span>
                  <Badge variant="outline">{m.status}</Badge>
                </div>
              </div>
              <Button
                variant={m.upvotedByMe ? "default" : "outline"}
                aria-label={`Upvote mnemonic by ${m.authorName}`}
                onClick={() => void toggleVote(m.id)}
                className="shrink-0"
              >
                <ThumbsUp className="h-4 w-4" />
                {m.upvotesCount}
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
