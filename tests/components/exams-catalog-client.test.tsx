// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ExamsCatalogClient } from "@/components/platform/exams-catalog-client"
import { PreparationSavedProvider } from "@/components/platform/preparation-saved-context"
import type { Exam } from "@/types/domain"

vi.mock("@/components/platform/workspace-category-context", () => ({
  useWorkspaceCategory: () => ({
    categories: [
      {
        id: "cat_bcs",
        name: "BCS",
        slug: "bcs",
        code: "BCS",
        brandColor: "#0284c7",
        brandIcon: "landmark",
        description: "",
        order: 1,
        isActive: true,
      },
    ],
    selectedCode: "ALL",
    activeCategory: null,
    setSelectedCode: vi.fn(),
    getCategoryForExam: () => ({
      id: "cat_bcs",
      name: "BCS",
      slug: "bcs",
      code: "BCS",
      brandColor: "#0284c7",
      brandIcon: "landmark",
      description: "",
      order: 1,
      isActive: true,
    }),
  }),
}))

function createClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
}

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify({ success: true, data }), {
    status,
    headers: { "Content-Type": "application/json" },
  })
}

const nowMs = Date.now()

const MOCK_EXAMS: Exam[] = [
  {
    id: "exam_unattempted",
    title: "Unattempted Live Exam",
    type: "LIVE_MODEL_TEST",
    targetTrack: "BCS",
    categoryCode: "BCS",
    categoryName: "BCS",
    subjectId: "subj_1",
    subjectName: "বাংলাদেশ বিষয়াবলি",
    visibility: "PUBLIC",
    status: "PUBLISHED",
    latestVersion: 1,
    durationMin: 20,
    marksPerCorrectCenti: 100,
    negativeMarkCenti: 25,
    shuffleQuestions: true,
    shuffleOptions: true,
    questionCount: 10,
    studyMaterialVideoCount: 2,
    userAttempt: null,
    questionIds: [],
  },
  {
    id: "exam_in_progress",
    title: "In Progress Live Exam",
    type: "LIVE_MODEL_TEST",
    targetTrack: "BCS",
    categoryCode: "BCS",
    categoryName: "BCS",
    visibility: "PUBLIC",
    status: "PUBLISHED",
    latestVersion: 1,
    durationMin: 25,
    marksPerCorrectCenti: 100,
    negativeMarkCenti: 25,
    shuffleQuestions: true,
    shuffleOptions: true,
    questionCount: 10,
    userAttempt: {
      attemptCount: 0,
      inProgressAttemptId: "att_live_1",
      inProgressExpiresAtMs: nowMs + 10 * 60 * 1000,
      latestAttemptId: null,
      latestSubmittedAtMs: null,
      bestScoreCenti: null,
      latestScoreCenti: null,
      bestAccuracyPct: null,
      totalCorrect: null,
      totalWrong: null,
      totalSkipped: null,
      passedCutoff: null,
      resultSealed: false,
    },
    questionIds: [],
  },
  {
    id: "exam_sealed",
    title: "Sealed Submitted Live Exam",
    type: "LIVE_MODEL_TEST",
    targetTrack: "BCS",
    categoryCode: "BCS",
    categoryName: "BCS",
    visibility: "PUBLIC",
    status: "PUBLISHED",
    latestVersion: 1,
    durationMin: 30,
    marksPerCorrectCenti: 100,
    negativeMarkCenti: 50,
    endsAtMs: nowMs + 60 * 60 * 1000,
    shuffleQuestions: true,
    shuffleOptions: true,
    questionCount: 10,
    userAttempt: {
      attemptCount: 1,
      inProgressAttemptId: null,
      inProgressExpiresAtMs: null,
      latestAttemptId: "att_sealed_1",
      latestSubmittedAtMs: nowMs - 5 * 60 * 1000,
      bestScoreCenti: null,
      latestScoreCenti: null,
      bestAccuracyPct: null,
      totalCorrect: null,
      totalWrong: null,
      totalSkipped: null,
      passedCutoff: null,
      resultSealed: true,
    },
    questionIds: [],
  },
  {
    id: "exam_scored",
    title: "Scored Completed Live Exam",
    type: "LIVE_MODEL_TEST",
    targetTrack: "BCS",
    categoryCode: "BCS",
    categoryName: "BCS",
    subjectId: "subj_2",
    subjectName: "English Grammar",
    visibility: "PUBLIC",
    status: "PUBLISHED",
    latestVersion: 1,
    durationMin: 15,
    marksPerCorrectCenti: 100,
    negativeMarkCenti: 25,
    cutoffMarkCenti: 600,
    shuffleQuestions: true,
    shuffleOptions: true,
    questionCount: 10,
    studyMaterialVideoCount: 2,
    userAttempt: {
      attemptCount: 2,
      inProgressAttemptId: null,
      inProgressExpiresAtMs: null,
      latestAttemptId: "att_scored_2",
      latestSubmittedAtMs: nowMs - 10 * 60 * 1000,
      bestScoreCenti: 775,
      latestScoreCenti: 775,
      bestAccuracyPct: 80,
      totalCorrect: 8,
      totalWrong: 1,
      totalSkipped: 1,
      passedCutoff: true,
      resultSealed: false,
    },
    questionIds: [],
  },
]

