"use client"

import {
  CARD_SURFACE_CLASS,
  CARD_INTERACTIVE_CLASS,
} from "@/components/ui/card-styles"
import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useWatch } from "react-hook-form"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useZodForm } from "@/hooks/use-zod-form"
import {
  aiTutorPromptFormSchema,
  type AiTutorPromptFormValues,
} from "@/lib/validators/forms"
import type { AiTutorSession } from "@/types/domain"
import { cn } from "@/lib/utils"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { QueryErrorAlert } from "@/components/ui/query-error-alert"
import {
  FilterSearchInput,
  FilterSegmentGroup,
  FilterToolbar,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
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

type SessionFilter = "ALL" | "ACTIVE"

const EMPTY_SESSIONS: AiTutorSession[] = []

function formatTutorPlainText(raw: string): string {
  return raw
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/\$([^$]+)\$/g, "$1")
    .trim()
}

export function AiTutorClient() {
  const queryClient = useQueryClient()
  const searchParams = useSearchParams()
  const queryPrompt = (searchParams.get("q") ?? "").trim()
  const [activeSessionId, setActiveSessionId] = useState<string>("")
  const [sessionFilter, setSessionFilter] = useState<SessionFilter>("ALL")
  const [searchQuery, setSearchQuery] = useState("")
  const [sending, setSending] = useState(false)
  const [creatingSession, setCreatingSession] = useState(false)
  const [limitError, setLimitError] = useState<string | null>(null)
  const [isQuotaError, setIsQuotaError] = useState(false)

  const promptForm = useZodForm<AiTutorPromptFormValues>(
    aiTutorPromptFormSchema,
    {
      defaultValues: { prompt: queryPrompt },
    }
  )
  const watchedPrompt =
    useWatch({ control: promptForm.control, name: "prompt" }) ?? ""

  useEffect(() => {
    if (queryPrompt) {
      promptForm.setValue("prompt", queryPrompt)
    }
  }, [queryPrompt, promptForm])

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

  const activeWithMessagesCount = useMemo(
    () => sessions.filter((s) => s.messages.length > 0).length,
    [sessions]
  )

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return sessions.filter((session) => {
      if (sessionFilter === "ACTIVE" && session.messages.length === 0) {
        return false
      }
      if (!q) return true
      return (
        session.title.toLowerCase().includes(q) ||
        session.messages.some((m) => m.content.toLowerCase().includes(q))
      )
    })
  }, [sessions, sessionFilter, searchQuery])

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0] ?? null

  const nearQuotaLimit =
    dailyLimit !== null && dailyLimit > 0 && usageCount >= dailyLimit

  const activeChips: ActiveFilterChip[] = []
  if (sessionFilter !== "ALL") {
    activeChips.push({
      key: "sessionFilter",
      label: "With Messages Only",
      onClear: () => setSessionFilter("ALL"),
    })
  }
  if (searchQuery.trim()) {
    activeChips.push({
      key: "search",
      label: `Search: "${searchQuery.trim()}"`,
      onClear: () => setSearchQuery(""),
    })
  }

  const resetAllFilters = () => {
    setSessionFilter("ALL")
    setSearchQuery("")
  }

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
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Could not start a new chat session."
      )
    } finally {
      setCreatingSession(false)
    }
  }

  const sendMessage = async (text?: string) => {
    const content = (text ?? promptForm.getValues("prompt")).trim()
    if (!content || sending) return
    setSending(true)
    setLimitError(null)
    setIsQuotaError(false)
    promptForm.reset({ prompt: "" })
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
      promptForm.setValue("prompt", content)
      if (err instanceof ApiError) {
        const quotaHit =
          err.statusCode === 429 ||
          Boolean(err.code && err.code.includes("LIMIT")) ||
          Boolean(err.code && err.code.includes("QUOTA"))
        setIsQuotaError(quotaHit)
        setLimitError(err.message)
      } else {
        setIsQuotaError(false)
        setLimitError("Could not send message. Please try again.")
      }
    } finally {
      setSending(false)
    }
  }

  if (loading) {
    return (
      <div
        className="flex w-full min-w-0 flex-col gap-5"
        role="status"
        aria-label="Loading AI Tutor"
        aria-busy="true"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-11 w-72 rounded-lg" />
          <Skeleton className="h-11 w-80 rounded-md" />
        </div>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <Skeleton className="h-56 rounded-lg xl:col-span-3 xl:h-148" />
          <Skeleton className="h-148 rounded-lg xl:col-span-9" />
        </div>
      </div>
    )
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <h1 className="sr-only">AI Tutor</h1>

      {tutorQuery.isError && (
        <QueryErrorAlert
          title="Could not load study assistant sessions"
          description="Your conversation history is temporarily unavailable."
          onRetry={() => void tutorQuery.refetch()}
        />
      )}

      {/* Unified Filter Toolbar + Quota Badge + New Chat CTA */}
      <FilterToolbar
        aria-label="Filter AI tutor sessions"
        chips={activeChips}
        onResetAll={resetAllFilters}
      >
        <div className="flex flex-wrap items-center gap-3">
          <FilterSegmentGroup
            value={sessionFilter}
            onValueChange={(v) => setSessionFilter(v as SessionFilter)}
            ariaLabel="Session filter"
            options={[
              { value: "ALL", label: "All Chats", count: sessions.length },
              {
                value: "ACTIVE",
                label: "Active",
                count: activeWithMessagesCount,
              },
            ]}
          />
          <Badge
            variant={nearQuotaLimit ? "warning" : "accent"}
            className="h-9 rounded-md px-3 text-sm font-extrabold tabular-nums"
          >
            {dailyLimit === null
              ? `${usageCount} today · Unlimited`
              : `${usageCount} / ${dailyLimit} today`}
          </Badge>
        </div>

        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-xl xl:justify-end">
          <FilterSearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search chat sessions..."
            ariaLabel="Search AI tutor sessions"
          />

          <Button
            type="button"
            size="sm"
            disabled={creatingSession}
            className="h-11 shrink-0 rounded-md px-5 text-sm font-extrabold sm:text-base"
            onClick={() => void createNewSession()}
          >
            {creatingSession ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <Plus data-icon="inline-start" aria-hidden="true" />
            )}
            New Chat
          </Button>
        </div>
      </FilterToolbar>

      {limitError && (
        <Alert variant="destructive" className="rounded-lg">
          <Crown aria-hidden="true" />
          <AlertTitle className="text-base font-extrabold">
            {isQuotaError ? "AI Tutor Limit Reached" : "Unable to Send Message"}
          </AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3 text-sm font-semibold sm:text-base">
            <span>{limitError}</span>
            {isQuotaError && (
              <Button
                asChild
                size="sm"
                variant="outline"
                className="h-9 rounded-md px-4 text-sm font-extrabold"
              >
                <Link href="/plans">Upgrade Plan</Link>
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Sessions History Column */}
        <section
          aria-label="Chat sessions"
          className={cn(
            CARD_SURFACE_CLASS,
            "order-last flex min-w-0 flex-col gap-4 p-4 sm:p-5 xl:order-first xl:col-span-3"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <MessageSquare
                className="size-5 shrink-0 text-accent-text"
                strokeWidth={2.2}
                aria-hidden="true"
              />
              <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                Sessions
              </h2>
            </div>
            <span className="text-sm font-extrabold text-muted-foreground tabular-nums">
              {filteredSessions.length}
            </span>
          </div>

          <ScrollArea className="h-56 border-t border-border/75 pt-2 xl:h-124">
            {filteredSessions.length === 0 ? (
              <EmptyState
                icon={<MessageSquare aria-hidden="true" />}
                title={
                  sessions.length === 0
                    ? "No sessions yet"
                    : "No matching sessions"
                }
                description={
                  sessions.length === 0
                    ? "Ask a question or pick a starter prompt to begin."
                    : "Try clearing your search or filter."
                }
                className="border-0 bg-transparent px-2 py-8"
              />
            ) : (
              <div className="flex flex-col divide-y divide-border/75 pr-2">
                {filteredSessions.map((session) => {
                  const isActive = session.id === activeSession?.id
                  return (
                    <button
                      key={session.id}
                      type="button"
                      aria-current={isActive ? "true" : undefined}
                      onClick={() => setActiveSessionId(session.id)}
                      className={cn(
                        "flex w-full flex-col gap-1 rounded-md px-3 py-3.5 text-left transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                        isActive
                          ? "bg-accent/60 text-foreground"
                          : "text-foreground hover:bg-muted/40"
                      )}
                    >
                      <span className="truncate text-sm font-extrabold sm:text-base">
                        {session.title}
                      </span>
                      <span className="flex flex-wrap justify-between gap-2 text-xs font-bold text-muted-foreground tabular-nums sm:text-sm">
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
                })}
              </div>
            )}
          </ScrollArea>
        </section>

        {/* Active Chat Workspace */}
        <section
          aria-label="AI Tutor conversation"
          className={cn(
            CARD_SURFACE_CLASS,
            "flex h-148 min-w-0 flex-col overflow-hidden xl:col-span-9"
          )}
        >
          <div className="flex items-center justify-between gap-3 border-b border-border/75 px-5 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-2.5">
              <Sparkles
                className="size-6 shrink-0 text-accent-text"
                strokeWidth={2.2}
                aria-hidden="true"
              />
              <h2 className="min-w-0 truncate font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                {activeSession?.title || "New Chat"}
              </h2>
            </div>
            {activeSession && activeSession.messages.length > 0 && (
              <span className="shrink-0 text-sm font-extrabold text-muted-foreground tabular-nums">
                {activeSession.messages.length} messages
              </span>
            )}
          </div>

          <ScrollArea className="min-h-0 flex-1 px-5 py-5 sm:px-6">
            {!activeSession || activeSession.messages.length === 0 ? (
              <div className="flex flex-col gap-6 py-4">
                <div className="flex items-start gap-4">
                  <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-text">
                    <Bot
                      className="size-6"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-2xl leading-snug font-extrabold tracking-tight text-foreground sm:text-3xl">
                      আজ কোন টপিক বুঝতে চাও?
                    </h3>
                    <p className="mt-1 text-sm font-semibold text-muted-foreground sm:text-base">
                      নিচের যেকোনো প্রশ্ন বেছে নাও অথবা তোমার প্রশ্ন নিচে লিখে
                      পাঠাও।
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 border-t border-border/75 pt-5 md:grid-cols-3">
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      disabled={sending}
                      onClick={() => void sendMessage(item.prompt)}
                      className={cn(
                        CARD_SURFACE_CLASS,
                        CARD_INTERACTIVE_CLASS,
                        "flex flex-col justify-between gap-4 p-4 text-left ease-out hover:bg-muted/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                      )}
                    >
                      <Badge
                        variant="accent"
                        className="w-fit rounded-sm px-2.5 py-0.5 text-xs font-extrabold sm:text-sm"
                      >
                        {item.category}
                      </Badge>
                      <span className="font-display text-base leading-snug font-extrabold wrap-anywhere text-pretty text-foreground sm:text-lg">
                        {item.title}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-accent-text">
                        Ask now
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {activeSession.messages.map((msg) => {
                  const isUser = msg.role === "user"
                  return (
                    <div
                      key={msg.id}
                      className={cn(
                        "flex items-start gap-3",
                        isUser ? "justify-end" : "justify-start"
                      )}
                    >
                      {!isUser && (
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                          <Bot className="size-5" aria-hidden="true" />
                        </span>
                      )}
                      <div
                        className={cn(
                          "flex max-w-11/12 min-w-0 flex-col gap-2 rounded-lg border px-4 py-3.5 text-sm sm:max-w-4/5 sm:text-base",
                          isUser
                            ? "border-primary/30 bg-accent/65 text-foreground"
                            : "border-border bg-muted/40 text-foreground"
                        )}
                      >
                        {msg.relatedTopic && (
                          <Badge
                            variant="accent"
                            className="w-fit rounded-sm px-2.5 py-0.5 text-xs font-extrabold sm:text-sm"
                          >
                            {msg.relatedTopic}
                          </Badge>
                        )}
                        <p className="leading-relaxed font-semibold wrap-anywhere text-pretty break-words whitespace-pre-line">
                          {isUser
                            ? msg.content
                            : formatTutorPlainText(msg.content)}
                        </p>
                      </div>
                      {isUser && (
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-foreground">
                          <User className="size-5" aria-hidden="true" />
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
                className="mt-4 flex items-center gap-2.5 text-sm font-bold text-muted-foreground sm:text-base"
              >
                <Spinner />
                <span>Thinking...</span>
              </div>
            )}
          </ScrollArea>

          <form
            onSubmit={promptForm.handleSubmit((values) =>
              sendMessage(values.prompt)
            )}
            noValidate
            className="border-t border-border/75 p-4 sm:px-6"
          >
            <InputGroup className="h-11 rounded-md border-border bg-surface-elevated">
              <InputGroupInput
                placeholder="আপনার প্রশ্ন লিখুন..."
                aria-label="Ask AI Tutor"
                aria-invalid={
                  Boolean(promptForm.formState.errors.prompt) || undefined
                }
                className="text-sm font-semibold sm:text-base"
                {...promptForm.register("prompt")}
              />
              <InputGroupAddon align="inline-end" className="pr-1">
                <Button
                  type="submit"
                  size="icon-sm"
                  disabled={sending || !watchedPrompt.trim()}
                  aria-label="Send message"
                  className="rounded-md"
                >
                  <Send />
                </Button>
              </InputGroupAddon>
            </InputGroup>
          </form>
        </section>
      </div>
    </div>
  )
}
