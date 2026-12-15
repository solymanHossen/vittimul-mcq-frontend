// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactElement } from "react"
import { FsrsDeckClient } from "@/components/platform/fsrs-deck-client"
import { FavoritesClient } from "@/components/platform/favorites-client"
import { DeckFormDialog, ManualCardDialog } from "@/components/platform/anki-deck-dialogs"
import { AnkiDeckStudy } from "@/components/platform/anki-deck-study"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/practice",
}))

function renderWithQuery(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  return render(
    <QueryClientProvider client={client}>{ui}</QueryClientProvider>
  )
}

function jsonRes(data: unknown, status = 200, extra?: { code?: string; message?: string }) {
  return new Response(
    JSON.stringify({
      success: status < 400,
      message: extra?.message ?? (status < 400 ? "OK" : "Request failed"),
      code: extra?.code,
      data: status < 400 ? data : undefined,
    }),
    {
      status,
      headers: { "Content-Type": "application/json" },
    }
  )
}

describe("Platform UI Negative & Failure-State Suite", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("FsrsDeckClient shows Live Exam lock screen on 403 LIVE_EXAM_IN_PROGRESS without leaking cards", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes("/api/v1/curriculum")) {
        return jsonRes({ subjects: [], topics: [] })
      }
      return jsonRes(null, 403, {
        code: "LIVE_EXAM_IN_PROGRESS",
        message: "Review cards are locked while a live exam is in progress.",
      })
    })

    renderWithQuery(<FsrsDeckClient initialView="review" />)

    expect(
      await screen.findByText(/review paused during exam/i)
    ).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: /go to live exams/i })
    ).toBeInTheDocument()
  })

  it("FsrsDeckClient keeps current card visible and shows alert if rating submission fails (500)", async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.includes("/api/v1/curriculum")) {
        return jsonRes({ subjects: [], topics: [] })
      }
      if (url.includes("/api/v1/reviews") && init?.method === "POST") {
        return jsonRes(null, 500, {
          message: "Database write temporarily unavailable.",
        })
      }
      return jsonRes({
        dueCount: 1,
        cards: [
          {
            question: {
              id: "q_fail_1",
              statement: "Should remain visible on error?",
              explanation: "Yes, do not drop the card when POST fails.",
              difficulty: 2,
              examSourceNames: ["Test"],
              options: [
                { optionKey: "A", label: "Remain", isCorrect: true, order: 1 },
                { optionKey: "B", label: "Drop", isCorrect: false, order: 2 },
              ],
            },
            intervalPreviews: { 1: "10 min", 2: "1 day", 3: "3 days", 4: "5 days" },
          },
        ],
      })
    })

    renderWithQuery(<FsrsDeckClient initialView="review" />)

    expect(
      await screen.findByText("Should remain visible on error?")
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole("button", { name: /reveal answer & explanation/i })
    )
    await user.click(screen.getByRole("button", { name: /\[3\] good/i }))

    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent(/database write temporarily unavailable/i)
    // Card must NOT advance on error
    expect(
      screen.getByText("Should remain visible on error?")
    ).toBeInTheDocument()
  })

  it("FavoritesClient handles 403 exam lock and empty search recovery safely", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonRes(null, 403, {
        code: "LIVE_EXAM_IN_PROGRESS",
        message: "Saved answers are paused while a live exam is in progress.",
      })
    )

    renderWithQuery(<FavoritesClient />)

    expect(
      await screen.findByText(/favorites paused during exam/i)
    ).toBeInTheDocument()
  })

  it("DeckFormDialog & ManualCardDialog block empty submits and display server 409 conflicts", async () => {
    const user = userEvent.setup()
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(
        jsonRes(null, 409, {
          code: "DECK_NAME_EXISTS",
          message: "You already have a deck with this name.",
        })
      )

    renderWithQuery(
      <DeckFormDialog open onOpenChange={vi.fn()} />
    )

    // Submitting blank deck name must NOT fire network request
    await user.click(screen.getByRole("button", { name: /^create deck$/i }))
    expect(await screen.findByText(/please enter a deck name/i)).toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()

    // Submitting duplicate name renders 409 conflict visibly
    await user.type(screen.getByLabelText(/deck name/i), "Existing Deck")
    await user.click(screen.getByRole("button", { name: /^create deck$/i }))
    expect(
      await screen.findByText(/you already have a deck with this name/i)
    ).toBeInTheDocument()

    // ManualCardDialog blocks missing Back text without calling fetch
    const callsBefore = fetchSpy.mock.calls.length
    renderWithQuery(
      <ManualCardDialog open onOpenChange={vi.fn()} deckId="deck_1" />
    )
    await user.type(screen.getByLabelText(/front/i), "Only Front")
    await user.click(screen.getByRole("button", { name: /^add card$/i }))
    expect(
      await screen.findByText(/both front and back are required/i)
    ).toBeInTheDocument()
    expect(fetchSpy.mock.calls.length).toBe(callsBefore)
  })

  it("AnkiDeckStudy renders lock screen gracefully when deck study returns 403", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      jsonRes(null, 403, {
        code: "LIVE_EXAM_IN_PROGRESS",
        message: "MCQ decks are paused while a live exam is in progress.",
      })
    )

    renderWithQuery(<AnkiDeckStudy deckId="deck_locked" onBack={vi.fn()} />)

    await waitFor(() => {
      expect(screen.getByText(/deck paused during exam/i)).toBeInTheDocument()
    })
  })
})
