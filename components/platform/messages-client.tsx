"use client"

import { CARD_SURFACE_CLASS } from "@/components/ui/card-styles"
import { useMemo, useState } from "react"
import Link from "next/link"
import { useWatch } from "react-hook-form"
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useZodForm } from "@/hooks/use-zod-form"
import {
  chatMessageFormSchema,
  type ChatMessageFormValues,
} from "@/lib/validators/forms"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import type { PaginationMeta } from "@/lib/pagination"
import type { ChatMessage, ChatThread, RisingStar } from "@/types/domain"
import { cn, getInitials } from "@/lib/utils"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/ui/empty-state"
import { QueryErrorAlert } from "@/components/ui/query-error-alert"
import { toast } from "sonner"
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
import { ArrowLeft, Hash, MessageSquare, Send, Swords, Users } from "lucide-react"

interface MessagesClientProps {
  currentUserId: string
  currentUserName: string
}

type ThreadFilter = "ALL" | "UNREAD" | "GROUPS" | "ONLINE"

const EMPTY_THREADS: ChatThread[] = []
const EMPTY_STARS: RisingStar[] = []
const EMPTY_TAGS: string[] = []

function formatMessageDateLabel(ms: number, nowMs: number): string {
  const now = new Date(nowMs)
  const target = new Date(ms)
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime()
  const startOfTarget = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  ).getTime()
  if (startOfTarget >= startOfToday) return "Today"
  if (startOfTarget >= startOfToday - 86_400_000) return "Yesterday"
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    ...(target.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  }).format(target)
}

function groupMessagesByDate(
  messages: ChatMessage[],
  nowMs: number
): Array<{ key: string; label: string; messages: ChatMessage[] }> {
  const groups: Array<{
    key: string
    label: string
    messages: ChatMessage[]
  }> = []
  for (const msg of messages) {
    const d = new Date(msg.createdAtMs)
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
    const last = groups[groups.length - 1]
    if (last && last.key === key) {
      last.messages.push(msg)
    } else {
      groups.push({
        key,
        label: formatMessageDateLabel(msg.createdAtMs, nowMs),
        messages: [msg],
      })
    }
  }
  return groups
}

