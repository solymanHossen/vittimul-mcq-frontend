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
  Check,
  Copy,
  Crown,
  MessageSquare,
  Plus,
  Send,
  Lightbulb,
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

const QUICK_PROMPT_CHIPS = [
  {
    label: "Explain rule",
    template: "Explain the core rule and differences behind: ",
    suffix: "Explain the core rule clearly.",
  },
  {
    label: "Memory trick",
    template: "Give me a short memory trick for: ",
    suffix: "Include a short Memory Trick.",
  },
  {
    label: "Common trap",
    template: "What is the common exam trap in: ",
    suffix: "Include a Common Exam Trap to avoid.",
  },
  {
    label: "5Q drill",
    template: "Give me 5 quick practice MCQs with explanations on: ",
    suffix: "Follow up with 5 practice MCQs.",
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

function parseTutorResponse(content: string): {
  body: string
  memoryTrick: string | null
  commonTrap: string | null
} {
  const cleaned = formatTutorPlainText(content)
  const lines = cleaned.split("\n")
  let memoryTrick: string | null = null
  let commonTrap: string | null = null
  const bodyLines: string[] = []

  for (const line of lines) {
    const trimmed = line.trim()
    if (
      memoryTrick === null &&
      /^(memory trick|shortcut|quick trick|tip|মনে রাখার কৌশল|শর্টকাট)\s*:/i.test(
        trimmed
      )
    ) {
      memoryTrick = trimmed
      continue
    }
    if (
      commonTrap === null &&
      /^(common exam trap|common trap|exam trap|trap|warning|সতর্কতা|সাধারণ ভুল|ফাঁদ)\s*:/i.test(
        trimmed
      )
    ) {
      commonTrap = trimmed
      continue
    }
    bodyLines.push(line)
  }

  const body = bodyLines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()

  return {
    body: body || (!memoryTrick && !commonTrap ? cleaned : ""),
    memoryTrick,
    commonTrap,
  }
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
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null)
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
  const remainingPrompts =
    dailyLimit !== null ? Math.max(0, dailyLimit - usageCount) : null

  const applyQuickPrompt = (
    chip: (typeof QUICK_PROMPT_CHIPS)[number]
  ) => {
    const current = promptForm.getValues("prompt").trim()
    let next: string = chip.template
    if (current) {
      next = current.toLowerCase().includes(chip.suffix.toLowerCase())
        ? current
        : `${current} ${chip.suffix}`
    }
    promptForm.setValue("prompt", next, {
      shouldDirty: true,
      shouldTouch: true,
    })
    promptForm.setFocus("prompt")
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

  const copyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard?.writeText(text)
      setCopiedMsgId(id)
      toast.success("Explanation copied to clipboard.")
      setTimeout(() => setCopiedMsgId(null), 1500)
    } catch {
      toast.error("Clipboard is unavailable right now.")
    }
  }

  if (loading) {
    return (
      <div
        className="grid w-full min-w-0 grid-cols-1 gap-5 lg:grid-cols-[296px_minmax(0,1fr)] lg:items-stretch"
        role="status"
        aria-label="Loading AI Tutor"
        aria-busy="true"
      >
        <Skeleton className="h-64 rounded-[20px] lg:h-152" />
        <Skeleton className="h-152 rounded-[20px]" />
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

      {limitError && (
        <Alert variant="destructive" className="rounded-[20px]">
          <Crown aria-hidden="true" />
          <AlertTitle className="text-base font-extrabold">
            {isQuotaError ? "AI Tutor Limit Reached" : "Unable to Send Message"}
          </AlertTitle>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3 text-sm font-semibold">
            <span>{limitError}</span>
            {isQuotaError && (
              <Button asChild size="sm" variant="outline">
                <Link href="/plans">Upgrade Plan</Link>
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid min-w-0 grid-cols-1 gap-5 lg:grid-cols-[296px_minmax(0,1fr)] lg:items-stretch">
        {/* Left Sessions Rail */}
        <section
          aria-label="Chat sessions"
          className={cn(
            CARD_SURFACE_CLASS,
            "order-last flex min-w-0 flex-col gap-3.5 p-4 sm:p-5 lg:order-first lg:h-152"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg leading-snug font-extrabold tracking-tight text-foreground">
              Sessions
            </h2>
            <Button
              type="button"
              size="sm"
              disabled={creatingSession}
              className="h-8 rounded-full px-3.5 text-xs font-bold"
              onClick={() => void createNewSession()}
            >
              {creatingSession ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <Plus data-icon="inline-start" aria-hidden="true" />
              )}
              New
            </Button>
          </div>

          <FilterSearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search sessions..."
            ariaLabel="Search AI tutor sessions"
            className="h-9 flex-none rounded-xl border-border/70 bg-muted/40 shadow-none"
          />

          <FilterSegmentGroup
            value={sessionFilter}
            onValueChange={(v) => setSessionFilter(v as SessionFilter)}
            ariaLabel="Session filter"
            className="w-full justify-between"
            options={[
              { value: "ALL", label: "All", count: sessions.length },
              {
                value: "ACTIVE",
                label: "Active",
                count: activeWithMessagesCount,
              },
            ]}
          />

          <ScrollArea className="min-h-0 flex-1 pr-1 lg:h-auto">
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
              <div className="flex flex-col gap-2">
                {filteredSessions.map((session) => {
                  const isActive = session.id === activeSession?.id
                  const formattedDate = new Date(
                    session.updatedAtMs
                  ).toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                  })
                  return (
                    <button
                      key={session.id}
                      type="button"
                      aria-current={isActive ? "true" : undefined}
                      onClick={() => setActiveSessionId(session.id)}
                      className={cn(
                        "flex w-full min-w-0 flex-col gap-0.5 rounded-xl px-3.5 py-2.5 text-left transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                        isActive
                          ? "bg-accent text-accent-text"
                          : "bg-muted/35 text-foreground hover:bg-muted/65"
                      )}
                    >
                      <span className="truncate text-[13px] font-bold">
                        {session.title}
                      </span>
                      <span
                        className={cn(
                          "flex items-center justify-between gap-2 text-xs font-medium tabular-nums",
                          isActive
                            ? "text-accent-text/80"
                            : "text-muted-foreground"
                        )}
                      >
                        <span>
                          {isActive
                            ? "Active now"
                            : `${session.messages.length} msgs`}
                        </span>
                        <span>{formattedDate}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </ScrollArea>
        </section>

        {/* Right Active Chat Panel */}
        <section
          aria-label="AI Tutor conversation"
          className={cn(
            CARD_SURFACE_CLASS,
            "flex h-[clamp(24rem,calc(100dvh-12rem),38rem)] min-w-0 flex-col overflow-hidden md:h-152"
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-5 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text"
              >
                <Bot className="size-5" strokeWidth={2.2} />
              </span>
              <div className="min-w-0">
                <h2 className="truncate font-display text-lg leading-tight font-extrabold tracking-tight text-foreground">
                  AI Tutor
                </h2>
                <p className="truncate text-xs font-semibold text-muted-foreground">
                  {activeSession && activeSession.messages.length > 0
                    ? activeSession.title
                    : "Ask any MCQ, concept, or shortcut."}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {tutorQuery.data && (
                <Badge
                  variant={nearQuotaLimit ? "warning" : "outline"}
                  className="tabular-nums"
                  title={
                    dailyLimit === null
                      ? `${usageCount} prompts used today`
                      : `${usageCount} / ${dailyLimit} used today`
                  }
                >
                  {remainingPrompts === null
                    ? `${usageCount} today (Unlimited)`
                    : `${remainingPrompts} prompts left`}
                </Badge>
              )}
              <Badge variant="success">24/7 Ready</Badge>
            </div>
          </div>

          <div
            role="group"
            aria-label="Quick prompt chips"
            className="flex flex-wrap items-center gap-2 border-b border-border/50 px-5 py-2.5 sm:px-6"
          >
            {QUICK_PROMPT_CHIPS.map((chip) => (
              <Button
                key={chip.label}
                type="button"
                variant="outline"
                size="xs"
                disabled={sending}
                onClick={() => applyQuickPrompt(chip)}
                className="rounded-full border-border/70 bg-muted/40 text-foreground hover:border-primary/35 hover:bg-accent hover:text-accent-text"
              >
                <Lightbulb data-icon="inline-start" aria-hidden="true" />
                {chip.label}
              </Button>
            ))}
          </div>

          <ScrollArea className="min-h-0 flex-1 px-5 py-5 sm:px-6">
            {!activeSession || activeSession.messages.length === 0 ? (
              <div className="flex flex-col gap-6 py-4">
                <div className="flex items-start gap-3.5">
                  <span
                    aria-hidden="true"
                    className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-text"
                  >
                    <Lightbulb className="size-5" strokeWidth={2.2} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                      আজ কোন টপিক বুঝতে চাও?
                    </h3>
                    <p className="mt-1 text-sm font-medium text-muted-foreground">
                      নিচের যেকোনো প্রশ্ন বেছে নাও অথবা তোমার প্রশ্ন নিচে লিখে
                      পাঠাও।
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
                  {STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      disabled={sending}
                      onClick={() => void sendMessage(item.prompt)}
                      className={cn(
                        "flex flex-col justify-between gap-3.5 rounded-2xl border border-border bg-muted/25 p-4 text-left hover:bg-accent/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50",
                        CARD_INTERACTIVE_CLASS
                      )}
                    >
                      <Badge variant="accent" className="w-fit">
                        {item.category}
                      </Badge>
                      <span className="font-display text-sm leading-snug font-extrabold wrap-anywhere text-pretty text-foreground sm:text-base">
                        {item.title}
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-accent-text">
                        Ask now
                        <ArrowRight className="size-3.5" aria-hidden="true" />
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                {activeSession.messages.map((msg) => {
                  const isUser = msg.role === "user"
                  if (isUser) {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[88%] rounded-2xl rounded-tr-sm bg-primary px-4 py-2.5 text-sm leading-relaxed font-semibold text-primary-foreground shadow-xs sm:max-w-[76%]">
                          <p className="wrap-anywhere text-pretty break-words whitespace-pre-line">
                            {msg.content}
                          </p>
                        </div>
                      </div>
                    )
                  }

                  const { body, memoryTrick, commonTrap } = parseTutorResponse(
                    msg.content
                  )
                  return (
                    <div key={msg.id} className="flex justify-start">
                      <article className="flex max-w-[95%] min-w-0 flex-col gap-3 rounded-2xl border border-border/80 bg-surface-elevated p-4 shadow-2xs sm:max-w-[88%] sm:p-5">
                        <Badge variant="accent" className="w-fit">
                          {msg.relatedTopic || "Key Rule"}
                        </Badge>
                        {body && (
                          <p className="text-sm leading-relaxed font-semibold wrap-anywhere text-pretty break-words whitespace-pre-line text-foreground">
                            {body}
                          </p>
                        )}
                        {memoryTrick && (
                          <div className="rounded-xl bg-success-subtle px-3.5 py-2.5 text-xs leading-relaxed font-bold text-success sm:text-[13px]">
                            {memoryTrick}
                          </div>
                        )}
                        {commonTrap && (
                          <div className="rounded-xl bg-warning-subtle px-3.5 py-2.5 text-xs leading-relaxed font-bold text-warning sm:text-[13px]">
                            {commonTrap}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            className="rounded-full"
                            onClick={() =>
                              void copyMessage(
                                msg.id,
                                formatTutorPlainText(msg.content)
                              )
                            }
                          >
                            {copiedMsgId === msg.id ? (
                              <Check
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                            ) : (
                              <Copy
                                data-icon="inline-start"
                                aria-hidden="true"
                              />
                            )}
                            {copiedMsgId === msg.id ? "Copied" : "Copy Answer"}
                          </Button>
                          <Button
                            type="button"
                            variant="outline-primary"
                            size="xs"
                            disabled={sending}
                            className="rounded-full border-primary/20 bg-accent"
                            onClick={() =>
                              void sendMessage(
                                `Give me 5 similar practice MCQs on ${msg.relatedTopic || "this topic"} with short explanations.`
                              )
                            }
                          >
                            Practice Similar (5Q)
                          </Button>
                        </div>
                      </article>
                    </div>
                  )
                })}
              </div>
            )}

            {sending && (
              <div
                role="status"
                className="mt-4 flex items-center gap-2.5 text-sm font-semibold text-muted-foreground"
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
            className="px-5 pt-2 pb-5 sm:px-6"
          >
            <InputGroup className="h-12 rounded-full border-border bg-muted/40 px-1.5 shadow-none focus-within:border-primary/45 focus-within:bg-surface-elevated">
              <InputGroupInput
                placeholder="Paste an MCQ or ask follow-up question..."
                aria-label="Ask AI Tutor"
                aria-invalid={
                  Boolean(promptForm.formState.errors.prompt) || undefined
                }
                className="pl-3 text-sm font-medium"
                {...promptForm.register("prompt")}
              />
              <InputGroupAddon align="inline-end" className="pr-1">
                <Button
                  type="submit"
                  size="icon-sm"
                  disabled={sending || !watchedPrompt.trim()}
                  aria-label="Send message"
                  className="rounded-full"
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
