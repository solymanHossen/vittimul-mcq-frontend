// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { DashboardHubClient } from "@/components/platform/dashboard-hub-client"
import type { DailyOutputPoint } from "@/types/domain"

const mockPush = vi.fn()
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, refresh: vi.fn() }),
  usePathname: () => "/dashboard",
}))

const clients: QueryClient[] = []
const weakTopics = [
  {
    topicId: "constitution",
    topicName: "Constitution of Bangladesh",
    subjectName: "Bangladesh Affairs",
    totalAnswered: 10,
    totalCorrect: 3,
    masteryScore: 30,
  },
  {
    topicId: "english",
    topicName: "English Prepositions",
    subjectName: "English",
    totalAnswered: 10,
    totalCorrect: 5,
    masteryScore: 50,
  },
]

function day(
  daysAgo: number,
  questionsSolved: number,
  minutesStudied: number
): DailyOutputPoint {
  const date = new Date()
  date.setUTCDate(date.getUTCDate() - daysAgo)
  return {
    dateIso: date.toISOString().slice(0, 10),
    dayLabel: String(date.getUTCDate()).padStart(2, "0"),
    questionsSolved,
    minutesStudied,
    accuracy: 75,
  }
}

function jsonRes(data: unknown, status = 200) {
  return new Response(
    JSON.stringify({
      success: status < 400,
      message: status < 400 ? "OK" : "Practice unavailable",
      data,
    }),
    { status, headers: { "Content-Type": "application/json" } }
  )
}

function mockDashboard({
  attempts = [],
  dailyOutput = [day(2, 5, 8), day(1, 12, 15), day(0, 8, 10)],
  failFirstLaunch = false,
}: {
  attempts?: Record<string, unknown>[]
  dailyOutput?: DailyOutputPoint[]
  failFirstLaunch?: boolean
} = {}) {
  const requests: string[] = []
  const launches: Record<string, unknown>[] = []
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = String(input)
    requests.push(url)
    if (url.endsWith("/api/v1/exams") && init?.method === "POST") {
      launches.push(JSON.parse(String(init.body)) as Record<string, unknown>)
      if (failFirstLaunch && launches.length === 1) return jsonRes({}, 503)
      return jsonRes({ exam: { id: "practice_created" } }, 201)
    }
    if (url.endsWith("/api/v1/attempts")) return jsonRes({ attempts })
    if (url.endsWith("/api/v1/curriculum"))
      return jsonRes({ topicMastery: weakTopics })
    if (url.endsWith("/api/v1/reviews"))
      return jsonRes({ dueCount: 2, cards: [] })
    if (url.includes("/api/v1/workspace/summary"))
      return jsonRes({ dailyOutput, xp: 140, accuracy: 75, topLeaderboard: [] })
    return jsonRes({})
  })
  return { requests, launches }
}

function renderDashboard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  clients.push(client)
  return render(
    <QueryClientProvider client={client}>
      <DashboardHubClient />
    </QueryClientProvider>
  )
}

