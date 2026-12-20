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
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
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

export function FavoritesClient() {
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
    <div className="mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-6">
      {/* Clean Header */}
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Favorites
          </h1>
          {!loading && !query.isError && (
            <span className="inline-flex items-center gap-1 rounded-full bg-warning-subtle px-3 py-1 text-xs font-semibold text-warning tabular-nums">
              <Star className="size-3 fill-current" aria-hidden="true" />
              {totalCount}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {items.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              onClick={handleToggleRevealAll}
              className="h-10 rounded-full px-4 text-sm font-medium"
            >
              {revealAll ? (
                <>
                  <EyeOff className="size-4" aria-hidden="true" />
                  Hide Answers
                </>
              ) : (
                <>
                  <Eye className="size-4" aria-hidden="true" />
                  Show Answers
                </>
              )}
            </Button>
          )}
          <Button
            asChild
            className="h-10 rounded-full px-5 text-sm font-medium shadow-sm transition-[background-color,border-color,color,box-shadow] duration-150 ease-out hover:shadow-md"
          >
            <Link href="/practice?mode=FAVORITES">
              Study in Anki
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </header>

      {/* Search Bar */}
      <div className="relative w-full sm:max-w-md">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search saved questions or topics..."
          aria-label="Search favorite questions"
          className="h-11 rounded-full border-0 bg-card pr-10 pl-11 shadow-sm transition-shadow focus-visible:shadow-md"
        />
        {search && (
          <button
            type="button"
            aria-label="Clear search"
            onClick={() => setSearch("")}
            className="absolute top-1/2 right-3 flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      {/* States */}
      {loading ? (
        <div className="flex flex-col gap-4" aria-label="Loading favorites">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full rounded-3xl" />
          ))}
        </div>
      ) : query.isError ? (
        <section className="flex flex-col items-center gap-4 rounded-3xl bg-card p-10 text-center shadow-sm">
          <span className="flex size-14 items-center justify-center rounded-full bg-warning-subtle text-warning">
            <Lock className="size-6" aria-hidden="true" />
          </span>
          <h2 className="text-xl font-semibold text-foreground">
            {isLocked ? "Favorites Paused During Exam" : "Could Not Load List"}
          </h2>
          <p className="max-w-md text-sm text-muted-foreground">
            {query.error instanceof ApiError
              ? query.error.message
              : "Please refresh and try again."}
          </p>
        </section>
      ) : items.length === 0 ? (
        <section className="flex flex-col items-center gap-5 rounded-3xl bg-linear-to-br from-card via-card to-warning/[0.06] p-10 text-center shadow-sm sm:p-12">
          <span className="flex size-16 items-center justify-center rounded-full bg-warning-subtle text-warning">
            <Star className="size-7" aria-hidden="true" />
          </span>
          <div className="flex max-w-md flex-col gap-1.5">
            <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {debouncedSearch
                ? "No Matching Saved Questions"
                : "No Favorite Questions Yet"}
            </h2>
            <p className="text-[15px] leading-relaxed text-muted-foreground">
              {activeCategory
                ? `No saved questions in ${activeCategory.name} right now.`
                : "Tap the star icon on any question while taking an exam, practicing, or reading the Question Bank to keep it here."}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {activeCategory && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => setSelectedCode("ALL")}
                className="h-10 rounded-full px-5"
              >
                Show All Categories
              </Button>
            )}
            <Button asChild className="h-10 rounded-full px-5">
              <Link href="/question-bank">
                Browse Question Bank
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </section>
      ) : (
        <>
          <div
            className={cn(
              "flex flex-col gap-4 transition-opacity duration-200",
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
                  className="flex flex-col gap-4 rounded-3xl bg-linear-to-br from-card via-card to-primary/[0.03] p-5 shadow-sm transition-shadow hover:shadow-md sm:p-7"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-primary/12 px-2.5 text-xs font-semibold text-primary tabular-nums">
                        {String(serial).padStart(2, "0")}
                      </span>
                      {item.subjectName && (
                        <span className="rounded-full bg-secondary/75 px-3 py-0.5 text-xs font-medium text-muted-foreground">
                          {item.subjectName}
                        </span>
                      )}
                      {item.topicName && (
                        <span className="max-w-[200px] truncate rounded-full bg-secondary/55 px-3 py-0.5 text-xs font-medium text-muted-foreground">
                          {item.topicName}
                        </span>
                      )}
                      {item.isDue && (
                        <span className="rounded-full bg-primary/12 px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                          Due
                        </span>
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
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleReveal(item.questionId)}
                        className="h-8 rounded-full px-3 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
                      >
                        {revealed ? (
                          <>
                            <EyeOff className="size-3.5" aria-hidden="true" />
                            Hide
                          </>
                        ) : (
                          <>
                            <Eye className="size-3.5" aria-hidden="true" />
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

                  <h2 className="leading-relaxed wrap-anywhere text-pretty text-lg leading-relaxed font-medium text-foreground sm:text-[20px]">
                    {item.statement}
                  </h2>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
                    {item.options.map((opt) => {
                      const isCorrectShown = revealed && opt.isCorrect
                      return (
                        <div
                          key={opt.optionKey}
                          className={cn(
                            "flex items-center gap-3 rounded-2xl px-4 py-3 text-[15px] transition-colors sm:text-base",
                            isCorrectShown
                              ? "bg-success-subtle font-medium text-success shadow-2xs"
                              : "bg-secondary/50 text-foreground"
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                              isCorrectShown
                                ? "bg-success text-success-subtle"
                                : "bg-card text-foreground shadow-2xs"
                            )}
                          >
                            {opt.optionKey}
                          </span>
                          <span className="leading-relaxed wrap-anywhere text-pretty flex-1 leading-snug">
                            {opt.label}
                          </span>
                          {isCorrectShown && (
                            <CheckCircle2
                              className="size-4.5 shrink-0 text-success"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      )
                    })}
                  </div>

                  {revealed && item.explanation.trim().length > 0 && (
                    <div className="leading-relaxed wrap-anywhere text-pretty rounded-2xl bg-secondary/55 p-4 text-[15px] leading-relaxed text-muted-foreground sm:p-5">
                      <SafeRichText as="p" content={item.explanation} />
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
