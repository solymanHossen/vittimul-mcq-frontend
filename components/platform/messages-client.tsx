"use client"

import { useState } from "react"
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import type { PaginationMeta } from "@/lib/pagination"
import type { ChatThread, RisingStar } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import { SearchInput } from "@/components/ui/search-input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { cn, getInitials } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ArrowLeft, Hash, MessageSquare, Send, Users } from "lucide-react"

interface MessagesClientProps {
  currentUserId: string
  currentUserName: string
}

export function MessagesClient({
  currentUserId,
  currentUserName,
}: MessagesClientProps) {
  const queryClient = useQueryClient()
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useResettablePage(debouncedSearch)
  const [draft, setDraft] = useState("")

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

  const threads = messagesQuery.data?.threads ?? []
  const pagination = messagesQuery.data?.pagination ?? null
  const loading = messagesQuery.isPending && !messagesQuery.data
  const risingStars = communityQuery.data?.risingStars ?? []
  const trendingTags = communityQuery.data?.trendingTags ?? []

  const filteredThreads = threads
  const activeThread = threads.find((t) => t.id === selectedThreadId) ?? null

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
  })

  const sending = sendMutation.isPending

  const sendMessage = () => {
    if (!activeThread || !draft.trim() || sending) return
    const text = draft.trim()
    setDraft("")
    sendMutation.mutate({ threadId: activeThread.id, content: text })
  }

  if (loading) {
    return (
      <div
        className="flex flex-col gap-3"
        role="status"
        aria-label="Loading messages"
        aria-busy="true"
      >
        <div className="flex items-center gap-3">
          <Skeleton className="size-11 rounded-lg" />
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-6 w-36 rounded-sm" />
            <Skeleton className="h-4 w-56 rounded-sm" />
          </div>
        </div>
        <Skeleton className="h-140 rounded-lg" />
      </div>
    )
  }

  const hasContext = trendingTags.length > 0 || risingStars.length > 0

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <PageHeader
        title="Messages"
        subtitle="স্টাডি গ্রুপ ও সহপাঠীদের সাথে সরাসরি আলোচনা করো"
        icon={<MessageSquare strokeWidth={2.2} />}
        badge={
          <Badge
            variant="outline"
            className="rounded-sm border-primary/25 bg-accent text-xs font-extrabold text-accent-text tabular-nums"
          >
            {threads.length} chats
          </Badge>
        }
      />

      <div className="grid min-w-0 grid-cols-1 gap-3 2xl:grid-cols-12">
        <div
          aria-label={`${currentUserName}'s study messages`}
          className={cn(
            "grid h-140 min-w-0 grid-cols-1 overflow-hidden rounded-lg border border-border bg-surface-elevated shadow-2xs xl:grid-cols-12",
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
            <div className="border-b border-border p-3">
              <SearchInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search conversations"
                aria-label="Search study contacts"
              />
            </div>

            <ScrollArea className="min-h-0 flex-1">
              <div className="flex flex-col gap-1.5 p-2.5">
                {filteredThreads.length === 0 ? (
                  <EmptyState
                    icon={<MessageSquare />}
                    title={
                      search
                        ? "No matching conversations"
                        : "No conversations yet"
                    }
                    description={
                      search
                        ? "Try searching another name or keyword."
                        : "Connect with study peers from Community to start chatting."
                    }
                    className="border-0 py-5"
                  />
                ) : (
                  filteredThreads.map((thread) => {
                    const isSelected = thread.id === selectedThreadId
                    return (
                      <button
                        key={thread.id}
                        type="button"
                        aria-current={isSelected ? "true" : undefined}
                        onClick={() => setSelectedThreadId(thread.id)}
                        className={cn(
                          "flex w-full items-start gap-2.5 rounded-md border px-3 py-2.5 text-left transition-[background-color,border-color] duration-150 ease-out focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                          isSelected
                            ? "border-primary/40 bg-accent/60 text-foreground"
                            : "border-transparent bg-muted/25 text-foreground hover:border-border hover:bg-muted/50"
                        )}
                      >
                        <div className="relative shrink-0">
                          <Avatar className="size-9 rounded-md after:rounded-md">
                            <AvatarFallback className="rounded-md bg-muted text-xs font-extrabold text-foreground">
                              {getInitials(thread.participantName)}
                            </AvatarFallback>
                          </Avatar>
                          {thread.online && (
                            <span
                              aria-label="Online"
                              className="absolute -right-0.5 -bottom-0.5 size-2 rounded-full bg-success ring-2 ring-surface-elevated"
                            />
                          )}
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-sm font-extrabold text-foreground">
                              {thread.participantName}
                            </span>
                            {thread.unreadCount > 0 && (
                              <Badge
                                variant="default"
                                className="rounded-sm px-1.5 py-0 text-xs font-extrabold tabular-nums"
                              >
                                {thread.unreadCount}
                              </Badge>
                            )}
                          </div>
                          <span className="truncate text-xs font-semibold text-muted-foreground">
                            {thread.lastMessagePreview}
                          </span>
                        </div>
                      </button>
                    )
                  })
                )}
              </div>
            </ScrollArea>

            {pagination && pagination.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-border px-3 py-2 text-xs font-bold text-muted-foreground">
                <span className="tabular-nums">
                  Page {pagination.page}/{pagination.totalPages}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-7 rounded-md px-2.5 text-xs font-extrabold"
                  >
                    Prev
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={!pagination.hasMore}
                    onClick={() => setPage((p) => p + 1)}
                    className="h-7 rounded-md px-2.5 text-xs font-extrabold"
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
              <div className="flex flex-1 items-center justify-center p-4">
                <EmptyState
                  icon={<MessageSquare />}
                  title="Choose a conversation"
                  description="Select a thread on the left to read messages and reply."
                  className="border-0 bg-transparent"
                />
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-3.5 py-2.5 sm:px-4">
                  <div className="flex min-w-0 items-center gap-2.5">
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
                    <Avatar className="size-8 shrink-0 rounded-md after:rounded-md">
                      <AvatarFallback className="rounded-md bg-accent text-xs font-extrabold text-accent-text">
                        {getInitials(activeThread.participantName)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-foreground sm:text-base">
                        {activeThread.participantName}
                      </p>
                      <p className="truncate text-xs font-bold text-muted-foreground">
                        {activeThread.participantHandle} ·{" "}
                        {activeThread.participantBadge}
                      </p>
                    </div>
                  </div>
                  <Badge
                    variant={activeThread.online ? "success" : "outline"}
                    dot={activeThread.online}
                    className="rounded-sm text-xs font-extrabold"
                  >
                    {activeThread.online ? "Online" : "Offline"}
                  </Badge>
                </div>

                <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-3.5 sm:p-4">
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
                            "max-w-11/12 min-w-0 rounded-md border px-3.5 py-2.5 text-sm sm:max-w-4/5 sm:text-base",
                            isMine
                              ? "border-primary/30 bg-accent/65 text-foreground"
                              : "border-border bg-muted/35 text-foreground"
                          )}
                        >
                          {!isMine && activeThread.isGroup && (
                            <p className="mb-1 text-xs font-extrabold text-accent-text">
                              {msg.senderName}
                            </p>
                          )}
                          <p className="leading-relaxed font-medium wrap-anywhere text-pretty break-words whitespace-pre-wrap">
                            {msg.content}
                          </p>
                        </div>
                      </div>
                    )
                  })}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    sendMessage()
                  }}
                  className="border-t border-border p-3"
                >
                  <InputGroup className="h-11 rounded-md border-border bg-surface-elevated">
                    <InputGroupInput
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Write a message…"
                      aria-label="Write a message"
                      className="text-sm font-semibold"
                    />
                    <InputGroupAddon align="inline-end">
                      <Button
                        type="submit"
                        size="icon-sm"
                        disabled={sending || !draft.trim()}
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
        </div>

        {/* Optional Context Sidebar */}
        {hasContext && (
          <aside className="flex min-w-0 flex-col gap-3 2xl:col-span-3">
            {trendingTags.length > 0 && (
              <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
                <CardHeader className="flex flex-row items-center gap-2 px-3.5 sm:px-4">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                    <Hash
                      className="size-4"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </span>
                  <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
                    Trending Tags
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-1.5 px-3.5 sm:px-4">
                  {trendingTags.slice(0, 5).map((tag) => (
                    <Badge
                      key={tag}
                      variant="outline"
                      className="rounded-sm border-primary/25 bg-accent text-xs font-extrabold text-accent-text"
                    >
                      #{tag}
                    </Badge>
                  ))}
                </CardContent>
              </Card>
            )}

            {risingStars.length > 0 && (
              <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
                <CardHeader className="flex flex-row items-center gap-2 px-3.5 sm:px-4">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-success-subtle text-success">
                    <Users
                      className="size-4"
                      strokeWidth={2.2}
                      aria-hidden="true"
                    />
                  </span>
                  <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
                    Active Peers
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-2 px-3.5 sm:px-4">
                  {risingStars.slice(0, 4).map((star) => (
                    <div
                      key={star.id}
                      className="flex items-center gap-2.5 rounded-md border border-border bg-muted/30 px-2.5 py-2"
                    >
                      <Avatar className="size-8 shrink-0 rounded-md after:rounded-md">
                        <AvatarFallback className="rounded-md bg-muted text-xs font-extrabold text-foreground">
                          {getInitials(star.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-foreground">
                          {star.name}
                        </p>
                        <p className="truncate text-xs font-bold text-muted-foreground">
                          {star.track}
                        </p>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </aside>
        )}
      </div>
    </div>
  )
}
