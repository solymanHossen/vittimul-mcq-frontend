"use client"

import { useEffect, useState } from "react"
import api from "@/lib/api"
import type { ChatThread, RisingStar } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { MessageSquare, Search, Send, User } from "lucide-react"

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
  const [draft, setDraft] = useState("")
  const [sending, setSending] = useState(false)
  const [loading, setLoading] = useState(true)
  const [risingStars, setRisingStars] = useState<RisingStar[]>([])
  const [trendingTags, setTrendingTags] = useState<string[]>([])

  useEffect(() => {
    let active = true
    async function load() {
      try {
        const [msgRes, comRes] = await Promise.all([
          api.get<{ threads: ChatThread[] }>("/messages"),
          api
            .get<{ risingStars: RisingStar[]; trendingTags: string[] }>(
              "/community"
            )
            .catch(() => ({
              data: {
                risingStars: [] as RisingStar[],
                trendingTags: [] as string[],
              },
            })),
        ])
        if (!active) return
        setThreads(msgRes.data.threads ?? [])
        setRisingStars(comRes.data.risingStars ?? [])
        setTrendingTags(comRes.data.trendingTags ?? [])
      } catch {
        if (active) setThreads([])
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => {
      active = false
    }
  }, [])

  const filteredThreads = threads.filter((t) => {
    const q = search.trim().toLowerCase()
    if (!q) return true
    return (
      t.participantName.toLowerCase().includes(q) ||
      t.participantHandle.toLowerCase().includes(q)
    )
  })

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
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Skeleton className="h-[520px] rounded-3xl lg:col-span-9" />
        <Skeleton className="h-[520px] rounded-3xl lg:col-span-3" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        eyebrow="Messages"
        title="Learn better, together."
        description="Keep study conversations, shared questions, and useful ideas in one calm space."
      />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Main Split Chat Container (Screenshot #14 Business Logic) */}
        <div className="grid min-h-[540px] grid-cols-1 overflow-hidden rounded-3xl border border-border bg-card md:grid-cols-12 lg:col-span-9">
          {/* Left Contact List */}
          <div className="flex flex-col border-b border-border md:col-span-4 md:border-r md:border-b-0">
            <div className="border-b border-border p-3.5">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Find a conversation..."
                  aria-label="Search study contacts"
                  className="h-10 rounded-full pl-10 text-xs"
                />
              </div>
            </div>

            <ScrollArea className="flex-1">
              <div className="divide-y divide-border/60">
                {filteredThreads.length === 0 ? (
                  <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
                    <MessageSquare className="mb-2 size-5 text-muted-foreground" />
                    <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                      {search
                        ? "No conversations match your search."
                        : "Your study conversations will appear here."}
                    </p>
                  </div>
                ) : (
                  filteredThreads.map((thread) => {
                    const isSelected = thread.id === selectedThreadId
                    return (
                      <Button
                        key={thread.id}
                        type="button"
                        variant={isSelected ? "secondary" : "ghost"}
                        onClick={() => setSelectedThreadId(thread.id)}
                        className={`h-auto w-full items-start justify-start gap-3 rounded-none p-3.5 text-left whitespace-normal ${
                          isSelected
                            ? "bg-accent text-accent-foreground hover:bg-accent"
                            : "hover:bg-muted"
                        }`}
                      >
                        <div className="relative shrink-0">
                          <Avatar className="size-10">
                            <AvatarFallback className="bg-accent text-sm font-medium text-accent-foreground">
                              {thread.participantName.slice(0, 2).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          {thread.online && (
                            <span className="absolute right-0 bottom-0 size-2.5 rounded-full border-2 border-card bg-success" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className="truncate text-sm font-medium text-foreground">
                              {thread.participantName}
                            </p>
                            {thread.unreadCount > 0 && (
                              <Badge
                                variant="default"
                                className="h-4 rounded-full px-1.5 text-xs"
                              >
                                {thread.unreadCount}
                              </Badge>
                            )}
                          </div>
                          <p className="truncate text-xs font-normal text-muted-foreground">
                            {thread.lastMessagePreview}
                          </p>
                        </div>
                      </Button>
                    )
                  })
                )}
              </div>
            </ScrollArea>
          </div>

          {/* Conversation Panel */}
          <div className="flex flex-col md:col-span-8">
            {!activeThread ? (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                  <User className="h-5 w-5" />
                </span>
                <p className="text-lg font-medium text-foreground">
                  Choose a conversation
                </p>
                <p className="mt-2 max-w-xs text-sm leading-relaxed text-muted-foreground">
                  Choose a fellow aspirant or study group from the left pane to
                  begin collaborating.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {activeThread.participantName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {activeThread.participantHandle} ·{" "}
                      {activeThread.participantBadge}
                    </p>
                  </div>
                  <Badge variant="outline" className="rounded-full text-xs">
                    {activeThread.online ? "Online" : "Offline"}
                  </Badge>
                </div>

                <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-5">
                  {activeThread.messages.map((msg) => {
                    const isMine = msg.senderId === currentUserId
                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isMine ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm ${
                            isMine
                              ? "bg-accent text-accent-foreground"
                              : "bg-secondary text-foreground"
                          }`}
                        >
                          {!isMine && activeThread.isGroup && (
                            <p className="mb-1 text-xs font-medium opacity-70">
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
                  className="flex items-center gap-2 border-t border-border p-3.5"
                >
                  <Input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Write a message or share a study tip..."
                    aria-label="Write a message"
                    className="h-10 rounded-full text-sm"
                  />
                  <Button
                    type="submit"
                    size="icon"
                    disabled={sending || !draft.trim()}
                    aria-label="Send chat message"
                    className="h-10 w-10 shrink-0 rounded-full"
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                </form>
              </>
            )}
          </div>
        </div>

        {/* Right Context Rail */}
        <aside className="flex flex-col gap-4 lg:col-span-3">
          <Card className="rounded-3xl text-center">
            <CardContent className="flex flex-col items-center gap-3 p-5">
              <Avatar className="size-14">
                <AvatarFallback className="bg-primary text-sm font-medium text-primary-foreground">
                  {currentUserName.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <p className="text-sm font-medium text-foreground">
                {currentUserName}
              </p>
              <p className="text-xs text-muted-foreground">
                Collaborating in Study Chats
              </p>
            </CardContent>
          </Card>

          {trendingTags.length > 0 && (
            <Card className="rounded-3xl">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium">
                  Trending Tags
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-1.5">
                {trendingTags.slice(0, 5).map((tag) => (
                  <Badge
                    key={tag}
                    variant="secondary"
                    className="rounded-full text-xs"
                  >
                    #{tag}
                  </Badge>
                ))}
              </CardContent>
            </Card>
          )}

          {risingStars.length > 0 && (
            <Card className="rounded-3xl">
              <CardHeader className="pb-2">
                <CardTitle className="text-xs font-medium">
                  Active Peers
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2.5">
                {risingStars.slice(0, 4).map((star) => (
                  <div key={star.id} className="flex items-center gap-2">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-medium">
                      {star.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">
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
      </div>
    </div>
  )
}
