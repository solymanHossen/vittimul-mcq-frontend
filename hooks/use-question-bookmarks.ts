"use client"

import { useCallback, useMemo } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"

interface BookmarksPayload {
  bookmarkedIds: string[]
}

const EMPTY_IDS: string[] = []

export function useQuestionBookmarks(options?: { enabled?: boolean }) {
  const queryClient = useQueryClient()
  const enabled = options?.enabled ?? true

  const bookmarksQuery = useQuery({
    queryKey: queryKeys.reviews.bookmarks,
    queryFn: async ({ signal }) => {
      const res = await api.get<BookmarksPayload>(
        "/reviews?bookmarksOnly=1",
        { signal }
      )
      return Array.isArray(res.data?.bookmarkedIds)
        ? res.data.bookmarkedIds
        : []
    },
    enabled,
    staleTime: 2 * 60 * 1000,
  })

  const bookmarkedIds = bookmarksQuery.data ?? EMPTY_IDS
  const bookmarkedSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds])

  const isBookmarked = useCallback(
    (questionId: string) => bookmarkedSet.has(questionId),
    [bookmarkedSet]
  )

  const toggleMutation = useMutation({
    mutationFn: async (payload: {
      questionId: string
      isBookmarked?: boolean
    }) => {
      const res = await api.patch<{
        questionId: string
        isBookmarked: boolean
      }>("/reviews", payload)
      return res.data
    },
    onMutate: async ({ questionId, isBookmarked: explicit }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.reviews.bookmarks })
      const previous =
        queryClient.getQueryData<string[]>(queryKeys.reviews.bookmarks) ?? []
      const currentlySaved = previous.includes(questionId)
      const nextSaved =
        typeof explicit === "boolean" ? explicit : !currentlySaved
      const nextIds = nextSaved
        ? Array.from(new Set([...previous, questionId]))
        : previous.filter((id) => id !== questionId)

      queryClient.setQueryData<string[]>(queryKeys.reviews.bookmarks, nextIds)
      return { previous }
    },
    onSuccess: (data) => {
      queryClient.setQueryData<string[]>(
        queryKeys.reviews.bookmarks,
        (prev = []) =>
          data.isBookmarked
            ? Array.from(new Set([...prev, data.questionId]))
            : prev.filter((id) => id !== data.questionId)
      )
      void queryClient.invalidateQueries({
        queryKey: ["reviews", "deck"],
        refetchType: "inactive",
      })
      void queryClient.invalidateQueries({
        queryKey: queryKeys.favorites.all,
      })
      toast.success(
        data.isBookmarked
          ? "Saved to Favorites for later review"
          : "Removed from Favorites"
      )
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData<string[]>(
          queryKeys.reviews.bookmarks,
          context.previous
        )
      }
      toast.error(
        err instanceof ApiError ? err.message : "Could not update favorite."
      )
    },
  })

  const toggleBookmark = useCallback(
    (questionId: string, nextValue?: boolean) => {
      if (!questionId) return
      toggleMutation.mutate({ questionId, isBookmarked: nextValue })
    },
    [toggleMutation]
  )

  return {
    bookmarkedIds,
    bookmarkedSet,
    isBookmarked,
    toggleBookmark,
    isPending: toggleMutation.isPending,
  }
}