export function MessagesClient({
  currentUserId,
  currentUserName,
}: MessagesClientProps) {
  const queryClient = useQueryClient()
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null)
  const [threadFilter, setThreadFilter] = useState<ThreadFilter>("ALL")
  const [search, setSearch] = useState("")
  const [mountNowMs] = useState(() => Date.now())
  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useResettablePage(debouncedSearch)
  const messageForm = useZodForm<ChatMessageFormValues>(chatMessageFormSchema, {
    defaultValues: { content: "" },
  })
  const watchedContent =
    useWatch({ control: messageForm.control, name: "content" }) ?? ""

  const communityQuery = useQuery({
    queryKey: [...queryKeys.community.all, ""] as const,
    queryFn: async ({ signal }) => {
      const res = await api.get<{
        risingStars: RisingStar[]
        trendingTags: string[]
      }>("/community", { signal })
      return res.data
    },
    staleTime: 3 * 60 * 1000,
  })

  const messagesKey = queryKeys.messages.list({
    q: debouncedSearch,
    page,
    pageSize: 15,
  })

  const messagesQuery = useQuery({
    queryKey: messagesKey,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "15",
      })
      if (debouncedSearch) params.set("q", debouncedSearch)
      const res = await api.get<{
        threads: ChatThread[]
        pagination?: PaginationMeta
      }>(`/messages?${params.toString()}`, { signal })
      return res.data
    },
    placeholderData: keepPreviousData,
  })

  const threads = messagesQuery.data?.threads ?? EMPTY_THREADS
  const pagination = messagesQuery.data?.pagination ?? null
  const loading = messagesQuery.isPending && !messagesQuery.data
  const risingStars = communityQuery.data?.risingStars ?? EMPTY_STARS
  const trendingTags = communityQuery.data?.trendingTags ?? EMPTY_TAGS

  const counts = useMemo(
    () => ({
      unread: threads.filter((t) => t.unreadCount > 0).length,
      groups: threads.filter((t) => t.isGroup).length,
      online: threads.filter((t) => t.online).length,
    }),
    [threads]
  )

  const filteredThreads = useMemo(() => {
    return threads.filter((thread) => {
      if (threadFilter === "UNREAD" && thread.unreadCount <= 0) return false
      if (threadFilter === "GROUPS" && !thread.isGroup) return false
      if (threadFilter === "ONLINE" && !thread.online) return false
      return true
    })
  }, [threads, threadFilter])

  const activeThread = threads.find((t) => t.id === selectedThreadId) ?? null
  const messageGroups = useMemo(
    () =>
      activeThread
        ? groupMessagesByDate(activeThread.messages, mountNowMs)
        : [],
    [activeThread, mountNowMs]
  )

  const activeChips: ActiveFilterChip[] = []
  if (threadFilter !== "ALL") {
    const labelMap: Record<ThreadFilter, string> = {
      ALL: "All Chats",
      UNREAD: "Unread Only",
      GROUPS: "Study Groups",
      ONLINE: "Online Now",
    }
    activeChips.push({
      key: "filter",
      label: labelMap[threadFilter],
      onClear: () => setThreadFilter("ALL"),
    })
  }
  if (search.trim()) {
    activeChips.push({
      key: "search",
      label: `Search: "${search.trim()}"`,
      onClear: () => setSearch(""),
    })
  }

  const resetAllFilters = () => {
    setThreadFilter("ALL")
    setSearch("")
  }

  const sendMutation = useMutation({
    mutationFn: async (payload: { threadId: string; content: string }) => {
      const res = await api.post<{ thread: ChatThread }>("/messages", payload)
      return res.data.thread
    },
    onSuccess: (updatedThread) => {
      queryClient.setQueryData<{
        threads: ChatThread[]
        pagination?: PaginationMeta
      }>(messagesKey, (prev) =>
        prev
          ? {
              ...prev,
              threads: prev.threads.map((t) =>
                t.id === updatedThread.id ? updatedThread : t
              ),
            }
          : prev
      )
    },
    onError: (_err, variables) => {
      if (!messageForm.getValues("content").trim()) {
        messageForm.setValue("content", variables.content)
      }
      toast.error("Message could not be sent. Your draft was restored.")
    },
  })

  const sending = sendMutation.isPending

  const sendMessage = (values: ChatMessageFormValues) => {
    if (!activeThread || sending) return
    const text = values.content.trim()
    if (!text) return
    messageForm.reset({ content: "" })
    sendMutation.mutate({ threadId: activeThread.id, content: text })
  }

  if (loading) {
    return (
      <div
        className="flex w-full min-w-0 flex-col gap-5"
        role="status"
        aria-label="Loading messages"
        aria-busy="true"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-10 w-80 rounded-full" />
          <Skeleton className="h-10 w-64 rounded-full" />
        </div>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <Skeleton className="h-136 rounded-[20px] xl:col-span-4" />
          <Skeleton className="h-136 rounded-[20px] xl:col-span-8" />
        </div>
      </div>
    )
  }

  const hasContext = trendingTags.length > 0 || risingStars.length > 0

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <h1 className="sr-only">Messages</h1>

      {messagesQuery.isError && (
        <QueryErrorAlert
          title="Could not load messages"
          description="We could not reach your study inbox right now."
          onRetry={() => void messagesQuery.refetch()}
        />
      )}

      {/* Unified Filter & Search Toolbar */}
      <FilterToolbar
        aria-label="Filter conversations"
        chips={activeChips}
        onResetAll={resetAllFilters}
      >
        <FilterSegmentGroup
          value={threadFilter}
          onValueChange={(v) => setThreadFilter(v as ThreadFilter)}
          ariaLabel="Conversation filter"
          options={[
            { value: "ALL", label: "All Chats", count: threads.length },
            { value: "UNREAD", label: "Unread", count: counts.unread },
            { value: "GROUPS", label: "Groups", count: counts.groups },
            { value: "ONLINE", label: "Online", count: counts.online },
          ]}
        />

        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-sm xl:justify-end">
          <FilterSearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search conversations..."
            ariaLabel="Search study contacts"
            className="rounded-full border-border/80"
          />
        </div>
      </FilterToolbar>

      {/* Clean 2-Column Split: Conversations & Chat Pane */}
      <section
        aria-label={`${currentUserName}'s study messages`}
        className="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-12 xl:items-stretch"
      >
        {/* Left: Conversations Card */}
        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex h-136 min-h-0 min-w-0 flex-col p-4 xl:col-span-4",
            activeThread && "hidden xl:flex"
          )}
        >
          <div className="flex items-center justify-between gap-2 px-1 pb-3">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground">
              Conversations
            </h2>
            <span className="text-xs font-bold text-muted-foreground tabular-nums">
              {filteredThreads.length}
            </span>
          </div>

          <ScrollArea className="min-h-0 flex-1 pr-1">
            {filteredThreads.length === 0 ? (
              <div className="p-2">
                <EmptyState
                  icon={<MessageSquare aria-hidden="true" />}
                  title={
                    search || threadFilter !== "ALL"
                      ? "No matching conversations"
                      : "Direct messaging is quiet"
                  }
                  description={
                    search || threadFilter !== "ALL"
                      ? "Try clearing your search or conversation filter."
                      : "Your study group and peer conversations will appear here as you join exam discussions."
                  }
                  className="border-0 bg-transparent py-8"
                />
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {filteredThreads.map((thread) => {
                  const isSelected = thread.id === selectedThreadId
                  return (
                    <button
                      key={thread.id}
                      type="button"
                      aria-current={isSelected ? "true" : undefined}
                      onClick={() => setSelectedThreadId(thread.id)}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                        isSelected
                          ? "bg-accent/70 text-foreground"
                          : "bg-muted/35 text-foreground hover:bg-muted/70"
                      )}
                    >
                      <div className="relative shrink-0">
                        <Avatar className="size-10 rounded-full after:rounded-full">
                          <AvatarFallback
                            className={cn(
                              "rounded-full text-xs font-extrabold",
                              isSelected
                                ? "bg-surface-elevated text-accent-text"
                                : "bg-muted text-foreground"
                            )}
                          >
                            {getInitials(thread.participantName)}
                          </AvatarFallback>
                        </Avatar>
                        {thread.online && (
                          <span
                            aria-label="Online"
                            className="absolute right-0 bottom-0 size-2.5 rounded-full bg-success ring-2 ring-surface-elevated"
                          />
                        )}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              "truncate text-sm font-extrabold",
                              isSelected
                                ? "text-accent-text"
                                : "text-foreground"
                            )}
                          >
                            {thread.participantName}
                          </span>
                          {thread.unreadCount > 0 && (
                            <Badge
                              variant="default"
                              className="shrink-0 px-2 py-0 text-[11px] font-bold tabular-nums"
                            >
                              {thread.unreadCount}
                            </Badge>
                          )}
                        </div>
                        <span className="truncate text-xs font-medium text-muted-foreground">
                          {thread.lastMessagePreview}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </ScrollArea>

          {pagination && pagination.totalPages > 1 && (
            <div className="mt-3 flex items-center justify-between border-t border-border/50 px-1 pt-3 text-xs font-semibold text-muted-foreground">
              <span className="tabular-nums">
                Page {pagination.page}/{pagination.totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg px-2.5 font-bold"
                >
                  Prev
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  disabled={!pagination.hasMore}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-lg px-2.5 font-bold"
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Right: Active Chat Pane Card */}
        <div
          className={cn(
            CARD_SURFACE_CLASS,
            "flex h-136 min-h-0 min-w-0 flex-col overflow-hidden xl:col-span-8",
            !activeThread && "hidden xl:flex"
          )}
        >
          {!activeThread ? (
            <div className="flex flex-1 items-center justify-center p-6">
              <EmptyState
                icon={<MessageSquare aria-hidden="true" />}
                title="Choose a conversation"
                description="Select a thread on the left to read messages and reply."
                className="border-0 bg-transparent"
              />
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 px-5 py-4 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="rounded-full xl:hidden"
                    aria-label="Back to conversations"
                    onClick={() => setSelectedThreadId(null)}
                  >
                    <ArrowLeft aria-hidden="true" />
                  </Button>
                  <Avatar className="size-10 shrink-0 rounded-full after:rounded-full">
                    <AvatarFallback className="rounded-full bg-accent text-xs font-extrabold text-accent-text">
                      {getInitials(activeThread.participantName)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate font-display text-base font-extrabold text-foreground">
                        {activeThread.participantName}
                      </h2>
                      <Badge
                        variant={activeThread.online ? "success" : "outline"}
                      >
                        {activeThread.online ? "Online" : "Offline"}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground">
                      <span className="truncate">
                        {activeThread.participantHandle}
                      </span>
                      <span className="truncate">
                        {activeThread.participantBadge}
                      </span>
                    </div>
                  </div>
                </div>

                <Button
                  asChild
                  variant="outline"
                  size="xs"
                  className="h-8 shrink-0 rounded-full border-primary/25 bg-accent/70 px-3.5 font-bold text-accent-text hover:border-primary/40 hover:bg-accent hover:text-accent-text"
                >
                  <Link href="/challenges">
                    <Swords data-icon="inline-start" aria-hidden="true" />
                    Start 1v1 Duel
                  </Link>
                </Button>
              </div>

              <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 py-5 sm:px-6">
                {messageGroups.map((group) => (
                  <div key={group.key} className="flex flex-col gap-3">
                    <div className="my-1 flex justify-center">
                      <span className="rounded-full bg-muted/80 px-3 py-1 text-[11px] font-bold text-muted-foreground">
                        {group.label}
                      </span>
                    </div>
                    {group.messages.map((msg) => {
                      const isMine = msg.senderId === currentUserId
                      return (
                        <div
                          key={msg.id}
                          className={cn(
                            "flex",
                            isMine ? "justify-end" : "justify-start"
                          )}
                        >
                          <div
                            className={cn(
                              "max-w-11/12 min-w-0 rounded-2xl px-4 py-2.5 text-sm sm:max-w-3/4",
                              isMine
                                ? "rounded-tr-md bg-primary font-semibold text-primary-foreground"
                                : "rounded-tl-md bg-muted font-medium text-foreground"
                            )}
                          >
                            {!isMine && activeThread.isGroup && (
                              <p className="mb-1 text-xs font-extrabold text-accent-text">
                                {msg.senderName}
                              </p>
                            )}
                            <p className="leading-relaxed wrap-anywhere text-pretty break-words whitespace-pre-wrap">
                              {msg.content}
                            </p>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ))}
              </div>

              <form
                onSubmit={messageForm.handleSubmit(sendMessage)}
                noValidate
                className="px-5 pt-2 pb-5 sm:px-6"
              >
                <InputGroup className="h-12 rounded-full border-border/70 bg-muted/50 pr-1.5 pl-2 shadow-none transition-colors focus-within:border-primary/40 focus-within:bg-surface-elevated">
                  <InputGroupInput
                    placeholder="Write a message..."
                    aria-label="Write a message"
                    aria-invalid={
                      Boolean(messageForm.formState.errors.content) || undefined
                    }
                    className="text-sm font-medium"
                    {...messageForm.register("content")}
                  />
                  <InputGroupAddon align="inline-end" className="pr-0">
                    <Button
                      type="submit"
                      size="icon-sm"
                      disabled={sending || !watchedContent.trim()}
                      aria-label="Send chat message"
                      className="size-9 rounded-full"
                    >
                      {sending ? <Spinner /> : <Send aria-hidden="true" />}
                    </Button>
                  </InputGroupAddon>
                </InputGroup>
              </form>
            </>
          )}
        </div>
      </section>

      {/* Optional Community Context Strip */}
      {hasContext && (
        <aside className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2">
          {trendingTags.length > 0 && (
            <section
              aria-label="Trending tags"
              className={cn(
                CARD_SURFACE_CLASS,
                "flex min-w-0 flex-col gap-3.5 p-5"
              )}
            >
              <div className="flex items-center gap-2">
                <Hash
                  className="size-4 shrink-0 text-accent-text"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
                <h2 className="font-display text-base font-extrabold tracking-tight text-foreground">
                  Trending Tags
                </h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {trendingTags.slice(0, 8).map((tag) => (
                  <Badge key={tag} variant="accent" className="px-3 py-1">
                    #{tag}
                  </Badge>
                ))}
              </div>
            </section>
          )}

          {risingStars.length > 0 && (
            <section
              aria-label="Active peers"
              className={cn(
                CARD_SURFACE_CLASS,
                "flex min-w-0 flex-col gap-3.5 p-5"
              )}
            >
              <div className="flex items-center gap-2">
                <Users
                  className="size-4 shrink-0 text-success"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
                <h2 className="font-display text-base font-extrabold tracking-tight text-foreground">
                  Active Peers
                </h2>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {risingStars.slice(0, 4).map((star) => (
                  <div
                    key={star.id}
                    className="flex items-center gap-2.5 rounded-xl bg-muted/45 px-3 py-2"
                  >
                    <Avatar className="size-8 shrink-0 rounded-full after:rounded-full">
                      <AvatarFallback className="rounded-full bg-surface-elevated text-xs font-extrabold text-foreground">
                        {getInitials(star.name)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-foreground">
                        {star.name}
                      </p>
                      <p className="truncate text-[11px] font-medium text-muted-foreground">
                        {star.track}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </aside>
      )}
    </div>
  )
}