describe("ExamsCatalogClient attempt record states & status filtering", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it("renders unattempted, in-progress, sealed submission, and scored result cards with correct actions and Attempted filter", async () => {
    const user = userEvent.setup()
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input) => {
        const url = String(input)
        if (url.includes("/preparation/keys")) {
          return jsonResponse({ keys: {}, activeCount: 0 })
        }
        const filtered = url.includes("attemptStatus=ATTEMPTED")
          ? MOCK_EXAMS.filter((e) => Boolean(e.userAttempt))
          : MOCK_EXAMS
        return jsonResponse({
          exams: filtered,
          counts: {
            live: 4,
            upcoming: 0,
            all: 4,
            attempted: 3,
            unattempted: 1,
          },
          pagination: {
            page: 1,
            pageSize: 9,
            total: filtered.length,
            totalPages: 1,
            hasPrev: false,
            hasNext: false,
          },
        })
      })

    render(
      <QueryClientProvider client={createClient()}>
        <PreparationSavedProvider>
          <ExamsCatalogClient exams={[]} section="LIVE" />
        </PreparationSavedProvider>
      </QueryClientProvider>
    )

    // 1. Unattempted card shows Start Exam
    expect(await screen.findByText("Unattempted Live Exam")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Start Exam/i })).toHaveAttribute(
      "href",
      "/exams/exam_unattempted"
    )

    // 2. In Progress card shows progress state & Resume Exam
    expect(screen.getByText("In progress")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Resume Exam/i })).toHaveAttribute(
      "href",
      "/exams/exam_in_progress"
    )

    // 3. Sealed Submitted card shows compact schedule & View Status link (no score leaked)
    expect(screen.getByText("Submitted")).toBeInTheDocument()
    expect(screen.getByText(/Result ·/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /View Status/i })).toHaveAttribute(
      "href",
      "/exams/exam_sealed?attemptId=att_sealed_1"
    )

    // 4. Scored card shows compact score, accuracy, Passed status, View Result, and Retake link
    expect(screen.getByText("7.75")).toBeInTheDocument()
    expect(screen.getByText("80%")).toBeInTheDocument()
    expect(screen.getByText("Passed")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /View Result/i })).toHaveAttribute(
      "href",
      "/exams/exam_scored?attemptId=att_scored_2"
    )
    expect(
      screen.getByRole("link", {
        name: "Retake Exam: Scored Completed Live Exam",
      })
    ).toHaveAttribute("href", "/exams/exam_scored")

    // 5. Clicking Attempted filter calls /exams with attemptStatus=ATTEMPTED
    await user.click(screen.getByRole("radio", { name: /Attempted/i }))
    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.some(([u]) =>
          String(u).includes("attemptStatus=ATTEMPTED")
        )
      ).toBe(true)
    })
  })

  it("opens compact mobile bottom sheet for search and category on phone viewports", async () => {
    const user = userEvent.setup()
    const origWidth = window.innerWidth
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 375,
    })

    try {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = String(input)
        if (url.includes("/preparation/keys")) {
          return jsonResponse({ keys: {}, activeCount: 0 })
        }
        return jsonResponse({
          exams: MOCK_EXAMS,
          counts: { live: 4, upcoming: 0, all: 4, attempted: 3, unattempted: 1 },
          pagination: {
            page: 1,
            pageSize: 9,
            total: 4,
            totalPages: 1,
            hasPrev: false,
            hasNext: false,
          },
        })
      })

      render(
        <QueryClientProvider client={createClient()}>
          <PreparationSavedProvider>
            <ExamsCatalogClient exams={[]} section="LIVE" />
          </PreparationSavedProvider>
        </QueryClientProvider>
      )

      expect(await screen.findByText("Unattempted Live Exam")).toBeInTheDocument()

      // Unified single-line mobile bar includes section dropdown switcher
      await user.click(
        screen.getByRole("button", { name: /Exam section: Live/i })
      )
      expect(
        await screen.findByRole("menuitem", { name: "Routine" })
      ).toHaveAttribute("href", "/exams/routine")
      expect(
        screen.getByRole("menuitem", { name: "My Results" })
      ).toHaveAttribute("href", "/exams/results")
      await user.keyboard("{Escape}")

      await user.click(screen.getByRole("button", { name: /Filters/i }))

      expect(await screen.findByText("Search & Filters")).toBeInTheDocument()
      expect(
        screen.getByPlaceholderText("Search live exams in English or বাংলা…")
      ).toBeInTheDocument()
      expect(
        screen.getByRole("radio", { name: "All Categories" })
      ).toBeInTheDocument()
    } finally {
      Object.defineProperty(window, "innerWidth", {
        writable: true,
        configurable: true,
        value: origWidth,
      })
    }
  })
})
