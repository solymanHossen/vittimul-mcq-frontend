// @vitest-environment happy-dom
import { expect, it, vi } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { SaveToPreparationButton } from "@/components/platform/save-to-preparation-button"

it("saves and toggles off an exam without opening its parent card and refreshes the personal preparation list", async () => {
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, init) => {
      const method = (init?.method ?? "GET").toUpperCase()
      if (method === "DELETE") {
        return new Response(
          JSON.stringify({ success: true, data: { id: "saved-1" } }),
          { headers: { "Content-Type": "application/json" } }
        )
      }
      return new Response(
        JSON.stringify({ success: true, data: { item: { id: "saved-1" } } }),
        { headers: { "Content-Type": "application/json" } }
      )
    })
  const client = new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  })
  const invalidate = vi.spyOn(client, "invalidateQueries")
  const openCard = vi.fn()
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={client}>
      <div onClick={openCard}>
        <SaveToPreparationButton
          item={{ kind: "EXAM", examId: "exam-1" }}
          title="BCS test"
        />
      </div>
    </QueryClientProvider>
  )

  await user.click(
    screen.getByRole("button", { name: "BCS test আমার প্রস্তুতিতে রাখুন" })
  )
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "BCS test প্রস্তুতিতে যোগ করা হয়েছে" })
    ).toHaveAttribute("aria-pressed", "true")
  )
  expect(openCard).not.toHaveBeenCalled()
  expect(invalidate).toHaveBeenCalledWith({ queryKey: ["preparation"] })
  const [url, init] = fetchSpy.mock.calls[0]!
  expect(String(url)).toContain("/preparation")
  expect(init?.method).toBe("POST")
  expect(JSON.parse(String(init?.body))).toEqual({
    kind: "EXAM",
    examId: "exam-1",
  })

  // Second click toggles off (unsaves) via DELETE /preparation/saved-1
  await user.click(
    screen.getByRole("button", { name: "BCS test প্রস্তুতিতে যোগ করা হয়েছে" })
  )
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "BCS test আমার প্রস্তুতিতে রাখুন" })
    ).toHaveAttribute("aria-pressed", "false")
  )
  expect(openCard).not.toHaveBeenCalled()
  const [delUrl, delInit] = fetchSpy.mock.calls[1]!
  expect(String(delUrl)).toContain("/preparation/saved-1")
  expect(delInit?.method).toBe("DELETE")
})