describe("Student dashboard interactions", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    mockPush.mockClear()
    window.localStorage.clear()
  })
  afterEach(() => {
    cleanup()
    for (const client of clients.splice(0)) client.clear()
  })

  it("starts a session for the selected weak topic and question count", async () => {
    const user = userEvent.setup()
    const { launches } = mockDashboard()
    renderDashboard()

    await user.click(await screen.findByRole("radio", { name: "Weak topics" }))
    await user.click(
      screen.getByRole("radio", { name: /#2 50% English Prepositions/i })
    )
    await user.click(screen.getByRole("radio", { name: "25Q" }))
    await user.click(
      screen.getByRole("button", { name: "Start practice sprint" })
    )

    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith("/exams/practice_created")
    )
    expect(launches).toHaveLength(1)
    expect(launches[0]).toMatchObject({
      mode: "CUSTOM_PRACTICE",
      topicId: "english",
      maxQuestions: 25,
    })
  })

  it("refreshes all four dashboard data sources when Refresh is pressed", async () => {
    const user = userEvent.setup()
    const { requests } = mockDashboard()
    renderDashboard()
    const refresh = await screen.findByRole("button", {
      name: "Refresh dashboard",
    })
    const endpoints = [
      "/attempts",
      "/curriculum",
      "/reviews",
      "/workspace/summary",
    ]
    await waitFor(() => expect(refresh).toBeEnabled())
    const originalCounts = endpoints.map(
      (endpoint) => requests.filter((url) => url.endsWith(endpoint)).length
    )
    expect(originalCounts).toEqual([1, 1, 1, 1])

    await user.click(refresh)

    await waitFor(() => {
      expect(
        endpoints.map(
          (endpoint) => requests.filter((url) => url.endsWith(endpoint)).length
        )
      ).toEqual([2, 2, 2, 2])
      expect(refresh).toBeEnabled()
    })
  })

  it("keeps customization choices and shows the error so the same session can be retried", async () => {
    const user = userEvent.setup()
    const { launches } = mockDashboard({ failFirstLaunch: true })
    renderDashboard()

    await user.click(
      await screen.findByRole("button", { name: "Customize practice" })
    )
    const dialog = screen.getByRole("dialog")
    await user.click(within(dialog).getByRole("radio", { name: /weak area/i }))
    await user.click(within(dialog).getByRole("radio", { name: "15 Qs" }))
    await user.click(
      within(dialog).getByRole("button", { name: "Start practice" })
    )

    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Practice unavailable"
    )
    expect(mockPush).not.toHaveBeenCalled()
    expect(
      within(dialog).getByRole("radio", { name: /weak area/i })
    ).toHaveAttribute("aria-checked", "true")
    expect(
      within(dialog).getByRole("radio", { name: "15 Qs" })
    ).toHaveAttribute("aria-checked", "true")

    await user.click(
      within(dialog).getByRole("button", { name: "Start practice" })
    )
    await waitFor(() =>
      expect(mockPush).toHaveBeenCalledWith("/exams/practice_created")
    )
    expect(launches).toHaveLength(2)
    expect(launches[0]).toMatchObject({
      topicId: "constitution",
      maxQuestions: 15,
    })
    expect(launches[1]).toEqual(launches[0])
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("excludes stale activity from today's goal and unfinished exams from performance metrics", async () => {
    mockDashboard({
      dailyOutput: [day(2, 50, 35)],
      attempts: [
        {
          id: "active",
          examId: "active_exam",
          examTitle: "Unfinished exam",
          status: "IN_PROGRESS",
          finalScoreCenti: 9900,
          totalCorrect: 0,
          totalWrong: 10,
          totalSkipped: 0,
        },
        {
          id: "completed",
          examId: "completed_exam",
          examTitle: "Completed exam",
          status: "COMPLETED",
          finalScoreCenti: 250,
          totalCorrect: 8,
          totalWrong: 2,
          totalSkipped: 0,
        },
      ],
    })
    renderDashboard()

    const goal = await screen.findByRole("progressbar", {
      name: "Daily question goal",
    })
    expect(goal).toHaveAttribute("aria-valuenow", "0")
    expect(
      within(screen.getByRole("link", { name: /best score/i })).getByText(
        "2.50"
      )
    ).toBeInTheDocument()
    expect(
      within(screen.getByRole("link", { name: /accuracy/i })).getByText("80%")
    ).toBeInTheDocument()
    expect(
      screen.getByRole("link", { name: "Resume unfinished exam" })
    ).toHaveAttribute("href", "/exams/active_exam")
  })

  it("supports keyboard day inspection and fetches the selected chart range", async () => {
    const user = userEvent.setup()
    const { requests } = mockDashboard()
    renderDashboard()
    const first = day(2, 5, 8)
    const middle = day(1, 12, 15)
    const last = day(0, 8, 10)
    const lastButton = await screen.findByRole("button", {
      name: `${last.dateIso}: 8 questions, 10 minutes`,
    })
    lastButton.focus()

    await user.keyboard("{ArrowLeft}")
    expect(
      screen.getByRole("button", {
        name: `${middle.dateIso}: 12 questions, 15 minutes`,
      })
    ).toHaveFocus()
    expect(screen.getByText(middle.dateIso)).toBeInTheDocument()
    await user.keyboard("{Home}")
    expect(
      screen.getByRole("button", {
        name: `${first.dateIso}: 5 questions, 8 minutes`,
      })
    ).toHaveFocus()
    expect(screen.getByText(first.dateIso)).toBeInTheDocument()
    await user.keyboard("{End}")
    expect(lastButton).toHaveFocus()
    expect(screen.getByText(last.dateIso)).toBeInTheDocument()
    await user.click(screen.getByRole("radio", { name: "14D" }))
    await waitFor(() =>
      expect(
        requests.some((url) => url.includes("/workspace/summary?days=14"))
      ).toBe(true)
    )
  })
})
