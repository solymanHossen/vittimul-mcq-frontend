import { QueryClient } from "@tanstack/react-query"
import { ApiError } from "@/lib/api"

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60 * 1000,
        gcTime: 10 * 60 * 1000,
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
        retry: (failureCount, error) => {
          if (
            error instanceof ApiError &&
            (error.statusCode === 400 ||
              error.statusCode === 401 ||
              error.statusCode === 403 ||
              error.statusCode === 404)
          ) {
            return false
          }
          return failureCount < 1
        },
      },
      mutations: {
        retry: 0,
      },
    },
  })
}

export const queryKeys = {
  categories: ["categories"] as const,
  workspaceSummary: (shell = false, track?: string, days?: number) =>
    [
      "workspace-summary",
      shell ? "shell" : "full",
      ...(track ? [track] : []),
      ...(days && days !== 7 ? [days] : []),
    ] as const,
  exams: {
    all: ["exams"] as const,
    list: (params: {
      category?: string
      status?: string
      attemptStatus?: string
      q?: string
      page?: number
      pageSize?: number
    }) => ["exams", "list", params] as const,
  },
  archive: {
    all: ["archive"] as const,
    list: (params: Record<string, unknown>) =>
      ["archive", "list", params] as const,
    detail: (examId: string) => ["archive", "detail", examId] as const,
  },
  authSessions: ["auth", "sessions"] as const,
  attempts: {
    all: ["attempts"] as const,
  },
  reviews: {
    all: ["reviews"] as const,
    deck: (params: { category?: string; mode?: string; subjectId?: string }) =>
      ["reviews", "deck", params] as const,
    bookmarks: ["reviews", "bookmarks"] as const,
  },
  decks: {
    all: ["decks"] as const,
    list: (category?: string) => ["decks", "list", category || "ALL"] as const,
    detail: (deckId: string, params?: { view?: string; q?: string }) =>
      ["decks", "detail", deckId, params ?? {}] as const,
    memberships: ["decks", "memberships"] as const,
    overview: (includeCards = false) =>
      ["decks", "overview", includeCards ? "cards" : "stats"] as const,
  },
  favorites: {
    all: ["favorites"] as const,
    list: (params: {
      category?: string
      q?: string
      page?: number
      pageSize?: number
    }) => ["favorites", "list", params] as const,
  },
  curriculum: {
    all: ["curriculum"] as const,
    list: (params: {
      q?: string
      examId?: string
      subjectId?: string
      page?: number
      pageSize?: number
    }) => ["curriculum", "list", params] as const,
  },
  questionBank: {
    all: ["question-bank"] as const,
    list: (params: {
      category?: string
      folderId?: string
      q?: string
      page?: number
      pageSize?: number
    }) => ["question-bank", "list", params] as const,
    paper: (paperId: string) => ["question-bank", "paper", paperId] as const,
  },
  messages: {
    all: ["messages"] as const,
    list: (params: { q?: string; page?: number; pageSize?: number }) =>
      ["messages", "list", params] as const,
  },
  notifications: {
    all: ["notifications"] as const,
    summary: ["notifications", "summary"] as const,
    list: (params: { filter?: string; category?: string; limit?: number }) =>
      ["notifications", "list", params] as const,
  },
  community: {
    all: ["community"] as const,
  },
  leaderboard: {
    all: ["leaderboard"] as const,
  },
  challenges: {
    all: ["challenges"] as const,
  },
  quest: {
    all: ["quest"] as const,
    overview: (params: { subjectId?: string | null; category?: string }) =>
      ["quest", "overview", params.subjectId ?? "HUB", params.category ?? "ALL"] as const,
  },
  mnemonics: {
    all: ["mnemonics"] as const,
  },
  aiTutor: {
    all: ["ai-tutor"] as const,
  },
  plans: {
    all: ["plans"] as const,
    catalog: ["plans", "catalog"] as const,
    subscription: (params?: { page?: number; pageSize?: number }) =>
      ["plans", "subscription", params ?? {}] as const,
  },
  routine: {
    all: ["routine"] as const,
    list: (params: Record<string, unknown>) =>
      ["routine", "list", params] as const,
  },
  mistakes: {
    all: ["mistakes"] as const,
    list: (params: Record<string, unknown>) =>
      ["mistakes", "list", params] as const,
  },
  results: {
    all: ["results"] as const,
    list: (params: Record<string, unknown>) =>
      ["results", "list", params] as const,
  },
  studyResources: {
    all: ["study-resources"] as const,
    list: (params: Record<string, unknown>) =>
      ["study-resources", "list", params] as const,
  },
  knowledge: {
    all: ["knowledge"] as const,
    list: (params: Record<string, unknown>) =>
      ["knowledge", "list", params] as const,
  },
  readStatus: {
    all: ["read-status"] as const,
    type: (entityType: string) => ["read-status", entityType] as const,
  },
  preparation: {
    all: ["preparation"] as const,
    keys: ["preparation", "keys"] as const,
    list: (params: {
      kind?: string
      status?: string
      pinnedOnly?: boolean
      q?: string
      page?: number
    }) => ["preparation", "list", params] as const,
  },
  smartSearch: (q: string, scope: string) =>
    ["smart-search", q, scope] as const,
  admin: {
    all: ["admin"] as const,
    users: (params: { q?: string; page?: number; pageSize?: number }) =>
      ["admin", "users", params] as const,
    billingPlans: ["admin", "billing", "plans"] as const,
    billingPayments: (params: {
      status?: string
      q?: string
      page?: number
      pageSize?: number
    }) => ["admin", "billing", "payments", params] as const,
    archive: (params: { status?: string; q?: string }) =>
      ["admin", "archive", params] as const,
    archiveHistory: (examId: string) =>
      ["admin", "archive", "history", examId] as const,
  },
} as const
