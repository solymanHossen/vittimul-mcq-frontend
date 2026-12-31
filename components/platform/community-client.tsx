"use client"

import { useMemo, useState } from "react"
import { useWatch } from "react-hook-form"
import {
  keepPreviousData,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { cn, getInitials } from "@/lib/utils"
import { useZodForm } from "@/hooks/use-zod-form"
import {
  communityCommentFormSchema,
  communityPostFormSchema,
  communityReelFormSchema,
  type CommunityCommentFormValues,
  type CommunityPostFormValues,
  type CommunityReelFormValues,
} from "@/lib/validators/forms"
import type { CommunityPost, RisingStar, StudyReel } from "@/types/domain"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { EmptyState } from "@/components/ui/empty-state"
import { QueryErrorAlert } from "@/components/ui/query-error-alert"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import {
  FilterField,
  FilterPopover,
  FilterSearchInput,
  FilterSegmentGroup,
  FilterToolbar,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
import { Input } from "@/components/ui/input"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Textarea } from "@/components/ui/textarea"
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

type FeedScope = "ALL" | "FOLLOWING" | "SAVED"
type FeedSort = "latest" | "likes" | "comments"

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
  const [feedScope, setFeedScope] = useState<FeedScope>("ALL")
  const [searchQuery, setSearchQuery] = useState("")
  const [activeTag, setActiveTag] = useState<string>("")
  const [sortBy, setSortBy] = useState<FeedSort>("latest")
  const [filtersOpen, setFiltersOpen] = useState(false)

  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null)
  const [reelModalOpen, setReelModalOpen] = useState(false)
  const [activeReel, setActiveReel] = useState<StudyReel | null>(null)

  const postForm = useZodForm<CommunityPostFormValues>(communityPostFormSchema, {
    defaultValues: { content: "" },
  })
  const watchedPostContent =
    useWatch({ control: postForm.control, name: "content" }) ?? ""

  const reelForm = useZodForm<CommunityReelFormValues>(communityReelFormSchema, {
    defaultValues: { subject: "", title: "", tip: "" },
  })

  const commentForm = useZodForm<CommunityCommentFormValues>(
    communityCommentFormSchema,
    {
      defaultValues: { content: "" },
    }
  )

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

  const followingCount = useMemo(
    () => posts.filter((p) => followingIds.includes(p.authorId)).length,
    [posts, followingIds]
  )

  const savedCount = useMemo(
    () => posts.filter((p) => p.bookmarkedBy.includes(currentUserId)).length,
    [posts, currentUserId]
  )

  const visiblePosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const filtered = posts.filter((post) => {
      if (feedScope === "FOLLOWING" && !followingIds.includes(post.authorId)) {
        return false
      }
      if (
        feedScope === "SAVED" &&
        !post.bookmarkedBy.includes(currentUserId)
      ) {
        return false
      }
      if (!q) return true
      return (
        post.content.toLowerCase().includes(q) ||
        post.authorName.toLowerCase().includes(q) ||
        post.tags.some((t) => t.toLowerCase().includes(q))
      )
    })

    if (sortBy === "likes") {
      return [...filtered].sort(
        (a, b) =>
          (b.likeCount ?? b.likedBy.length) - (a.likeCount ?? a.likedBy.length)
      )
    }
    if (sortBy === "comments") {
      return [...filtered].sort((a, b) => b.comments.length - a.comments.length)
    }
    return filtered
  }, [posts, feedScope, followingIds, currentUserId, searchQuery, sortBy])

  const activeFacetCount = [Boolean(activeTag), sortBy !== "latest"].filter(
    Boolean
  ).length

  const activeChips: ActiveFilterChip[] = []
  if (feedScope !== "ALL") {
    activeChips.push({
      key: "scope",
      label: feedScope === "FOLLOWING" ? "Following Only" : "Bookmarked Only",
      onClear: () => setFeedScope("ALL"),
    })
  }
  if (activeTag) {
    activeChips.push({
      key: "tag",
      label: `Tag: #${activeTag}`,
      onClear: () => setActiveTag(""),
    })
  }
  if (sortBy !== "latest") {
    activeChips.push({
      key: "sort",
      label: sortBy === "likes" ? "Sort: Most Liked" : "Sort: Most Discussed",
      onClear: () => setSortBy("latest"),
    })
  }
  if (searchQuery.trim()) {
    activeChips.push({
      key: "search",
      label: `Search: "${searchQuery.trim()}"`,
      onClear: () => setSearchQuery(""),
    })
  }

  const resetAllFilters = () => {
    setFeedScope("ALL")
    setActiveTag("")
    setSortBy("latest")
    setSearchQuery("")
  }

  const updateFeedCache = (
    updater: (prev: CommunityFeedData) => CommunityFeedData
  ) => {
    queryClient.setQueryData<CommunityFeedData>(feedKey, (prev) =>
      prev ? updater(prev) : prev
    )
  }

  const handlePublishPost = async (values: CommunityPostFormValues) => {
    try {
      const content = values.content.trim()
      const hashtags = Array.from(
        new Set(
          Array.from(content.matchAll(/#([\p{L}\p{N}_-]+)/gu))
            .map((m) => (m[1] ?? "").slice(0, 30))
            .filter(Boolean)
        )
      ).slice(0, 5)
      const res = await api.post<{ post: CommunityPost }>("/community", {
        action: "CREATE_POST",
        content,
        tags: hashtags,
      })
      updateFeedCache((prev) => ({
        ...prev,
        posts: [res.data.post, ...prev.posts],
      }))
      postForm.reset({ content: "" })
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Could not publish your post right now."
      )
    }
  }

  const handleCreateReel = async (values: CommunityReelFormValues) => {
    try {
      const res = await api.post<{ reel: StudyReel }>("/community", {
        action: "CREATE_REEL",
        subject: values.subject.trim(),
        title: values.title.trim(),
        tip: values.tip.trim(),
      })
      updateFeedCache((prev) => ({
        ...prev,
        reels: [res.data.reel, ...prev.reels],
      }))
      reelForm.reset({ subject: "", title: "", tip: "" })
      setReelModalOpen(false)
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Could not publish study card right now."
      )
    }
  }

  const toggleLike = async (postId: string) => {
    try {
      const res = await api.post<{ post: CommunityPost }>("/community", {
        action: "TOGGLE_LIKE",
        postId,
      })
      updateFeedCache((prev) => ({
        ...prev,
        posts: prev.posts.map((p) => (p.id === postId ? res.data.post : p)),
      }))
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not update like."
      )
    }
  }

  const toggleBookmark = async (postId: string) => {
    try {
      const res = await api.post<{ post: CommunityPost }>("/community", {
        action: "TOGGLE_BOOKMARK",
        postId,
      })
      updateFeedCache((prev) => ({
        ...prev,
        posts: prev.posts.map((p) => (p.id === postId ? res.data.post : p)),
      }))
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not update bookmark."
      )
    }
  }

  const addComment = async (
    postId: string,
    values: CommunityCommentFormValues
  ) => {
    try {
      const res = await api.post<{ post: CommunityPost }>("/community", {
        action: "ADD_COMMENT",
        postId,
        content: values.content.trim(),
      })
      updateFeedCache((prev) => ({
        ...prev,
        posts: prev.posts.map((p) => (p.id === postId ? res.data.post : p)),
      }))
      commentForm.reset({ content: "" })
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not post comment."
      )
    }
  }

  const toggleFollow = async (targetUserId: string) => {
    try {
      const res = await api.post<{ followingIds: string[] }>("/community", {
        action: "TOGGLE_FOLLOW",
        targetUserId,
      })
      updateFeedCache((prev) => ({
        ...prev,
        followingIds: res.data.followingIds ?? [],
      }))
    } catch (err) {
      toast.error(
        err instanceof ApiError ? err.message : "Could not update follow."
      )
    }
  }

  if (loading) {
    return (
      <div
        className="flex w-full min-w-0 flex-col gap-5"
        role="status"
        aria-label="Loading community"
        aria-busy="true"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-11 w-72 rounded-lg" />
          <Skeleton className="h-11 w-80 rounded-md" />
        </div>
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <Skeleton className="h-128 rounded-lg xl:col-span-8" />
          <Skeleton className="h-128 rounded-lg xl:col-span-4" />
        </div>
      </div>
    )
  }

  const userInitials = getInitials(currentUserName)

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <h1 className="sr-only">Community</h1>

      {feedQuery.isError && (
        <QueryErrorAlert
          title="Could not load community feed"
          description="Posts and quick study cards could not be loaded right now."
          onRetry={() => void feedQuery.refetch()}
        />
      )}

      {/* Unified Filter Toolbar + Share a Reel CTA */}
      <FilterToolbar
        aria-label="Filter community feed"
        chips={activeChips}
        onResetAll={resetAllFilters}
      >
        <FilterSegmentGroup
          value={feedScope}
          onValueChange={(v) => setFeedScope(v as FeedScope)}
          ariaLabel="Community feed scope"
          options={[
            { value: "ALL", label: "All Posts", count: posts.length },
            { value: "FOLLOWING", label: "Following", count: followingCount },
            { value: "SAVED", label: "Bookmarked", count: savedCount },
          ]}
        />

        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-2xl xl:justify-end">
          <FilterSearchInput
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search posts, authors, or #tags..."
            ariaLabel="Search community posts"
          />

          <div className="flex items-center gap-2">
            <FilterPopover
              open={filtersOpen}
              onOpenChange={setFiltersOpen}
              activeCount={activeFacetCount}
              title="Filter Community"
              onClear={() => {
                setActiveTag("")
                setSortBy("latest")
              }}
            >
              <FilterField label="Topic Tag">
                <Select
                  value={activeTag || "ALL"}
                  onValueChange={(v) => setActiveTag(v === "ALL" ? "" : v)}
                >
                  <SelectTrigger
                    aria-label="Filter by topic tag"
                    className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                  >
                    <SelectValue placeholder="All Tags" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="ALL">All Tags</SelectItem>
                      {trendingTags.map((tag) => (
                        <SelectItem key={tag} value={tag}>
                          #{tag}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </FilterField>

              <FilterField label="Sort Posts">
                <Select
                  value={sortBy}
                  onValueChange={(v) => setSortBy(v as FeedSort)}
                >
                  <SelectTrigger
                    aria-label="Sort community posts"
                    className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                  >
                    <SelectValue placeholder="Latest" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="latest">Latest First</SelectItem>
                      <SelectItem value="likes">Most Liked</SelectItem>
                      <SelectItem value="comments">Most Discussed</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </FilterField>
            </FilterPopover>

            <Button
              type="button"
              size="sm"
              className="h-11 shrink-0 rounded-md px-5 text-sm font-extrabold sm:text-base"
              onClick={() => setReelModalOpen(true)}
            >
              <Plus data-icon="inline-start" aria-hidden="true" />
              Share Study Card
            </Button>
          </div>
        </div>
      </FilterToolbar>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Main Feed Column */}
        <div className="flex min-w-0 flex-col gap-5 xl:col-span-8">
          {/* Post Composer */}
          <section
            aria-label="Create post"
            className="rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:p-6"
          >
            <form
              onSubmit={postForm.handleSubmit(handlePublishPost)}
              noValidate
              className="flex min-w-0 flex-col gap-2"
            >
              <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
                <InputGroup className="h-11 flex-1 rounded-md border-border bg-surface-elevated">
                  <InputGroupAddon align="inline-start" className="pl-2.5">
                    <Avatar className="size-7 rounded-md after:rounded-md">
                      <AvatarFallback className="rounded-md bg-accent text-xs font-extrabold text-accent-text">
                        {userInitials}
                      </AvatarFallback>
                    </Avatar>
                  </InputGroupAddon>
                  <InputGroupInput
                    placeholder="Share a question, #tag, or study tip..."
                    aria-label="Create community post"
                    aria-invalid={
                      Boolean(postForm.formState.errors.content) || undefined
                    }
                    className="text-sm font-semibold sm:text-base"
                    {...postForm.register("content")}
                  />
                </InputGroup>
                <Button
                  type="submit"
                  size="sm"
                  disabled={
                    postForm.formState.isSubmitting ||
                    !watchedPostContent.trim()
                  }
                  aria-label="Publish post"
                  className="h-11 shrink-0 rounded-md px-5 text-sm font-extrabold sm:text-base"
                >
                  {postForm.formState.isSubmitting ? (
                    <Spinner data-icon="inline-start" />
                  ) : (
                    <Send data-icon="inline-start" aria-hidden="true" />
                  )}
                  Post
                </Button>
              </div>
              <FieldError errors={[postForm.formState.errors.content]} />
            </form>
          </section>

          {/* Quick Study Cards Strip */}
          <section
            aria-label="Quick study cards"
            className="flex min-w-0 gap-3 overflow-x-auto pb-1"
          >
            <button
              type="button"
              onClick={() => setReelModalOpen(true)}
              className="flex h-32 w-36 shrink-0 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-surface-elevated p-4 text-center shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span className="flex size-9 items-center justify-center rounded-md bg-accent text-accent-text">
                <Plus className="size-5" aria-hidden="true" />
              </span>
              <span className="text-sm leading-snug font-extrabold text-foreground">
                Add Study Card
              </span>
            </button>

            {reels.map((reel) => (
              <button
                key={reel.id}
                type="button"
                onClick={() => setActiveReel(reel)}
                className="flex h-32 w-64 shrink-0 flex-col items-stretch justify-between rounded-lg border border-border bg-surface-elevated p-4 text-left shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <div className="flex items-center justify-between gap-2">
                  <Badge
                    variant="accent"
                    className="rounded-sm px-2 py-0.5 text-xs font-extrabold sm:text-sm"
                  >
                    {reel.subject}
                  </Badge>
                  <Clapperboard
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </div>
                <div className="min-w-0">
                  <p className="line-clamp-2 text-sm leading-snug font-extrabold text-foreground sm:text-base">
                    {reel.title}
                  </p>
                  <p className="mt-1 truncate text-xs font-bold text-muted-foreground sm:text-sm">
                    {reel.authorName} · {reel.durationLabel}
                  </p>
                </div>
              </button>
            ))}
          </section>

          {/* Posts Feed */}
          <div className="flex flex-col gap-4">
            {visiblePosts.length === 0 && (
              <EmptyState
                icon={<Users aria-hidden="true" />}
                title={
                  posts.length === 0
                    ? "No posts yet"
                    : "No posts match your filters"
                }
                description={
                  posts.length === 0
                    ? "Share a question or study tip using the composer above."
                    : "Try resetting your search, tag, or feed filter."
                }
              />
            )}

            {visiblePosts.map((post) => {
              const isLiked = post.likedBy.includes(currentUserId)
              const isBookmarked = post.bookmarkedBy.includes(currentUserId)
              const isFollowingAuthor = followingIds.includes(post.authorId)
              return (
                <article
                  key={post.id}
                  className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar className="size-11 shrink-0 rounded-md after:rounded-md">
                        <AvatarFallback className="rounded-md bg-muted text-sm font-extrabold text-foreground">
                          {getInitials(post.authorName)}
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="truncate font-display text-lg font-extrabold text-foreground">
                            {post.authorName}
                          </h2>
                          <Badge
                            variant="outline"
                            className="rounded-sm px-2 py-0.5 text-xs font-extrabold"
                          >
                            {post.authorBadge}
                          </Badge>
                        </div>
                        <p className="truncate text-sm font-semibold text-muted-foreground">
                          {post.authorHandle} ·{" "}
                          {new Date(post.createdAtMs).toLocaleDateString()}
                        </p>
                      </div>
                    </div>

                    {post.authorId !== currentUserId && (
                      <Button
                        type="button"
                        size="sm"
                        variant={isFollowingAuthor ? "outline" : "default"}
                        className="h-10 rounded-md px-4 text-sm font-extrabold"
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

                  <p className="text-base leading-relaxed font-semibold wrap-anywhere text-pretty break-words whitespace-pre-line text-foreground sm:text-lg">
                    {post.content}
                  </p>

                  {post.tags.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {post.tags.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => setActiveTag(tag)}
                          className={cn(
                            "inline-flex h-8 items-center rounded-sm border px-2.5 text-sm font-extrabold transition-[background-color,border-color] duration-150 ease-out",
                            activeTag === tag
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-muted/40 text-muted-foreground hover:border-primary/40 hover:bg-muted/60 hover:text-foreground"
                          )}
                        >
                          #{tag}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 border-t border-border/75 pt-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={
                          isLiked
                            ? `Unlike post (${post.likeCount ?? post.likedBy.length})`
                            : `Like post (${post.likeCount ?? post.likedBy.length})`
                        }
                        aria-pressed={isLiked}
                        className={cn(
                          "h-10 rounded-md px-3.5 text-sm font-extrabold tabular-nums",
                          isLiked &&
                            "bg-destructive-subtle text-destructive-text"
                        )}
                        onClick={() => void toggleLike(post.id)}
                      >
                        <Heart
                          className={cn(isLiked && "fill-current")}
                          data-icon="inline-start"
                          aria-hidden="true"
                        />
                        {post.likeCount ?? post.likedBy.length}
                      </Button>

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Toggle comments (${post.comments.length})`}
                        aria-expanded={openCommentsId === post.id}
                        className={cn(
                          "h-10 rounded-md px-3.5 text-sm font-extrabold tabular-nums",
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
                      size="icon-sm"
                      aria-label={isBookmarked ? "Remove bookmark" : "Bookmark post"}
                      aria-pressed={isBookmarked}
                      className={cn(
                        "size-10 rounded-md",
                        isBookmarked && "bg-accent text-accent-text"
                      )}
                      onClick={() => void toggleBookmark(post.id)}
                    >
                      <Bookmark
                        className={cn(isBookmarked && "fill-current")}
                        aria-hidden="true"
                      />
                    </Button>
                  </div>

                  {openCommentsId === post.id && (
                    <div className="flex flex-col gap-3 border-t border-border/75 pt-4">
                      {post.comments.length > 0 && (
                        <div className="flex flex-col divide-y divide-border/75">
                          {post.comments.map((c) => (
                            <div
                              key={c.id}
                              className="py-2.5 text-sm leading-relaxed wrap-anywhere text-pretty first:pt-0 sm:text-base"
                            >
                              <span className="font-extrabold text-foreground">
                                {c.authorName}:{" "}
                              </span>
                              <span className="font-semibold text-muted-foreground">
                                {c.content}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                      <form
                        onSubmit={commentForm.handleSubmit((values) =>
                          addComment(post.id, values)
                        )}
                        noValidate
                        className="flex flex-col gap-1.5"
                      >
                        <div className="flex gap-2.5">
                          <Input
                            placeholder="Write a reply..."
                            aria-label="Write a reply"
                            aria-invalid={
                              Boolean(commentForm.formState.errors.content) ||
                              undefined
                            }
                            className="h-10 rounded-md text-sm font-semibold sm:text-base"
                            {...commentForm.register("content")}
                          />
                          <Button
                            type="submit"
                            size="sm"
                            disabled={commentForm.formState.isSubmitting}
                            className="h-10 rounded-md px-4 text-sm font-extrabold"
                          >
                            {commentForm.formState.isSubmitting && (
                              <Spinner data-icon="inline-start" />
                            )}
                            Reply
                          </Button>
                        </div>
                        <FieldError
                          errors={[commentForm.formState.errors.content]}
                        />
                      </form>
                    </div>
                  )}
                </article>
              )
            })}
          </div>
        </div>

        {/* Right Social Sidebar */}
        <aside className="flex min-w-0 flex-col gap-5 xl:col-span-4">
          <section
            aria-label="Your social profile"
            className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:p-6"
          >
            <div className="flex items-center gap-3">
              <Avatar className="size-11 shrink-0 rounded-md after:rounded-md">
                <AvatarFallback className="rounded-md bg-accent text-sm font-extrabold text-accent-text">
                  {userInitials}
                </AvatarFallback>
              </Avatar>
              <h2 className="truncate font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                {currentUserName}
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-4 border-t border-border/75 pt-4">
              <div className="flex flex-col gap-1">
                <p className="font-display text-3xl leading-none font-extrabold tracking-tight text-foreground tabular-nums sm:text-4xl">
                  {followersCount}
                </p>
                <p className="text-sm font-extrabold text-muted-foreground">
                  Followers
                </p>
              </div>
              <div className="flex flex-col gap-1">
                <p className="font-display text-3xl leading-none font-extrabold tracking-tight text-foreground tabular-nums sm:text-4xl">
                  {followingIds.length}
                </p>
                <p className="text-sm font-extrabold text-muted-foreground">
                  Following
                </p>
              </div>
            </div>
          </section>

          {trendingTags.length > 0 && (
            <section
              aria-label="Trending tags"
              className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:p-6"
            >
              <div className="flex items-center justify-between gap-2">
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
                <span className="text-sm font-extrabold text-muted-foreground tabular-nums">
                  {trendingTags.length}
                </span>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-border/75 pt-4">
                {trendingTags.map((tag) => {
                  const isActive = activeTag === tag
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setActiveTag(isActive ? "" : tag)}
                      className={cn(
                        "inline-flex h-9 items-center rounded-md border px-3 text-sm font-extrabold transition-[background-color,border-color] duration-150 ease-out",
                        isActive
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-muted/40 text-foreground hover:border-primary/40 hover:bg-muted/60"
                      )}
                    >
                      #{tag}
                    </button>
                  )
                })}
              </div>
            </section>
          )}

          {risingStars.length > 0 && (
            <section
              aria-label="Rising stars"
              className="flex min-w-0 flex-col gap-4 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:p-6"
            >
              <div className="flex items-center gap-2.5">
                <Flame
                  className="size-5 shrink-0 text-warning"
                  strokeWidth={2.2}
                  aria-hidden="true"
                />
                <h2 className="font-display text-xl leading-snug font-extrabold tracking-tight text-foreground sm:text-2xl">
                  Rising Stars
                </h2>
              </div>

              <div className="flex flex-col divide-y divide-border/75 border-t border-border/75">
                {risingStars.map((star) => {
                  const isFollowing = followingIds.includes(star.id)
                  return (
                    <div
                      key={star.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3.5 first:pt-4 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <Avatar className="size-10 shrink-0 rounded-md after:rounded-md">
                          <AvatarFallback className="rounded-md bg-muted text-sm font-extrabold text-foreground">
                            {getInitials(star.name)}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <p className="truncate text-base font-extrabold text-foreground">
                            {star.name}
                          </p>
                          <p className="truncate text-xs font-extrabold tracking-wide text-muted-foreground uppercase sm:text-sm">
                            {star.badge}
                          </p>
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant={isFollowing ? "outline" : "default"}
                        className="h-9 rounded-md px-3.5 text-sm font-extrabold"
                        onClick={() => void toggleFollow(star.id)}
                      >
                        {isFollowing ? "Following" : "Follow"}
                      </Button>
                    </div>
                  )
                })}
              </div>
            </section>
          )}
        </aside>

        {/* Share a Quick Study Card Dialog */}
        <Dialog
          open={reelModalOpen}
          onOpenChange={(nextOpen) => {
            setReelModalOpen(nextOpen)
            if (!nextOpen) reelForm.reset({ subject: "", title: "", tip: "" })
          }}
        >
          <DialogContent className="rounded-lg p-6 sm:max-w-lg">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2.5 font-display text-xl font-extrabold tracking-tight sm:text-2xl">
                <Clapperboard
                  className="size-5 shrink-0 text-accent-text"
                  aria-hidden="true"
                />
                Share a Quick Study Card
              </DialogTitle>
              <DialogDescription className="text-sm font-semibold sm:text-base">
                সহপাঠীদের জন্য ৩০ সেকেন্ডের মনে রাখার শর্টকাট বা টিপস শেয়ার করো।
              </DialogDescription>
            </DialogHeader>
            <form
              onSubmit={reelForm.handleSubmit(handleCreateReel)}
              noValidate
              className="flex flex-col gap-4"
            >
              <FieldGroup className="gap-4">
                <Field
                  data-invalid={
                    Boolean(reelForm.formState.errors.subject) || undefined
                  }
                >
                  <FieldLabel
                    htmlFor="reel-subject"
                    className="text-sm font-extrabold"
                  >
                    Subject
                  </FieldLabel>
                  <Input
                    id="reel-subject"
                    placeholder="e.g. বাংলা ব্যাকরণ / English Grammar"
                    aria-invalid={
                      Boolean(reelForm.formState.errors.subject) || undefined
                    }
                    className="h-11 rounded-md text-sm font-semibold sm:text-base"
                    {...reelForm.register("subject")}
                  />
                  <FieldError errors={[reelForm.formState.errors.subject]} />
                </Field>
                <Field
                  data-invalid={
                    Boolean(reelForm.formState.errors.title) || undefined
                  }
                >
                  <FieldLabel
                    htmlFor="reel-title"
                    className="text-sm font-extrabold"
                  >
                    Title
                  </FieldLabel>
                  <Input
                    id="reel-title"
                    placeholder="e.g. ৩০ সেকেন্ডে সমাস চেনার উপায়"
                    aria-invalid={
                      Boolean(reelForm.formState.errors.title) || undefined
                    }
                    className="h-11 rounded-md text-sm font-semibold sm:text-base"
                    {...reelForm.register("title")}
                  />
                  <FieldError errors={[reelForm.formState.errors.title]} />
                </Field>
                <Field
                  data-invalid={
                    Boolean(reelForm.formState.errors.tip) || undefined
                  }
                >
                  <FieldLabel
                    htmlFor="reel-tip"
                    className="text-sm font-extrabold"
                  >
                    Quick Tip / Mnemonic
                  </FieldLabel>
                  <Textarea
                    id="reel-tip"
                    rows={4}
                    placeholder="Write your study tip..."
                    aria-invalid={
                      Boolean(reelForm.formState.errors.tip) || undefined
                    }
                    className="rounded-md text-sm font-semibold sm:text-base"
                    {...reelForm.register("tip")}
                  />
                  <FieldError errors={[reelForm.formState.errors.tip]} />
                </Field>
              </FieldGroup>
              <DialogFooter className="pt-2">
                <Button
                  type="submit"
                  size="sm"
                  disabled={reelForm.formState.isSubmitting}
                  className="h-11 w-full rounded-md text-sm font-extrabold sm:text-base"
                >
                  {reelForm.formState.isSubmitting && (
                    <Spinner data-icon="inline-start" />
                  )}
                  Publish Study Card
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Study Reel Viewer Dialog */}
        <Dialog
          open={Boolean(activeReel)}
          onOpenChange={(open) => {
            if (!open) setActiveReel(null)
          }}
        >
          <DialogContent className="rounded-lg p-6 sm:max-w-lg">
            {activeReel && (
              <>
                <DialogHeader>
                  <Badge
                    variant="accent"
                    className="w-fit rounded-sm px-2.5 py-0.5 text-sm font-extrabold"
                  >
                    {activeReel.subject}
                  </Badge>
                  <DialogTitle className="pt-1 font-display text-xl font-extrabold tracking-tight sm:text-2xl">
                    {activeReel.title}
                  </DialogTitle>
                  <DialogDescription className="text-sm font-semibold sm:text-base">
                    By {activeReel.authorName} ·{" "}
                    {activeReel.views.toLocaleString()} views ·{" "}
                    {activeReel.durationLabel}
                  </DialogDescription>
                </DialogHeader>
                <div className="border-t border-border/75 pt-4 text-base leading-relaxed font-semibold text-foreground sm:text-lg">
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
