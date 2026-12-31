// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest"
import { act, cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { AuthProvider, useAuth } from "@/components/auth-provider"
import type { SafeUser } from "@/types/auth"

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  refresh: vi.fn(),
}))
vi.mock("next/navigation", () => ({ usePathname: () => "/pricing" }))
vi.mock("@/lib/api", () => ({
  default: { get: mocks.get, post: mocks.post },
  refreshAuthSession: mocks.refresh,
}))

const userA = { id: "account_a", email: "a@example.com" } as SafeUser
const userB = { id: "account_b", email: "b@example.com" } as SafeUser
function Harness() {
  const auth = useAuth()
  return (
    <>
      <output aria-label="Session">
        {auth.status}:{auth.user?.id ?? "none"}
      </output>
      <button onClick={() => auth.setUser(userA)}>Sign in A</button>
      <button onClick={() => auth.setUser(userB)}>Sign in B</button>
      <button onClick={() => void auth.refreshSession()}>Refresh</button>
      <button onClick={() => void auth.logout()}>Sign out</button>
    </>
  )
}
function view() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <Harness />
      </AuthProvider>
    </QueryClientProvider>
  )
}
beforeEach(() => {
  cleanup()
  document.cookie = "vittimul_session_hint=; Max-Age=0; path=/"
  mocks.get.mockReset()
  mocks.post.mockReset().mockResolvedValue({ data: {} })
  mocks.refresh.mockReset().mockResolvedValue(null)
})

describe("Session refresh races", () => {
  it("does not restore a logged-out account from a delayed refresh", async () => {
    let resolve!: (value: unknown) => void
    mocks.get.mockReturnValue(
      new Promise((done) => {
        resolve = done
      })
    )
    view()
    await userEvent.click(screen.getByRole("button", { name: "Sign in A" }))
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }))
    await userEvent.click(screen.getByRole("button", { name: "Sign out" }))
    await act(async () => {
      resolve({ data: { user: userA } })
    })
    expect(screen.getByLabelText("Session")).toHaveTextContent(
      "unauthenticated:none"
    )
  })

  it("does not replace a new account with an old refresh response", async () => {
    let resolve!: (value: unknown) => void
    mocks.get.mockReturnValue(
      new Promise((done) => {
        resolve = done
      })
    )
    view()
    await userEvent.click(screen.getByRole("button", { name: "Sign in A" }))
    await userEvent.click(screen.getByRole("button", { name: "Refresh" }))
    await userEvent.click(screen.getByRole("button", { name: "Sign in B" }))
    await act(async () => {
      resolve({ data: { user: userA } })
    })
    expect(screen.getByLabelText("Session")).toHaveTextContent(
      "authenticated:account_b"
    )
  })
})
