"use client"

import { useEffect, useState } from "react"
import api from "@/lib/api"
import type { CommunityPost, RisingStar, StudyReel } from "@/types/domain"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Bookmark,
  Heart,
  MessageCircle,
  Plus,
  Send,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react"

interface CommunityClientProps {
  currentUserId: string
  currentUserName: string
}

export function CommunityClient({
  currentUserId,
  currentUserName,
}: CommunityClientProps) {
  const [posts, setPosts] = useState<CommunityPost[]>([])
  const [reels, setReels] = useState<StudyReel[]>([])
  const [trendingTags, setTrendingTags] = useState<string[]>([])
  const [risingStars, setRisingStars] = useState<RisingStar[]>([])
  const [followingIds, setFollowingIds] = useState<string[]>([])
  const [followersCount, setFollowersCount] = useState(0)
  const [activeTag, setActiveTag] = useState<string>("")
  const [loading, setLoading] = useState(true)

  // Composer state
  const [postText, setPostText] = useState("")
  const [posting, setPosting] = useState(false)
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null)
  const [commentText, setCommentText] = useState("")

  // Study Reel modal & viewer
  const [reelModalOpen, setReelModalOpen] = useState(false)
  const [activeReel, setActiveReel] = useState<StudyReel | null>(null)
  const [reelSubject, setReelSubject] = useState("")
  const [reelTitle, setReelTitle] = useState("")
  const [reelTip, setReelTip] = useState("")

  const loadFeed = async (tag?: string) => {
    const query = tag ? `?tag=${encodeURIComponent(tag)}` : ""
    const res = await api.get<{
      posts: CommunityPost[]
      reels: StudyReel[]
      trendingTags: string[]
      risingStars: RisingStar[]
      followingIds: string[]
      followersCount: number
    }>(`/community${query}`)
    setPosts(res.data.posts ?? [])
    setReels(res.data.reels ?? [])
    setTrendingTags(res.data.trendingTags ?? [])
    setRisingStars(res.data.risingStars ?? [])
    setFollowingIds(res.data.followingIds ?? [])
    setFollowersCount(res.data.followersCount ?? 0)
  }

  useEffect(() => {
    let active = true
    async function init() {
      try {
        await loadFeed(activeTag || undefined)
      } finally {
        if (active) setLoading(false)
      }
    }
    void init()
    return () => {
      active = false
    }
  }, [activeTag])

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
      setPosts((prev) => [res.data.post, ...prev])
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
    setReels((prev) => [res.data.reel, ...prev])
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
    setPosts((prev) => prev.map((p) => (p.id === postId ? res.data.post : p)))
  }

  const toggleBookmark = async (postId: string) => {
    const res = await api.post<{ post: CommunityPost }>("/community", {
      action: "TOGGLE_BOOKMARK",
      postId,
    })
    setPosts((prev) => prev.map((p) => (p.id === postId ? res.data.post : p)))
  }

  const addComment = async (postId: string) => {
    if (!commentText.trim()) return
    const res = await api.post<{ post: CommunityPost }>("/community", {
      action: "ADD_COMMENT",
      postId,
      content: commentText.trim(),
    })
    setPosts((prev) => prev.map((p) => (p.id === postId ? res.data.post : p)))
    setCommentText("")
  }

  const toggleFollow = async (targetUserId: string) => {
    const res = await api.post<{ followingIds: string[] }>("/community", {
      action: "TOGGLE_FOLLOW",
      targetUserId,
    })
    setFollowingIds(res.data.followingIds ?? [])
  }

  if (loading) {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Skeleton className="h-[520px] rounded-3xl lg:col-span-8" />
        <Skeleton className="h-[520px] rounded-3xl lg:col-span-4" />
      </div>
    )
  }

  const firstName = currentUserName.split(" ")[0] || "Aspirant"

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Main Feed Column (Screenshot #13 Business Logic) */}
      <div className="space-y-6 lg:col-span-8">
        {/* Post Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void handlePublishPost()
          }}
          className="flex items-center gap-3 rounded-full border border-border bg-card p-2 pl-4 shadow-xs"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
            {currentUserName.slice(0, 2).toUpperCase()}
          </span>
          <Input
            value={postText}
            onChange={(e) => setPostText(e.target.value)}
            placeholder={`What are you learning today, ${firstName}? (use #tags)`}
            aria-label="Create community post"
            className="h-10 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
          />
          <Button
            type="submit"
            size="icon"
            disabled={posting || !postText.trim()}
            aria-label="Publish post"
            className="h-10 w-10 shrink-0 rounded-full"
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>

        {/* Study Reels Strip */}
        <div className="flex gap-3 overflow-x-auto pb-2">
          <button
            type="button"
            onClick={() => setReelModalOpen(true)}
            className="flex h-40 w-32 shrink-0 flex-col items-center justify-center gap-2 rounded-3xl bg-primary p-4 text-center text-primary-foreground transition-opacity hover:opacity-90"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-primary-foreground/30">
              <Plus className="h-5 w-5" />
            </span>
            <span className="text-xs font-semibold leading-snug">
              Share a Study Reel
            </span>
          </button>

          {reels.map((reel) => (
            <button
              key={reel.id}
              type="button"
              onClick={() => setActiveReel(reel)}
              className="flex h-40 w-44 shrink-0 flex-col justify-between rounded-3xl border border-border bg-card p-4 text-left transition-all hover:border-foreground/30 hover:shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <Badge variant="secondary" className="rounded-full text-[10px]">
                  {reel.subject}
                </Badge>
                <Sparkles className="h-3.5 w-3.5 text-muted-foreground" />
              </div>
              <div>
                <p className="line-clamp-2 text-xs font-semibold text-foreground">
                  {reel.title}
                </p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {reel.authorName} · {reel.durationLabel}
                </p>
              </div>
            </button>
          ))}
        </div>

        {/* Active Tag Filter Pill */}
        {activeTag && (
          <div className="flex items-center gap-2 text-xs">
            <span className="text-muted-foreground">Filtering by tag:</span>
            <Badge variant="default" className="rounded-full">
              #{activeTag}
            </Badge>
            <button
              type="button"
              onClick={() => setActiveTag("")}
              className="text-muted-foreground underline hover:text-foreground"
            >
              Clear
            </button>
          </div>
        )}

        {/* Posts Feed */}
        <div className="space-y-4">
          {posts.map((post) => {
            const isLiked = post.likedBy.includes(currentUserId)
            const isBookmarked = post.bookmarkedBy.includes(currentUserId)
            const isFollowingAuthor = followingIds.includes(post.authorId)
            return (
              <Card key={post.id} className="rounded-3xl">
                <CardContent className="space-y-4 p-6">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-secondary text-xs font-bold text-foreground">
                        {post.authorName.slice(0, 2).toUpperCase()}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-foreground">
                            {post.authorName}
                          </p>
                          <Badge
                            variant="outline"
                            className="rounded-full text-[10px]"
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
                        variant={isFollowingAuthor ? "secondary" : "default"}
                        className="rounded-full text-xs"
                        onClick={() => void toggleFollow(post.authorId)}
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        {isFollowingAuthor ? "Following" : "Follow"}
                      </Button>
                    )}
                  </div>

                  <p className="text-sm leading-relaxed whitespace-pre-line text-foreground">
                    {post.content}
                  </p>

                  <div className="flex flex-wrap gap-1.5">
                    {post.tags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setActiveTag(tag)}
                        className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                      >
                        #{tag}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between border-t border-border pt-3">
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="rounded-full text-xs"
                        onClick={() => void toggleLike(post.id)}
                      >
                        <Heart
                          className={`h-4 w-4 ${isLiked ? "fill-current" : ""}`}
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
                        <MessageCircle className="h-4 w-4" />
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
                        className={`h-4 w-4 ${isBookmarked ? "fill-current" : ""}`}
                      />
                    </Button>
                  </div>

                  {openCommentsId === post.id && (
                    <div className="space-y-3 border-t border-border pt-3">
                      {post.comments.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-2xl bg-secondary/50 px-3.5 py-2.5 text-xs"
                        >
                          <span className="font-semibold text-foreground">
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
                          placeholder="Write a helpful reply..."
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

      {/* Right Social Sidebar (Profile, Trending Tags, Rising Stars) */}
      <aside className="space-y-5 lg:col-span-4">
        <Card className="rounded-3xl text-center">
          <CardContent className="space-y-4 p-6">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-primary text-lg font-bold text-primary-foreground">
              {currentUserName.slice(0, 2).toUpperCase()}
            </span>
            <div>
              <p className="text-base font-semibold text-foreground">
                {currentUserName}
              </p>
              <p className="text-xs text-muted-foreground">Active Aspirant</p>
            </div>
            <div className="grid grid-cols-2 border-t border-border pt-4 text-center">
              <div>
                <p className="text-base font-bold text-foreground">
                  {followersCount}
                </p>
                <p className="text-xs text-muted-foreground">Followers</p>
              </div>
              <div>
                <p className="text-base font-bold text-foreground">
                  {followingIds.length}
                </p>
                <p className="text-xs text-muted-foreground">Following</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">
              Trending Tags
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {trendingTags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setActiveTag(tag)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeTag === tag
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-foreground hover:bg-accent"
                }`}
              >
                #{tag}
              </button>
            ))}
          </CardContent>
        </Card>

        <Card className="rounded-3xl">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Rising Stars</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {risingStars.map((star) => {
              const isFollowing = followingIds.includes(star.id)
              return (
                <div
                  key={star.id}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-bold text-foreground">
                      {star.name.slice(0, 2).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-foreground">
                        {star.name}
                      </p>
                      <p className="truncate text-[10px] tracking-wider text-muted-foreground uppercase">
                        {star.badge}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={isFollowing ? "secondary" : "default"}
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

      {/* Share a Study Reel Modal */}
      {reelModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share a Study Reel"
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-md space-y-4 rounded-3xl border border-border bg-card p-6 shadow-xl">
            <button
              type="button"
              aria-label="Close reel modal"
              onClick={() => setReelModalOpen(false)}
              className="absolute top-5 right-5 rounded-full p-1.5 text-muted-foreground hover:bg-secondary"
            >
              <X className="h-4 w-4" />
            </button>
            <h3 className="text-lg font-semibold">Share a Study Reel</h3>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="reel-subject" className="text-xs">
                  Subject
                </Label>
                <Input
                  id="reel-subject"
                  placeholder="e.g. English Grammar"
                  value={reelSubject}
                  onChange={(e) => setReelSubject(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reel-title" className="text-xs">
                  Title
                </Label>
                <Input
                  id="reel-title"
                  placeholder="e.g. Conditional Sentences in 20s"
                  value={reelTitle}
                  onChange={(e) => setReelTitle(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reel-tip" className="text-xs">
                  Quick Tip / Mnemonic
                </Label>
                <Input
                  id="reel-tip"
                  placeholder="Share a crisp high-yield shortcut..."
                  value={reelTip}
                  onChange={(e) => setReelTip(e.target.value)}
                />
              </div>
            </div>
            <Button
              type="button"
              className="w-full rounded-full"
              onClick={() => void handleCreateReel()}
            >
              Publish Reel
            </Button>
          </div>
        </div>
      )}

      {/* Active Study Reel Viewer */}
      {activeReel && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeReel.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-md space-y-4 rounded-3xl border border-border bg-card p-7 shadow-xl">
            <button
              type="button"
              aria-label="Close reel viewer"
              onClick={() => setActiveReel(null)}
              className="absolute top-5 right-5 rounded-full p-1.5 text-muted-foreground hover:bg-secondary"
            >
              <X className="h-4 w-4" />
            </button>
            <Badge variant="secondary" className="rounded-full">
              {activeReel.subject}
            </Badge>
            <h3 className="text-xl font-bold tracking-tight">
              {activeReel.title}
            </h3>
            <p className="rounded-2xl bg-secondary/60 p-4 text-sm leading-relaxed text-foreground">
              {activeReel.tip}
            </p>
            <p className="text-xs text-muted-foreground">
              By {activeReel.authorName} · {activeReel.views.toLocaleString()}{" "}
              views
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
