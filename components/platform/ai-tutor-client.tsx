"use client"

import { useState } from "react"
import Link from "next/link"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import type { AiTutorSession } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Crown, Plus, Send } from "lucide-react"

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

  const createNewSession = async () => {
    const res = await api.post<{ session: AiTutorSession }>("/ai-tutor", {
      action: "NEW_SESSION",
    })
    queryClient.setQueryData<AiTutorResponse>(queryKeys.aiTutor.all, (prev) =>
      prev
        ? { ...prev, sessions: [res.data.session, ...prev.sessions] }
        : { sessions: [res.data.session], usageCount: 0, dailyLimit: 50 }
    )
    setActiveSessionId(res.data.session.id)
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
      <div className="grid gap-5 xl:grid-cols-12" aria-label="Loading AI Tutor">
        <Skeleton className="h-[30rem] rounded-3xl xl:col-span-9 xl:col-start-4" />
        <Skeleton className="h-48 rounded-3xl xl:col-span-3 xl:col-start-1 xl:row-start-1 xl:h-[30rem]" />
      </div>
    )
  }

  return (
    <div className="flex min-w-0 flex-col gap-6 sm:gap-8">
      <PageHeader
        title="AI Tutor"
        actions={
          <>
            <Badge variant="secondary">
              {dailyLimit === null
                ? `${usageCount} today · Unlimited`
                : `${usageCount} / ${dailyLimit} today`}
            </Badge>
            <Button
              type="button"
              variant="outline"
              onClick={() => void createNewSession()}
            >
              <Plus data-icon="inline-start" />
              New Chat
            </Button>
          </>
        }
      />
      {limitError && (
        <Alert variant="destructive">
          <Crown />
          <AlertTitle>AI Tutor Limit Reached</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            <span>{limitError}</span>
            <Button asChild size="sm" variant="outline">
              <Link href="/plans">Upgrade Plan</Link>
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <div className="grid min-w-0 gap-5 xl:grid-cols-12">
        <Card className="order-last min-w-0 border-border/50 xl:order-first xl:col-span-3">
          <CardHeader>
            <CardTitle>Sessions</CardTitle>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-48 xl:h-[32rem]">
              <div className="flex flex-col gap-2 pr-3">
                {sessions.length === 0 && (
                  <p className="py-4 text-sm text-muted-foreground">
                    No sessions yet.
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
                      className="h-auto w-full flex-col items-stretch rounded-2xl p-4 text-left whitespace-normal"
                    >
                      <span className="truncate">{session.title}</span>
                      <span className="flex flex-wrap justify-between gap-2 text-xs font-normal text-muted-foreground">
                        <span>{session.messages.length} messages</span>
                        <span>
                          {new Date(session.updatedAtMs).toLocaleDateString(
                            "en-US",
                            { month: "short", day: "numeric" }
                          )}
                        </span>
                      </span>
                    </Button>
                  )
                })}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>

        <Card className="flex h-[min(70svh,44rem)] min-h-[30rem] min-w-0 flex-col gap-0 border-border/50 py-0 xl:col-span-9">
          <CardHeader className="px-5 py-5 sm:px-7">
            <CardTitle>
              <span className="block truncate">
                {activeSession?.title || "New Chat"}
              </span>
            </CardTitle>
          </CardHeader>
          <Separator />
          <ScrollArea className="min-h-0 flex-1 px-5 py-6 sm:px-7">
            {!activeSession || activeSession.messages.length === 0 ? (
              <div className="mx-auto flex max-w-xl flex-col gap-3 py-6">
                {STARTER_PROMPTS.map((item) => (
                  <Button
                    key={item.title}
                    type="button"
                    variant="outline"
                    disabled={sending}
                    onClick={() => void sendMessage(item.prompt)}
                    className="h-auto min-h-14 justify-start rounded-2xl px-5 py-4 text-left whitespace-normal"
                  >
                    <span className="leading-relaxed wrap-anywhere text-pretty">{item.title}</span>
                  </Button>
                ))}
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                {activeSession.messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={cn(
                      "flex",
                      msg.role === "user" ? "justify-end" : "justify-start"
                    )}
                  >
                    <div
                      className={cn(
                        "flex max-w-[95%] min-w-0 flex-col gap-2 rounded-2xl px-5 py-4 text-base sm:max-w-[85%]",
                        msg.role === "user"
                          ? "bg-accent/60 text-foreground"
                          : "bg-secondary/50 text-foreground"
                      )}
                    >
                      {msg.relatedTopic && (
                        <Badge variant="outline" className="w-fit">
                          {msg.relatedTopic}
                        </Badge>
                      )}
                      <p className="leading-relaxed wrap-anywhere text-pretty break-words whitespace-pre-line">
                        {msg.content}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {sending && (
              <p role="status" className="py-4 text-sm text-muted-foreground">
                Thinking…
              </p>
            )}
          </ScrollArea>
          <Separator />
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void sendMessage()
            }}
            className="p-4 sm:p-5"
          >
            <InputGroup className="h-12 rounded-2xl border-border">
              <InputGroupInput
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="আপনার প্রশ্ন লিখুন…"
                aria-label="Ask AI Tutor"
              />
              <InputGroupAddon align="inline-end">
                <Button
                  type="submit"
                  size="icon-sm"
                  disabled={sending || !prompt.trim()}
                  aria-label="Send message"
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
