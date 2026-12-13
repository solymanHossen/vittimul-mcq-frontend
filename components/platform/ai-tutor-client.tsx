"use client"

import { useEffect, useState } from "react"
import api from "@/lib/api"
import type { AiTutorSession } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Card, CardContent } from "@/components/ui/card"
import { Bot, Clock, Plus, Send, Sparkles } from "lucide-react"

const STARTER_PROMPTS = [
  {
    category: "সংবিধান ও বিসিএস",
    title: "অনুচ্ছেদ ৭, ৭ক ও ৭খ ব্যাখ্যা করো",
    prompt:
      "বাংলাদেশের সংবিধানের অনুচ্ছেদ ৭, ৭ক ও ৭খ এর পার্থক্য সহজভাবে ব্যাখ্যা করো।",
  },
  {
    category: "পদার্থবিজ্ঞান",
    title: "নিউটনের গতিসূত্র ও MCQ ট্র্যাপ",
    prompt: "Explain Newton's three laws of motion with common MCQ traps.",
  },
  {
    category: "স্টাডি প্ল্যান",
    title: "বিসিএস ও ভর্তি পরীক্ষার ডেইলি রুটিন",
    prompt:
      "Give me a high-retention daily study plan for BCS and admission prep.",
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
      } catch {
        if (active) setSessions([])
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
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="AI tutor"
        title="A little clarity goes a long way."
        description="Work through a question, explore a topic, or build a study plan in বাংলা or English."
      />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="flex flex-col rounded-3xl lg:col-span-3">
          <CardContent className="flex flex-1 flex-col gap-4 p-5">
            <div className="flex items-center gap-2 text-sm font-medium text-foreground">
              <Clock className="size-4 text-muted-foreground" />
              <span>Recent Sessions</span>
            </div>

            <Button
              type="button"
              className="w-full rounded-full"
              onClick={() => void createNewSession()}
            >
              <Plus data-icon="inline-start" />
              New Session
            </Button>

            <ScrollArea className="max-h-[420px] flex-1">
              <div className="flex flex-col gap-2 pr-2">
                {sessions.length === 0 && (
                  <p className="px-2 py-4 text-sm leading-relaxed text-muted-foreground">
                    Your conversations will appear here. Start with a question
                    whenever you’re ready.
                  </p>
                )}
                {sessions.map((session) => {
                  const isActive = session.id === activeSession?.id
                  return (
                    <Button
                      key={session.id}
                      type="button"
                      variant={isActive ? "secondary" : "ghost"}
                      onClick={() => setActiveSessionId(session.id)}
                      className={`h-auto w-full flex-col items-stretch rounded-2xl border p-3 text-left whitespace-normal ${
                        isActive
                          ? "border-primary/40 bg-accent text-accent-foreground hover:bg-accent"
                          : "border-transparent text-muted-foreground hover:bg-secondary/50 hover:text-foreground"
                      }`}
                    >
                      <p className="truncate text-sm font-medium text-foreground">
                        {session.title}
                      </p>
                      <div className="mt-1.5 flex items-center justify-between text-xs font-normal text-muted-foreground">
                        <span>{session.messages.length} messages</span>
                        <span>
                          {new Date(session.updatedAtMs).toLocaleDateString(
                            "en-US",
                            { month: "short", day: "numeric" }
                          )}
                        </span>
                      </div>
                    </Button>
                  )
                })}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>

        <Card className="flex min-h-[540px] flex-col justify-between rounded-3xl lg:col-span-9">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
            <div className="flex items-center gap-3">
              <span className="flex size-10 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                <Bot className="size-5" />
              </span>
              <div>
                <h2 className="text-sm font-medium text-foreground">
                  AI Personal Tutor
                </h2>
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <span className="size-1.5 rounded-full bg-foreground" />
                  Here to help you understand
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Badge
                variant="outline"
                className="rounded-full font-mono text-xs"
              >
                USAGE: {usageCount} / {dailyLimit}
              </Badge>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-full text-xs"
                onClick={() => void createNewSession()}
              >
                <Plus data-icon="inline-start" />
                New Chat
              </Button>
            </div>
          </div>

          <Separator />

          <ScrollArea className="flex-1 px-6 py-6">
            {!activeSession || activeSession.messages.length === 0 ? (
              <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center py-8 text-center">
                <span className="mb-4 flex size-14 items-center justify-center rounded-3xl bg-primary text-primary-foreground">
                  <Sparkles className="size-6" />
                </span>
                <h3 className="text-2xl font-medium tracking-tight text-foreground">
                  Your AI Learning Partner
                </h3>
                <p className="mt-3 max-w-md text-base study-copy text-muted-foreground">
                  যেকোনো বাংলা বা ইংরেজি MCQ, সংবিধানের অনুচ্ছেদ, গণিতের শর্টকাট বা
                  পড়াশোনার প্ল্যান জিজ্ঞাসা করুন।
                </p>

                <div className="mt-8 grid w-full grid-cols-1 gap-3 sm:grid-cols-3">
                  {STARTER_PROMPTS.map((item) => (
                    <Button
                      key={item.title}
                      type="button"
                      variant="outline"
                      onClick={() => void sendMessage(item.prompt)}
                      className="h-auto flex-col items-start rounded-2xl border-border bg-secondary/40 p-4 text-left whitespace-normal hover:border-primary/30 hover:bg-secondary"
                    >
                      <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                        {item.category}
                      </p>
                      <p className="mt-1 text-sm font-medium text-foreground">
                        {item.title}
                      </p>
                    </Button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {activeSession.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex ${
                      msg.role === "user" ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div
                      className={`flex max-w-[85%] flex-col gap-2 rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        msg.role === "user"
                          ? "bg-accent text-accent-foreground"
                          : "border border-border bg-secondary/50 text-foreground"
                      }`}
                    >
                      {msg.relatedTopic && (
                        <Badge
                          variant="outline"
                          className="w-fit rounded-full text-xs"
                        >
                          {msg.relatedTopic}
                        </Badge>
                      )}
                      <p className="study-copy break-words whitespace-pre-line">
                        {msg.content}
                      </p>
                    </div>
                  </div>
                ))}
                {sending && (
                  <div className="flex justify-start">
                    <div className="rounded-2xl border border-border bg-secondary/50 px-4 py-3 text-xs text-muted-foreground">
                      Working through your question…
                    </div>
                  </div>
                )}
              </div>
            )}
          </ScrollArea>

          <Separator />

          <form
            onSubmit={(e) => {
              e.preventDefault()
              void sendMessage()
            }}
            className="p-4"
          >
            <div className="flex items-center gap-2 rounded-full border border-input bg-secondary/40 p-1.5 pl-4">
              <Input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="যেকোনো প্রশ্ন লিখুন... (যেমন: অনুচ্ছেদ ৭ক বা 5x^2 + 5x + 6 = 0)"
                aria-label="Ask AI Tutor"
                className="h-10 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
              />
              <Button
                type="submit"
                size="icon"
                disabled={sending || !prompt.trim()}
                aria-label="Send message"
                className="size-10 shrink-0 rounded-full"
              >
                <Send className="size-4" />
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  )
}
