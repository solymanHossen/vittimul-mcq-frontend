// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { QuickPracticeClient } from "@/components/platform/quick-practice-client"

const push = vi.fn()
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }))
const graph = {
  subjects: [
    {
      id: "english",
      name: "English",
      slug: "english",
      description: "Grammar",
      order: 1,
    },
    {
      id: "math",
      name: "Math",
      slug: "math",
      description: "Numbers",
      order: 2,
    },
  ],
  topics: [
    {
      id: "grammar",
      subjectId: "english",
      name: "Grammar",
      description: "Grammar rules",
      order: 1,
    },
    {
      id: "algebra",
      subjectId: "math",
      name: "Algebra",
      description: "Equations",
      order: 1,
    },
  ],
  topicMastery: [
    {
      topicId: "grammar",
      masteryScore: 40,
      totalAnswered: 10,
      totalCorrect: 4,
    },
  ],
}
function response(data: unknown, status = 200) {
  return new Response(
    JSON.stringify({
      success: status < 400,
      data,
      message: status < 400 ? "OK" : "Please retry practice.",
    }),
    { status, headers: { "Content-Type": "application/json" } }
  )
}
function setup(options: { failFirst?: boolean; deferred?: boolean } = {}) {
  const payloads: Record<string, unknown>[] = []
  const requests: string[] = []
  let complete: (() => void) | undefined
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = String(input)
    requests.push(url)
    if (url.endsWith("/exams") && init?.method === "POST") {
      payloads.push(JSON.parse(String(init.body)))
      if (options.failFirst && payloads.length === 1) return response({}, 503)
      if (options.deferred)
        await new Promise<void>((resolve) => {
          complete = resolve
        })
      return response({ exam: { id: "created_exam" } }, 201)
    }
    if (url.includes("/workspace/summary")) return response({ streakDays: 3 })
    if (url.includes("/curriculum")) {
      if (url.includes("q=Math"))
        return response({
          ...graph,
          subjects: [graph.subjects[1]],
          topics: [graph.topics[1]],
          pagination: { page: 1, pageSize: 8, total: 1, totalPages: 1 },
        })
      return response(graph)
    }
    return response({})
  })
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  render(
    <QueryClientProvider client={client}>
      <QuickPracticeClient />
    </QueryClientProvider>
  )
  return { payloads, requests, finish: () => complete?.() }
}
async function select(label: string, option: string) {
  const user = userEvent.setup()
  await user.click(screen.getByRole("combobox", { name: label }))
  await user.click(await screen.findByRole("option", { name: option }))
}
async function moreOptions() {
  await userEvent
    .setup()
    .click(screen.getByText("More options", { exact: true }))
}

describe("Quick practice simplified flow", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    push.mockReset()
  })

  it("starts the default ten-question session with one primary action", async () => {
    const { payloads } = setup()
    const start = await screen.findByRole("button", {
      name: "Start 10 questions",
    })
    expect(
      screen.getByText("More options").closest("details")
    ).not.toHaveAttribute("open")
    expect(
      within(
        screen.getByRole("region", { name: "Practice setup" })
      ).getAllByRole("button", { name: /^Start/ })
    ).toHaveLength(1)
    await userEvent.setup().click(start)
    await waitFor(() =>
      expect(push).toHaveBeenCalledWith("/exams/created_exam")
    )
    expect(payloads[0]).toMatchObject({
      mode: "CUSTOM_PRACTICE",
      maxQuestions: 10,
      durationMin: 8,
    })
  })

  it("keeps the launch subject through browse searches and applies explicit advanced choices", async () => {
    const { payloads, requests } = setup()
    await screen.findByRole("button", { name: "Start 10 questions" })
    await select("Practice subject", "English")
    const user = userEvent.setup()
    await user.type(
      screen.getByRole("textbox", { name: "Search subjects or chapters" }),
      "Math"
    )
    await waitFor(() =>
      expect(requests.some((url) => url.includes("q=Math"))).toBe(true)
    )
    expect(
      screen.getByRole("combobox", { name: "Practice subject" })
    ).toHaveTextContent("English")
    await user.click(screen.getByRole("radio", { name: "20 questions" }))
    await moreOptions()
    await user.click(screen.getByRole("radio", { name: "Hard" }))
    await user.click(screen.getByRole("radio", { name: "Relaxed" }))
    expect(screen.getByText("180 min limit")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Start 20 questions" }))
    await waitFor(() => expect(payloads).toHaveLength(1))
    expect(payloads[0]).toMatchObject({
      subjectId: "english",
      difficulty: 4,
      maxQuestions: 20,
      durationMin: 180,
    })
  })

  it("prevents duplicate starts and shows loading until navigation", async () => {
    const { payloads, finish } = setup({ deferred: true })
    const start = await screen.findByRole("button", {
      name: "Start 10 questions",
    })
    await userEvent.setup().dblClick(start)
    await waitFor(() => expect(payloads).toHaveLength(1))
    expect(screen.getByRole("button", { name: /Starting…/ })).toBeDisabled()
    finish()
    await waitFor(() => expect(push).toHaveBeenCalled())
  })

  it("keeps the selected count on failure and allows a retry", async () => {
    const { payloads } = setup({ failFirst: true })
    await screen.findByRole("button", { name: "Start 10 questions" })
    const user = userEvent.setup()
    await user.click(screen.getByRole("radio", { name: "30 questions" }))
    await user.click(screen.getByRole("button", { name: "Start 30 questions" }))
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Please retry practice."
    )
    expect(push).not.toHaveBeenCalled()
    await user.click(screen.getByRole("button", { name: "Start 30 questions" }))
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(payloads).toHaveLength(2)
    expect(payloads[1]).toEqual(payloads[0])
  })

  it("lets a custom chapter test explicitly return to all subjects", async () => {
    const { payloads } = setup()
    await screen.findByRole("button", { name: "Start 10 questions" })
    await select("Practice subject", "English")
    await moreOptions()
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Choose a chapter" }))
    const dialog = await screen.findByRole("dialog")
    await select("Subject", "All Subjects")
    await userEvent
      .setup()
      .click(within(dialog).getByRole("button", { name: "Start Practice" }))
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(payloads[0]).toMatchObject({
      mode: "CUSTOM_PRACTICE",
      maxQuestions: 10,
    })
    expect(payloads[0]).not.toHaveProperty("subjectId")
    expect(payloads[0]).not.toHaveProperty("topicId")
  })
  it("keeps chapter length separate from the main session and launches the chosen chapter", async () => {
    const { payloads } = setup()
    await screen.findByRole("button", { name: "Start 10 questions" })
    const user = userEvent.setup()
    await user.click(
      within(
        screen.getByRole("region", { name: "Browse by subject" })
      ).getByRole("button", { name: /^English/ })
    )
    expect(
      await screen.findByRole("heading", { name: "Grammar" })
    ).toBeInTheDocument()
    await user.click(screen.getByRole("radio", { name: "15 Qs" }))
    await user.click(screen.getByRole("button", { name: "Start (15 Qs)" }))
    await waitFor(() => expect(push).toHaveBeenCalled())
    expect(payloads[0]).toMatchObject({
      subjectId: "english",
      topicId: "grammar",
      maxQuestions: 15,
    })
    await user.click(screen.getByRole("button", { name: "Back to subjects" }))
    expect(
      await screen.findByRole("button", { name: "Start 10 questions" })
    ).toBeInTheDocument()
  })
})
