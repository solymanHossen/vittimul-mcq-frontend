"use client"

import { useState } from "react"
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import api from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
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
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Separator } from "@/components/ui/separator"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
  Heart,
  MessageCircle,
  Plus,
  Send,
  UserPlus,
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
    if (!reelSubject.trim() || !reelTitle.trim() || !reelTip.trim()) return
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
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Skeleton className="h-[520px] rounded-3xl xl:col-span-8" />
        <Skeleton className="h-[520px] rounded-3xl xl:col-span-4" />
      </div>
    )
  }

  const userInitials = currentUserName.slice(0, 2).toUpperCase()

  return (
    <div className="flex min-w-0 flex-col gap-6 sm:gap-8">
      <PageHeader title="Community" />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 xl:col-span-8">
          {/* Post Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void handlePublishPost()
            }}
            className="min-w-0"
          >
            <InputGroup className="h-16 rounded-3xl border-border/50 bg-card">
              <InputGroupAddon align="inline-start" className="pl-4">
                <Avatar className="size-9">
                  <AvatarFallback>{userInitials}</AvatarFallback>
                </Avatar>
              </InputGroupAddon>
              <InputGroupInput
                value={postText}
                onChange={(e) => setPostText(e.target.value)}
                placeholder="Share a question or study tip…"
                aria-label="Create community post"
              />
              <InputGroupAddon align="inline-end" className="pr-3">
                <Button
                  type="submit"
                  size="icon"
                  disabled={posting || !postText.trim()}
                  aria-label="Publish post"
                >
                  <Send />
                </Button>
              </InputGroupAddon>
            </InputGroup>
          </form>

          {/* Study Reels Strip */}
          <div className="flex min-w-0 gap-3 overflow-x-auto pb-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setReelModalOpen(true)}
              className="h-28 w-32 shrink-0 flex-col items-center justify-center gap-2 rounded-2xl p-4 whitespace-normal"
            >
              <span className="flex items-center justify-center">
                <Plus className="size-5" />
              </span>
              <span className="text-xs leading-snug font-medium">
                Share a Reel
              </span>
            </Button>

            {reels.map((reel) => (
              <Button
                key={reel.id}
                type="button"
                variant="outline"
                onClick={() => setActiveReel(reel)}
                className="h-28 w-56 shrink-0 flex-col items-stretch justify-between rounded-2xl border-border/50 bg-card p-4 text-left whitespace-normal"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="secondary" className="rounded-full text-xs">
                    {reel.subject}
                  </Badge>
                </div>
                <div>
                  <p className="line-clamp-2 text-sm font-medium text-foreground">
                    {reel.title}
                  </p>
                  <p className="mt-1 text-xs font-normal text-muted-foreground">
                    {reel.authorName} · {reel.durationLabel}
                  </p>
                </div>
              </Button>
            ))}
          </div>

          {activeTag && (
            <div className="flex items-center gap-2 text-xs">
              <Badge variant="default" className="rounded-full">
                #{activeTag}
              </Badge>
              <Button
                type="button"
                variant="link"
                size="sm"
                onClick={() => setActiveTag("")}
                className="h-auto p-0 text-xs"
              >
                Clear
              </Button>
            </div>
          )}

          {/* Posts Feed */}
          <div className="flex flex-col gap-4">
            {posts.length === 0 && (
              <EmptyState
                title="No posts yet"
                description="Share a question using the composer above."
              />
            )}
            {posts.map((post) => {
              const isLiked = post.likedBy.includes(currentUserId)
              const isBookmarked = post.bookmarkedBy.includes(currentUserId)
              const isFollowingAuthor = followingIds.includes(post.authorId)
              return (
                <Card key={post.id} className="border-border/50 py-0">
                  <CardContent className="flex flex-col gap-5 p-5 sm:p-7">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar className="size-10">
                          <AvatarFallback className="bg-secondary text-xs font-medium text-foreground">
                            {post.authorName.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-base font-medium text-foreground">
                              {post.authorName}
                            </p>
                            <Badge
                              variant="outline"
                              className="rounded-full text-xs"
                            >
                              {post.authorBadge}
                            </Badge>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {post.authorHandle} ·{" "}
                            {new Date(post.createdAtMs).toLocaleDateString()}
                          </p>
                        </div>
                      </div>

                      {post.authorId !== currentUserId && (
                        <Button
                          type="button"
                          size="sm"
                          variant={isFollowingAuthor ? "secondary" : "outline"}
                          className="rounded-full text-xs"
                          onClick={() => void toggleFollow(post.authorId)}
                        >
                          <UserPlus data-icon="inline-start" />
                          {isFollowingAuthor ? "Following" : "Follow"}
                        </Button>
                      )}
                    </div>

                    <p className="text-base leading-relaxed wrap-anywhere text-pretty break-words whitespace-pre-line text-foreground">
                      {post.content}
                    </p>

                    <div className="flex flex-wrap gap-1.5">
                      {post.tags.map((tag) => (
                        <Button
                          key={tag}
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => setActiveTag(tag)}
                          className="h-7 rounded-full px-3 text-xs"
                        >
                          #{tag}
                        </Button>
                      ))}
                    </div>

                    <Separator />

                    <div className="flex items-center justify-between">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="rounded-full text-xs"
                          onClick={() => void toggleLike(post.id)}
                        >
                          <Heart
                            className={isLiked ? "fill-current" : ""}
                            data-icon="inline-start"
                          />
                          {post.likedBy.length}
                        </Button>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="rounded-full text-xs"
                          onClick={() =>
                            setOpenCommentsId((prev) =>
                              prev === post.id ? null : post.id
                            )
                          }
                        >
                          <MessageCircle data-icon="inline-start" />
                          {post.comments.length}
                        </Button>
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Bookmark post"
                        className="rounded-full"
                        onClick={() => void toggleBookmark(post.id)}
                      >
                        <Bookmark
                          className={`size-4 ${isBookmarked ? "fill-current" : ""}`}
                        />
                      </Button>
                    </div>

                    {openCommentsId === post.id && (
                      <div className="flex flex-col gap-3 border-t border-border pt-3">
                        {post.comments.map((c) => (
                          <div
                            key={c.id}
                            className="rounded-2xl bg-muted px-4 py-3 text-sm leading-relaxed wrap-anywhere text-pretty"
                          >
                            <span className="font-medium text-foreground">
                              {c.authorName}:{" "}
                            </span>
                            <span className="text-muted-foreground">
                              {c.content}
                            </span>
                          </div>
                        ))}
                        <div className="flex gap-2">
                          <Input
                            value={commentText}
                            onChange={(e) => setCommentText(e.target.value)}
                            placeholder="Write a reply…"
                            aria-label="Write a reply"
                            className="h-9 rounded-full text-xs"
                          />
                          <Button
                            type="button"
                            size="sm"
                            className="rounded-full"
                            onClick={() => void addComment(post.id)}
                          >
                            Reply
                          </Button>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>

        {/* Right Social Sidebar */}
        <aside className="flex min-w-0 flex-col gap-5 xl:col-span-4">
          <Card className="border-border/50">
            <CardHeader>
              <CardTitle>{currentUserName}</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-4">
              <div className="flex flex-col gap-1">
                <p className="text-3xl font-medium tracking-tight tabular-nums">
                  {followersCount}
                </p>
                <p className="text-sm text-muted-foreground">Followers</p>
              </div>
              <div className="flex flex-col gap-1">
                <p className="text-3xl font-medium tracking-tight tabular-nums">
                  {followingIds.length}
                </p>
                <p className="text-sm text-muted-foreground">Following</p>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/50">
            <CardHeader>
              <CardTitle>Trending Tags</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {trendingTags.map((tag) => (
                <Button
                  key={tag}
                  type="button"
                  size="sm"
                  variant={activeTag === tag ? "default" : "secondary"}
                  onClick={() => setActiveTag(tag)}
                  className="h-8 rounded-full px-3 text-xs"
                >
                  #{tag}
                </Button>
              ))}
            </CardContent>
          </Card>

          <Card className="border-border/50">
            <CardHeader>
              <CardTitle>Rising Stars</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {risingStars.map((star) => {
                const isFollowing = followingIds.includes(star.id)
                return (
                  <div
                    key={star.id}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar className="size-9 shrink-0">
                        <AvatarFallback className="bg-secondary text-xs font-medium text-foreground">
                          {star.name.slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {star.name}
                        </p>
                        <p className="truncate text-xs tracking-wider text-muted-foreground uppercase">
                          {star.badge}
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={isFollowing ? "secondary" : "outline"}
                      className="h-8 rounded-full px-3 text-xs"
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

        {/* Official shadcn Dialog: Share a Study Reel */}
        <Dialog open={reelModalOpen} onOpenChange={setReelModalOpen}>
          <DialogContent className="rounded-3xl sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Share a Study Reel</DialogTitle>
            </DialogHeader>
            <div className="flex flex-col gap-3 py-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="reel-subject" className="text-xs">
                  Subject
                </Label>
                <Input
                  id="reel-subject"
                  placeholder="e.g. বাংলা ব্যাকরণ / English Grammar"
                  value={reelSubject}
                  onChange={(e) => setReelSubject(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="reel-title" className="text-xs">
                  Title
                </Label>
                <Input
                  id="reel-title"
                  placeholder="e.g. ৩০ সেকেন্ডে সমাস চেনার উপায়"
                  value={reelTitle}
                  onChange={(e) => setReelTitle(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="reel-tip" className="text-xs">
                  Quick Tip / Mnemonic
                </Label>
                <Textarea
                  id="reel-tip"
                  rows={4}
                  placeholder="Write your study tip…"
                  value={reelTip}
                  onChange={(e) => setReelTip(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                type="button"
                className="w-full rounded-full"
                onClick={() => void handleCreateReel()}
              >
                Publish Reel
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Official shadcn Dialog: Study Reel Viewer */}
        <Dialog
          open={Boolean(activeReel)}
          onOpenChange={(open) => {
            if (!open) setActiveReel(null)
          }}
        >
          <DialogContent className="rounded-3xl sm:max-w-md">
            {activeReel && (
              <>
                <DialogHeader>
                  <Badge variant="secondary" className="w-fit rounded-full">
                    {activeReel.subject}
                  </Badge>
                  <DialogTitle className="pt-1 text-xl">
                    {activeReel.title}
                  </DialogTitle>
                  <DialogDescription className="text-xs">
                    By {activeReel.authorName} ·{" "}
                    {activeReel.views.toLocaleString()} views ·{" "}
                    {activeReel.durationLabel}
                  </DialogDescription>
                </DialogHeader>
                <div className="rounded-2xl bg-secondary/60 p-4 text-sm leading-relaxed text-foreground">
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
