// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it } from "vitest"
import { HeroGoalExplorer } from "@/components/hero-goal-explorer"

afterEach(cleanup)

describe("Homepage learning goal explorer", () => {
  it("starts with career preparation without stealing focus", () => {
    render(<HeroGoalExplorer />)

    expect(screen.getByRole("tab", { name: "চাকরি" })).toHaveAttribute(
      "aria-selected",
      "true"
    )
    expect(
      screen.getByRole("link", { name: "পরীক্ষাগুলো দেখুন" })
    ).toHaveAttribute("href", "/exams")
    expect(screen.getByRole("link", { name: "নমুনা MCQ দেখুন" })).toHaveAttribute(
      "href",
      "#live-demo"
    )
    expect(document.activeElement).toBe(document.body)
  })

  it("lets a pointer select a new destination before choosing to navigate", async () => {
    const user = userEvent.setup()
    const initialLocation = window.location.href
    render(<HeroGoalExplorer />)

    const learningTab = screen.getByRole("tab", { name: "নতুন শেখা" })
    await user.click(learningTab)
    expect(
      screen.getByRole("link", { name: "বিষয়গুলো ঘুরে দেখুন" })
    ).toHaveAttribute("href", "/study-materials")
    expect(learningTab).toHaveFocus()
    expect(learningTab).toHaveAttribute("data-pointer-focus", "true")

    const admissionTab = screen.getByRole("tab", { name: "ভর্তি" })
    await user.click(admissionTab)
    expect(
      screen.getByRole("link", { name: "প্রশ্নব্যাংক দেখুন" })
    ).toHaveAttribute("href", "/question-bank")
    expect(screen.getByRole("link", { name: "নমুনা MCQ দেখুন" })).toHaveAttribute(
      "href",
      "#live-demo"
    )
    expect(
      screen.queryByRole("link", { name: "বিষয়গুলো ঘুরে দেখুন" })
    ).not.toBeInTheDocument()
    expect(admissionTab).toHaveFocus()
    expect(window.location.href).toBe(initialLocation)
  })

  it("supports arrow-key goal selection while keeping the demo available", async () => {
    const user = userEvent.setup()
    const initialLocation = window.location.href
    render(<HeroGoalExplorer />)

    await user.tab()
    expect(screen.getByRole("tab", { name: "চাকরি" })).toHaveFocus()
    await user.keyboard("{ArrowRight}")
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "ভর্তি" })).toHaveFocus()
    )
    expect(
      screen.getByRole("link", { name: "প্রশ্নব্যাংক দেখুন" })
    ).toHaveAttribute("href", "/question-bank")

    await user.keyboard("{ArrowRight}")
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "নতুন শেখা" })).toHaveFocus()
    )
    expect(
      screen.getByRole("tab", { name: "নতুন শেখা" })
    ).not.toHaveAttribute("data-pointer-focus")
    expect(
      screen.getByRole("link", { name: "বিষয়গুলো ঘুরে দেখুন" })
    ).toHaveAttribute("href", "/study-materials")
    expect(screen.getByRole("link", { name: "নমুনা MCQ দেখুন" })).toHaveAttribute(
      "href",
      "#live-demo"
    )
    expect(window.location.href).toBe(initialLocation)
  })
})
