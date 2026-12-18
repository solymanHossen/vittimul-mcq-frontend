// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import api from "@/lib/api"
import { LandingQuestionBank } from "@/components/landing-question-bank"

vi.mock("@/lib/api", () => ({ default: { get: vi.fn() } }))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("Landing category colors", () => {
  it("uses the saved color by category code regardless of API ordering", async () => {
    vi.mocked(api.get).mockResolvedValue({
      data: {
        categories: [
          { code: "MEDICAL", brandColor: "#dc2626" },
          { code: "BCS", brandColor: "#0d6e5b" },
          { code: "ADMISSION", brandColor: "#4736e6" },
          { code: "BANK", brandColor: "#1d4ed8" },
        ],
      },
    } as never)
    render(<LandingQuestionBank />)
    for (const [name, color] of [
      [/BCS ও সরকারি/, "#0d6e5b"],
      [/বিশ্ববিদ্যালয় ভর্তি/, "#4736e6"],
      [/মেডিকেল ও ডেন্টাল/, "#dc2626"],
      [/ব্যাংক ও আর্থিক/, "#1d4ed8"],
    ] as const) {
      await waitFor(() =>
        expect(
          screen
            .getByRole("link", { name })
            .style.getPropertyValue("--category-light-primary")
        ).toBe(color)
      )
    }
    expect(api.get).toHaveBeenCalledWith("/categories")
  })
  it("keeps the regular site theme and links when category loading fails", async () => {
    vi.mocked(api.get).mockRejectedValue(new Error("Unavailable"))
    render(<LandingQuestionBank />)
    await waitFor(() => expect(api.get).toHaveBeenCalled())
    const card = screen.getByRole("link", { name: /BCS ও সরকারি/ })
    expect(card).not.toHaveClass("landing-category-card")
    expect(card).toHaveAttribute("href", "/question-bank?q=BCS")
  })
})
