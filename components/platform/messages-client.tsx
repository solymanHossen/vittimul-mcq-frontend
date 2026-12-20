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
import { SearchInput } from "@/components/ui/search-input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ArrowLeft, MessageSquare, Send } from "lucide-react"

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
      <Skeleton
        className="h-[36rem] rounded-3xl"
        aria-label="Loading messages"
      />
    )
  }

  const hasContext = trendingTags.length > 0 || risingStars.length > 0

  return (
    <div className="flex min-w-0 flex-col gap-6 sm:gap-8">
      <PageHeader title="Messages" />
      <div className="grid min-w-0 gap-5 2xl:grid-cols-12">
        <div
          aria-label={`${currentUserName}'s study messages`}
          className={cn(
            "grid h-[min(75svh,48rem)] min-h-[32rem] min-w-0 grid-cols-1 overflow-hidden rounded-3xl border border-border/50 bg-card xl:grid-cols-[minmax(13rem,0.8fr)_minmax(0,1.6fr)]",
            hasContext ? "2xl:col-span-9" : "2xl:col-span-12"
          )}
        >
          <div
            className={cn(
              "flex min-h-0 min-w-0 flex-col xl:border-r xl:border-border/60",
              activeThread && "hidden xl:flex"
            )}
          >
            <div className="p-4">
              <SearchInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search conversations"
                aria-label="Search study contacts"
              />
            </div>
            <ScrollArea className="min-h-0 flex-1">
              <div className="flex flex-col gap-1 px-3 pb-3">
                {filteredThreads.length === 0 ? (
                  <p className="px-3 py-8 text-sm text-muted-foreground">
                    {search
                      ? "No matching conversations."
                      : "No conversations yet."}
                  </p>
                ) : (
                  filteredThreads.map((thread) => (
                    <Button
                      key={thread.id}
                      type="button"
                      variant={
                        thread.id === selectedThreadId ? "secondary" : "ghost"
                      }
                      onClick={() => setSelectedThreadId(thread.id)}
                      className="h-auto w-full items-start justify-start gap-3 rounded-2xl p-4 text-left whitespace-normal"
                    >
                      <div className="relative shrink-0">
                        <Avatar className="size-10">
                          <AvatarFallback>
                            {thread.participantName.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        {thread.online && (
                          <span className="absolute right-0 bottom-0 size-2.5 rounded-full border-2 border-card bg-success" />
                        )}
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate">
                            {thread.participantName}
                          </span>
                          {thread.unreadCount > 0 && (
                            <Badge>{thread.unreadCount}</Badge>
                          )}
                        </div>
                        <span className="truncate text-sm font-normal text-muted-foreground">
                          {thread.lastMessagePreview}
                        </span>
                      </div>
                    </Button>
                  ))
                )}
              </div>
            </ScrollArea>
            {pagination && pagination.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-border/50 px-3 py-2 text-xs text-muted-foreground">
                <span>
                  Page {pagination.page}/{pagination.totalPages}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-7 rounded-full px-2.5 text-xs"
                  >
                    Prev
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={!pagination.hasMore}
                    onClick={() => setPage((p) => p + 1)}
                    className="h-7 rounded-full px-2.5 text-xs"
                  >
                    Next
                  </Button>
                </div>
              </div>
            )}
          </div>

          <div
            className={cn(
              "flex min-h-0 min-w-0 flex-col",
              !activeThread && "hidden xl:flex"
            )}
          >
            {!activeThread ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-muted-foreground">
                <MessageSquare className="size-6" aria-hidden="true" />
                <p>Choose a conversation</p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 p-4 sm:px-5">
                  <div className="flex min-w-0 items-center gap-3">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="xl:hidden"
                      aria-label="Back to conversations"
                      onClick={() => setSelectedThreadId(null)}
                    >
                      <ArrowLeft />
                    </Button>
                    <div className="min-w-0">
                      <p className="truncate text-base font-medium">
                        {activeThread.participantName}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {activeThread.participantHandle} ·{" "}
                        {activeThread.participantBadge}
                      </p>
                    </div>
                  </div>
                  <Badge variant="secondary">
                    {activeThread.online ? "Online" : "Offline"}
                  </Badge>
                </div>
                <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 sm:p-6">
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
                            "max-w-[95%] min-w-0 rounded-2xl px-5 py-4 text-base sm:max-w-[85%]",
                            isMine ? "bg-accent/60" : "bg-secondary/60"
                          )}
                        >
                          {!isMine && activeThread.isGroup && (
                            <p className="mb-1 text-xs font-medium text-muted-foreground">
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
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    void sendMessage()
                  }}
                  className="border-t border-border/60 p-4"
                >
                  <InputGroup className="h-12 rounded-2xl border-border">
                    <InputGroupInput
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      placeholder="Write a message…"
                      aria-label="Write a message"
                    />
                    <InputGroupAddon align="inline-end">
                      <Button
                        type="submit"
                        size="icon-sm"
                        disabled={sending || !draft.trim()}
                        aria-label="Send chat message"
                      >
                        <Send />
                      </Button>
                    </InputGroupAddon>
                  </InputGroup>
                </form>
              </>
            )}
          </div>
        </div>

        {hasContext && (
          <aside className="flex min-w-0 flex-col gap-5 2xl:col-span-3">
            {trendingTags.length > 0 && (
              <Card className="border-border/50">
                <CardHeader>
                  <CardTitle>Trending Tags</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-wrap gap-2">
                  {trendingTags.slice(0, 5).map((tag) => (
                    <Badge key={tag} variant="secondary">
                      #{tag}
                    </Badge>
                  ))}
                </CardContent>
              </Card>
            )}
            {risingStars.length > 0 && (
              <Card className="border-border/50">
                <CardHeader>
                  <CardTitle>Active Peers</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  {risingStars.slice(0, 4).map((star) => (
                    <div key={star.id} className="flex items-center gap-3">
                      <Avatar className="size-10">
                        <AvatarFallback>
                          {star.name.slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {star.name}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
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
