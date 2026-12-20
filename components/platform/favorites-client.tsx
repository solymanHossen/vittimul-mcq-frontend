"use client"

import { useState } from "react"
import Link from "next/link"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { cn } from "@/lib/utils"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import type { PaginationMeta } from "@/lib/pagination"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { useWorkspaceCategory } from "@/components/platform/workspace-category-context"
import { useQuestionBookmarks } from "@/hooks/use-question-bookmarks"
import { FavoriteQuestionButton } from "@/components/platform/favorite-question-button"
import { AddToDeckButton } from "@/components/platform/add-to-deck-button"
import { SafeRichText } from "@/components/ui/safe-rich-text"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { Skeleton } from "@/components/ui/skeleton"
import type { FavoriteQuestionItem } from "@/types/study-deck"
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Search,
  Star,
  X,
} from "lucide-react"

interface FavoritesPayload {
  items: FavoriteQuestionItem[]
  pagination: PaginationMeta
}

const EMPTY_ITEMS: FavoriteQuestionItem[] = []

export interface FavoritesClientProps {
  embedded?: boolean
  onStartReview?: () => void
}

export function FavoritesClient({
  embedded = false,
  onStartReview,
}: FavoritesClientProps = {}) {
  const { selectedCode, activeCategory, setSelectedCode } =
    useWorkspaceCategory()
  const { toggleBookmark } = useQuestionBookmarks({ enabled: false })

  const [search, setSearch] = useState("")
  const debouncedSearch = useDebouncedValue(search.trim(), 300)
  const [page, setPage] = useResettablePage(
    `${selectedCode}::${debouncedSearch}`
  )
  const [revealedIds, setRevealedIds] = useState<string[]>([])
  const [revealAll, setRevealAll] = useState(false)
  const [removedIds, setRemovedIds] = useState<string[]>([])

  const query = useQuery({
    queryKey: queryKeys.favorites.list({
      category: selectedCode,
      q: debouncedSearch,
      page,
      pageSize: 12,
    }),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        page: String(page),
        pageSize: "12",
      })
      if (selectedCode && selectedCode !== "ALL") {
        params.set("category", selectedCode)
      }
      if (debouncedSearch) params.set("q", debouncedSearch)
      const res = await api.get<FavoritesPayload>(
        `/favorites?${params.toString()}`,
        { signal }
      )
      return res.data
    },
    placeholderData: keepPreviousData,
  })

  const rawItems = query.data?.items ?? EMPTY_ITEMS
  const items = rawItems.filter((item) => !removedIds.includes(item.questionId))
  const pagination = query.data?.pagination ?? null
  const totalCount = Math.max(
    items.length,
    (pagination?.total ?? 0) -
      rawItems.filter((i) => removedIds.includes(i.questionId)).length
  )
  const loading = query.isPending && !query.data
  const fetching = query.isFetching

  const toggleReveal = (questionId: string) => {
    setRevealedIds((prev) =>
      prev.includes(questionId)
        ? prev.filter((id) => id !== questionId)
        : [...prev, questionId]
    )
  }

  const handleToggleRevealAll = () => {
    if (revealAll) {
      setRevealAll(false)
      setRevealedIds([])
    } else {
      setRevealAll(true)
      setRevealedIds(items.map((i) => i.questionId))
    }
  }

  const handleRemove = (questionId: string) => {
    setRemovedIds((prev) =>
      prev.includes(questionId) ? prev : [...prev, questionId]
    )
    toggleBookmark(questionId, false)
  }

  const isLocked =
    query.error instanceof ApiError &&
    query.error.code === "LIVE_EXAM_IN_PROGRESS"

  return (
    <div
      className={cn(
        "flex w-full min-w-0 flex-col gap-3",
        !embedded && "mx-auto max-w-4xl gap-3.5"
      )}
    >
      {/* Compact Header (Standalone only) */}
      {!embedded && (
        <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-warning-subtle text-warning shadow-2xs sm:size-11">
              <Star
                className="size-5 fill-current"
                strokeWidth={2.2}
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl leading-tight font-extrabold tracking-tight text-foreground sm:text-2xl">
                  Favorites
                </h1>
                {!loading && !query.isError && (
                  <Badge className="gap-1 rounded-sm border border-warning/30 bg-warning-subtle px-2 py-0.5 text-xs font-extrabold text-warning tabular-nums">
                    <Star className="size-3 fill-current" aria-hidden="true" />
                    {totalCount}
                  </Badge>
                )}
                {activeCategory && (
                  <Badge
                    variant="outline"
                    className="rounded-sm border-category-badge-bg/25 bg-category-badge-subtle px-2 py-0.5 text-xs font-extrabold text-category-badge-subtle-fg"
                  >
                    {activeCategory.code}
                  </Badge>
                )}
              </div>
              <p className="mt-0.5 truncate text-xs font-bold text-muted-foreground sm:text-sm">
                Your starred high-yield questions ready for rapid revision.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {items.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleToggleRevealAll}
                className="h-9 rounded-md px-3 text-xs font-extrabold sm:text-sm"
              >
                {revealAll ? (
                  <>
                    <EyeOff data-icon="inline-start" aria-hidden="true" />
                    Hide Answers
                  </>
                ) : (
                  <>
                    <Eye data-icon="inline-start" aria-hidden="true" />
                    Show Answers
                  </>
                )}
              </Button>
            )}
            <Button
              asChild
              size="sm"
              className="h-9 rounded-md px-3.5 text-xs font-extrabold sm:text-sm"
            >
              <Link href="/practice?mode=FAVORITES">
                Study in Anki
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </header>
      )}

      {/* Search & Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <InputGroup className="h-10 w-full rounded-md border-border bg-surface-elevated shadow-2xs sm:max-w-md">
            <InputGroupAddon align="inline-start" className="pl-3">
              <Search className="text-muted-foreground" aria-hidden="true" />
            </InputGroupAddon>
            <InputGroupInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search saved questions or topics..."
              aria-label="Search favorite questions"
              className="h-full text-sm font-semibold"
            />
            {search && (
              <InputGroupAddon align="inline-end" className="pr-1">
                <InputGroupButton
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Clear search"
                  onClick={() => setSearch("")}
                >
                  <X aria-hidden="true" />
                </InputGroupButton>
              </InputGroupAddon>
            )}
          </InputGroup>

          {activeCategory && (
            <Button
              type="button"
              variant="outline"
              size="xs"
              className="h-8 rounded-md font-bold"
              onClick={() => setSelectedCode("ALL")}
            >
              Showing {activeCategory.name}
              <X data-icon="inline-end" aria-hidden="true" />
            </Button>
          )}
        </div>

        {embedded && (
          <div className="flex flex-wrap items-center gap-2">
            {items.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleToggleRevealAll}
                className="h-9 rounded-md px-3 text-xs font-extrabold"
              >
                {revealAll ? (
                  <>
                    <EyeOff data-icon="inline-start" aria-hidden="true" />
                    Hide Answers
                  </>
                ) : (
                  <>
                    <Eye data-icon="inline-start" aria-hidden="true" />
                    Show Answers
                  </>
                )}
              </Button>
            )}
            {onStartReview ? (
              <Button
                type="button"
                size="sm"
                disabled={items.length === 0}
                onClick={onStartReview}
                className="h-9 rounded-md px-3.5 text-xs font-extrabold"
              >
                Review Saved ({totalCount})
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Button>
            ) : (
              <Button
                asChild
                size="sm"
                className="h-9 rounded-md px-3.5 text-xs font-extrabold"
              >
                <Link href="/practice?mode=FAVORITES">
                  Study in Anki
                  <ArrowRight data-icon="inline-end" aria-hidden="true" />
                </Link>
              </Button>
            )}
          </div>
        )}
      </div>

      {/* States */}
      {loading ? (
        <div
          className="flex flex-col gap-3"
          role="status"
          aria-label="Loading favorites"
          aria-busy="true"
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-40 w-full rounded-lg bg-surface-elevated shadow-2xs"
            />
          ))}
        </div>
      ) : query.isError ? (
        <section className="flex flex-col items-center gap-3 rounded-lg border border-border bg-surface-elevated p-5 text-center shadow-2xs">
          <span className="flex size-11 items-center justify-center rounded-lg bg-warning-subtle text-warning">
            <Lock className="size-5" aria-hidden="true" />
          </span>
          <div className="flex max-w-md flex-col gap-1">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground">
              {isLocked
                ? "Favorites Paused During Exam"
                : "Could Not Load List"}
            </h2>
            <p className="text-sm font-medium text-muted-foreground">
              {query.error instanceof ApiError
                ? query.error.message
                : "Please refresh and try again."}
            </p>
          </div>
          {isLocked ? (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="h-9 rounded-md font-bold"
            >
              <Link href="/exams">
                Go to Live Exams
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          ) : (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 rounded-md font-bold"
              onClick={() => void query.refetch()}
            >
              Try Again
            </Button>
          )}
        </section>
      ) : items.length === 0 ? (
        <section className="flex flex-col items-center gap-3.5 rounded-lg border border-dashed border-border bg-surface-elevated p-5 text-center shadow-2xs">
          <span className="flex size-11 items-center justify-center rounded-lg bg-warning-subtle text-warning">
            <Star className="size-5" aria-hidden="true" />
          </span>
          <div className="flex max-w-md flex-col gap-1">
            <h2 className="font-display text-lg font-extrabold tracking-tight text-foreground">
              {debouncedSearch
                ? "No Matching Saved Questions"
                : "No Favorite Questions Yet"}
            </h2>
            <p className="text-sm leading-relaxed font-medium text-muted-foreground">
              {activeCategory
                ? `No saved questions in ${activeCategory.name} right now.`
                : "Tap the star icon on any question while taking an exam, practicing, or reading the Question Bank to keep it here."}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {debouncedSearch && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSearch("")}
                className="h-9 rounded-md font-bold"
              >
                Clear Search
              </Button>
            )}
            {activeCategory && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSelectedCode("ALL")}
                className="h-9 rounded-md font-bold"
              >
                Show All Categories
              </Button>
            )}
            <Button asChild size="sm" className="h-9 rounded-md font-extrabold">
              <Link href="/question-bank">
                Browse Question Bank
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </section>
      ) : (
        <>
          <div
            className={cn(
              "flex flex-col gap-3 transition-opacity duration-150",
              fetching && query.isPlaceholderData && "opacity-60"
            )}
          >
            {items.map((item, idx) => {
              const revealed =
                revealAll || revealedIds.includes(item.questionId)
              const serial =
                ((pagination?.page ?? 1) - 1) * (pagination?.pageSize ?? 12) +
                idx +
                1

              return (
                <article
                  key={item.questionId}
                  className="flex flex-col gap-3 rounded-lg border border-border bg-surface-elevated p-3.5 shadow-2xs transition-[background-color,border-color] duration-150 ease-out hover:border-primary/40 sm:p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-sm border border-primary/20 bg-accent px-2 text-xs font-extrabold text-accent-text tabular-nums">
                        {String(serial).padStart(2, "0")}
                      </span>
                      {item.subjectName && (
                        <Badge
                          variant="outline"
                          className="rounded-sm border-border bg-muted/45 px-2 py-0.5 text-xs font-bold text-foreground"
                        >
                          {item.subjectName}
                        </Badge>
                      )}
                      {item.topicName && (
                        <Badge
                          variant="outline"
                          className="max-w-48 truncate rounded-sm border-border bg-background px-2 py-0.5 text-xs font-bold text-muted-foreground"
                        >
                          {item.topicName}
                        </Badge>
                      )}
                      {item.isDue && (
                        <Badge className="rounded-sm border border-warning/30 bg-warning-subtle px-2 py-0.5 text-xs font-extrabold text-warning">
                          Due
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <AddToDeckButton
                        questionId={item.questionId}
                        initialDeckIds={item.deckIds}
                        showLabel
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => toggleReveal(item.questionId)}
                        className="h-8 rounded-md px-2.5 text-xs font-bold text-foreground"
                      >
                        {revealed ? (
                          <>
                            <EyeOff
                              data-icon="inline-start"
                              aria-hidden="true"
                            />
                            Hide
                          </>
                        ) : (
                          <>
                            <Eye data-icon="inline-start" aria-hidden="true" />
                            Answer
                          </>
                        )}
                      </Button>
                      <FavoriteQuestionButton
                        saved
                        onToggle={() => handleRemove(item.questionId)}
                      />
                    </div>
                  </div>

                  <h2 className="text-base leading-relaxed font-extrabold text-pretty wrap-anywhere text-foreground sm:text-lg">
                    {item.statement}
                  </h2>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {item.options.map((opt) => {
                      const isCorrectShown = revealed && opt.isCorrect
                      return (
                        <div
                          key={opt.optionKey}
                          className={cn(
                            "flex items-center gap-2.5 rounded-md border px-3 py-2.5 text-sm transition-colors sm:text-base",
                            isCorrectShown
                              ? "border-success/45 bg-success-subtle font-bold text-success"
                              : "border-border bg-muted/35 font-medium text-foreground"
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-7 shrink-0 items-center justify-center rounded-sm text-xs font-extrabold",
                              isCorrectShown
                                ? "bg-success text-success-subtle"
                                : "border border-border bg-surface-elevated text-foreground"
                            )}
                          >
                            {opt.optionKey}
                          </span>
                          <span className="flex-1 leading-snug text-pretty wrap-anywhere">
                            {opt.label}
                          </span>
                          {isCorrectShown && (
                            <CheckCircle2
                              className="size-4 shrink-0 text-success"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      )
                    })}
                  </div>

                  {revealed && item.explanation.trim().length > 0 && (
                    <div className="rounded-md border border-primary/20 bg-accent/45 p-3.5 text-sm leading-relaxed text-pretty wrap-anywhere text-foreground">
                      <span className="font-extrabold text-accent-text">
                        Explanation:{" "}
                      </span>
                      <SafeRichText as="span" content={item.explanation} />
                    </div>
                  )}
                </article>
              )
            })}
          </div>

          {pagination && pagination.totalPages > 1 && (
            <PaginationBar
              pagination={pagination}
              onPageChange={setPage}
              loading={fetching}
            />
          )}
        </>
      )}
    </div>
  )
}
