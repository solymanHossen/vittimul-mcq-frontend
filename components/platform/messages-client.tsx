"use client"

import { useEffect, useState } from "react"
import api from "@/lib/api"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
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
  const [threads, setThreads] = useState<ChatThread[]>([])
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState<PaginationMeta | null>(null)
  const [draft, setDraft] = useState("")
  const [sending, setSending] = useState(false)
  const [loading, setLoading] = useState(true)
  const [risingStars, setRisingStars] = useState<RisingStar[]>([])
  const [trendingTags, setTrendingTags] = useState<string[]>([])

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch])

  useEffect(() => {
    let active = true
    api
      .get<{ risingStars: RisingStar[]; trendingTags: string[] }>("/community")
      .then((comRes) => {
        if (!active) return
        setRisingStars(comRes.data.risingStars ?? [])
        setTrendingTags(comRes.data.trendingTags ?? [])
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({
      page: String(page),
      pageSize: "15",
    })
    if (debouncedSearch) params.set("q", debouncedSearch)

    api
      .get<{ threads: ChatThread[]; pagination?: PaginationMeta }>(
        `/messages?${params.toString()}`,
        { signal: controller.signal }
      )
      .then((msgRes) => {
        if (controller.signal.aborted) return
        setThreads(msgRes.data.threads ?? [])
        setPagination(msgRes.data.pagination ?? null)
      })
      .catch(() => {
        if (!controller.signal.aborted) setThreads([])
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => {
      controller.abort()
    }
  }, [debouncedSearch, page])

  const filteredThreads = threads

  const activeThread = threads.find((t) => t.id === selectedThreadId) ?? null

  const sendMessage = async () => {
    if (!activeThread || !draft.trim() || sending) return
    setSending(true)
    const text = draft.trim()
    setDraft("")
    try {
      const res = await api.post<{ thread: ChatThread }>("/messages", {
        threadId: activeThread.id,
        content: text,
      })
      setThreads((prev) =>
        prev.map((t) => (t.id === res.data.thread.id ? res.data.thread : t))
      )
    } finally {
      setSending(false)
    }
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
                          <p className="study-copy break-words whitespace-pre-wrap">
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
