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

describe("PreparationClient & persisted SaveToPreparationButton", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    mockPush.mockReset()
    mockReplace.mockReset()
  })

  it("renders unavailable items with a safe remove button instead of a broken launch CTA, and supports clearing completed items", async () => {
    const user = userEvent.setup()
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(async (input, init) => {
        const url = String(input)
        const method = (init?.method ?? "GET").toUpperCase()
        if (url.includes("/preparation?scope=completed") && method === "DELETE") {
          return jsonResponse({ deletedCount: 1 })
        }
        if (url.includes("/preparation/item-unavail") && method === "DELETE") {
          return jsonResponse({ id: "item-unavail" })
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
                available: true,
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
              completed: 1,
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
    expect(screen.getByText("উপলব্ধ নয়")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /পরীক্ষা দিন/i })).toHaveAttribute(
      "href",
      "/exams/exam_bcs_47_live"
    )

    // Unavailable item exposes direct remove button and deletes cleanly
    await user.click(screen.getByRole("button", { name: "তালিকা থেকে সরান" }))
    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.some(
          ([u, init]) =>
            String(u).includes("/preparation/item-unavail") &&
            init?.method === "DELETE"
        )
      ).toBe(true)
    })

    // Clear completed button triggers DELETE /preparation?scope=completed
    await user.click(screen.getByRole("button", { name: "সম্পন্নগুলো সরান" }))
    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.some(
          ([u, init]) =>
            String(u).includes("/preparation?scope=completed") &&
            init?.method === "DELETE"
        )
      ).toBe(true)
    })
  })

  it("shows persisted saved state on SaveToPreparationButton via PreparationSavedProvider", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({
        keys: {
          "EXAM:exam_bcs_47_live": { id: "prep_1", completed: false },
        },
        activeCount: 1,
      })
    )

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

    await waitFor(() => {
      expect(
        screen.getByRole("button", {
          name: "47th BCS প্রস্তুতিতে যোগ করা হয়েছে",
        })
      ).toBeDisabled()
    })
  })
})
