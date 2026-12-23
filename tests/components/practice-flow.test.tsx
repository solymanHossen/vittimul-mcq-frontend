// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactElement } from "react"
import { FsrsDeckClient } from "@/components/platform/fsrs-deck-client"
import { AnkiDeckStudy } from "@/components/platform/anki-deck-study"
import type { StudyDeckCardItem, StudyDeckSummary } from "@/types/study-deck"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/practice",
}))

function jsonRes(data: unknown, status = 200, message = "OK") {
  return new Response(
    JSON.stringify({
      success: status < 400,
      message,
      data: status < 400 ? data : undefined,
    }),
    {
      status,
      headers: { "Content-Type": "application/json" },
    }
  )
}

function renderWithQuery(ui: ReactElement) {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

const englishDeck: StudyDeckSummary = {
  id: "english",
  name: "English Grammar",
  description: "Tenses and grammar",
  accentColor: "#0284c7",
  iconKey: "book-open",
  categoryId: null,
  categoryName: null,
  categoryCode: null,
  totalCards: 4,
  newCount: 1,
  learningCount: 0,
  dueCount: 1,
  updatedAt: "2026-12-23T00:00:00.000Z",
}
const scienceDeck: StudyDeckSummary = {
  ...englishDeck,
  id: "science",
  name: "General Science",
  description: "Physics and biology",
  totalCards: 6,
  newCount: 0,
  dueCount: 0,
}
const manualCard: StudyDeckCardItem = {
  id: "manual_1",
  deckId: "english",
  kind: "CUSTOM",
  questionId: null,
  front: "Recall an English tense",
  back: "Present perfect",
  note: "Use have or has before the past participle.",
  repetitions: 0,
  intervalDays: 0,
  mistakeCount: 0,
  nextReviewAtMs: 0,
  lastReviewedAtMs: null,
  cardState: "NEW",
  intervalPreviews: { 1: "10 min", 2: "1 day", 3: "3 days", 4: "5 days" },
  isBookmarked: false,
  question: null,
}

function reviewCard(id: string, statement: string) {
  return {
    question: {
      id,
      statement,
      explanation: `${statement} explanation`,
      difficulty: 2,
      examSourceNames: ["Practice"],
      options: [
        { optionKey: "A", label: "First answer", isCorrect: true, order: 1 },
        { optionKey: "B", label: "Second answer", isCorrect: false, order: 2 },
      ],
    },
    cardState: "DUE",
    intervalPreviews: { 1: "10 min", 2: "1 day", 3: "3 days", 4: "5 days" },
  }
}
function reviewPayload(cards: ReturnType<typeof reviewCard>[]) {
  return {
    cards,
    dueCount: cards.length,
    counts: {
      today: cards.length,
      due: cards.length,
      mistakes: 1,
      favorites: 0,
      new: 0,
    },
  }
}
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

async function revealGlobalAnswer(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    screen.getByRole("button", { name: /reveal answer & explanation/i })
  )
}

