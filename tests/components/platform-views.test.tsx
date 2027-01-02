// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, waitFor, within } from "@testing-library/react"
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
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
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

  it("DashboardHubClient renders KPIs, practice actions, weak-topic insights, Daily Output, and Leaderboard", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input)
      if (url.endsWith("/api/v1/attempts")) {
        return jsonRes({
          attempts: [
            {
              id: "att_1",
              examId: "exam_bcs",
              examTitle: "47th BCS Central Model Test",
              status: "IN_PROGRESS",
              finalScoreCenti: 225,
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
              totalCorrect: 4,
              masteryScore: 40,
            },
          ],
        })
      }
      if (url.endsWith("/api/v1/reviews")) {
        return jsonRes({ dueCount: 3, cards: [] })
      }
      if (url.includes("/api/v1/workspace/summary")) {
        return jsonRes({
          xp: 170,
          accuracy: 67,
          rank: 10,
          dailyOutput: [
            {
              dayLabel: "14",
              dateIso: "2026-12-14",
              questionsSolved: 76,
              accuracy: 67,
              minutesStudied: 45,
            },
          ],
          topLeaderboard: [
            {
              userId: "u_1",
              name: "Super Administrator",
              points: 650,
              accuracy: 92,
              streakDays: 10,
            },
          ],
          currentUserEntry: {
            userId: "u_me",
            name: "Learner",
            points: 170,
            accuracy: 67,
            streakDays: 3,
          },
        })
      }
      return jsonRes({})
    })

    renderWithQuery(<DashboardHubClient />)

    expect(
      await screen.findByRole("heading", { name: "Your learning dashboard" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Spaced Review" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: /review 3 questions/i })
    ).toHaveAttribute("href", "/practice")
    expect(
      screen.getByRole("heading", { name: "Continue Learning" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: /resume unfinished exam/i })
    ).toHaveAttribute("href", "/exams/exam_bcs")
    expect(
      screen.getByRole("heading", { name: "Focus topics" })
    ).toBeInTheDocument()
    expect(screen.getByText("Constitution of Bangladesh")).toBeInTheDocument()
    expect(screen.getByText("40%")).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Today's goal" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Daily Output" })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("heading", { name: "Leaderboard" })
    ).toBeInTheDocument()
    expect(await screen.findByText("Super Administrator")).toBeInTheDocument()
    expect(screen.getByText("#10")).toBeInTheDocument()
    expect(
      screen.queryByRole("heading", { name: "Topic Mastery" })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: /fix-it drill/i })
    ).not.toBeInTheDocument()
  })

  it("reports review-load failures without claiming reviews are cleared", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input)
      if (url.endsWith("/api/v1/reviews")) return jsonRes({}, 503)
      if (url.endsWith("/api/v1/attempts")) return jsonRes({ attempts: [] })
      if (url.endsWith("/api/v1/curriculum"))
        return jsonRes({ topicMastery: [] })
      return jsonRes({})
    })
    renderWithQuery(<DashboardHubClient />)
    expect(
      await screen.findByText("Review status unavailable.")
    ).toBeInTheDocument()
    expect(screen.getByRole("alert")).toBeInTheDocument()
    expect(
      screen.queryByText("You’re caught up on reviews.")
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: /open spaced review/i })
    ).toHaveAttribute("href", "/practice")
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

    expect(await screen.findByText(/caught up on reviews/i)).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: /open spaced review/i })
    ).toHaveAttribute("href", "/practice")
  })

  it("DashboardHubClient supports interactive weak-topic switching, instant sprint launch, chart day inspection, and recent activity tab", async () => {
    const user = userEvent.setup()
    const launchedPayloads: Array<Record<string, unknown>> = []

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.endsWith("/api/v1/exams") && init?.method === "POST") {
        const body = JSON.parse(String(init.body ?? "{}")) as Record<
          string,
          unknown
        >
        launchedPayloads.push(body)
        return jsonRes(
          {
            exam: {
              id: body.topicId ? "exam_topic_10" : "exam_sprint_25",
              title: String(body.title ?? "Sprint"),
            },
          },
          201
        )
      }
      if (url.endsWith("/api/v1/attempts")) {
        return jsonRes({ attempts: [] })
      }
      if (url.endsWith("/api/v1/curriculum")) {
        return jsonRes({
          topicMastery: [
            {
              topicId: "top_1",
              topicName: "Constitution of Bangladesh",
              subjectName: "Bangladesh Affairs",
              totalAnswered: 10,
              totalCorrect: 3,
              masteryScore: 30,
            },
            {
              topicId: "top_2",
              topicName: "English Prepositions",
              subjectName: "English",
              totalAnswered: 10,
              totalCorrect: 5,
              masteryScore: 50,
            },
          ],
        })
      }
      if (url.endsWith("/api/v1/reviews")) {
        return jsonRes({ dueCount: 2, cards: [] })
      }
      if (url.includes("/api/v1/workspace/summary")) {
        return jsonRes({
          xp: 240,
          streakDays: 4,
          accuracy: 68,
          rank: 5,
          liveExamCount: 2,
          dailyOutput: [
            {
              dayLabel: "13",
              dateIso: "2026-12-13",
              questionsSolved: 18,
              accuracy: 65,
              minutesStudied: 22,
            },
            {
              dayLabel: "14",
              dateIso: "2026-12-14",
              questionsSolved: 30,
              accuracy: 75,
              minutesStudied: 40,
            },
          ],
          topLeaderboard: [
            {
              userId: "u_1",
              name: "Top Scholar",
              points: 500,
              accuracy: 91,
              streakDays: 8,
            },
          ],
          currentUserEntry: {
            userId: "u_me",
            name: "Learner",
            points: 240,
            accuracy: 68,
            streakDays: 4,
          },
          recentActivities: [
            {
              id: "act_1",
              type: "BATTLE",
              title: "1v1 vs Nabil (English)",
              detail: "WIN • 8-6 (+25 XP)",
              timestampMs: Date.now(),
              href: "/challenges",
            },
          ],
        })
      }
      return jsonRes({})
    })

    renderWithQuery(<DashboardHubClient />)

    expect(
      await screen.findByText("Constitution of Bangladesh")
    ).toBeInTheDocument()

    // Switch to 2nd weak topic and launch targeted 10Q practice
    await user.click(screen.getByRole("radio", { name: /#2 50%/i }))
    expect(screen.getByText("English Prepositions")).toBeInTheDocument()
    await user.click(
      screen.getByRole("button", {
        name: /practice 10 questions on english prepositions/i,
      })
    )
    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/exams/exam_topic_10")
    })
    expect(launchedPayloads[0]).toMatchObject({
      mode: "CUSTOM_PRACTICE",
      topicId: "top_2",
      maxQuestions: 10,
    })

    // Select 25Q instant sprint and launch
    await user.click(screen.getByRole("radio", { name: "25Q" }))
    await user.click(screen.getByRole("button", { name: /start practice sprint/i }))
    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/exams/exam_sprint_25")
    })
    expect(launchedPayloads[1]).toMatchObject({
      mode: "CUSTOM_PRACTICE",
      maxQuestions: 25,
    })

    // Inspect earlier day bar in Daily Output & switch to Minutes metric
    await user.click(
      screen.getByRole("button", {
        name: /2026-12-13: 18 questions, 22 minutes/i,
      })
    )
    expect(screen.getByText("2026-12-13")).toBeInTheDocument()
    await user.click(screen.getByRole("radio", { name: "Min" }))
    expect(screen.getByText(/62 min total/i)).toBeInTheDocument()

    // Switch Leaderboard card to Recent tab
    await user.click(screen.getByRole("tab", { name: "Recent" }))
    expect(
      await screen.findByText("1v1 vs Nabil (English)")
    ).toBeInTheDocument()
  })

  it("DashboardHubClient status bar popovers support Streak inspection, Live Exams quick-join, and Custom Daily Goal launch", async () => {
    const user = userEvent.setup()
    window.localStorage.clear()
    const launchedPayloads: Array<Record<string, unknown>> = []

    vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input)
      if (url.endsWith("/api/v1/exams") && init?.method === "POST") {
        const body = JSON.parse(String(init.body ?? "{}")) as Record<
          string,
          unknown
        >
        launchedPayloads.push(body)
        return jsonRes(
          {
            exam: {
              id: "exam_goal_15",
              title: String(body.title ?? "Goal Practice"),
            },
          },
          201
        )
      }
      if (url.includes("/api/v1/exams?tab=LIVE")) {
        return jsonRes({
          exams: [
            {
              id: "exam_live_1",
              title: "47th BCS Weekly Live Test",
              type: "LIVE_MODEL_TEST",
              targetTrack: "BCS",
              categoryCode: "BCS",
              durationMin: 30,
              questionCount: 50,
              questionIds: [],
            },
          ],
          counts: { live: 1, upcoming: 2, all: 3 },
        })
      }
      if (url.includes("/api/v1/exams?tab=UPCOMING")) {
        return jsonRes({
          exams: [
            {
              id: "exam_up_1",
              title: "BUET Admission Model Test",
              type: "LIVE_MODEL_TEST",
              targetTrack: "GENERAL",
              categoryCode: "ENG",
              durationMin: 45,
              questionCount: 60,
              questionIds: [],
            },
          ],
          counts: { live: 1, upcoming: 2, all: 3 },
        })
      }
      if (url.endsWith("/api/v1/attempts")) {
        return jsonRes({
          attempts: [
            {
              id: "att_live",
              examId: "exam_live_1",
              examTitle: "47th BCS Weekly Live Test",
              status: "IN_PROGRESS",
              finalScoreCenti: 0,
              totalCorrect: 0,
              totalWrong: 0,
              totalSkipped: 0,
            },
          ],
        })
      }
      if (url.endsWith("/api/v1/curriculum")) {
        return jsonRes({ topicMastery: [] })
      }
      if (url.endsWith("/api/v1/reviews")) {
        return jsonRes({ dueCount: 0, cards: [] })
      }
      if (url.includes("/api/v1/workspace/summary")) {
        return jsonRes({
          xp: 142,
          streakDays: 5,
          accuracy: 60,
          rank: 3,
          liveExamCount: 1,
          dailyOutput: [
            {
              dayLabel: "19",
              dateIso: "2026-12-19",
              questionsSolved: 15,
              accuracy: 60,
              minutesStudied: 12,
            },
            {
              dayLabel: "20",
              dateIso: new Date().toISOString().slice(0, 10),
              questionsSolved: 4,
              accuracy: 60,
              minutesStudied: 3,
            },
          ],
          topLeaderboard: [],
        })
      }
      return jsonRes({})
    })

    renderWithQuery(<DashboardHubClient />)

    // 1. Open Streak popover and inspect 7-day consistency
    const streakBtn = await screen.findByRole("button", {
      name: /study streak: 5 days/i,
    })
    await user.click(streakBtn)
    expect(await screen.findByText("Study Streak")).toBeInTheDocument()
    expect(screen.getByText("Active today")).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: /view consistency analytics/i })
    ).toHaveAttribute("href", "/analytics")

    // 2. Open Live Exams popover, verify Resume state & switch to Upcoming tab
    await user.click(
      screen.getByRole("button", { name: /live exams: 1 active/i })
    )
    expect(await screen.findByText("Resume")).toBeInTheDocument()
    expect(screen.getAllByText("47th BCS Weekly Live Test")).toHaveLength(2)
    await user.click(screen.getByRole("tab", { name: /upcoming/i }))
    expect(
      await screen.findByText("BUET Admission Model Test")
    ).toBeInTheDocument()

    // 3. Open Daily Goal popover, set custom target 40, and launch Practice Next 15 Qs
    await user.click(
      screen.getByRole("button", { name: /adjust daily question goal/i })
    )
    const customInput = await screen.findByLabelText(/custom target/i)
    await user.clear(customInput)
    await user.type(customInput, "40")
    await user.click(screen.getByRole("button", { name: /^save$/i }))
    expect(await screen.findByText("Goal 4/40")).toBeInTheDocument()
    expect(screen.getByText("Goal 40Q")).toBeInTheDocument()

    // Reopen Goal popover and launch Practice Next 15 Qs
    await user.click(
      screen.getByRole("button", { name: /adjust daily question goal/i })
    )
    await user.click(
      await screen.findByRole("button", { name: /practice next 15 qs/i })
    )
    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/exams/exam_goal_15")
    })
    expect(launchedPayloads[0]).toMatchObject({
      mode: "CUSTOM_PRACTICE",
      maxQuestions: 15,
    })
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
    const breakdown = screen.getByText("View breakdown").closest("details")
    expect(breakdown).not.toHaveAttribute("open")
    await user.click(screen.getByText("View breakdown"))
    expect(breakdown).toHaveAttribute("open")
    expect(screen.getByText("Score without guesses")).toBeVisible()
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

    const { container } = renderWithQuery(
      <ExamRoomClient examId="exam_dental" />
    )

    expect(
      await screen.findByText("First question visible immediately?")
    ).toBeInTheDocument()
    expect(
      screen.getByText("Second question also visible with zero pagination?")
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: /^next$/i })
    ).not.toBeInTheDocument()

    // Toggle fullscreen mode on and off
    await user.click(screen.getByRole("button", { name: /^fullscreen$/i }))
    expect(
      container.querySelector('[data-fullscreen="true"]')
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole("button", { name: /exit fullscreen/i }).length
    ).toBeGreaterThanOrEqual(1)
    await user.click(screen.getAllByRole("button", { name: /exit fullscreen/i })[0])
    await user.click(screen.getByRole("button", { name: /Opt 1A/ }))
    await user.click(screen.getByRole("button", { name: /^submit$/i }))
    const confirmation = screen.getByRole("dialog", { name: "Submit your exam?" })
    expect(within(confirmation).getByRole("progressbar", { name: "Questions answered" })).toHaveAttribute("aria-valuenow", "50")
    expect(within(confirmation).getByText(/cannot change your answers/)).toBeInTheDocument()
    await user.click(within(confirmation).getByRole("button", { name: "Review Unanswered" }))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(screen.getByText("Second question also visible with zero pagination?")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /^show all$/i }))
    expect(screen.getByRole("button", { name: /Opt 1A/ })).toHaveAttribute("aria-pressed", "true")
  })

  it("ExamRoomClient shows locked Pre-Exam YouTube Classroom when required video is unwatched and allows starting once unlocked", async () => {
    const user = userEvent.setup()
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input) => {
        const url = String(input)
        if (url.includes("/api/v1/reviews?bookmarksOnly=1")) {
          return jsonRes({ bookmarkedIds: [] })
        }
        return jsonRes(
          {
            attempt: {
              id: "att_after_video",
              examId: "exam_vid_1",
              examTitle: "YouTube Lesson + MCQ Test",
              durationMin: 15,
              marksPerCorrectCenti: 100,
              negativeMarkCenti: 25,
              expiresAtMs: Date.now() + 900_000,
              questions: [
                {
                  position: 1,
                  questionId: "q_v1",
                  statement: "Unlocked MCQ question after watching video?",
                  topicId: "top_1",
                  difficulty: 2,
                  examSourceNames: ["BCS"],
                  optionOrder: [
                    { optionKey: "A", label: "Yes", order: 1 },
                    { optionKey: "B", label: "No", order: 2 },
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

    // 1. Locked state: requireVideoBeforeExam=true, watchPercent=20% < 80%
    const { unmount } = renderWithQuery(
      <ExamRoomClient
        examId="exam_vid_1"
        initialVideoGate={{
          examId: "exam_vid_1",
          examTitle: "YouTube Lesson + MCQ Test",
          durationMin: 15,
          questionCount: 10,
          marksPerCorrectCenti: 100,
          negativeMarkCenti: 25,
          hasActiveAttempt: false,
          requireVideoBeforeExam: true,
          minVideoWatchPercent: 80,
          videoLesson: {
            id: "vid_1",
            youtubeVideoId: "M7lc1UVf-VE",
            title: "BCS Full Video Lecture",
            durationSec: 300,
            topicId: "top_1",
          },
          progress: {
            videoLessonId: "vid_1",
            watchedSec: 60,
            durationSec: 300,
            lastPositionSec: 60,
            maxReachedSec: 60,
            watchPercent: 20,
            completedAtMs: null,
          },
          canStartExam: false,
        }}
      />
    )

    expect(screen.getByText("Step 1: Watch YouTube Lesson")).toBeInTheDocument()
    expect(screen.getByText("BCS Full Video Lecture")).toBeInTheDocument()
    const lockedBtn = screen.getByRole("button", {
      name: /watch 60% more to unlock/i,
    })
    expect(lockedBtn).toBeDisabled()
    expect(fetchSpy).not.toHaveBeenCalled()
    unmount()

    // 2. Unlocked state: watchPercent=85% >= 80% -> Start MCQ Exam enabled & launches attempt
    renderWithQuery(
      <ExamRoomClient
        examId="exam_vid_1"
        initialVideoGate={{
          examId: "exam_vid_1",
          examTitle: "YouTube Lesson + MCQ Test",
          durationMin: 15,
          questionCount: 10,
          marksPerCorrectCenti: 100,
          negativeMarkCenti: 25,
          hasActiveAttempt: false,
          requireVideoBeforeExam: true,
          minVideoWatchPercent: 80,
          videoLesson: {
            id: "vid_1",
            youtubeVideoId: "M7lc1UVf-VE",
            title: "BCS Full Video Lecture",
            durationSec: 300,
            topicId: "top_1",
          },
          progress: {
            videoLessonId: "vid_1",
            watchedSec: 255,
            durationSec: 300,
            lastPositionSec: 255,
            maxReachedSec: 255,
            watchPercent: 85,
            completedAtMs: Date.now(),
          },
          canStartExam: true,
        }}
      />
    )

    const startBtn = screen.getByRole("button", { name: /start mcq exam/i })
    expect(startBtn).toBeEnabled()
    await user.click(startBtn)
    expect(
      await screen.findByText("Unlocked MCQ question after watching video?")
    ).toBeInTheDocument()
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
                {
                  optionKey: "A",
                  label: "Durability",
                  isCorrect: true,
                  order: 1,
                },
                {
                  optionKey: "B",
                  label: "Density",
                  isCorrect: false,
                  order: 2,
                },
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

  it("FsrsDeckClient integrates the Saved tab inline and switches cleanly into Favorites FSRS review", async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes("/api/v1/decks")) {
        return jsonRes({ decks: [] })
      }
      if (url.includes("/api/v1/curriculum")) {
        return jsonRes({ subjects: [], topics: [] })
      }
      if (url.includes("/api/v1/favorites")) {
        return jsonRes({
          items: [
            {
              questionId: "q_saved_1",
              statement: "Which article guarantees equality before law?",
              explanation: "Article 27 guarantees equality before law.",
              difficulty: 2,
              subjectName: "Bangladesh Affairs",
              topicName: "Constitution",
              isDue: true,
              deckIds: [],
              options: [
                { optionKey: "A", label: "Article 27", isCorrect: true, order: 1 },
                { optionKey: "B", label: "Article 32", isCorrect: false, order: 2 },
              ],
            },
          ],
          pagination: {
            page: 1,
            pageSize: 12,
            total: 1,
            totalPages: 1,
          },
        })
      }
      if (url.includes("/api/v1/reviews") && url.includes("mode=FAVORITES")) {
        return jsonRes({
          dueCount: 1,
          counts: { today: 1, due: 1, mistakes: 0, favorites: 1, new: 0 },
          cards: [
            {
              question: {
                id: "q_saved_1",
                statement: "Which article guarantees equality before law?",
                explanation: "Article 27 guarantees equality before law.",
                difficulty: 2,
                examSourceNames: ["45th BCS"],
                options: [
                  { optionKey: "A", label: "Article 27", isCorrect: true, order: 1 },
                  { optionKey: "B", label: "Article 32", isCorrect: false, order: 2 },
                ],
              },
              progress: { isBookmarked: true },
              intervalPreviews: { 1: "10 min", 2: "1 day", 3: "3 days", 4: "5 days" },
            },
          ],
        })
      }
      return jsonRes({
        dueCount: 1,
        counts: { today: 1, due: 1, mistakes: 0, favorites: 1, new: 0 },
        cards: [],
      })
    })

    renderWithQuery(<FsrsDeckClient initialView="decks" />)

    // Switch to Saved tab inside Spaced Review
    const savedTab = await screen.findByRole("tab", { name: /saved/i })
    await user.click(savedTab)

    expect(
      await screen.findByText("Which article guarantees equality before law?")
    ).toBeInTheDocument()

    // Launch FSRS Favorites review directly from Saved tab
    await user.click(
      screen.getByRole("button", { name: /review saved \(1\)/i })
    )
    expect(
      await screen.findByRole("button", { name: /reveal answer & explanation/i })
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
    await user.type(
      screen.getByLabelText(/challenge invite code/i),
      "BCS47LIVE"
    )
    await user.click(screen.getByRole("button", { name: /join room/i }))
    expect(
      await screen.findByText(/joined challenge: 47th bcs live/i)
    ).toBeInTheDocument()
    unmount()

    renderWithQuery(<AdminStudioClient />)
    expect(await screen.findByText("Draft question?")).toBeInTheDocument()

    // Switch to Security Audit Trail tab and filter by CRITICAL
    await user.click(screen.getByRole("tab", { name: /security audit trail/i }))
    expect(screen.getByText("AUTH_LOGIN_SUCCESS")).toBeInTheDocument()
    expect(screen.getByText("AUTH_FORBIDDEN_ACCESS")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "CRITICAL" }))
    expect(screen.queryByText("AUTH_LOGIN_SUCCESS")).not.toBeInTheDocument()
    expect(screen.getByText("AUTH_FORBIDDEN_ACCESS")).toBeInTheDocument()
  })
})
