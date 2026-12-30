// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { LoginForm } from "@/components/auth/login-form"
import { RegisterForm } from "@/components/auth/register-form"
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form"
import { ResetPasswordForm } from "@/components/auth/reset-password-form"
import { VerifyEmailForm } from "@/components/auth/verify-email-form"

const mockPush = vi.fn()
const mockRefresh = vi.fn()
const mockSetUser = vi.fn()

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
  useSearchParams: () => new URLSearchParams("callbackUrl=//evil.com/phish"),
}))

vi.mock("@/components/auth-provider", () => ({
  useAuth: () => ({
    user: null,
    status: "unauthenticated",
    setUser: mockSetUser,
    refreshSession: vi.fn(),
    logout: vi.fn(),
  }),
}))

describe("Auth Forms Negative & Resilience Tests", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    mockPush.mockClear()
    mockRefresh.mockClear()
    mockSetUser.mockClear()
  })

  it("LoginForm shows server error on 401/423 and never redirects to malicious callbackUrl", async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            message: "Account is temporarily locked.",
            code: "ACCOUNT_LOCKED",
          }),
          { status: 423, headers: { "Content-Type": "application/json" } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            message: "Signed in",
            data: {
              user: {
                id: "usr_1",
                email: "student@vittimul.com",
                name: "Demo",
                role: "STUDENT",
                isActive: true,
                emailVerified: true,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
              accessToken: "tok",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )

    render(<LoginForm />)

    // Switch to Password tab and toggle password visibility
    await user.click(screen.getByRole("tab", { name: /password/i }))
    const passwordInput = screen.getByLabelText(/^password$/i)
    expect(passwordInput).toHaveAttribute("type", "password")
    await user.click(screen.getByRole("button", { name: /show password/i }))
    expect(passwordInput).toHaveAttribute("type", "text")

    await user.type(
      screen.getByLabelText(/email address/i),
      "student@vittimul.com"
    )
    await user.type(passwordInput, "Student123!")
    await user.click(screen.getByRole("button", { name: /sign in/i }))

    // 423 server error alert displayed
    expect(
      await screen.findByText(/account is temporarily locked/i)
    ).toBeInTheDocument()
    expect(mockPush).not.toHaveBeenCalled()

    // Second submit succeeds, and malicious callbackUrl=//evil.com/phish is sanitized to /dashboard
    await user.click(screen.getByRole("button", { name: /sign in/i }))
    await vi.waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/dashboard")
    })
  })

  it("RegisterForm surfaces 409 duplicate email error and blocks weak passwords client-side", async () => {
    const user = userEvent.setup()
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: false,
          message: "An account with this email address already exists.",
          code: "EMAIL_ALREADY_EXISTS",
        }),
        { status: 409, headers: { "Content-Type": "application/json" } }
      )
    )

    render(<RegisterForm />)
    await user.type(screen.getByLabelText(/full name/i), "Solyman")
    await user.type(
      screen.getByLabelText(/email address/i),
      "student@vittimul.com"
    )
    // Weak password must be blocked client-side without firing fetch
    const pwInput = screen.getByLabelText(/^password$/i)
    const confirmInput = screen.getByLabelText(/confirm password/i)
    await user.type(pwInput, "weak")
    await user.type(confirmInput, "weak")
    await user.click(screen.getByRole("button", { name: /create account/i }))
    expect(
      await screen.findByText(/at least 8 characters/i)
    ).toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()

    // Now supply a strong password to verify server 409 duplicate email handling
    await user.clear(pwInput)
    await user.clear(confirmInput)
    await user.type(pwInput, "StrongPass1")
    await user.type(confirmInput, "StrongPass1")
    await user.click(screen.getByRole("button", { name: /create account/i }))

    expect(await screen.findByText(/already exists/i)).toBeInTheDocument()
  })

  it("ForgotPasswordForm and ResetPasswordForm gracefully handle network/API failures", async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(
      new Error("Network down")
    )

    render(<ForgotPasswordForm />)
    await user.type(
      screen.getByLabelText(/registered email/i),
      "student@vittimul.com"
    )
    await user.click(screen.getByRole("button", { name: /send reset link/i }))
    expect(
      await screen.findByText(/unable to process reset request/i)
    ).toBeInTheDocument()

    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: false,
          message: "Password reset link has expired.",
          code: "RESET_TOKEN_EXPIRED",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      )
    )

    render(<ResetPasswordForm token="expired-tok" />)
    await user.type(screen.getByLabelText(/^new password$/i), "UpdatedPass1")
    await user.type(
      screen.getByLabelText(/confirm new password/i),
      "UpdatedPass1"
    )
    await user.click(screen.getByRole("button", { name: /save new password/i }))
    expect(
      await screen.findByText(/password reset link has expired/i)
    ).toBeInTheDocument()
  })

  it("VerifyEmailForm blocks invalid OTP submission client-side", async () => {
    const user = userEvent.setup()
    const fetchMock = vi.spyOn(globalThis, "fetch")

    render(<VerifyEmailForm />)
    await user.type(
      screen.getByLabelText(/email address/i),
      "student@vittimul.com"
    )
    await user.click(screen.getByRole("button", { name: /verify email/i }))

    expect(
      await screen.findByText(/otp must be exactly 6 digits/i)
    ).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
