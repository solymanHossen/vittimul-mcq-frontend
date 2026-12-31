"use client"

import { useMemo, useState } from "react"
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
import type { ChatThread, RisingStar } from "@/types/domain"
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
import { ArrowLeft, Hash, MessageSquare, Send, Users } from "lucide-react"

interface MessagesClientProps {
  currentUserId: string
  currentUserName: string
}

type ThreadFilter = "ALL" | "UNREAD" | "GROUPS" | "ONLINE"

const EMPTY_THREADS: ChatThread[] = []
const EMPTY_STARS: RisingStar[] = []
const EMPTY_TAGS: string[] = []

export function MessagesClient({
  currentUserId,
  currentUserName,
}: MessagesClientProps) {
  const queryClient = useQueryClient()
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null)
  const [threadFilter, setThreadFilter] = useState<ThreadFilter>("ALL")
  const [search, setSearch] = useState("")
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
          <Skeleton className="h-11 w-80 rounded-lg" />
          <Skeleton className="h-11 w-72 rounded-md" />
        </div>
        <Skeleton className="h-148 rounded-lg" />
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

        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-md xl:justify-end">
          <FilterSearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search conversations or study peers..."
            ariaLabel="Search study contacts"
          />
        </div>
      </FilterToolbar>

      <div className="grid min-w-0 grid-cols-1 gap-5 2xl:grid-cols-12">
        <section
          aria-label={`${currentUserName}'s study messages`}
          className={cn(
            "grid h-148 min-w-0 grid-cols-1 overflow-hidden rounded-lg border border-border bg-surface-elevated shadow-2xs xl:grid-cols-12",
            hasContext ? "2xl:col-span-9" : "2xl:col-span-12"
          )}
        >
          {/* Conversations List Column */}
          <div
            className={cn(
              "flex min-h-0 min-w-0 flex-col xl:col-span-4 xl:border-r xl:border-border",
              activeThread && "hidden xl:flex"
            )}
          >
            <div className="flex items-center justify-between gap-2 border-b border-border/75 px-5 py-4">
              <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground sm:text-xl">
                Conversations
              </h2>
              <span className="text-sm font-extrabold text-muted-foreground tabular-nums">
                {filteredThreads.length}
              </span>
            </div>

            <ScrollArea className="min-h-0 flex-1">
              {filteredThreads.length === 0 ? (
                <div className="p-4">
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
                <div className="flex flex-col divide-y divide-border/75">
                  {filteredThreads.map((thread) => {
                    const isSelected = thread.id === selectedThreadId
                    return (
                      <button
                        key={thread.id}
                        type="button"
                        aria-current={isSelected ? "true" : undefined}
                        onClick={() => setSelectedThreadId(thread.id)}
                        className={cn(
                          "flex w-full items-start gap-3 px-5 py-4 text-left transition-colors duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                          isSelected
                            ? "bg-accent/60 text-foreground"
                            : "text-foreground hover:bg-muted/40"
                        )}
                      >
                        <div className="relative shrink-0">
                          <Avatar className="size-10 rounded-md after:rounded-md">
                            <AvatarFallback className="rounded-md bg-muted text-sm font-extrabold text-foreground">
                              {getInitials(thread.participantName)}
                            </AvatarFallback>
                          </Avatar>
                          {thread.online && (
                            <span
                              aria-label="Online"
                              className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-success ring-2 ring-surface-elevated"
                            />
                          )}
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-base font-extrabold text-foreground">
                              {thread.participantName}
                            </span>
                            {thread.unreadCount > 0 && (
                              <Badge
                                variant="default"
                                className="rounded-sm px-2 py-0.5 text-xs font-extrabold tabular-nums"
                              >
                                {thread.unreadCount}
                              </Badge>
                            )}
                          </div>
                          <span className="truncate text-sm font-semibold text-muted-foreground">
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
              <div className="flex items-center justify-between border-t border-border/75 px-5 py-3 text-sm font-bold text-muted-foreground">
                <span className="tabular-nums">
                  Page {pagination.page}/{pagination.totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-9 rounded-md px-3 text-sm font-extrabold"
                  >
                    Prev
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!pagination.hasMore}
                    onClick={() => setPage((p) => p + 1)}
                    className="h-9 rounded-md px-3 text-sm font-extrabold"
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>

          {/* Active Conversation Column */}
          <div
            className={cn(
              "flex min-h-0 min-w-0 flex-col xl:col-span-8",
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
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/75 px-5 py-4 sm:px-6">
                  <div className="flex min-w-0 items-center gap-3">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="rounded-md xl:hidden"
                      aria-label="Back to conversations"
                      onClick={() => setSelectedThreadId(null)}
                    >
                      <ArrowLeft />
                    </Button>
                    <Avatar className="size-10 shrink-0 rounded-md after:rounded-md">
                      <AvatarFallback className="rounded-md bg-accent text-sm font-extrabold text-accent-text">
                        {getInitials(activeThread.participantName)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <h2 className="truncate font-display text-lg font-extrabold text-foreground sm:text-xl">
                        {activeThread.participantName}
                      </h2>
                      <p className="truncate text-sm font-semibold text-muted-foreground">
                        {activeThread.participantHandle} ·{" "}
                        {activeThread.participantBadge}
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant={activeThread.online ? "success" : "outline"}
                    dot={activeThread.online}
                    className="rounded-sm px-2.5 py-0.5 text-xs font-extrabold sm:text-sm"
                  >
                    {activeThread.online ? "Online" : "Offline"}
                  </Badge>
                </div>

                <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-5 sm:p-6">
                  {activeThread.messages.map((msg) => {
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
                            "max-w-11/12 min-w-0 rounded-lg border px-4 py-3 text-sm sm:max-w-4/5 sm:text-base",
                            isMine
                              ? "border-primary/30 bg-accent/65 text-foreground"
                              : "border-border bg-muted/40 text-foreground"
                          )}
                        >
                          {!isMine && activeThread.isGroup && (
                            <p className="mb-1 text-xs font-extrabold text-accent-text sm:text-sm">
                              {msg.senderName}
                            </p>
                          )}
                          <p className="leading-relaxed font-semibold wrap-anywhere text-pretty break-words whitespace-pre-wrap">
                            {msg.content}
                          </p>
                        </div>
                      </div>
                    )
                  })}
                </div>

                <form
                  onSubmit={messageForm.handleSubmit(sendMessage)}
                  noValidate
                  className="flex items-center gap-2.5 border-t border-border/75 p-4 sm:px-6"
                >
                  <InputGroup className="h-11 flex-1 rounded-md border-border bg-surface-elevated">
                    <InputGroupInput
                      placeholder="Write a message..."
                      aria-label="Write a message"
                      aria-invalid={
                        Boolean(messageForm.formState.errors.content) || undefined
                      }
                      className="text-sm font-semibold sm:text-base"
                      {...messageForm.register("content")}
                    />
                    <InputGroupAddon align="inline-end" className="pr-1">
                      <Button
                        type="submit"
                        size="icon-sm"
                        disabled={sending || !watchedContent.trim()}
                        aria-label="Send chat message"
                        className="rounded-md"
                      >
                        {sending ? <Spinner /> : <Send />}
                      </Button>
                    </InputGroupAddon>
                  </InputGroup>
                </form>
              </>
            )}
          </div>
        </section>

        {/* Optional Context Sidebar */}
        {hasContext && (
          <aside className="flex min-w-0 flex-col gap-5 2xl:col-span-3">
            {trendingTags.length > 0 && (
              <section
                aria-label="Trending tags"
                className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:p-6"
              >
                <div className="flex items-center gap-2.5">
                  <Hash
                    className="size-5 shrink-0 text-accent-text"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                  <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                    Trending Tags
                  </h2>
                </div>
                <div className="flex flex-wrap gap-2 border-t border-border/75 pt-4">
                  {trendingTags.slice(0, 6).map((tag) => (
                    <Badge
                      key={tag}
                      variant="accent"
                      className="rounded-sm px-2.5 py-1 text-sm font-extrabold"
                    >
                      #{tag}
                    </Badge>
                  ))}
                </div>
              </section>
            )}

            {risingStars.length > 0 && (
              <section
                aria-label="Active peers"
                className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:p-6"
              >
                <div className="flex items-center gap-2.5">
                  <Users
                    className="size-5 shrink-0 text-success"
                    strokeWidth={2.2}
                    aria-hidden="true"
                  />
                  <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                    Active Peers
                  </h2>
                </div>
                <div className="flex flex-col divide-y divide-border/75 border-t border-border/75">
                  {risingStars.slice(0, 4).map((star) => (
                    <div
                      key={star.id}
                      className="flex items-center gap-3 py-3.5 first:pt-4 last:pb-0"
                    >
                      <Avatar className="size-10 shrink-0 rounded-md after:rounded-md">
                        <AvatarFallback className="rounded-md bg-muted text-sm font-extrabold text-foreground">
                          {getInitials(star.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-base font-extrabold text-foreground">
                          {star.name}
                        </p>
                        <p className="truncate text-sm font-semibold text-muted-foreground">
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
    </div>
  )
}
