// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor, cleanup } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { PlansHubClient } from "@/components/platform/plans-hub-client"

const mocks = vi.hoisted(() => ({
  auth: {
    status: "authenticated",
    user: { id: "user_a" } as { id: string } | null,
  },
  push: vi.fn(),
  get: vi.fn(),
  post: vi.fn(),
}))
vi.mock("@/components/auth-provider", () => ({ useAuth: () => mocks.auth }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }))
vi.mock("@/lib/api", async (original) => ({
  ...(await original<typeof import("@/lib/api")>()),
  default: { get: mocks.get, post: mocks.post },
}))

const plan = {
  id: "plan_pro",
  code: "PRO",
  name: "Pro",
  tier: "PRO",
  tagline: "More room to learn",
  monthlyPricePaisa: 29900,
  quarterlyPricePaisa: 79900,
  semiAnnualPricePaisa: 149900,
  yearlyPricePaisa: 249900,
  lifetimePricePaisa: 999900,
  dailyExamLimit: 10,
  dailyAiTutorLimit: 20,
  maxFriendChallengesPerDay: 5,
  features: ["Premium question bank"],
  isPopular: true,
}
const quote = {
  planId: "plan_pro",
  billingCycle: "YEARLY",
  subtotalPaisa: 249900,
  finalAmountPaisa: 249900,
  discountPaisa: 0,
  coupon: null,
}

function view(variant: "public" | "landing" = "public") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const ui = (
    <QueryClientProvider client={client}>
      <PlansHubClient variant={variant} />
    </QueryClientProvider>
  )
  return { ...render(ui), client, ui }
}

beforeEach(() => {
  cleanup()
  mocks.auth.status = "authenticated"
  mocks.auth.user = { id: "user_a" }
  mocks.push.mockReset()
  mocks.get.mockReset().mockImplementation(async (path: string) => ({
    data:
      path === "/plans"
        ? {
            plans: [plan],
            mfsOptions: [
              {
                method: "BKASH",
                label: "bKash",
                accountNumber: "01700000001",
                accountType: "Personal",
                steps: ["Send money in your wallet app."],
              },
            ],
            entitlements: null,
          }
        : { orders: [], entitlements: null },
  }))
  mocks.post.mockReset().mockResolvedValue({ data: { quote } })
})

describe("Shared pricing and checkout", () => {
  it("lets guests browse without billing requests and preserves their plan at sign-in", async () => {
    mocks.auth.status = "unauthenticated"
    mocks.auth.user = null
    view("landing")
    await userEvent.click(
      await screen.findByRole("button", { name: /Select Pro/ })
    )
    expect(mocks.get.mock.calls.every(([path]) => path === "/plans")).toBe(true)
    expect(mocks.post).not.toHaveBeenCalled()
    expect(mocks.push).toHaveBeenCalledWith(
      expect.stringContaining("/login?callbackUrl=")
    )
    const destination = new URL(mocks.push.mock.calls[0][0], "http://localhost")
    expect(destination.searchParams.get("callbackUrl")).toBe(
      "/pricing?plan=plan_pro&cycle=YEARLY"
    )
  })

  it("requires a server quote before showing payment instructions or enabling submission", async () => {
    let resolveQuote!: (value: unknown) => void
    mocks.post.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveQuote = resolve
      })
    )
    view()
    await userEvent.click(
      await screen.findByRole("button", { name: /Select Pro/ })
    )
    expect(
      screen.getByRole("button", { name: /Submit for verification/ })
    ).toBeDisabled()
    expect(
      screen.getByLabelText("Promo Code").closest('[data-slot="field"]')
    ).not.toHaveAttribute("data-invalid")
    expect(screen.queryByLabelText("Your bKash Number")).not.toBeInTheDocument()
    resolveQuote({ data: { quote } })
    expect(
      await screen.findByLabelText("Your bKash Number")
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: /Submit for verification/ })
      ).toBeEnabled()
    )
    expect(mocks.post).toHaveBeenCalledWith("/plans/quote", {
      planId: "plan_pro",
      billingCycle: "YEARLY",
      couponCode: undefined,
    })
  })

  it("invalidates the confirmed quote when a promo is edited", async () => {
    view()
    await userEvent.click(
      await screen.findByRole("button", { name: /Select Pro/ })
    )
    await screen.findByLabelText("Your bKash Number")
    await userEvent.type(screen.getByLabelText("Promo Code"), "WELCOME25")
    expect(
      screen.getByRole("button", { name: /Submit for verification/ })
    ).toBeDisabled()
    expect(screen.queryByLabelText("Your bKash Number")).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole("button", { name: "Apply" }))
    await screen.findByLabelText("Your bKash Number")
    expect(mocks.post).toHaveBeenLastCalledWith("/plans/quote", {
      planId: "plan_pro",
      billingCycle: "YEARLY",
      couponCode: "WELCOME25",
    })
  })

  it("ignores an old quote that resolves after the promo input changes", async () => {
    let resolveQuote!: (value: unknown) => void
    mocks.post.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveQuote = resolve
      })
    )
    view()
    await userEvent.click(
      await screen.findByRole("button", { name: /Select Pro/ })
    )
    await userEvent.type(screen.getByLabelText("Promo Code"), "NEWCODE")
    resolveQuote({ data: { quote } })
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Apply" })).toBeEnabled()
    )
    expect(screen.queryByLabelText("Your bKash Number")).not.toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: /Submit for verification/ })
    ).toBeDisabled()
  })

  it("discards an open checkout when the account changes", async () => {
    const { rerender, client } = view()
    await userEvent.click(
      await screen.findByRole("button", { name: /Select Pro/ })
    )
    await screen.findByLabelText("Your bKash Number")
    mocks.auth.user = { id: "user_b" }
    rerender(
      <QueryClientProvider client={client}>
        <PlansHubClient variant="public" />
      </QueryClientProvider>
    )
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    )
  })
})
