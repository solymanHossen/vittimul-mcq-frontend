// @vitest-environment happy-dom
import { useState } from "react"
import { describe, expect, it } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { DatePicker, DateTimePicker } from "@/components/ui/date-picker"

function ControlledDatePicker({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial)
  return (
    <DatePicker
      aria-label="Target date"
      value={value}
      onChange={setValue}
      placeholder="Pick a date"
    />
  )
}

function ControlledDateTimePicker({ initial = "" }: { initial?: string }) {
  const [value, setValue] = useState(initial)
  return (
    <DateTimePicker
      aria-label="Start date and time"
      value={value}
      onChange={setValue}
      placeholder="Select date & time"
    />
  )
}

describe("shadcn DatePicker & DateTimePicker", () => {
  it("opens calendar popover, picks Today, displays formatted date, and clears value", async () => {
    const user = userEvent.setup()
    render(<ControlledDatePicker />)

    const trigger = screen.getByRole("button", { name: "Target date" })
    expect(trigger).toHaveAttribute("data-empty", "true")
    expect(trigger).toHaveTextContent("Pick a date")

    await user.click(trigger)
    await user.click(screen.getByRole("button", { name: "Today" }))

    expect(trigger).toHaveAttribute("data-empty", "false")
    expect(trigger.getAttribute("data-value")).toMatch(/^\d{4}-\d{2}-\d{2}$/)

    await user.click(trigger)
    await user.click(screen.getByRole("button", { name: /clear/i }))

    expect(trigger).toHaveAttribute("data-empty", "true")
    expect(trigger).toHaveAttribute("data-value", "")
    expect(trigger).toHaveTextContent("Pick a date")
  })

  it("renders pre-filled ISO date and lets user clear it", async () => {
    const user = userEvent.setup()
    render(<ControlledDatePicker initial="2027-01-15" />)

    const trigger = screen.getByRole("button", { name: "Target date" })
    expect(trigger).toHaveAttribute("data-value", "2027-01-15")
    expect(trigger).toHaveTextContent("15 Jan 2027")

    await user.click(trigger)
    await user.click(screen.getByRole("button", { name: /clear/i }))
    expect(trigger).toHaveAttribute("data-value", "")
  })

  it("formats pre-filled ISO datetime and supports Now and Clear actions", async () => {
    const user = userEvent.setup()
    render(<ControlledDateTimePicker initial="2027-02-10T14:30" />)

    const trigger = screen.getByRole("button", { name: "Start date and time" })
    expect(trigger).toHaveAttribute("data-value", "2027-02-10T14:30")
    expect(trigger).toHaveTextContent("10 Feb 2027, 02:30 PM")

    await user.click(trigger)
    await user.click(screen.getByRole("button", { name: "Now" }))
    expect(trigger.getAttribute("data-value")).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/
    )

    await user.click(screen.getByRole("button", { name: /clear/i }))
    expect(trigger).toHaveAttribute("data-value", "")
    expect(trigger).toHaveTextContent("Select date & time")
  })
})
