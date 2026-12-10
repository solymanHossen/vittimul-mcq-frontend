"use client"

import { useEffect, useState } from "react"
import api from "@/lib/api"
import type { AiTutorSession } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Bot, Clock, Plus, Send, Sparkles } from "lucide-react"

const STARTER_PROMPTS = [
  {
    category: "PHYSICS",
    title: "Explain Newton's Laws",
    prompt: "Explain Newton's three laws of motion with common MCQ traps.",
  },
  {
    category: "MATH",
    title: "Help with Algebra",
    prompt: "How do I solve 5x^2 + 5x + 6 = 0 and fast percentage shortcuts?",
  },
  {
    category: "METHOD",
    title: "Provide Study Tips",
    prompt: "Give me a high-retention daily study plan for BCS and admission prep.",
  },
] as const

export function AiTutorClient() {
  const [sessions, setSessions] = useState<AiTutorSession[]>([])
  const [activeSessionId, setActiveSessionId] = useState<string>("")
  const [usageCount, setUsageCount] = useState(0)
  const [dailyLimit, setDailyLimit] = useState(50)
  const [prompt, setPrompt] = useState("")
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const res = await api.get<{
          sessions: AiTutorSession[]
          usageCount: number
          dailyLimit: number
        }>("/ai-tutor")
        if (!active) return
        setSessions(res.data.sessions ?? [])
        setActiveSessionId(res.data.sessions?.[0]?.id ?? "")
        setUsageCount(res.data.usageCount ?? 0)
        setDailyLimit(res.data.dailyLimit ?? 50)
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [])

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null

  const createNewSession = async () => {
    const res = await api.post<{ session: AiTutorSession }>("/ai-tutor", {
      action: "NEW_SESSION",
    })
    setSessions((prev) => [res.data.session, ...prev])
    setActiveSessionId(res.data.session.id)
  }

  const sendMessage = async (text?: string) => {
    const content = (text ?? prompt).trim()
    if (!content || sending) return
    setSending(true)
    setPrompt("")
    try {
      const res = await api.post<{ session: AiTutorSession }>("/ai-tutor", {
        action: "SEND_MESSAGE",
        sessionId: activeSession?.id,
        message: content,
      })
      setSessions((prev) => {
        const exists = prev.some((s) => s.id === res.data.session.id)
        if (!exists) return [res.data.session, ...prev]
        return prev.map((s) =>
          s.id === res.data.session.id ? res.data.session : s
        )
      })
      setActiveSessionId(res.data.session.id)
      setUsageCount((c) => c + 1)
    } finally {
      setSending(false)
    }
  }

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Skeleton className="h-[520px] rounded-3xl lg:col-span-3" />
        <Skeleton className="h-[520px] rounded-3xl lg:col-span-9" />
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left Recent Sessions Rail (Screenshot #12) */}
      <aside className="flex flex-col gap-4 rounded-3xl border border-border bg-card p-5 lg:col-span-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Clock className="h-4 w-4 text-muted-foreground" />
          <span>Recent Sessions</span>
        </div>

        <Button
          type="button"
          className="w-full rounded-full"
          onClick={() => void createNewSession()}
        >
          <Plus className="h-4 w-4" />
          New Session
        </Button>

        <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
          {sessions.map((session) => {
            const isActive = session.id === activeSession?.id
            return (
              <button
                key={session.id}
                type="button"
                onClick={() => setActiveSessionId(session.id)}
                className={`w-full rounded-2xl border p-3 text-left transition-colors ${
                  isActive
                    ? "border-foreground/25 bg-secondary text-foreground"
                    : "border-transparent bg-transparent text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                }`}
              >
                <p className="truncate text-xs font-semibold text-foreground">
                  {session.title}
                </p>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>{session.messages.length} messages</span>
                  <span>
                    {new Date(session.updatedAtMs).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      </aside>

      {/* Main AI Tutor Conversation Stage */}
      <section className="flex min-h-[540px] flex-col justify-between rounded-3xl border border-border bg-card lg:col-span-9">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
              <Bot className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                AI Personal Tutor
              </h2>
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <span className="h-1.5 w-1.5 rounded-full bg-foreground" />
                ONLINE · Connected to Vittimul Curriculum
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-muted-foreground">
              USAGE: {usageCount} / {dailyLimit}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full text-xs"
              onClick={() => void createNewSession()}
            >
              <Plus className="h-3.5 w-3.5" />
              New Chat
            </Button>
          </div>
        </div>

        {/* Messages or Empty Welcome State */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {!activeSession || activeSession.messages.length === 0 ? (
            <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center py-8 text-center">
              <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-3xl bg-primary text-primary-foreground">
                <Sparkles className="h-6 w-6" />
              </span>
              <h3 className="text-2xl font-semibold tracking-tight text-foreground">
                Your AI Learning Partner
              </h3>
              <p className="mt-2 max-w-md text-sm text-muted-foreground">
                Ask any MCQ doubt, Constitution article, math equation, or study
                strategy — grounded in your Vittimul curriculum vault.
              </p>

              <div className="mt-8 grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => void sendMessage(item.prompt)}
                    className="rounded-2xl border border-border bg-secondary/40 p-4 text-left transition-all hover:border-foreground/30 hover:bg-secondary"
                  >
                    <p className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                      {item.category}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-foreground">
                      {item.title}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {activeSession.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  <div
                    className={`max-w-[85%] space-y-2 rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-primary text-primary-foreground"
                        : "border border-border bg-secondary/50 text-foreground"
                    }`}
                  >
                    {msg.relatedTopic && (
                      <Badge variant="outline" className="rounded-full text-[10px]">
                        {msg.relatedTopic}
                      </Badge>
                    )}
                    <p className="whitespace-pre-line">{msg.content}</p>
                  </div>
                </div>
              ))}
              {sending && (
                <div className="flex justify-start">
                  <div className="rounded-2xl border border-border bg-secondary/50 px-4 py-3 text-xs text-muted-foreground">
                    Thinking through curriculum notes...
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Prompt Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void sendMessage()
          }}
          className="border-t border-border p-4"
        >
          <div className="flex items-center gap-2 rounded-full border border-input bg-secondary/40 p-1.5 pl-4">
            <Input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ask anything... (e.g. Solve 5x^2 + 5x + 6 = 0 or Article 7 vs 7A)"
              aria-label="Ask AI Tutor"
              className="h-10 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
            />
            <Button
              type="submit"
              size="icon"
              disabled={sending || !prompt.trim()}
              aria-label="Send message"
              className="h-10 w-10 shrink-0 rounded-full"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
          <p className="mt-2 text-center text-[10px] tracking-wider text-muted-foreground uppercase">
            AI Personal Tutor can make mistakes. Verify important exam facts.
          </p>
        </form>
      </section>
    </div>
  )
}
