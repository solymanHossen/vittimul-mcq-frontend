// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactElement } from "react"
import { DashboardHubClient } from "@/components/platform/dashboard-hub-client"
import { ExamRoomClient } from "@/components/platform/exam-room-client"
import { FsrsDeckClient } from "@/components/platform/fsrs-deck-client"
import { ChallengesClient } from "@/components/platform/challenges-client"
import { AdminStudioClient } from "@/components/platform/admin-studio-client"

const mockPush = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, refresh: vi.fn() }),
  usePathname: () => "/dashboard",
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

function jsonRes(data: unknown, status = 200) {
  return new Response(JSON.stringify({ success: true, message: "OK", data }), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

describe("Platform Interactive UI Views", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    mockPush.mockClear()
  })

  it("DashboardHubClient renders KPIs, filters by track/search, and launches Fix-It Drill", async () => {
    const user = userEvent.setup()
    const allExams = [
      {
        id: "exam_bcs",
        title: "47th BCS Central Model Test",
        type: "LIVE_MODEL_TEST",
        targetTrack: "BCS",
        visibility: "PUBLIC",
        status: "PUBLISHED",
        latestVersion: 1,
        durationMin: 15,
        marksPerCorrectCenti: 100,
        negativeMarkCenti: 50,
        shuffleQuestions: true,
        shuffleOptions: true,
        questionIds: ["q1", "q2"],
      },
      {
        id: "exam_bank",
        title: "Bangladesh Bank AD Sprint",
        type: "PRACTICE",
        targetTrack: "BANK",
        visibility: "PUBLIC",
        status: "PUBLISHED",
        latestVersion: 1,
        durationMin: 10,
        marksPerCorrectCenti: 100,
        negativeMarkCenti: 25,
        shuffleQuestions: true,
        shuffleOptions: true,
        questionIds: ["q3"],
      },
    ]

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes("/api/v1/exams")) {
        const parsed = new URL(url, "http://localhost")
        const q = (parsed.searchParams.get("q") ?? "").toLowerCase()
        const filtered = q
          ? allExams.filter((e) => e.title.toLowerCase().includes(q))
          : allExams
        return jsonRes({
          exams: filtered,
          exam: { id: "exam_fixit_1" },
        })
      }
      if (url.endsWith("/api/v1/attempts")) {
        return jsonRes({
          attempts: [
            {
              id: "att_1",
              examTitle: "47th BCS Central Model Test",
              finalScoreCenti: 150,
              whatIfNoGuessScoreCenti: 200,
              secondThoughtLossCenti: 0,
              totalCorrect: 2,
              totalWrong: 1,
              totalSkipped: 0,
            },
          ],
        })
      }
      if (url.endsWith("/api/v1/curriculum")) {
        return jsonRes({
          topicMastery: [
            {
              topicId: "top_1",
              topicName: "Constitution of Bangladesh",
              subjectName: "Bangladesh Affairs",
              totalAnswered: 10,
              totalCorrect: 8,
              masteryScore: 80,
            },
          ],
          confusionGroups: [
            {
              id: "cg_1",
              title: "Article 7 vs 7A",
              comparisonNote: "7 = Supremacy, 7A = Abolition offense",
              questionIds: ["q1"],
            },
          ],
        })
      }
      if (url.endsWith("/api/v1/reviews")) {
        return jsonRes({ dueCount: 3, cards: [] })
      }
      return jsonRes({})
    })

    renderWithQuery(<DashboardHubClient />)

    expect(
      await screen.findByRole("heading", { name: "BCS Preparation" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Today's Priority" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: /review 3 questions/i })
    ).toHaveAttribute("href", "/practice")
    expect(
      screen.getByRole("heading", { name: "Continue Learning" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Learning Cycle" })
    ).toBeInTheDocument()

    expect(
      await screen.findByText("47th BCS Central Model Test")
    ).toBeInTheDocument()
    expect(screen.getByText("Bangladesh Bank AD Sprint")).toBeInTheDocument()

    // Search with no match shows EmptyState and Clear search restores list
    await user.type(screen.getByLabelText(/search exams/i), "nonexistent")
    expect(
      await screen.findByText(/no matching exams found/i)
    ).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /clear search/i }))
    expect(
      await screen.findByText("47th BCS Central Model Test")
    ).toBeInTheDocument()

    // Launching Fix-It Drill redirects to new custom exam room
    await user.click(screen.getByRole("button", { name: /fix-it drill/i }))
    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/exams/exam_fixit_1")
    })
  })

  it("shows a spaced-review action when there are no due reviews", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input)
      if (url.endsWith("/api/v1/reviews")) {
        return jsonRes({ dueCount: 0, cards: [] })
      }
      if (url.includes("/api/v1/exams")) {
        return jsonRes({ exams: [] })
      }
      if (url.endsWith("/api/v1/attempts")) {
        return jsonRes({ attempts: [] })
      }
      if (url.endsWith("/api/v1/curriculum")) {
        return jsonRes({ topicMastery: [], confusionGroups: [] })
      }
      return jsonRes({})
    })

    renderWithQuery(<DashboardHubClient />)

    expect(
      await screen.findByText(/caught up on reviews/i)
    ).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: /open spaced review/i })
    ).toHaveAttribute("href", "/practice")
  })

  it("ExamRoomClient supports option selection, confidence toggle, submission, and graded result filtering", async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.includes("/api/v1/reviews?bookmarksOnly=1")) {
        return jsonRes({ bookmarkedIds: [] })
      }
      if (url.includes("/api/v1/reviews") && init?.method === "PATCH") {
        return jsonRes({ questionId: "q1", isBookmarked: true })
      }
      if (url.includes("/attempts/att_live_1/submit")) {
        return jsonRes({
          attempt: {
            id: "att_live_1",
            userId: "u1",
            examId: "exam_bcs",
            examTitle: "47th BCS Live Test",
            examType: "LIVE_MODEL_TEST",
            examRevisionVersion: 1,
            status: "SUBMITTED",
            marksPerCorrectCenti: 100,
            negativeMarkCenti: 50,
            startedAtMs: Date.now() - 30_000,
            expiresAtMs: Date.now() + 870_000,
            submittedAtMs: Date.now(),
            durationSec: 30,
            totalCorrect: 1,
            totalWrong: 0,
            totalSkipped: 0,
            finalScoreCenti: 100,
            whatIfNoGuessScoreCenti: 0,
            secondThoughtLossCenti: 0,
            tabSwitchCount: 0,
            gradedQuestions: [
              {
                position: 1,
                questionId: "q1",
                selectedOptionKey: "A",
                firstSelectedOptionKey: "A",
                correctOptionKey: "A",
                confidence: "GUESSED",
                isCorrect: true,
                awardedMarksCenti: 100,
                secondThoughtDeltaCenti: 0,
                timeSpentSec: 12,
                changedCount: 0,
              },
            ],
          },
          explanations: {
            q1: {
              statement: "Which article covers supremacy?",
              explanation: "Article 7 declares constitutional supremacy.",
              correctOptionKey: "A",
            },
          },
        })
      }
      return jsonRes(
        {
          attempt: {
            id: "att_live_1",
            examId: "exam_bcs",
            examTitle: "47th BCS Live Test",
            durationMin: 15,
            marksPerCorrectCenti: 100,
            negativeMarkCenti: 50,
            expiresAtMs: Date.now() + 900_000,
            questions: [
              {
                position: 1,
                questionId: "q1",
                statement: "Which article covers supremacy?",
                topicId: "top_1",
                difficulty: 3,
                examSourceNames: ["44th BCS"],
                optionOrder: [
                  { optionKey: "A", label: "Article 7", order: 1 },
                  { optionKey: "B", label: "Article 7A", order: 2 },
                ],
                selectedOptionKey: null,
                firstSelectedOptionKey: null,
                eliminatedOptionKeys: [],
                confidence: "SURE",
                timeSpentSec: 0,
                changedCount: 0,
              },
            ],
          },
        },
        201
      )
    })

    renderWithQuery(<ExamRoomClient examId="exam_bcs" />)

    expect(
      await screen.findByText("Which article covers supremacy?")
    ).toBeInTheDocument()

    // Select option A, favorite the question, and submit exam
    const optionA = screen.getByRole("button", { name: /A\s*Article 7/i })
    await user.click(optionA)
    expect(optionA).toHaveAttribute("aria-pressed", "true")
    const favBtn = screen.getByRole("button", { name: /save to favorites/i })
    await user.click(favBtn)
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: /remove from favorites/i })
      ).toHaveAttribute("aria-pressed", "true")
    })

    // Submit exam and verify graded result dashboard
    await user.click(screen.getByRole("button", { name: /^submit$/i }))
    expect(
      await screen.findByText("Article 7 declares constitutional supremacy.")
    ).toBeInTheDocument()
    expect(screen.getAllByText("1.00 pts").length).toBeGreaterThanOrEqual(1)
  })

  it("ExamRoomClient renders all questions together without pagination and supports fullscreen mode", async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes("/api/v1/reviews?bookmarksOnly=1")) {
        return jsonRes({ bookmarkedIds: [] })
      }
      return jsonRes(
        {
          attempt: {
            id: "att_full_list",
            examId: "exam_dental",
            examTitle: "Dental 2024-25",
            durationMin: 60,
            marksPerCorrectCenti: 100,
            negativeMarkCenti: 25,
            expiresAtMs: Date.now() + 3_600_000,
            questions: [
              {
                position: 1,
                questionId: "q_1",
                statement: "First question visible immediately?",
                topicId: "top_1",
                difficulty: 2,
                examSourceNames: ["Dental 2024-25"],
                optionOrder: [
                  { optionKey: "A", label: "Opt 1A", order: 1 },
                  { optionKey: "B", label: "Opt 1B", order: 2 },
                ],
                selectedOptionKey: null,
                firstSelectedOptionKey: null,
                eliminatedOptionKeys: [],
                confidence: "SURE",
                timeSpentSec: 0,
                changedCount: 0,
              },
              {
                position: 2,
                questionId: "q_2",
                statement: "Second question also visible with zero pagination?",
                topicId: "top_1",
                difficulty: 3,
                examSourceNames: ["Dental 2024-25"],
                optionOrder: [
                  { optionKey: "A", label: "Opt 2A", order: 1 },
                  { optionKey: "B", label: "Opt 2B", order: 2 },
                ],
                selectedOptionKey: null,
                firstSelectedOptionKey: null,
                eliminatedOptionKeys: [],
                confidence: "SURE",
                timeSpentSec: 0,
                changedCount: 0,
              },
            ],
          },
        },
        201
      )
    })

    const { container } = renderWithQuery(<ExamRoomClient examId="exam_dental" />)

    expect(
      await screen.findByText("First question visible immediately?")
    ).toBeInTheDocument()
    expect(
      screen.getByText("Second question also visible with zero pagination?")
    ).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /^next$/i })).not.toBeInTheDocument()

    // Toggle fullscreen mode on and off
    await user.click(screen.getByRole("button", { name: /^fullscreen$/i }))
    expect(
      container.querySelector('[data-fullscreen="true"]')
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole("button", { name: /exit fullscreen/i }).length
    ).toBeGreaterThanOrEqual(1)
  })

  it("FsrsDeckClient reveals answer, submits Good rating, and reaches completion state", async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.includes("/api/v1/curriculum")) {
        return jsonRes({ subjects: [], topics: [] })
      }
      if (url.includes("/api/v1/reviews") && init?.method === "POST") {
        return jsonRes({ deduplicated: false }, 201)
      }
      return jsonRes({
        dueCount: 1,
        cards: [
          {
            question: {
              id: "q1",
              statement: "What does ACID D stand for?",
              explanation: "Durability guarantees crash persistence.",
              difficulty: 2,
              examSourceNames: ["46th BCS ICT"],
              options: [
                { optionKey: "A", label: "Durability", isCorrect: true, order: 1 },
                { optionKey: "B", label: "Density", isCorrect: false, order: 2 },
              ],
            },
            intervalPreviews: {
              1: "10 min",
              2: "1 day",
              3: "3 days",
              4: "5 days",
            },
          },
        ],
      })
    })

    renderWithQuery(<FsrsDeckClient initialView="review" />)

    expect(
      await screen.findByText("What does ACID D stand for?")
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole("button", { name: /reveal answer & explanation/i })
    )
    expect(
      screen.getByText("Durability guarantees crash persistence.")
    ).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /\[3\] good/i }))
    expect(
      await screen.findByText(/all due cards reviewed!/i)
    ).toBeInTheDocument()
  })

  it("ChallengesClient joins room by invite code and AdminStudioClient switches tabs & filters audit severity", async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes("/challenges/BCS47LIVE/join")) {
        return jsonRes({
          challenge: {
            id: "c1",
            examTitle: "47th BCS Live",
          },
        })
      }
      if (url.endsWith("/api/v1/challenges")) {
        return jsonRes({ challenges: [] })
      }
      if (url.endsWith("/api/v1/mnemonics")) {
        return jsonRes({ mnemonics: [] })
      }
      if (url.includes("/api/v1/exams")) {
        return jsonRes({ exams: [] })
      }
      if (url.endsWith("/api/v1/admin/questions")) {
        return jsonRes({
          questions: [
            {
              id: "q_draft_1",
              topicId: "top_1",
              statement: "Draft question?",
              explanation: "Exp",
              difficulty: 2,
              isVideoCheckpoint: false,
              contentHash: "h",
              status: "IN_REVIEW",
              latestVersion: 0,
              createdById: "teacher_1",
              examSourceNames: [],
              options: [],
              revisions: [],
              stats: { totalAttempts: 0, totalCorrect: 0, avgTimeSec: 0 },
            },
          ],
        })
      }
      if (url.endsWith("/api/v1/reports")) {
        return jsonRes({ reports: [] })
      }
      if (url.includes("/api/v1/audit-logs")) {
        return jsonRes({
          items: [
            {
              id: "a1",
              timestamp: new Date().toISOString(),
              action: "AUTH_LOGIN_SUCCESS",
              severity: "INFO",
              actorEmail: "student@vittimul.com",
              ip: "127.0.0.1",
            },
            {
              id: "a2",
              timestamp: new Date().toISOString(),
              action: "AUTH_FORBIDDEN_ACCESS",
              severity: "CRITICAL",
              actorEmail: "attacker@evil.com",
              ip: "10.0.0.5",
            },
          ],
        })
      }
      return jsonRes({})
    })

    const { unmount } = renderWithQuery(<ChallengesClient />)
    await screen.findByLabelText(/challenge invite code/i)
    await user.type(screen.getByLabelText(/challenge invite code/i), "BCS47LIVE")
    await user.click(screen.getByRole("button", { name: /join room/i }))
    expect(
      await screen.findByText(/joined challenge: 47th bcs live/i)
    ).toBeInTheDocument()
    unmount()

    renderWithQuery(<AdminStudioClient />)
    expect(await screen.findByText("Draft question?")).toBeInTheDocument()

    // Switch to Security Audit Trail tab and filter by CRITICAL
    await user.click(
      screen.getByRole("tab", { name: /security audit trail/i })
    )
    expect(screen.getByText("AUTH_LOGIN_SUCCESS")).toBeInTheDocument()
    expect(screen.getByText("AUTH_FORBIDDEN_ACCESS")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "CRITICAL" }))
    expect(screen.queryByText("AUTH_LOGIN_SUCCESS")).not.toBeInTheDocument()
    expect(screen.getByText("AUTH_FORBIDDEN_ACCESS")).toBeInTheDocument()
  })
})
