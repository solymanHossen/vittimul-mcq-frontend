// @vitest-environment happy-dom
import {
  cleanup,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { LandingSubjectDirectory } from "@/components/landing-subject-directory"
import { LandingExams } from "@/components/landing-exams"
import api from "@/lib/api"

vi.mock("@/lib/api", () => ({ default: { get: vi.fn() } }))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe("Landing discovery", () => {
  it("filters subjects without navigating and can clear the search", async () => {
    const user = userEvent.setup()
    render(<LandingSubjectDirectory />)
    await user.type(
      screen.getByRole("searchbox", { name: "বিষয় খুঁজুন" }),
      "ENGLISH"
    )
    const subjects = screen.getByRole("navigation", { name: "অনুশীলনের বিষয়" })
    expect(within(subjects).getAllByRole("link")).toHaveLength(1)
    expect(within(subjects).getByRole("link")).toHaveAttribute(
      "href",
      "/quick-practice?q=English"
    )
    await user.click(screen.getByRole("button", { name: "খোঁজা মুছুন" }))
    expect(within(subjects).getAllByRole("link")).toHaveLength(8)
  })
  it("recovers from an empty search", async () => {
    const user = userEvent.setup()
    render(<LandingSubjectDirectory />)
    await user.type(screen.getByRole("searchbox"), "nothing-matches")
    expect(
      screen.getByText("এই নামে কোনো বিষয় পাওয়া যায়নি")
    ).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "সব বিষয় দেখুন" }))
    expect(screen.getByRole("searchbox")).toHaveValue("")
  })
  it("lets users retry an unavailable exam list and offers a useful empty-state destination", async () => {
    vi.mocked(api.get)
      .mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValueOnce({ data: { exams: [] } } as never)
    const user = userEvent.setup()
    render(<LandingExams />)
    await user.click(
      await screen.findByRole("button", { name: "আবার চেষ্টা করুন" })
    )
    await waitFor(() =>
      expect(screen.getByText("নতুন পরীক্ষার অপেক্ষায়")).toBeInTheDocument()
    )
    expect(api.get).toHaveBeenCalledTimes(2)
    expect(
      screen.getByRole("link", { name: /প্রশ্নব্যাংক থেকে শুরু/ })
    ).toHaveAttribute("href", "/question-bank")
  })
})
