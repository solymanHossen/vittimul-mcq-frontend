// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { StudyMaterialsClient } from "@/components/platform/study-materials-client"

const push = vi.fn()
vi.mock("next/navigation", async () => {
  const { useSyncExternalStore } = await import("react")
  return {
    useRouter: () => ({
      push,
      replace: (href: string) => {
        window.history.replaceState({}, "", href)
        window.dispatchEvent(new Event("popstate"))
      },
    }),
    usePathname: () => "/study-materials",
    useSearchParams: () =>
      new URLSearchParams(
        useSyncExternalStore(
          (listener) => {
            window.addEventListener("popstate", listener)
            return () => window.removeEventListener("popstate", listener)
          },
          () => window.location.search
        )
      ),
  }
})
vi.mock("@/components/platform/youtube-lesson-player", () => ({
  YouTubeLessonPlayer: () => <div>Lesson player</div>,
}))
vi.mock("@/components/platform/workspace-category-context", () => ({
  useWorkspaceCategory: () => ({ selectedCode: "ALL" }),
}))
const topic = {
  id: "grammar",
  subjectId: "english",
  name: "Grammar",
  description: "Grammar rules",
  order: 1,
}
const video = {
  id: "v1",
  youtubeVideoId: "sample",
  title: "Parts of Speech",
  durationSec: 600,
  topicId: topic.id,
  subjectId: "english",
  subjectName: "English",
  topicName: "Grammar",
  linkedExams: [],
}
const resource = {
  id: "r1",
  kind: "STUDY_NOTE",
  title: "Grammar revision",
  description: "Quick revision notes",
  contentMd: "Read these grammar rules.",
  fileUrl: null,
  pageCount: 4,
  isFree: true,
  isLocked: false,
  categoryName: "BCS",
}
const graph = {
  subjects: [{ id: "english", slug: "english", name: "English", order: 1 }],
  topics: [topic],
  prerequisites: [],
  videos: [video],
  videoItems: [video],
  topicMastery: [],
  confusionGroups: [],
  linkedExams: [],
  videoProgress: {
    v1: {
      videoLessonId: "v1",
      watchPercent: 35,
      completedAtMs: null,
      durationSec: 600,
      watchedSec: 210,
      lastPositionSec: 210,
      maxReachedSec: 210,
    },
  },
}
function response(data: unknown, status = 200) {
  return new Response(
    JSON.stringify({
      success: status < 400,
      message: status < 400 ? "OK" : "Try again",
      data,
    }),
    { status, headers: { "Content-Type": "application/json" } }
  )
}
function setup({ pdf = false, deferred = false, gatedVideo = false } = {}) {
  const payloads: Record<string, unknown>[] = []
  const requests: string[] = []
  let finish: (() => void) | undefined
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = String(input)
    requests.push(url)
    if (url.includes("/curriculum"))
      return response(
        gatedVideo
          ? {
              ...graph,
              videoItems: [
                {
                  ...video,
                  linkedExams: [
                    {
                      id: "linked",
                      title: "Linked exam",
                      requireVideoBeforeExam: true,
                      minVideoWatchPercent: 90,
                    },
                  ],
                },
              ],
              videoProgress: {
                v1: { ...graph.videoProgress.v1, watchPercent: 85 },
              },
            }
          : graph
      )
    if (url.includes("/study-resources"))
      return response({
        resources: [
          {
            ...resource,
            ...(pdf
              ? { contentMd: null, fileUrl: "https://example.com/grammar.pdf" }
              : {}),
          },
        ],
      })
    if (url.includes("/exams") && init?.method === "POST") {
      payloads.push(JSON.parse(String(init.body)))
      if (deferred)
        await new Promise<void>((resolve) => {
          finish = resolve
        })
      return response({ exam: { id: "practice" } }, 201)
    }
    return response({})
  })
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <StudyMaterialsClient />
    </QueryClientProvider>
  )
  return { payloads, requests, finish: () => finish?.() }
}
describe("Study materials clear learning flow", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    push.mockReset()
    window.history.replaceState({}, "", "/study-materials")
    localStorage.clear()
  })
  it("resumes a lesson from the focused continue action", async () => {
    setup()
    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: "Continue lesson" }))
    const dialog = screen.getByRole("dialog")
    expect(
      within(dialog).getByRole("heading", { name: "Parts of Speech" })
    ).toBeInTheDocument()
    expect(within(dialog).getByText("Lesson player")).toBeInTheDocument()
  })
  it("shows notes with their own search and opens the reader", async () => {
    setup()
    const user = userEvent.setup()
    await user.click(await screen.findByRole("tab", { name: "Notes & PDFs" }))
    expect(
      await screen.findByRole("heading", { name: "Grammar revision" })
    ).toBeInTheDocument()
    expect(
      screen.queryByRole("textbox", { name: "Search study materials" })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("region", { name: "Continue watching" })
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Read Now" }))
    expect(
      within(screen.getByRole("dialog")).getByText("Read these grammar rules.")
    ).toBeInTheDocument()
  })
  it("opens a PDF directly when it has no inline content", async () => {
    window.history.replaceState({}, "", "/study-materials?view=resources")
    setup({ pdf: true })
    const link = await screen.findByRole("link", { name: "Open PDF" })
    expect(link).toHaveAttribute("href", "https://example.com/grammar.pdf")
    expect(link).toHaveAttribute("rel", "noopener noreferrer")
    expect(
      screen.queryByRole("button", { name: "Read Now" })
    ).not.toBeInTheDocument()
  })
  it("clears video-only facets when switching to subjects", async () => {
    window.history.replaceState(
      {},
      "",
      "/study-materials?watch=watched&attempt=attempted"
    )
    setup()
    await userEvent
      .setup()
      .click(await screen.findByRole("tab", { name: "Subjects" }))
    await screen.findByRole("heading", { name: "English" })
    expect(window.location.search).toBe("?view=subjects")
    await userEvent.setup().click(screen.getByRole("button", { name: "Open" }))
    expect(
      await screen.findByRole("heading", { name: "Grammar" })
    ).toBeInTheDocument()
  })
  it("uses the linked exam's actual watch requirement in the watched filter", async () => {
    window.history.replaceState({}, "", "/study-materials?watch=watched")
    setup({ gatedVideo: true })
    expect(await screen.findByText("No watched videos yet")).toBeInTheDocument()
    expect(screen.queryByRole("article")).not.toBeInTheDocument()
  })
  it("sends a single chapter practice request after a double click", async () => {
    const { payloads, finish } = setup({ deferred: true })
    const user = userEvent.setup()
    await user.dblClick(await screen.findByRole("button", { name: "Practice" }))
    expect(payloads).toHaveLength(1)
    expect(payloads[0]).toMatchObject({
      mode: "CUSTOM_PRACTICE",
      topicId: "grammar",
      maxQuestions: 10,
      videoLessonId: "v1",
    })
    finish()
    await waitFor(() => expect(push).toHaveBeenCalledWith("/exams/practice"))
  })
})
