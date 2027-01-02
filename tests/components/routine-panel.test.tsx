// @vitest-environment happy-dom
import { expect, it, vi } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ExamRoutinePanel } from "@/components/platform/routine-and-results-panels"

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))

it("shows exam details and lets students filter by today and return to all dates", async () => {
  const requests: string[] = []
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input)
    requests.push(url)
    return new Response(JSON.stringify({ success: true, data: url.includes("/curriculum") ? { subjects: [] } : {
      todayAgenda: { dateIso: "2027-01-02", totalLiveExams: 1, remainingLiveExams: 1, totalMarks: 12, totalDurationMin: 45 },
      availableDates: ["2027-01-02"],
      items: [{ id: "routine-1", dateIso: "2027-01-02", title: "DU Unit C 2024-25", categoryName: "University Admission", questionCount: 12, totalMarks: 12, durationMin: 45, scheduleStatus: "LIVE", studyMaterialCount: 2, syllabusSummary: "Physics and chemistry", supportsOmr: true }],
    }}), { headers: { "Content-Type": "application/json" } })
  })
  const user = userEvent.setup()
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ExamRoutinePanel /></QueryClientProvider>)
  expect(await screen.findByRole("heading", { name: "DU Unit C 2024-25" })).toBeInTheDocument()
  expect(screen.getByRole("columnheader", { name: "Actions" })).toBeInTheDocument()
  expect(screen.getByRole("link", { name: "Study materials (2)" })).toHaveAttribute("href", "/study-materials?examId=routine-1&view=resources")
  await user.click(screen.getByText("Syllabus"))
  expect(screen.getByText("Physics and chemistry")).toBeVisible()
  await user.click(screen.getByRole("button", { name: "Today" }))
  await waitFor(() => expect(requests.some(url => url.includes("date=2027-01-02"))).toBe(true))
  const dateTrigger = screen.getByRole("button", { name: "Go to date" })
  expect(dateTrigger).toHaveAttribute("data-value", "2027-01-02")
  expect(dateTrigger).toHaveTextContent("02 Jan 2027")
  await user.click(screen.getByRole("button", { name: "All dates" }))
  expect(dateTrigger).toHaveAttribute("data-value", "")
})
