// @vitest-environment happy-dom
import { describe, it, expect, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { StatCard } from "@/components/ui/stat-card"
import { EmptyState } from "@/components/ui/empty-state"
import { Button } from "@/components/ui/button"
import { Toaster } from "@/components/ui/sonner"
import { toast } from "sonner"

describe("Design System UI Primitives", () => {
  it("renders Badge variants with optional pulse dot", () => {
    render(
      <Badge variant="live" dot>
        Live Exam
      </Badge>
    )
    expect(screen.getByText("Live Exam")).toBeInTheDocument()
  })

  it("clamps Progress values and sets accessible ARIA attributes", () => {
    render(<Progress value={140} max={100} label="Mastery progress" />)
    const bar = screen.getByRole("progressbar", { name: /mastery progress/i })
    expect(bar).toHaveAttribute("aria-valuenow", "100")
    expect(bar).toHaveAttribute("aria-valuemax", "100")
  })

  it("renders StatCard with label, value, and hint", () => {
    render(
      <StatCard
        label="Final Score"
        value="18.50 pts"
        hint="Exact centi-mark precision"
        tone="success"
      />
    )
    expect(screen.getByText("Final Score")).toBeInTheDocument()
    expect(screen.getByText("18.50 pts")).toBeInTheDocument()
    expect(screen.getByText("Exact centi-mark precision")).toBeInTheDocument()
  })

  it("renders EmptyState and handles action click", async () => {
    const user = userEvent.setup()
    const onReset = vi.fn()
    render(
      <EmptyState
        title="No matching exams"
        description="Reset your filters to view all exams."
        action={<Button onClick={onReset}>Reset Filters</Button>}
      />
    )
    expect(screen.getByText("No matching exams")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /reset filters/i }))
    expect(onReset).toHaveBeenCalledTimes(1)
  })

  it("renders themed Toaster with custom Vittimul styling and accessible close button", async () => {
    const user = userEvent.setup()
    const onUndo = vi.fn()
    render(<Toaster />)

    toast.success("Exam archived.", {
      description: "Moved to Practice Archive.",
      action: { label: "Undo", onClick: onUndo },
    })

    expect(await screen.findByText("Exam archived.")).toBeInTheDocument()
    expect(screen.getByText("Moved to Practice Archive.")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Undo" }))
    expect(onUndo).toHaveBeenCalledTimes(1)
    expect(
      screen.getByRole("button", { name: "Close notification" })
    ).toBeInTheDocument()
    toast.dismiss()
  })
})
