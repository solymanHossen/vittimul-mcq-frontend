"use client"

import { useState } from "react"
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn, getInitials } from "@/lib/utils"
import type { CommunityPost, RisingStar, StudyReel } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { EmptyState } from "@/components/ui/empty-state"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Separator } from "@/components/ui/separator"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Bookmark,
  Clapperboard,
  Flame,
  Hash,
  Heart,
  MessageCircle,
  Plus,
  Send,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react"

interface CommunityClientProps {
  currentUserId: string
  currentUserName: string
}

interface CommunityFeedData {
  posts: CommunityPost[]
  reels: StudyReel[]
  trendingTags: string[]
  risingStars: RisingStar[]
  followingIds: string[]
  followersCount: number
}

const EMPTY_POSTS: CommunityPost[] = []
const EMPTY_REELS: StudyReel[] = []
const EMPTY_TAGS: string[] = []
const EMPTY_STARS: RisingStar[] = []
const EMPTY_FOLLOWING: string[] = []

export function CommunityClient({
  currentUserId,
  currentUserName,
}: CommunityClientProps) {
  const queryClient = useQueryClient()
  const [activeTag, setActiveTag] = useState<string>("")

  const [postText, setPostText] = useState("")
  const [posting, setPosting] = useState(false)
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null)
  const [commentText, setCommentText] = useState("")

  const [reelModalOpen, setReelModalOpen] = useState(false)
  const [activeReel, setActiveReel] = useState<StudyReel | null>(null)
  const [reelSubject, setReelSubject] = useState("")
  const [reelTitle, setReelTitle] = useState("")
  const [reelTip, setReelTip] = useState("")
  const [creatingReel, setCreatingReel] = useState(false)

  const feedKey = [...queryKeys.community.all, activeTag] as const

  const feedQuery = useQuery({
    queryKey: feedKey,
    queryFn: async ({ signal }) => {
      const query = activeTag ? `?tag=${encodeURIComponent(activeTag)}` : ""
      const res = await api.get<CommunityFeedData>(`/community${query}`, {
        signal,
      })
      return res.data
    },
    placeholderData: keepPreviousData,
  })

  const posts = feedQuery.data?.posts ?? EMPTY_POSTS
  const reels = feedQuery.data?.reels ?? EMPTY_REELS
  const trendingTags = feedQuery.data?.trendingTags ?? EMPTY_TAGS
  const risingStars = feedQuery.data?.risingStars ?? EMPTY_STARS
  const followingIds = feedQuery.data?.followingIds ?? EMPTY_FOLLOWING
  const followersCount = feedQuery.data?.followersCount ?? 0
  const loading = feedQuery.isPending && !feedQuery.data

  const updateFeedCache = (
    updater: (prev: CommunityFeedData) => CommunityFeedData
  ) => {
    queryClient.setQueryData<CommunityFeedData>(feedKey, (prev) =>
      prev ? updater(prev) : prev
    )
  }

  const handlePublishPost = async () => {
    if (!postText.trim() || posting) return
    setPosting(true)
    try {
      const hashtags = Array.from(postText.matchAll(/#([a-zA-Z0-9_-]+)/g)).map(
        (m) => m[1]!
      )
      const res = await api.post<{ post: CommunityPost }>("/community", {
        action: "CREATE_POST",
        content: postText.trim(),
        tags: hashtags,
      })
      updateFeedCache((prev) => ({
        ...prev,
        posts: [res.data.post, ...prev.posts],
      }))
      setPostText("")
    } finally {
      setPosting(false)
    }
  }

  const handleCreateReel = async () => {
    if (
      !reelSubject.trim() ||
      !reelTitle.trim() ||
      !reelTip.trim() ||
      creatingReel
    ) {
      return
    }
    setCreatingReel(true)
    try {
      const res = await api.post<{ reel: StudyReel }>("/community", {
        action: "CREATE_REEL",
        subject: reelSubject.trim(),
        title: reelTitle.trim(),
        tip: reelTip.trim(),
      })
      updateFeedCache((prev) => ({
        ...prev,
        reels: [res.data.reel, ...prev.reels],
      }))
      setReelSubject("")
      setReelTitle("")
      setReelTip("")
      setReelModalOpen(false)
    } finally {
      setCreatingReel(false)
    }
  }

  const toggleLike = async (postId: string) => {
    const res = await api.post<{ post: CommunityPost }>("/community", {
      action: "TOGGLE_LIKE",
      postId,
    })
    updateFeedCache((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => (p.id === postId ? res.data.post : p)),
    }))
  }

  const toggleBookmark = async (postId: string) => {
    const res = await api.post<{ post: CommunityPost }>("/community", {
      action: "TOGGLE_BOOKMARK",
      postId,
    })
    updateFeedCache((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => (p.id === postId ? res.data.post : p)),
    }))
  }

  const addComment = async (postId: string) => {
    if (!commentText.trim()) return
    const res = await api.post<{ post: CommunityPost }>("/community", {
      action: "ADD_COMMENT",
      postId,
      content: commentText.trim(),
    })
    updateFeedCache((prev) => ({
      ...prev,
      posts: prev.posts.map((p) => (p.id === postId ? res.data.post : p)),
    }))
    setCommentText("")
  }

  const toggleFollow = async (targetUserId: string) => {
    const res = await api.post<{ followingIds: string[] }>("/community", {
      action: "TOGGLE_FOLLOW",
      targetUserId,
    })
    updateFeedCache((prev) => ({
      ...prev,
      followingIds: res.data.followingIds ?? [],
    }))
  }

  if (loading) {
    return (
      <div
        className="flex flex-col gap-3"
        role="status"
        aria-label="Loading community"
        aria-busy="true"
      >
        <div className="flex items-center gap-3">
          <Skeleton className="size-11 rounded-lg" />
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-6 w-40 rounded-sm" />
            <Skeleton className="h-4 w-64 rounded-sm" />
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
          <Skeleton className="h-128 rounded-lg xl:col-span-8" />
          <Skeleton className="h-128 rounded-lg xl:col-span-4" />
        </div>
      </div>
    )
  }

  const userInitials = getInitials(currentUserName)

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <PageHeader
        title="Community"
        subtitle="প্রশ্ন শেয়ার করো, স্টাডি রিলস দেখো ও সহপাঠীদের সাথে প্রস্তুতি নাও"
        icon={<Users strokeWidth={2.2} />}
        actions={
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-9 rounded-md px-3.5 text-sm font-extrabold"
            onClick={() => setReelModalOpen(true)}
          >
            <Plus data-icon="inline-start" aria-hidden="true" />
            Share a Reel
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        {/* Main Feed Column */}
        <div className="flex min-w-0 flex-col gap-3 xl:col-span-8">
          {/* Post Composer */}
          <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardContent className="px-3.5 sm:px-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  void handlePublishPost()
                }}
                className="min-w-0"
              >
                <InputGroup className="h-11 rounded-md border-border bg-surface-elevated">
                  <InputGroupAddon align="inline-start" className="pl-2.5">
                    <Avatar className="size-7 rounded-md after:rounded-md">
                      <AvatarFallback className="rounded-md bg-accent text-xs font-extrabold text-accent-text">
                        {userInitials}
                      </AvatarFallback>
                    </Avatar>
                  </InputGroupAddon>
                  <InputGroupInput
                    value={postText}
                    onChange={(e) => setPostText(e.target.value)}
                    placeholder="Share a question or study tip…"
                    aria-label="Create community post"
                    className="text-sm font-semibold"
                  />
                  <InputGroupAddon align="inline-end" className="pr-1.5">
                    <Button
                      type="submit"
                      size="icon-sm"
                      disabled={posting || !postText.trim()}
                      aria-label="Publish post"
                      className="rounded-md"
                    >
                      {posting ? <Spinner /> : <Send />}
                    </Button>
                  </InputGroupAddon>
                </InputGroup>
              </form>
            </CardContent>
          </Card>

          {/* Study Reels Strip */}
          <section aria-label="Study reels" className="flex min-w-0 gap-2.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setReelModalOpen(true)}
              className="flex h-26 w-32 shrink-0 flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-border bg-surface-elevated p-3 text-center shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span className="flex size-8 items-center justify-center rounded-md bg-accent text-accent-text">
                <Plus className="size-4" aria-hidden="true" />
              </span>
              <span className="text-xs leading-snug font-extrabold text-foreground">
                Share a Reel
              </span>
            </button>

            {reels.map((reel) => (
              <button
                key={reel.id}
                type="button"
                onClick={() => setActiveReel(reel)}
                className="flex h-26 w-56 shrink-0 flex-col items-stretch justify-between rounded-lg border border-border bg-surface-elevated p-3 text-left shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge
                    variant="outline"
                    className="rounded-sm border-primary/25 bg-accent text-xs font-extrabold text-accent-text"
                  >
                    {reel.subject}
                  </Badge>
                  <Clapperboard
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </div>
                <div className="min-w-0">
                  <p className="line-clamp-2 text-xs leading-snug font-extrabold text-foreground sm:text-sm">
                    {reel.title}
                  </p>
                  <p className="mt-0.5 truncate text-xs font-bold text-muted-foreground">
                    {reel.authorName} · {reel.durationLabel}
                  </p>
                </div>
              </button>
            ))}
          </section>

          {activeTag && (
            <div className="flex items-center justify-between gap-2 rounded-md border border-primary/30 bg-accent/50 px-3 py-1.5 text-xs">
              <div className="flex items-center gap-2 font-extrabold text-foreground">
                <span>Filtering by tag:</span>
                <Badge
                  variant="default"
                  className="rounded-sm text-xs font-extrabold"
                >
                  #{activeTag}
                </Badge>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setActiveTag("")}
                className="h-7 rounded-md px-2 text-xs font-extrabold"
              >
                <X data-icon="inline-start" aria-hidden="true" />
                Clear
              </Button>
            </div>
          )}

          {/* Posts Feed */}
          <div className="flex flex-col gap-3">
            {posts.length === 0 && (
              <EmptyState
                icon={<Users />}
                title="No posts yet"
                description="Share a question or study tip using the composer above."
              />
            )}
            {posts.map((post) => {
              const isLiked = post.likedBy.includes(currentUserId)
              const isBookmarked = post.bookmarkedBy.includes(currentUserId)
              const isFollowingAuthor = followingIds.includes(post.authorId)
              return (
                <Card
                  key={post.id}
                  className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs"
                >
                  <CardContent className="flex flex-col gap-3 px-3.5 sm:px-4">
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar className="size-9 shrink-0 rounded-md after:rounded-md">
                          <AvatarFallback className="rounded-md bg-muted text-xs font-extrabold text-foreground">
                            {getInitials(post.authorName)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate text-sm font-extrabold text-foreground sm:text-base">
                              {post.authorName}
                            </p>
                            <Badge
                              variant="outline"
                              className="rounded-sm text-xs font-extrabold"
                            >
                              {post.authorBadge}
                            </Badge>
                          </div>
                          <p className="truncate text-xs font-bold text-muted-foreground">
                            {post.authorHandle} ·{" "}
                            {new Date(post.createdAtMs).toLocaleDateString()}
                          </p>
                        </div>
                      </div>

                      {post.authorId !== currentUserId && (
                        <Button
                          type="button"
                          size="xs"
                          variant={isFollowingAuthor ? "outline" : "default"}
                          className="h-8 rounded-md px-2.5 text-xs font-extrabold"
                          onClick={() => void toggleFollow(post.authorId)}
                        >
                          {isFollowingAuthor ? (
                            <UserCheck
                              data-icon="inline-start"
                              aria-hidden="true"
                            />
                          ) : (
                            <UserPlus
                              data-icon="inline-start"
                              aria-hidden="true"
                            />
                          )}
                          {isFollowingAuthor ? "Following" : "Follow"}
                        </Button>
                      )}
                    </div>

                    <p className="text-sm leading-relaxed font-medium wrap-anywhere text-pretty break-words whitespace-pre-line text-foreground sm:text-base">
                      {post.content}
                    </p>

                    {post.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {post.tags.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => setActiveTag(tag)}
                            className="inline-flex h-6 items-center rounded-sm border border-border bg-muted/40 px-2 text-xs font-extrabold text-muted-foreground transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/60 hover:text-foreground"
                          >
                            #{tag}
                          </button>
                        ))}
                      </div>
                    )}

                    <Separator />

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          className={cn(
                            "h-8 rounded-md px-2.5 text-xs font-extrabold tabular-nums",
                            isLiked && "bg-destructive-subtle text-destructive-text"
                          )}
                          onClick={() => void toggleLike(post.id)}
                        >
                          <Heart
                            className={cn(isLiked && "fill-current")}
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          {post.likedBy.length}
                        </Button>

                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          className={cn(
                            "h-8 rounded-md px-2.5 text-xs font-extrabold tabular-nums",
                            openCommentsId === post.id &&
                              "bg-accent text-accent-text"
                          )}
                          onClick={() =>
                            setOpenCommentsId((prev) =>
                              prev === post.id ? null : post.id
                            )
                          }
                        >
                          <MessageCircle
                            data-icon="inline-start"
                            aria-hidden="true"
                          />
                          {post.comments.length}
                        </Button>
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        aria-label="Bookmark post"
                        className={cn(
                          "rounded-md",
                          isBookmarked && "bg-accent text-accent-text"
                        )}
                        onClick={() => void toggleBookmark(post.id)}
                      >
                        <Bookmark
                          className={cn(isBookmarked && "fill-current")}
                        />
                      </Button>
                    </div>

                    {openCommentsId === post.id && (
                      <div className="flex flex-col gap-2 border-t border-border pt-2.5">
                        {post.comments.map((c) => (
                          <div
                            key={c.id}
                            className="rounded-md border border-border bg-muted/35 px-3 py-2 text-xs leading-relaxed wrap-anywhere text-pretty sm:text-sm"
                          >
                            <span className="font-extrabold text-foreground">
                              {c.authorName}:{" "}
                            </span>
                            <span className="font-medium text-muted-foreground">
                              {c.content}
                            </span>
                          </div>
                        ))}
                        <form
                          onSubmit={(e) => {
                            e.preventDefault()
                            void addComment(post.id)
                          }}
                          className="flex gap-2"
                        >
                          <Input
                            value={commentText}
                            onChange={(e) => setCommentText(e.target.value)}
                            placeholder="Write a reply…"
                            aria-label="Write a reply"
                            className="h-9 rounded-md text-xs font-semibold"
                          />
                          <Button
                            type="submit"
                            size="xs"
                            className="h-9 rounded-md px-3 text-xs font-extrabold"
                          >
                            Reply
                          </Button>
                        </form>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>

        {/* Right Social Sidebar */}
        <aside className="flex min-w-0 flex-col gap-3 xl:col-span-4">
          <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardHeader className="flex flex-row items-center gap-2.5 px-3.5 sm:px-4">
              <Avatar className="size-9 shrink-0 rounded-md after:rounded-md">
                <AvatarFallback className="rounded-md bg-accent text-xs font-extrabold text-accent-text">
                  {userInitials}
                </AvatarFallback>
              </Avatar>
              <CardTitle className="truncate font-display text-base font-extrabold text-foreground sm:text-lg">
                {currentUserName}
              </CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2.5 px-3.5 sm:px-4">
              <div className="flex flex-col gap-0.5 rounded-md border border-border bg-muted/35 p-2.5">
                <p className="text-2xl font-extrabold tracking-tight text-foreground tabular-nums">
                  {followersCount}
                </p>
                <p className="text-xs font-extrabold text-muted-foreground">
                  Followers
                </p>
              </div>
              <div className="flex flex-col gap-0.5 rounded-md border border-border bg-muted/35 p-2.5">
                <p className="text-2xl font-extrabold tracking-tight text-foreground tabular-nums">
                  {followingIds.length}
                </p>
                <p className="text-xs font-extrabold text-muted-foreground">
                  Following
                </p>
              </div>
            </CardContent>
          </Card>

          <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardHeader className="flex flex-row items-center justify-between gap-2 px-3.5 sm:px-4">
              <div className="flex items-center gap-2">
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
              </div>
              <CardAction className="self-center">
                <Badge
                  variant="outline"
                  className="rounded-sm text-xs font-extrabold tabular-nums"
                >
                  {trendingTags.length}
                </Badge>
              </CardAction>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-1.5 px-3.5 sm:px-4">
              {trendingTags.map((tag) => {
                const isActive = activeTag === tag
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setActiveTag(isActive ? "" : tag)}
                    className={cn(
                      "inline-flex h-7 items-center rounded-sm border px-2.5 text-xs font-extrabold transition-[background-color,border-color] duration-150 ease-out",
                      isActive
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-muted/40 text-foreground hover:border-primary/40 hover:bg-muted/60"
                    )}
                  >
                    #{tag}
                  </button>
                )
              })}
            </CardContent>
          </Card>

          <Card className="rounded-lg border border-border bg-surface-elevated py-3 shadow-2xs">
            <CardHeader className="flex flex-row items-center gap-2 px-3.5 sm:px-4">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-warning-subtle text-warning">
                <Flame
                  className="size-4"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
              </span>
              <CardTitle className="font-display text-base font-extrabold text-foreground sm:text-lg">
                Rising Stars
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 px-3.5 sm:px-4">
              {risingStars.map((star) => {
                const isFollowing = followingIds.includes(star.id)
                return (
                  <div
                    key={star.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-2.5 py-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar className="size-8 shrink-0 rounded-md after:rounded-md">
                        <AvatarFallback className="rounded-md bg-muted text-xs font-extrabold text-foreground">
                          {getInitials(star.name)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-extrabold text-foreground">
                          {star.name}
                        </p>
                        <p className="truncate text-xs font-bold tracking-wider text-muted-foreground uppercase">
                          {star.badge}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="xs"
                      variant={isFollowing ? "outline" : "default"}
                      className="h-7 rounded-md px-2.5 text-xs font-extrabold"
                      onClick={() => void toggleFollow(star.id)}
                    >
                      {isFollowing ? "Following" : "Follow"}
                    </Button>
                  </div>
                )
              })}
            </CardContent>
          </Card>
        </aside>

        {/* Share a Study Reel Dialog */}
        <Dialog open={reelModalOpen} onOpenChange={setReelModalOpen}>
          <DialogContent className="rounded-lg sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                  <Clapperboard className="size-4" aria-hidden="true" />
                </span>
                Share a Study Reel
              </DialogTitle>
              <DialogDescription className="text-xs font-semibold">
                সহপাঠীদের জন্য ৩০ সেকেন্ডের মনে রাখার শর্টকাট বা টিপস শেয়ার করো।
              </DialogDescription>
            </DialogHeader>
            <FieldGroup className="gap-3">
              <Field>
                <FieldLabel htmlFor="reel-subject" className="text-xs font-extrabold">
                  Subject
                </FieldLabel>
                <Input
                  id="reel-subject"
                  placeholder="e.g. বাংলা ব্যাকরণ / English Grammar"
                  className="h-10 rounded-md text-sm font-semibold"
                  value={reelSubject}
                  onChange={(e) => setReelSubject(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="reel-title" className="text-xs font-extrabold">
                  Title
                </FieldLabel>
                <Input
                  id="reel-title"
                  placeholder="e.g. ৩০ সেকেন্ডে সমাস চেনার উপায়"
                  className="h-10 rounded-md text-sm font-semibold"
                  value={reelTitle}
                  onChange={(e) => setReelTitle(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="reel-tip" className="text-xs font-extrabold">
                  Quick Tip / Mnemonic
                </FieldLabel>
                <Textarea
                  id="reel-tip"
                  rows={4}
                  placeholder="Write your study tip…"
                  className="rounded-md text-sm font-medium"
                  value={reelTip}
                  onChange={(e) => setReelTip(e.target.value)}
                />
              </Field>
            </FieldGroup>
            <DialogFooter>
              <Button
                type="button"
                size="sm"
                disabled={
                  creatingReel ||
                  !reelSubject.trim() ||
                  !reelTitle.trim() ||
                  !reelTip.trim()
                }
                className="h-10 w-full rounded-md text-sm font-extrabold"
                onClick={() => void handleCreateReel()}
              >
                {creatingReel && <Spinner data-icon="inline-start" />}
                Publish Reel
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Study Reel Viewer Dialog */}
        <Dialog
          open={Boolean(activeReel)}
          onOpenChange={(open) => {
            if (!open) setActiveReel(null)
          }}
        >
          <DialogContent className="rounded-lg sm:max-w-md">
            {activeReel && (
              <>
                <DialogHeader>
                  <Badge
                    variant="outline"
                    className="w-fit rounded-sm border-primary/25 bg-accent text-xs font-extrabold text-accent-text"
                  >
                    {activeReel.subject}
                  </Badge>
                  <DialogTitle className="pt-1 text-lg">
                    {activeReel.title}
                  </DialogTitle>
                  <DialogDescription className="text-xs font-bold">
                    By {activeReel.authorName} ·{" "}
                    {activeReel.views.toLocaleString()} views ·{" "}
                    {activeReel.durationLabel}
                  </DialogDescription>
                </DialogHeader>
                <div className="rounded-md border border-border bg-muted/35 p-3.5 text-sm leading-relaxed font-medium text-foreground">
                  {activeReel.tip}
                </div>
              </>
            )}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  )
}
