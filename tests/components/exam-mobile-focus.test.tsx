// @vitest-environment happy-dom
import { expect, it, vi } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ExamRoomClient } from "@/components/platform/exam-room-client"

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => true }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }))

it("starts a phone exam in focus view, allows normal view, and restores scroll on exit", async () => {
  vi.spyOn(globalThis, "fetch").mockImplementation(async input => {
    const data = String(input).includes("/reviews?") ? { bookmarkedIds: [] } : {
      attempt: {
        id: "mobile-attempt", examId: "mobile-exam", examTitle: "Mobile exam", durationMin: 10,
        marksPerCorrectCenti: 100, negativeMarkCenti: 25, expiresAtMs: Date.now() + 600_000,
        questions: [{ position: 1, questionId: "q-mobile", statement: "Which answer is correct?", topicId: "topic", difficulty: 1,
          examSourceNames: [], optionOrder: [{ optionKey: "A", label: "Answer A", order: 1 }, { optionKey: "B", label: "Answer B", order: 2 }],
          selectedOptionKey: null, firstSelectedOptionKey: null, eliminatedOptionKeys: [], confidence: "SURE", timeSpentSec: 0, changedCount: 0 }],
      },
    }
    return new Response(JSON.stringify({ success: true, data }), { headers: { "Content-Type": "application/json" } })
  })
  const user = userEvent.setup()
  const originalOverflow = document.body.style.overflow
  const { container, unmount } = render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><ExamRoomClient examId="mobile-exam" /></QueryClientProvider>)
  await screen.findByText("Which answer is correct?")
  expect(container.querySelector('[data-exam-immersive="true"]')).toBeInTheDocument()
  expect(document.body.style.overflow).toBe("hidden")
  await user.click(screen.getByRole("button", { name: "Filter exam questions" }))
  await user.click(screen.getByRole("button", { name: "Normal view" }))
  await waitFor(() => expect(container.querySelector('[data-fullscreen="false"]')).toBeInTheDocument())
  expect(document.body.style.overflow).toBe(originalOverflow)
  await user.click(screen.getByRole("button", { name: "Filter exam questions" }))
  await user.click(screen.getByRole("button", { name: "Focus view" }))
  expect(container.querySelector('[data-exam-immersive="true"]')).toBeInTheDocument()
  unmount()
  expect(document.body.style.overflow).toBe(originalOverflow)
})
