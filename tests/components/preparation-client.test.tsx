// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { PreparationClient } from "@/components/platform/preparation-client"
import { PreparationSavedProvider } from "@/components/platform/preparation-saved-context"
import { SaveToPreparationButton } from "@/components/platform/save-to-preparation-button"

const mockPush = vi.fn()
const mockReplace = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  usePathname: () => "/preparation",
  useSearchParams: () => new URLSearchParams(),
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

describe("PreparationClient planner UX & persisted Toggle SaveToPreparationButton", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    mockPush.mockReset()
    mockReplace.mockReset()
  })

  it("renders live progress, note, ready-to-complete nudge, pinning, and unavailable remove", async () => {
    const user = userEvent.setup()
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        const url = String(input)
        const method = (init?.method ?? "GET").toUpperCase()
        if (url.includes("/preparation/item-unavail") && method === "DELETE") {
          return jsonResponse({ id: "item-unavail" })
        }
        if (url.includes("/preparation/item-active") && method === "PATCH") {
          return jsonResponse({ item: { id: "item-active", completed: true } })
        }
        if (url.includes("/preparation?")) {
          return jsonResponse({
            items: [
              {
                id: "item-active",
                kind: "EXAM",
                title: "47th BCS Live Test",
                subtitle: "30 min",
                href: "/exams/exam_bcs_47_live",
                completed: false,
                pinned: true,
                targetDateIso: "2027-01-05",
                note: "সংবিধান রিভিশন দিয়ে পরীক্ষা দেব",
                available: true,
                live: {
                  attemptCount: 2,
                  bestScoreCenti: 850,
                  readyToComplete: true,
                },
                createdAtMs: Date.now(),
                updatedAtMs: Date.now(),
                examId: "exam_bcs_47_live",
              },
              {
                id: "item-unavail",
                kind: "EXAM",
                title: "Unavailable item",
                subtitle: "This item is no longer available.",
                href: "/preparation",
                completed: false,
                pinned: false,
                targetDateIso: null,
                note: null,
                available: false,
                createdAtMs: Date.now() - 1000,
                updatedAtMs: Date.now() - 1000,
                examId: "deleted_exam",
              },
            ],
            counts: {
              all: 3,
              study: 0,
              exam: 3,
              practice: 0,
              review: 0,
              paper: 0,
              mistakes: 0,
              completed: 1,
              pinned: 1,
            },
            pagination: {
              page: 1,
              pageSize: 12,
              total: 2,
              totalPages: 1,
              hasPrev: false,
              hasNext: false,
            },
          })
        }
        return jsonResponse({})
      })

    render(
      <QueryClientProvider client={createClient()}>
        <PreparationClient />
      </QueryClientProvider>
    )

    expect(await screen.findByText("47th BCS Live Test")).toBeInTheDocument()
    expect(screen.getByText(/Taken 2× · Best 8\.50/)).toBeInTheDocument()
    expect(
      screen.getByText("সংবিধান রিভিশন দিয়ে পরীক্ষা দেব")
    ).toBeInTheDocument()
    expect(screen.getByText("Unavailable")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /Retake/i })).toHaveAttribute(
      "href",
      "/exams/exam_bcs_47_live"
    )

    // Smart ready-to-complete nudge marks completed via PATCH
    await user.click(
      screen.getByRole("button", { name: /Ready — mark as completed/i })
    )
    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.some(
          ([u, init]) =>
            String(u).includes("/preparation/item-active") &&
            init?.method === "PATCH"
        )
      ).toBe(true)
    })

    // Unavailable item exposes direct remove button
    await user.click(screen.getByRole("button", { name: "Remove from list" }))
    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.some(
          ([u, init]) =>
            String(u).includes("/preparation/item-unavail") &&
            init?.method === "DELETE"
        )
      ).toBe(true)
    })

    expect(
      screen.queryByRole("button", { name: /Clear completed/i })
    ).not.toBeInTheDocument()
  })

  it("shows persisted saved state and allows 1-click unsave via PreparationSavedProvider", async () => {
    const user = userEvent.setup()
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        const method = (init?.method ?? "GET").toUpperCase()
        if (method === "DELETE") {
          return jsonResponse({ id: "prep_1" })
        }
        return jsonResponse({
          keys: {
            "EXAM:exam_bcs_47_live": { id: "prep_1", completed: false },
          },
          activeCount: 1,
        })
      })

    render(
      <QueryClientProvider client={createClient()}>
        <PreparationSavedProvider>
          <SaveToPreparationButton
            item={{ kind: "EXAM", examId: "exam_bcs_47_live" }}
            title="47th BCS"
          />
        </PreparationSavedProvider>
      </QueryClientProvider>
    )

    const btn = await screen.findByRole("button", {
      name: "47th BCS saved to My Preparation",
    })
    expect(btn).toHaveAttribute("aria-pressed", "true")

    await user.click(btn)
    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.some(
          ([u, init]) =>
            String(u).includes("/preparation/prep_1") &&
            init?.method === "DELETE"
        )
      ).toBe(true)
    })
  })

  it("filters via clean Filter Popover and exposes contextual empty-state add CTA", async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input)
      if (url.includes("/curriculum")) {
        return jsonResponse({ subjects: [], topics: [] })
      }
      if (url.includes("kind=STUDY")) {
        return jsonResponse({
          items: [],
          counts: {
            all: 2,
            study: 0,
            exam: 2,
            practice: 0,
            review: 0,
            paper: 0,
            mistakes: 0,
            completed: 1,
            pinned: 0,
          },
          pagination: {
            page: 1,
            pageSize: 12,
            total: 0,
            totalPages: 1,
            hasPrev: false,
            hasNext: false,
          },
        })
      }
      return jsonResponse({
        items: [
          {
            id: "exam-1",
            kind: "EXAM",
            title: "BCS Preliminary Mock",
            subtitle: "40 min",
            href: "/exams/exam-1",
            completed: false,
            pinned: false,
            targetDateIso: null,
            note: null,
            available: true,
            createdAtMs: Date.now(),
            updatedAtMs: Date.now(),
            examId: "exam-1",
          },
        ],
        counts: {
          all: 2,
          study: 0,
          exam: 2,
          practice: 0,
          review: 0,
          paper: 0,
          mistakes: 0,
          completed: 1,
          pinned: 0,
        },
        pagination: {
          page: 1,
          pageSize: 12,
          total: 1,
          totalPages: 1,
          hasPrev: false,
          hasNext: false,
        },
      })
    })

    render(
      <QueryClientProvider client={createClient()}>
        <PreparationClient />
      </QueryClientProvider>
    )

    expect(await screen.findByText("BCS Preliminary Mock")).toBeInTheDocument()

    // Open clean Filter Popover and select Study (STUDY)
    await user.click(screen.getByRole("button", { name: /Filters/i }))
    await user.click(screen.getByRole("radio", { name: /Study/i }))

    expect(
      await screen.findByText('No "Study" tasks found')
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: /Add Study/i })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: /Clear all/i })
    ).toBeInTheDocument()
  })

  it("renders STUDY card mastery progressbar, completed video status, and ready-to-complete bar", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      jsonResponse({
        items: [
          {
            id: "study-1",
            kind: "STUDY",
            title: "Clauses, Conditionals & Prepositions",
            subtitle: "English Grammar & Usage",
            href: "/study-materials?topicId=topic-1",
            completed: false,
            pinned: false,
            targetDateIso: null,
            note: null,
            available: true,
            live: {
              masteryPercent: 41,
              videosWatched: 1,
              videosTotal: 1,
              readyToComplete: true,
            },
            createdAtMs: Date.now(),
            updatedAtMs: Date.now(),
            subjectId: "subj-1",
            topicId: "topic-1",
          },
        ],
        counts: {
          all: 1,
          study: 1,
          exam: 0,
          practice: 0,
          review: 0,
          paper: 0,
          mistakes: 0,
          completed: 0,
          pinned: 0,
        },
        pagination: {
          page: 1,
          pageSize: 12,
          total: 1,
          totalPages: 1,
          hasPrev: false,
          hasNext: false,
        },
      })
    )

    render(
      <QueryClientProvider client={createClient()}>
        <PreparationClient />
      </QueryClientProvider>
    )

    expect(
      await screen.findByText("Clauses, Conditionals & Prepositions")
    ).toBeInTheDocument()
    expect(screen.getByText("English Grammar & Usage")).toBeInTheDocument()
    expect(screen.getByRole("progressbar", { name: "Mastery 41%" })).toHaveAttribute(
      "aria-valuenow",
      "41"
    )
    expect(screen.getByText("1/1 videos")).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: /Ready — mark as completed/i })
    ).toBeInTheDocument()
  })

  it("opens native mobile bottom sheet with search, progress, and filters on phone viewports", async () => {
    const user = userEvent.setup()
    const origWidth = window.innerWidth
    Object.defineProperty(window, "innerWidth", {
      writable: true,
      configurable: true,
      value: 375,
    })

    try {
      vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
        jsonResponse({
          items: [
            {
              id: "study-m1",
              kind: "STUDY",
              title: "Mobile Compact Item",
              subtitle: "Bangla",
              href: "/study-materials?topicId=t1",
              completed: false,
              pinned: false,
              targetDateIso: null,
              note: null,
              available: true,
              createdAtMs: Date.now(),
              updatedAtMs: Date.now(),
            },
          ],
          counts: {
            all: 3,
            study: 3,
            exam: 0,
            practice: 0,
            review: 0,
            paper: 0,
            mistakes: 0,
            completed: 1,
            pinned: 0,
          },
          pagination: {
            page: 1,
            pageSize: 12,
            total: 1,
            totalPages: 1,
            hasPrev: false,
            hasNext: false,
          },
        })
      )

      render(
        <QueryClientProvider client={createClient()}>
          <PreparationClient />
        </QueryClientProvider>
      )

      expect(await screen.findByText("Mobile Compact Item")).toBeInTheDocument()
      expect(
        screen.getByRole("button", { name: "Add to Preparation" })
      ).toBeInTheDocument()

      await user.click(screen.getByRole("button", { name: /Filters/i }))

      expect(await screen.findByText("Search & Filters")).toBeInTheDocument()
      expect(
        screen.getByPlaceholderText("Search topics, exams, or notes…")
      ).toBeInTheDocument()
      expect(screen.getByText("Overall Progress")).toBeInTheDocument()
      expect(screen.getByRole("radio", { name: /Study/i })).toBeInTheDocument()
    } finally {
      Object.defineProperty(window, "innerWidth", {
        writable: true,
        configurable: true,
        value: origWidth,
      })
    }
  })
})
