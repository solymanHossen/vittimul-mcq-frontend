"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import api, { ApiError } from "@/lib/api"
import { formatCentiMarks } from "@/lib/engine/scoring"
import type { FriendChallenge } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Swords, ThumbsUp, Trophy } from "lucide-react"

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
  const [mnemonics, setMnemonics] = useState<MnemonicItem[]>([])
  const [inviteCode, setInviteCode] = useState("")
  const [message, setMessage] = useState("")
  const [error, setError] = useState("")

  const reload = async () => {
    const [chRes, mnRes] = await Promise.all([
      api.get<{ challenges: FriendChallenge[] }>("/challenges"),
      api.get<{ mnemonics: MnemonicItem[] }>("/mnemonics"),
    ])
    setChallenges(chRes.data.challenges)
    setMnemonics(mnRes.data.mnemonics)
  }

  useEffect(() => {
    let active = true
    async function init() {
      const [chRes, mnRes] = await Promise.all([
        api.get<{ challenges: FriendChallenge[] }>("/challenges"),
        api.get<{ mnemonics: MnemonicItem[] }>("/mnemonics"),
      ])
      if (!active) return
      setChallenges(chRes.data.challenges)
      setMnemonics(mnRes.data.mnemonics)
    }
    void init()
    return () => {
      active = false
    }
  }, [])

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

  const toggleVote = async (id: string) => {
    await api.post(`/mnemonics/${id}/vote`)
    await reload()
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg font-bold">
            <Swords className="h-5 w-5 text-primary" /> Friend Challenge Rooms
          </CardTitle>
          <CardDescription className="text-xs">
            Enter an invite code (try <code className="font-mono">BCS47LIVE</code>) to join a live head-to-head challenge.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {message && (
            <Alert>
              <AlertDescription>{message}</AlertDescription>
            </Alert>
          )}
          <div className="flex gap-2">
            <Input
              placeholder="Invite code e.g. BCS47LIVE"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
            />
            <Button onClick={() => void joinChallenge()}>Join Room</Button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {challenges.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-border/60 p-4 space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-bold text-primary">
                    {c.inviteCode}
                  </span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold">
                    {c.status}
                  </span>
                </div>
                <p className="text-sm font-bold">{c.examTitle}</p>
                <p className="text-xs text-muted-foreground">
                  Host: {c.hostName} · {c.entries.length} submitted
                </p>
                {c.entries.slice(0, 3).map((e, idx) => (
                  <div
                    key={e.userId}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="inline-flex items-center gap-1">
                      <Trophy className="h-3 w-3 text-amber-500" /> #{idx + 1}{" "}
                      {e.displayName}
                    </span>
                    <span className="font-mono font-bold">
                      {formatCentiMarks(e.finalScoreCenti)} pts
                    </span>
                  </div>
                ))}
                {c.status === "OPEN" && (
                  <Link href={`/exams/${c.examId}?challengeId=${c.id}`}>
                    <Button size="sm" className="mt-2 w-full font-bold">
                      Compete Now
                    </Button>
                  </Link>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg font-bold">
            Community Memory Mnemonics
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {mnemonics.map((m) => (
            <div
              key={m.id}
              className="flex items-start justify-between gap-4 rounded-xl border border-border/60 p-4"
            >
              <div className="space-y-1">
                <p className="text-sm">{m.content}</p>
                <p className="text-xs text-muted-foreground">
                  By {m.authorName} · {m.status}
                </p>
              </div>
              <Button
                size="sm"
                variant={m.upvotedByMe ? "default" : "outline"}
                onClick={() => void toggleVote(m.id)}
                className="gap-1.5 shrink-0"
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