describe("Practice page flows", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })
  afterEach(cleanup)

  it("shows real deck totals, filters the library, and starts the selected deck study", async () => {
    const user = userEvent.setup()
    const requests: string[] = []
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input)
      requests.push(url)
      if (url.includes("/api/v1/decks/english?view=study"))
        return jsonRes({ deck: englishDeck, cards: [manualCard] })
      if (url.endsWith("/api/v1/decks"))
        return jsonRes({ decks: [englishDeck, scienceDeck] })
      if (url.includes("/api/v1/reviews"))
        return jsonRes(
          reviewPayload([
            reviewCard("q1", "Daily question"),
            reviewCard("q2", "Another daily question"),
          ])
        )
      return jsonRes({ subjects: [] })
    })
    renderWithQuery(<FsrsDeckClient />)

    expect(
      await screen.findByRole("heading", { name: "English Grammar" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "General Science" })
    ).toBeInTheDocument()
    expect(
      within(screen.getByRole("region", { name: "Daily review" })).getByText(
        "10"
      )
    ).toBeInTheDocument()
    const search = screen.getByRole("textbox", {
      name: "Search your Anki decks",
    })
    await user.type(search, "english")
    expect(
      screen.queryByRole("heading", { name: "General Science" })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "English Grammar" })
    ).toBeInTheDocument()
    await user.clear(search)
    expect(
      screen.getByRole("heading", { name: "General Science" })
    ).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Study (2)" }))
    expect(
      await screen.findByRole("heading", { name: manualCard.front })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Show Answer" })
    ).toBeInTheDocument()
    expect(
      requests.some((url) => url.includes("/decks/english?view=study"))
    ).toBe(true)
  })

  it("requests Mistakes and hides the previous question while that queue is loading", async () => {
    const user = userEvent.setup()
    const pending = deferred<Response>()
    const requests: string[] = []
    const ratings: unknown[] = []
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input)
      requests.push(url)
      if (url.includes("/api/v1/reviews") && init?.method === "POST") {
        ratings.push(JSON.parse(String(init.body)))
        return jsonRes({})
      }
      if (url.includes("mode=MISTAKES")) return pending.promise
      if (url.includes("/api/v1/reviews"))
        return jsonRes(
          reviewPayload([reviewCard("original", "Original review question")])
        )
      return jsonRes({ subjects: [] })
    })
    renderWithQuery(<FsrsDeckClient initialView="review" />)

    expect(
      await screen.findByRole("heading", { name: "Original review question" })
    ).toBeInTheDocument()
    await user.click(screen.getByRole("radio", { name: /^Mistakes/ }))
    expect(
      await screen.findByRole("status", { name: "Loading review deck" })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("heading", { name: "Original review question" })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: /reveal answer & explanation/i })
    ).not.toBeInTheDocument()
    fireEvent.keyDown(window, { key: " ", code: "Space" })
    fireEvent.keyDown(window, { key: "3", code: "Digit3" })
    expect(ratings).toHaveLength(0)

    pending.resolve(
      jsonRes(reviewPayload([reviewCard("mistake", "Mistake review question")]))
    )
    expect(
      await screen.findByRole("heading", { name: "Mistake review question" })
    ).toBeInTheDocument()
    expect(requests.some((url) => url.includes("/reviews?mode=MISTAKES"))).toBe(
      true
    )
  })

  it("requeues Again cards and completes the queue only after subsequent ratings", async () => {
    const user = userEvent.setup()
    const ratings: Array<{ questionId: string; rating: number }> = []
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.includes("/api/v1/reviews") && init?.method === "POST") {
        ratings.push(JSON.parse(String(init.body)))
        return jsonRes({}, 201)
      }
      if (url.includes("/api/v1/reviews"))
        return jsonRes(
          reviewPayload([
            reviewCard("q1", "First review question"),
            reviewCard("q2", "Second review question"),
          ])
        )
      return jsonRes({ subjects: [] })
    })
    renderWithQuery(<FsrsDeckClient initialView="review" />)

    expect(
      await screen.findByRole("heading", { name: "First review question" })
    ).toBeInTheDocument()
    await revealGlobalAnswer(user)
    await user.click(screen.getByRole("button", { name: /\[1\] Again/i }))
    expect(
      await screen.findByRole("heading", { name: "Second review question" })
    ).toBeInTheDocument()
    await revealGlobalAnswer(user)
    await user.click(screen.getByRole("button", { name: /\[3\] Good/i }))
    expect(
      await screen.findByRole("heading", { name: "First review question" })
    ).toBeInTheDocument()
    expect(
      screen.queryByText("All Due Cards Reviewed!")
    ).not.toBeInTheDocument()
    await revealGlobalAnswer(user)
    await user.click(screen.getByRole("button", { name: /\[3\] Good/i }))
    expect(
      await screen.findByText("All Due Cards Reviewed!")
    ).toBeInTheDocument()
    expect(ratings).toEqual([
      { questionId: "q1", rating: 1 },
      { questionId: "q2", rating: 3 },
      { questionId: "q1", rating: 3 },
    ])
  })

  it("retains a custom flashcard after a failed rating and allows retry", async () => {
    const user = userEvent.setup()
    const ratings: number[] = []
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input)
      if (
        url.includes("/api/v1/decks/english/cards/manual_1") &&
        init?.method === "PATCH"
      ) {
        ratings.push(JSON.parse(String(init.body)).rating)
        return ratings.length === 1
          ? jsonRes(null, 503, "Rating save unavailable")
          : jsonRes({})
      }
      return jsonRes({ deck: englishDeck, cards: [manualCard] })
    })
    renderWithQuery(<AnkiDeckStudy deckId="english" onBack={vi.fn()} />)

    await user.click(await screen.findByRole("button", { name: "Show Answer" }))
    await user.click(screen.getByRole("button", { name: /\[3\] Good/i }))
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Rating save unavailable"
    )
    expect(
      screen.getByRole("heading", { name: manualCard.front })
    ).toBeInTheDocument()
    expect(screen.getByText(manualCard.back)).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /\[3\] Good/i }))
    expect(
      await screen.findByRole("heading", { name: "Session complete" })
    ).toBeInTheDocument()
    expect(ratings).toEqual([3, 3])
  })

  it("keeps Space on focused navigation native and ignores rating keys before reveal", async () => {
    const user = userEvent.setup()
    const onBack = vi.fn()
    const ratings: number[] = []
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_input, init) => {
      if (init?.method === "PATCH")
        ratings.push(JSON.parse(String(init.body)).rating)
      return jsonRes({ deck: englishDeck, cards: [manualCard] })
    })
    renderWithQuery(<AnkiDeckStudy deckId="english" onBack={onBack} />)

    expect(
      await screen.findByRole("button", { name: "Show Answer" })
    ).toBeInTheDocument()
    fireEvent.keyDown(window, { key: "3", code: "Digit3" })
    expect(ratings).toHaveLength(0)
    screen.getByRole("button", { name: "Back to deck" }).focus()
    await user.keyboard(" ")
    expect(onBack).toHaveBeenCalledTimes(1)
    expect(
      screen.getByRole("button", { name: "Show Answer" })
    ).toBeInTheDocument()
    expect(screen.queryByText(manualCard.back)).not.toBeInTheDocument()
    fireEvent.keyDown(window, { key: " ", code: "Space" })
    expect(screen.getByText(manualCard.back)).toBeInTheDocument()
    expect(ratings).toHaveLength(0)
  })
})
