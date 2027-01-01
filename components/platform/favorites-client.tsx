"use client"

import {
  CARD_SURFACE_CLASS,
  CARD_INTERACTIVE_CLASS,
} from "@/components/ui/card-styles"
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
import { EmptyState } from "@/components/ui/empty-state"
import {
  FilterField,
  FilterPopover,
  FilterSearchInput,
  FilterToolbar,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import type { FavoriteQuestionItem } from "@/types/study-deck"
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  FilterX,
  Lock,
  Star,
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
  const { categories, selectedCode, activeCategory, setSelectedCode } =
    useWorkspaceCategory()
  const { toggleBookmark } = useQuestionBookmarks({ enabled: false })

  const [search, setSearch] = useState("")
  const [filtersOpen, setFiltersOpen] = useState(false)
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

  const activeFacetCount = activeCategory ? 1 : 0

  const activeChips: ActiveFilterChip[] = []
  if (activeCategory) {
    activeChips.push({
      key: "category",
      label: `Category: ${activeCategory.name}`,
      onClear: () => setSelectedCode("ALL"),
    })
  }
  if (debouncedSearch) {
    activeChips.push({
      key: "search",
      label: `Search: "${debouncedSearch}"`,
      onClear: () => setSearch(""),
    })
  }

  const resetAllFilters = () => {
    setSearch("")
    setSelectedCode("ALL")
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      {!embedded && <h1 className="sr-only">Favorites</h1>}

      {/* Unified Search, Filter & Action Toolbar */}
      <FilterToolbar
        aria-label="Filter saved questions"
        chips={activeChips}
        onResetAll={resetAllFilters}
      >
        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-2xl">
          <FilterSearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search saved questions or topics..."
            ariaLabel="Search favorite questions"
          />

          {categories.length > 0 && (
            <FilterPopover
              open={filtersOpen}
              onOpenChange={setFiltersOpen}
              activeCount={activeFacetCount}
              title="Filter Saved Questions"
              onClear={() => setSelectedCode("ALL")}
            >
              <FilterField label="Category">
                <Select
                  value={selectedCode || "ALL"}
                  onValueChange={setSelectedCode}
                >
                  <SelectTrigger
                    aria-label="Filter by category"
                    className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                  >
                    <SelectValue placeholder="All Categories" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="ALL">All Categories</SelectItem>
                      {categories.map((cat) => (
                        <SelectItem key={cat.id} value={cat.code}>
                          {cat.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </FilterField>
            </FilterPopover>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {items.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleToggleRevealAll}
              className="h-11 rounded-md px-4 text-sm font-extrabold sm:text-base"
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

          {embedded && onStartReview ? (
            <Button
              type="button"
              size="sm"
              disabled={items.length === 0}
              onClick={onStartReview}
              className="h-11 rounded-md px-5 text-sm font-extrabold sm:text-base"
            >
              Review Saved ({totalCount})
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Button>
          ) : (
            <Button
              asChild
              size="sm"
              className="h-11 rounded-md px-5 text-sm font-extrabold sm:text-base"
            >
              <Link href="/practice?mode=FAVORITES">
                Study in Anki
                <ArrowRight data-icon="inline-end" aria-hidden="true" />
              </Link>
            </Button>
          )}
        </div>
      </FilterToolbar>

      {/* States */}
      {loading ? (
        <div
          className="flex flex-col gap-4"
          role="status"
          aria-label="Loading favorites"
          aria-busy="true"
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-48 w-full rounded-lg bg-surface-elevated shadow-2xs"
            />
          ))}
        </div>
      ) : query.isError ? (
        <section
          className={cn(
            CARD_SURFACE_CLASS,
            "flex flex-col items-center gap-4 p-4 text-center sm:p-8"
          )}
        >
          <span className="flex size-12 items-center justify-center rounded-lg bg-warning-subtle text-warning">
            <Lock className="size-6" aria-hidden="true" />
          </span>
          <div className="flex max-w-md flex-col gap-1.5">
            <h2 className="font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
              {isLocked
                ? "Favorites Paused During Exam"
                : "Could Not Load List"}
            </h2>
            <p className="text-sm font-semibold text-muted-foreground sm:text-base">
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
              className="h-11 rounded-md px-5 text-sm font-extrabold sm:text-base"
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
              className="h-11 rounded-md px-5 text-sm font-extrabold sm:text-base"
              onClick={() => void query.refetch()}
            >
              Try Again
            </Button>
          )}
        </section>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Star aria-hidden="true" />}
          title={
            debouncedSearch
              ? "No Matching Saved Questions"
              : "No Favorite Questions Yet"
          }
          description={
            activeCategory
              ? `No saved questions in ${activeCategory.name} right now.`
              : "Tap the star icon on any question while taking an exam, practicing, or reading the Question Bank to keep it here."
          }
          action={
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {activeChips.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={resetAllFilters}
                  className="h-10 rounded-md px-4 text-sm font-extrabold"
                >
                  <FilterX data-icon="inline-start" aria-hidden="true" />
                  Reset Filters
                </Button>
              )}
              <Button
                asChild
                size="sm"
                className="h-10 rounded-md px-4 text-sm font-extrabold"
              >
                <Link href="/question-bank">
                  Browse Question Bank
                  <ArrowRight data-icon="inline-end" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          }
        />
      ) : (
        <>
          <div
            className={cn(
              "flex flex-col gap-4 transition-opacity duration-150",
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
                  className={cn(
                    CARD_SURFACE_CLASS,
                    CARD_INTERACTIVE_CLASS,
                    "flex flex-col gap-4 p-4 ease-out sm:p-5"
                  )}
                >
                  <div className="flex w-full flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-sm border border-primary/20 bg-accent px-2.5 text-sm font-extrabold text-accent-text tabular-nums">
                        {String(serial).padStart(2, "0")}
                      </span>
                      {item.subjectName && (
                        <Badge
                          variant="outline"
                          className="rounded-sm border-border bg-muted/45 px-2.5 py-0.5 text-xs font-extrabold text-foreground sm:text-sm"
                        >
                          {item.subjectName}
                        </Badge>
                      )}
                      {item.topicName && (
                        <Badge
                          variant="outline"
                          className="max-w-56 truncate rounded-sm border-border bg-background px-2.5 py-0.5 text-xs font-bold text-muted-foreground sm:text-sm"
                        >
                          {item.topicName}
                        </Badge>
                      )}
                      {item.isDue && (
                        <Badge className="rounded-sm border border-warning/30 bg-warning-subtle px-2.5 py-0.5 text-xs font-extrabold text-warning sm:text-sm">
                          Due
                        </Badge>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <AddToDeckButton
                        questionId={item.questionId}
                        initialDeckIds={item.deckIds}
                        showLabel
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => toggleReveal(item.questionId)}
                        className="h-9 rounded-md px-3 text-sm font-extrabold text-foreground"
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

                  <h2 className="font-display text-xl leading-relaxed font-extrabold tracking-tight text-pretty wrap-anywhere text-foreground sm:text-2xl">
                    {item.statement}
                  </h2>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {item.options.map((opt) => {
                      const isCorrectShown = revealed && opt.isCorrect
                      return (
                        <div
                          key={opt.optionKey}
                          className={cn(
                            "flex items-center gap-3 rounded-md border px-4 py-3 text-sm transition-colors sm:text-base",
                            isCorrectShown
                              ? "border-success/45 bg-success-subtle font-extrabold text-success"
                              : "border-border bg-muted/35 font-semibold text-foreground"
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-8 shrink-0 items-center justify-center rounded-sm text-sm font-extrabold",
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
                              className="size-5 shrink-0 text-success"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      )
                    })}
                  </div>

                  {revealed && item.explanation.trim().length > 0 && (
                    <div className="rounded-md border border-primary/20 bg-accent/45 p-4 text-sm leading-relaxed text-pretty wrap-anywhere text-foreground sm:text-base">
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
