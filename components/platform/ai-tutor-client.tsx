"use client"

import { useState } from "react"
import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import type { AiTutorSession } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  ArrowRight,
  Bot,
  Crown,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  User,
} from "lucide-react"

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

interface AiTutorResponse {
  sessions: AiTutorSession[]
  usageCount: number
  dailyLimit: number | null
  planName?: string
}

const EMPTY_SESSIONS: AiTutorSession[] = []

export function AiTutorClient() {
  const queryClient = useQueryClient()
  const [activeSessionId, setActiveSessionId] = useState<string>("")
  const [prompt, setPrompt] = useState("")
  const [sending, setSending] = useState(false)
  const [creatingSession, setCreatingSession] = useState(false)
  const [limitError, setLimitError] = useState<string | null>(null)

  const tutorQuery = useQuery({
    queryKey: queryKeys.aiTutor.all,
    queryFn: async ({ signal }) => {
      const res = await api.get<AiTutorResponse>("/ai-tutor", { signal })
      return res.data
    },
  })

  const sessions = tutorQuery.data?.sessions ?? EMPTY_SESSIONS
  const usageCount = tutorQuery.data?.usageCount ?? 0
  const dailyLimit =
    tutorQuery.data && "dailyLimit" in tutorQuery.data
      ? tutorQuery.data.dailyLimit
      : 50
  const loading = tutorQuery.isPending && !tutorQuery.data

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null

  const nearQuotaLimit =
    dailyLimit !== null && dailyLimit > 0 && usageCount >= dailyLimit

  const createNewSession = async () => {
    if (creatingSession) return
    setCreatingSession(true)
    try {
      const res = await api.post<{ session: AiTutorSession }>("/ai-tutor", {
        action: "NEW_SESSION",
      })
      queryClient.setQueryData<AiTutorResponse>(queryKeys.aiTutor.all, (prev) =>
        prev
          ? { ...prev, sessions: [res.data.session, ...prev.sessions] }
          : { sessions: [res.data.session], usageCount: 0, dailyLimit: 50 }
      )
      setActiveSessionId(res.data.session.id)
    } finally {
      setCreatingSession(false)
    }
  }

  const sendMessage = async (text?: string) => {
    const content = (text ?? prompt).trim()
    if (!content || sending) return
    setSending(true)
    setLimitError(null)
    setPrompt("")
    try {
      const res = await api.post<{ session: AiTutorSession }>("/ai-tutor", {
        action: "SEND_MESSAGE",
        sessionId: activeSession?.id,
        message: content,
      })
      queryClient.setQueryData<AiTutorResponse>(
        queryKeys.aiTutor.all,
        (prev) => {
          const prevSessions = prev?.sessions ?? []
          const exists = prevSessions.some((s) => s.id === res.data.session.id)
          const nextSessions = exists
            ? prevSessions.map((s) =>
                s.id === res.data.session.id ? res.data.session : s
              )
            : [res.data.session, ...prevSessions]
          return {
            sessions: nextSessions,
            usageCount: (prev?.usageCount ?? 0) + 1,
            dailyLimit: prev ? prev.dailyLimit : 50,
            planName: prev?.planName,
          }
        }
      )
      setActiveSessionId(res.data.session.id)
    } catch (err) {
      setPrompt(content)
      if (err instanceof ApiError) {
        setLimitError(err.message)
      } else {
        setLimitError("Could not send message. Please try again.")
      }
    } finally {
      setSending(false)
    }
  }

  if (loading) {
    return (
      <div
        className="flex flex-col gap-3"
        role="status"
        aria-label="Loading AI Tutor"
        aria-busy="true"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Skeleton className="size-11 rounded-lg" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-6 w-36 rounded-sm" />
              <Skeleton className="h-4 w-56 rounded-sm" />
            </div>
          </div>
          <Skeleton className="h-9 w-28 rounded-md" />
        </div>
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
          <Skeleton className="h-48 rounded-lg xl:col-span-3 xl:h-128" />
          <Skeleton className="h-128 rounded-lg xl:col-span-9" />
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <PageHeader
        title="AI Tutor"
        subtitle="যেকোনো টপিক, জটিল MCQ ব্যাখ্যা ও ডেইলি স্টাডি প্ল্যান সাথে সাথেই জেনে নাও"
        icon={<Bot strokeWidth={2.2} />}
        badge={
          <Badge
            variant={nearQuotaLimit ? "warning" : "outline"}
            className={cn(
              "rounded-sm text-xs font-extrabold tabular-nums",
              !nearQuotaLimit &&
                "border-primary/25 bg-accent text-accent-text"
            )}
          >
            {dailyLimit === null
              ? `${usageCount} today · Unlimited`
              : `${usageCount} / ${dailyLimit} today`}
          </Badge>
        }
        actions={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={creatingSession}
            className="h-9 rounded-md px-3.5 text-sm font-extrabold"
            onClick={() => void createNewSession()}
          >
            {creatingSession ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <Plus data-icon="inline-start" aria-hidden="true" />
            )}
            New Chat
          </Button>
        }
      />

      {limitError && (
        <Alert variant="destructive" className="rounded-lg">
          <Crown aria-hidden="true" />
          <AlertTitle className="font-extrabold">
            AI Tutor Limit Reached
          </AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3 font-semibold">
            <span>{limitError}</span>
            <Button
              asChild
              size="xs"
              variant="outline"
              className="rounded-md font-extrabold"
            >
              <Link href="/plans">Upgrade Plan</Link>
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid min-w-0 grid-cols-1 gap-3 xl:grid-cols-12">
        {/* Sessions History Column */}
        <Card className="order-last min-w-0 rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs xl:order-first xl:col-span-3">
          <CardHeader className="flex flex-row items-center justify-between gap-2 px-3.5 sm:px-4">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                <MessageSquare
                  className="size-4"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
                Sessions
              </CardTitle>
            </div>
            <CardAction className="self-center">
              <Badge
                variant="outline"
                className="rounded-sm text-xs font-extrabold tabular-nums"
              >
                {sessions.length}
              </Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="px-3.5 sm:px-4">
            <ScrollArea className="h-48 xl:h-120">
              <div className="flex flex-col gap-1.5 pr-2">
                {sessions.length === 0 ? (
                  <EmptyState
                    icon={<MessageSquare />}
                    title="No sessions yet"
                    description="Ask a question or pick a starter prompt to begin."
                    className="py-5"
                  />
                ) : (
                  sessions.map((session) => {
                    const isActive = session.id === activeSession?.id
                    return (
                      <button
                        key={session.id}
                        type="button"
                        aria-current={isActive ? "true" : undefined}
                        onClick={() => setActiveSessionId(session.id)}
                        className={cn(
                          "flex w-full flex-col gap-1 rounded-md border px-3 py-2.5 text-left transition-[background-color,border-color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                          isActive
                            ? "border-primary/40 bg-accent/60 text-foreground"
                            : "border-border bg-muted/25 text-foreground hover:border-primary/40 hover:bg-muted/50"
                        )}
                      >
                        <span className="truncate text-sm font-extrabold">
                          {session.title}
                        </span>
                        <span className="flex flex-wrap justify-between gap-2 text-xs font-bold text-muted-foreground tabular-nums">
                          <span>{session.messages.length} msgs</span>
                          <span>
                            {new Date(session.updatedAtMs).toLocaleDateString(
                              "en-US",
                              { month: "short", day: "numeric" }
                            )}
                          </span>
                        </span>
                      </button>
                    )
                  })
                )}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Active Chat Workspace */}
        <Card className="flex h-136 min-w-0 flex-col gap-0 rounded-lg border border-border bg-surface-elevated py-0 shadow-2xs xl:col-span-9 xl:h-144">
          <CardHeader className="flex flex-row items-center justify-between gap-2 px-3.5 py-3 sm:px-4">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                <Sparkles
                  className="size-4"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="min-w-0 truncate font-display text-base font-extrabold text-foreground sm:text-lg">
                {activeSession?.title || "New Chat"}
              </CardTitle>
            </div>
            {activeSession && activeSession.messages.length > 0 && (
              <CardAction className="self-center">
                <Badge
                  variant="outline"
                  className="rounded-sm text-xs font-extrabold tabular-nums"
                >
                  {activeSession.messages.length} messages
                </Badge>
              </CardAction>
            )}
          </CardHeader>
          <Separator />

          <ScrollArea className="min-h-0 flex-1 px-3.5 py-3.5 sm:px-4">
            {!activeSession || activeSession.messages.length === 0 ? (
              <div className="mx-auto flex max-w-2xl flex-col gap-3 py-4">
                <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/35 p-3.5">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-text">
                    <Bot className="size-5" strokeWidth={2.2} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-display text-base font-extrabold text-foreground">
                      আজ কোন টপিক বুঝতে চাও?
                    </p>
                    <p className="text-xs font-semibold text-muted-foreground sm:text-sm">
                      নিচের যেকোনো প্রশ্ন বেছে নাও অথবা নিজের প্রশ্ন নিচে লিখে পাঠাও।
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      disabled={sending}
                      onClick={() => void sendMessage(item.prompt)}
                      className="flex flex-col justify-between gap-2.5 rounded-md border border-border bg-surface-elevated p-3 text-left transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                    >
                      <Badge
                        variant="outline"
                        className="w-fit rounded-sm border-primary/25 bg-accent text-xs font-extrabold text-accent-text"
                      >
                        {item.category}
                      </Badge>
                      <span className="text-sm leading-snug font-extrabold wrap-anywhere text-pretty text-foreground">
                        {item.title}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-accent-text">
                        Ask now
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {activeSession.messages.map((msg) => {
                  const isUser = msg.role === "user"
                  return (
                    <div
                      key={msg.id}
                      className={cn(
                        "flex items-start gap-2.5",
                        isUser ? "justify-end" : "justify-start"
                      )}
                    >
                      {!isUser && (
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                          <Bot className="size-4" aria-hidden="true" />
                        </span>
                      )}
                      <div
                        className={cn(
                          "flex max-w-11/12 min-w-0 flex-col gap-1.5 rounded-md border px-3.5 py-2.5 text-sm sm:max-w-4/5 sm:text-base",
                          isUser
                            ? "border-primary/30 bg-accent/65 text-foreground"
                            : "border-border bg-muted/35 text-foreground"
                        )}
                      >
                        {msg.relatedTopic && (
                          <Badge
                            variant="outline"
                            className="w-fit rounded-sm border-primary/25 bg-surface-elevated text-xs font-extrabold text-accent-text"
                          >
                            {msg.relatedTopic}
                          </Badge>
                        )}
                        <p className="leading-relaxed font-medium wrap-anywhere text-pretty break-words whitespace-pre-line">
                          {msg.content}
                        </p>
                      </div>
                      {isUser && (
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-foreground">
                          <User className="size-4" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            {sending && (
              <div
                role="status"
                className="mt-3 flex items-center gap-2 rounded-md border border-border bg-muted/30 px-3 py-2 text-sm font-bold text-muted-foreground"
              >
                <Spinner />
                <span>Thinking…</span>
              </div>
            )}
          </ScrollArea>

          <Separator />
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void sendMessage()
            }}
            className="p-3 sm:p-3.5"
          >
            <InputGroup className="h-11 rounded-md border-border bg-surface-elevated">
              <InputGroupInput
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="আপনার প্রশ্ন লিখুন…"
                aria-label="Ask AI Tutor"
                className="text-sm font-semibold"
              />
              <InputGroupAddon align="inline-end">
                <Button
                  type="submit"
                  size="icon-sm"
                  disabled={sending || !prompt.trim()}
                  aria-label="Send message"
                  className="rounded-md"
                >
                  <Send />
                </Button>
              </InputGroupAddon>
            </InputGroup>
          </form>
        </Card>
      </div>
    </div>
  )
}
