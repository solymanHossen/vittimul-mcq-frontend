// @vitest-environment happy-dom
import { useState } from "react"
import { afterEach, describe, expect, it } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {
  FilterField,
  UnifiedFilterBar,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"

const origWidth = window.innerWidth

function setViewportWidth(width: number) {
  Object.defineProperty(window, "innerWidth", {
    writable: true,
    configurable: true,
    value: width,
  })
}

function DemoUnifiedBar({ withFilters = true }: { withFilters?: boolean }) {
  const [status, setStatus] = useState("ALL")
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("ALL")
  const [open, setOpen] = useState(false)

  const chips: ActiveFilterChip[] = []
  if (category !== "ALL") {
    chips.push({
      key: "cat",
      label: `Category: ${category}`,
      onClear: () => setCategory("ALL"),
    })
  }
  if (search) {
    chips.push({
      key: "q",
      label: `Search: "${search}"`,
      onClear: () => setSearch(""),
    })
  }

  return (
    <UnifiedFilterBar
      aria-label="Global filter demo"
      segments={{
        value: status,
        onValueChange: setStatus,
        ariaLabel: "Status filter",
        options: [
          { value: "ALL", label: "All", shortLabel: "All", count: 6 },
          { value: "NEW", label: "Not Taken", shortLabel: "New", count: 2 },
          { value: "DONE", label: "Attempted", shortLabel: "Done", count: 4 },
        ],
      }}
      search={{
        value: search,
        onChange: setSearch,
        placeholder: "Search items...",
        ariaLabel: "Search items",
      }}
      filters={
        withFilters
          ? {
              open,
              onOpenChange: setOpen,
              activeCount: category !== "ALL" ? 1 : 0,
              title: "Filter Items",
              mobileTitle: "Search & Filters",
              onClear: () => setCategory("ALL"),
              content: (
                <FilterField label="Category">
                  <button
                    type="button"
                    onClick={() => setCategory("BCS")}
                  >
                    Select BCS
                  </button>
                </FilterField>
              ),
            }
          : undefined
      }
      chips={chips}
      onResetAll={() => {
        setStatus("ALL")
        setSearch("")
        setCategory("ALL")
      }}
    />
  )
}

describe("Global UnifiedFilterBar", () => {
  afterEach(() => {
    setViewportWidth(origWidth)
  })

  it("renders inline search, segments, desktop filter popover, and active chips on desktop", async () => {
    setViewportWidth(1280)
    const user = userEvent.setup()
    render(<DemoUnifiedBar />)

    expect(
      screen.getByRole("radio", { name: /Attempted \(4\)/i })
    ).toBeInTheDocument()
    await user.type(screen.getByRole("textbox", { name: "Search items" }), "BCS")
    expect(screen.getByText('Search: "BCS"')).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /Filters/i }))
    await user.click(await screen.findByRole("button", { name: "Select BCS" }))
    expect(screen.getByText("Category: BCS")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /Reset all/i }))
    expect(screen.queryByText("Category: BCS")).not.toBeInTheDocument()
    expect(screen.queryByText('Search: "BCS"')).not.toBeInTheDocument()
  })

  it("folds search into native bottom sheet on phone when both segments and filters exist", async () => {
    setViewportWidth(375)
    const user = userEvent.setup()
    render(<DemoUnifiedBar withFilters />)

    expect(
      screen.getByRole("radio", { name: /Not Taken \(2\)/i })
    ).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /Filters/i }))

    expect(await screen.findByText("Search & Filters")).toBeInTheDocument()
    await user.type(screen.getByRole("textbox", { name: "Search items" }), "Math")
    await user.click(screen.getByRole("button", { name: "Select BCS" }))
    await user.click(screen.getByRole("button", { name: "Done" }))

    expect(screen.getByText('Search: "Math"')).toBeInTheDocument()
    expect(screen.getByText("Category: BCS")).toBeInTheDocument()
  })

  it("expands inline 1-line search on phone when segments exist without extra filters", async () => {
    setViewportWidth(375)
    const user = userEvent.setup()
    render(<DemoUnifiedBar withFilters={false} />)

    await user.click(screen.getByRole("button", { name: "Search items" }))
    const input = await screen.findByRole("textbox", { name: "Search items" })
    await user.type(input, "Algebra")
    expect(screen.getByText('Search: "Algebra"')).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Close search" }))
    expect(
      screen.getByRole("radio", { name: /Attempted \(4\)/i })
    ).toBeInTheDocument()
  })
})
