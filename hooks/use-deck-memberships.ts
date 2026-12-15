"use client"

import { useCallback } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"

export interface MiniDeck {
  id: string
  name: string
  accentColor: string
  iconKey: string
  totalCards: number
}

export interface DeckMembershipsPayload {
  decks: MiniDeck[]
  memberships: Record<string, string[]>
}

const EMPTY_PAYLOAD: DeckMembershipsPayload = { decks: [], memberships: {} }

export function useDeckMemberships(options?: { enabled?: boolean }) {
  const queryClient = useQueryClient()
  const enabled = options?.enabled ?? false

  const query = useQuery({
    queryKey: queryKeys.decks.memberships,
    queryFn: async ({ signal }) => {
      const res = await api.get<DeckMembershipsPayload>(
        "/decks?membershipsOnly=1",
        { signal }
      )
      return res.data ?? EMPTY_PAYLOAD
    },
    enabled,
    staleTime: 2 * 60 * 1000,
  })

  const data = query.data ?? EMPTY_PAYLOAD

  const toggleMutation = useMutation({
    mutationFn: async (payload: {
      deckId: string
      questionId: string
      remove: boolean
    }) => {
      const res = await api.post<{
        deckId: string
        questionId: string
        added: boolean
      }>(`/decks/${encodeURIComponent(payload.deckId)}/cards`, {
        mode: "QUESTION",
        questionId: payload.questionId,
        remove: payload.remove,
      })
      return { ...res.data, message: res.message }
    },
    onMutate: async ({ deckId, questionId, remove }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.decks.memberships })
      const previous =
        queryClient.getQueryData<DeckMembershipsPayload>(
          queryKeys.decks.memberships
        ) ?? EMPTY_PAYLOAD

      const currentIds = previous.memberships[questionId] ?? []
      const nextIds = remove
        ? currentIds.filter((id) => id !== deckId)
        : Array.from(new Set([...currentIds, deckId]))

      const nextDecks = previous.decks.map((d) =>
        d.id === deckId
          ? { ...d, totalCards: Math.max(0, d.totalCards + (remove ? -1 : 1)) }
          : d
      )

      queryClient.setQueryData<DeckMembershipsPayload>(
        queryKeys.decks.memberships,
        {
          decks: nextDecks,
          memberships: { ...previous.memberships, [questionId]: nextIds },
        }
      )
      return { previous }
    },
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ["decks", "list"] })
      void queryClient.invalidateQueries({ queryKey: ["decks", "detail"] })
      void queryClient.invalidateQueries({ queryKey: queryKeys.favorites.all })
      toast.success(
        res.message ||
          (res.added ? "Added to Anki deck" : "Removed from Anki deck")
      )
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.previous) {
        queryClient.setQueryData(queryKeys.decks.memberships, ctx.previous)
      }
      toast.error(err instanceof ApiError ? err.message : "Could not update deck.")
    },
  })

  const quickCreateMutation = useMutation({
    mutationFn: async (payload: {
      name: string
      questionId: string
      categoryId?: string | null
    }) => {
      const created = await api.post<{
        deck: {
          id: string
          name: string
          accentColor: string
          iconKey: string
        }
      }>("/decks", {
        name: payload.name,
        categoryId: payload.categoryId ?? null,
      })
      const deck = created.data.deck
      await api.post(`/decks/${encodeURIComponent(deck.id)}/cards`, {
        mode: "QUESTION",
        questionId: payload.questionId,
      })
      return { deck, questionId: payload.questionId }
    },
    onSuccess: ({ deck, questionId }) => {
      queryClient.setQueryData<DeckMembershipsPayload>(
        queryKeys.decks.memberships,
        (prev = EMPTY_PAYLOAD) => ({
          decks: [{ ...deck, totalCards: 1 }, ...prev.decks],
          memberships: {
            ...prev.memberships,
            [questionId]: Array.from(
              new Set([...(prev.memberships[questionId] ?? []), deck.id])
            ),
          },
        })
      )
      void queryClient.invalidateQueries({ queryKey: ["decks", "list"] })
      void queryClient.invalidateQueries({ queryKey: queryKeys.favorites.all })
      toast.success(`Created "${deck.name}" and added question`)
    },
    onError: (err) => {
      toast.error(err instanceof ApiError ? err.message : "Could not create deck.")
    },
  })

  const getDeckIdsForQuestion = useCallback(
    (questionId: string) => data.memberships[questionId] ?? [],
    [data.memberships]
  )

  return {
    decks: data.decks,
    isLoading: query.isLoading,
    getDeckIdsForQuestion,
    toggleQuestionInDeck: (
      deckId: string,
      questionId: string,
      remove: boolean
    ) => toggleMutation.mutate({ deckId, questionId, remove }),
    quickCreateAndAdd: (
      name: string,
      questionId: string,
      categoryId?: string | null
    ) => quickCreateMutation.mutateAsync({ name, questionId, categoryId }),
    isBusy: toggleMutation.isPending || quickCreateMutation.isPending,
  }
}
