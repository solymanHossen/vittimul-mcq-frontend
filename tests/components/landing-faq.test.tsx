// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it } from "vitest"
import { LandingFaq } from "@/components/landing-faq"

afterEach(cleanup)
const items = [
  { q: "কোথা থেকে শুরু করব?", a: "পছন্দের বিষয় বেছে নিন।" },
  { q: "পরীক্ষা কীভাবে দেব?", a: "প্রকাশিত পরীক্ষার নিয়ম দেখুন।" },
]

describe("Homepage FAQ", () => {
  it("shows the chosen answer and allows it to be collapsed", async () => {
    const user = userEvent.setup()
    render(<LandingFaq items={items} />)
    const first = screen.getByRole("button", { name: items[0]!.q })
    const second = screen.getByRole("button", { name: items[1]!.q })
    expect(first).toHaveAttribute("aria-expanded", "false")
    await user.click(first)
    expect(first).toHaveAttribute("aria-expanded", "true")
    expect(screen.getByText(items[0]!.a)).toBeVisible()
    await user.click(second)
    expect(first).toHaveAttribute("aria-expanded", "false")
    expect(second).toHaveAttribute("aria-expanded", "true")
    await user.click(second)
    expect(second).toHaveAttribute("aria-expanded", "false")
  })

  it("supports keyboard navigation and activation without moving focus into answers", async () => {
    const user = userEvent.setup()
    render(<LandingFaq items={items} />)
    const second = screen.getByRole("button", { name: items[1]!.q })
    await user.tab()
    await user.keyboard("{ArrowDown}")
    await waitFor(() => expect(second).toHaveFocus())
    await user.keyboard("{Enter}")
    expect(second).toHaveAttribute("aria-expanded", "true")
    expect(second).toHaveFocus()
    expect(screen.getByText(items[1]!.a)).toBeVisible()
  })
})
