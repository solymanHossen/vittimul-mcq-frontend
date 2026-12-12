// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { InteractiveMcqDemo } from "@/components/interactive-mcq-demo"

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe("Homepage practice demo", () => {
  it("starts timing only after interaction and leaves expired questions unscored", () => {
    vi.useFakeTimers()
    render(<InteractiveMcqDemo />)
    act(() => vi.advanceTimersByTime(60_000))
    expect(screen.getByText("৪৫ সেকেন্ড")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("radio", { name: /৪% কমবে/ }))
    act(() => vi.advanceTimersByTime(45_000))
    expect(screen.getByText("সময় শেষ—সমাধান দেখে নিন")).toBeInTheDocument()
    expect(screen.getByText("স্কোর ০")).toBeInTheDocument()
    expect(screen.getByRole("radio", { name: /৪% কমবে/ })).toBeDisabled()
  })

  it("scores once, shows explanations and resets the practice", () => {
    render(<InteractiveMcqDemo />)
    expect(
      screen.getByRole("button", { name: /উত্তর যাচাই করুন/ })
    ).toBeDisabled()
    fireEvent.click(screen.getByRole("radio", { name: /একই থাকবে/ }))
    fireEvent.click(screen.getByRole("button", { name: /উত্তর যাচাই করুন/ }))
    expect(screen.getByText("স্কোর -০.২৫")).toBeInTheDocument()
    expect(screen.getByText("ভুল থেকেই নতুন শেখা")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /নতুন করে শুরু/ }))
    expect(screen.getByText("স্কোর ০")).toBeInTheDocument()
    expect(screen.getByRole("radio", { name: /একই থাকবে/ })).not.toBeChecked()
    expect(screen.queryByText("ভুল থেকেই নতুন শেখা")).not.toBeInTheDocument()
  })

  it("finishes a three-question session instead of accumulating repeated scores", () => {
    render(<InteractiveMcqDemo />)
    for (const [index, answer] of [
      "৪% কমবে",
      "রবীন্দ্রনাথ ঠাকুর",
      "০ ও ১",
    ].entries()) {
      fireEvent.click(screen.getByRole("radio", { name: new RegExp(answer) }))
      fireEvent.click(screen.getByRole("button", { name: /উত্তর যাচাই করুন/ }))
      fireEvent.click(
        screen.getByRole("button", {
          name: index === 2 ? /ফলাফল দেখুন/ : /পরের প্রশ্ন/,
        })
      )
    }
    expect(screen.getByText(/আপনার স্কোর ৩ \/ ৩/)).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /শেখা শুরু করুন/ })).toHaveAttribute(
      "href",
      "/register"
    )
    fireEvent.click(screen.getByRole("button", { name: /আবার চেষ্টা করুন/ }))
    expect(screen.getByText("স্কোর ০")).toBeInTheDocument()
    expect(screen.getByText("প্রশ্ন ১ / ৩")).toBeInTheDocument()
  })
})
