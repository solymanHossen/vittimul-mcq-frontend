// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { LoginForm } from "@/components/auth/login-form"
import { RegisterForm } from "@/components/auth/register-form"
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form"
import { ResetPasswordForm } from "@/components/auth/reset-password-form"
import { VerifyEmailForm } from "@/components/auth/verify-email-form"
import { AuthShell } from "@/components/auth/auth-shell"

const mockPush = vi.fn()
const mockRefresh = vi.fn()
const mockSetUser = vi.fn()
let mockPathname = "/login"

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => mockPathname,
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

describe("React Hook Form Auth Components", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    mockPush.mockClear()
    mockRefresh.mockClear()
    mockSetUser.mockClear()
  })

  it("LoginForm validates fields via React Hook Form + Zod and submits to REST API", async () => {
    const user = userEvent.setup()
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          message: "Signed in",
          data: {
            user: {
              id: "usr_1",
              email: "student@vittimul.com",
              name: "Demo Aspirant",
              role: "STUDENT",
              isActive: true,
              emailVerified: true,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            accessToken: "token_123",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    )

    render(<LoginForm />)
    expect(screen.getAllByAltText("Vittimul MCQ").length).toBeGreaterThan(0)

    // Switch to Password tab and submit empty form to trigger Zod validation
    await user.click(screen.getByRole("tab", { name: /password/i }))
    await user.click(screen.getByRole("button", { name: /sign in/i }))
    expect(
      await screen.findByText(/email address is required/i)
    ).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()

    // Filling valid credentials submits to /api/v1/auth/login
    await user.type(
      screen.getByLabelText(/email address/i),
      "student@vittimul.com"
    )
    await user.type(screen.getByLabelText(/^password$/i), "Student123!")
    await user.click(screen.getByRole("button", { name: /sign in/i }))

    await waitFor(() => {
      expect(mockSetUser).toHaveBeenCalledWith(
        expect.objectContaining({ email: "student@vittimul.com" })
      )
      expect(mockPush).toHaveBeenCalledWith("/dashboard")
    })
  })

  it("LoginForm supports Mobile OTP request and verification flow", async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            message: "OTP sent",
            data: {
              phone: "+8801700000001",
              expiresInSeconds: 300,
              devOtp: "654321",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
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
                name: "Demo Aspirant",
                role: "STUDENT",
                isActive: true,
                emailVerified: true,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              },
              accessToken: "token_otp",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )

    render(<LoginForm />)

    await user.click(screen.getByRole("tab", { name: /mobile otp/i }))
    await user.type(screen.getByLabelText(/mobile number/i), "1700000001")
    await user.click(screen.getByRole("button", { name: /send otp/i }))

    expect(await screen.findByText(/654321/)).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /fill otp/i }))
    await user.click(screen.getByRole("button", { name: /verify & sign in/i }))

    await waitFor(() => {
      expect(mockSetUser).toHaveBeenCalledWith(
        expect.objectContaining({ email: "student@vittimul.com" })
      )
      expect(mockPush).toHaveBeenCalledWith("/dashboard")
    })
  })

  it("LoginForm defaults to Email & Password and shows clean fallback when SMS OTP is disabled", async () => {
    const user = userEvent.setup()
    render(<LoginForm smsEnabled={false} />)

    // Email & Password tab is active by default
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument()

    // Switching to Mobile OTP shows unavailable notice with switch-back CTA
    await user.click(screen.getByRole("tab", { name: /mobile otp/i }))
    expect(
      screen.getByText(/mobile sms otp is currently unavailable/i)
    ).toBeInTheDocument()
    await user.click(
      screen.getByRole("button", { name: /use email & password/i })
    )
    expect(screen.getByLabelText(/email address/i)).toBeInTheDocument()
  })

  it("RegisterForm validates password confirmation mismatch and submits valid registration", async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          message: "Account created",
          data: {
            user: {
              id: "usr_2",
              email: "new@vittimul.com",
              name: "Solyman",
              role: "STUDENT",
              isActive: true,
              emailVerified: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
            requiresEmailVerification: true,
            devVerificationOtp: "123456",
          },
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      )
    )

    render(<RegisterForm />)

    expect(screen.queryByText(/1 uppercase letter/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/1 lowercase letter/i)).not.toBeInTheDocument()

    await user.type(screen.getByLabelText(/full name/i), "Solyman")
    await user.type(screen.getByLabelText(/email address/i), "new@vittimul.com")
    await user.type(screen.getByLabelText(/^password$/i), "StrongPass1")
    await user.type(screen.getByLabelText(/confirm password/i), "Mismatch1")

    await user.click(screen.getByRole("button", { name: /create account/i }))
    expect(
      await screen.findByText(/passwords do not match/i)
    ).toBeInTheDocument()

    // Fix confirmPassword and submit
    const confirmInput = screen.getByLabelText(/confirm password/i)
    await user.clear(confirmInput)
    await user.type(confirmInput, "StrongPass1")
    await user.click(screen.getByRole("button", { name: /create account/i }))

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith(
        "/verify-email?email=new%40vittimul.com"
      )
    })
    expect(window.sessionStorage.getItem("vittimul:devVerificationOtp")).toBe(
      "123456"
    )
  })

  it("ForgotPasswordForm submits email and shows confirmation message", async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          message: "Reset link sent!",
          data: { sent: true, devResetUrl: "/reset-password/tok123" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    )

    render(<ForgotPasswordForm />)

    await user.type(
      screen.getByLabelText(/registered email/i),
      "student@vittimul.com"
    )
    await user.click(screen.getByRole("button", { name: /send reset link/i }))

    expect(
      await screen.findByText(/password reset link has been sent/i)
    ).toBeInTheDocument()
  })

  it("ResetPasswordForm handles missing token and submits valid password reset", async () => {
    const { rerender } = render(<ResetPasswordForm token="" />)
    expect(screen.getByText(/no longer valid/i)).toBeInTheDocument()

    const user = userEvent.setup()
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          message: "Password reset",
          data: { reset: true },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    )

    rerender(<ResetPasswordForm token="valid-token-123" />)
    await user.type(screen.getByLabelText(/^new password$/i), "UpdatedPass1")
    await user.type(
      screen.getByLabelText(/confirm new password/i),
      "UpdatedPass1"
    )
    await user.click(screen.getByRole("button", { name: /save new password/i }))

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/login?reset=true")
    })
  })

  it("VerifyEmailForm validates OTP and triggers resend verification", async () => {
    const user = userEvent.setup()
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          message: "Fresh OTP sent!",
          data: { sent: true, devVerificationOtp: "654321" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    )

    render(<VerifyEmailForm />)

    await user.type(
      screen.getByLabelText(/email address/i),
      "student@vittimul.com"
    )
    await user.click(
      screen.getByRole("button", { name: /resend verification code/i })
    )

    expect(
      await screen.findByText(/new 6-digit verification code/i)
    ).toBeInTheDocument()
    expect(screen.getByText("654321")).toBeInTheDocument()
  })

  it("VerifyEmailForm auto-fills #otp hash fragment, strips hash, and provides Copy code button", async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    })
    window.history.replaceState(null, "", "/verify-email?email=test%40example.com#otp=645480")

    render(<VerifyEmailForm />)
    expect(
      await screen.findByText(/verification code loaded from your email/i)
    ).toBeInTheDocument()
    expect(window.location.hash).toBe("")

    const copyBtn = await screen.findByRole("button", { name: /copy code/i })
    await user.click(copyBtn)
    expect(writeText).toHaveBeenCalledWith("645480")
    expect(await screen.findByRole("button", { name: /copied!/i })).toBeInTheDocument()

    window.history.replaceState(null, "", "/")
  })

  it("LoginForm guides unverified email users to verify and resend OTP", async () => {
    const user = userEvent.setup()
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: false,
            message:
              "Please verify your email address with the 6-digit OTP before signing in.",
            code: "EMAIL_NOT_VERIFIED",
          }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            message: "OTP sent",
            data: { sent: true },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      )

    render(<LoginForm />)
    await user.click(screen.getByRole("tab", { name: /password/i }))
    await user.type(
      screen.getByLabelText(/email address/i),
      "solyman100200@gmail.com"
    )
    await user.type(screen.getByLabelText(/^password$/i), "Password123!")
    await user.click(screen.getByRole("button", { name: /sign in/i }))

    const verifyBtn = await screen.findByRole("button", {
      name: /send otp & verify email/i,
    })
    expect(
      screen.getByRole("link", { name: /i already have a code/i })
    ).toHaveAttribute("href", "/verify-email?email=solyman100200%40gmail.com")

    await user.click(verifyBtn)
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2)
      expect(mockPush).toHaveBeenCalledWith(
        "/verify-email?email=solyman100200%40gmail.com&sent=true"
      )
    })
  })

  it("AuthShell renders tailored Figma images and showcase copy across all auth flows", () => {
    mockPathname = "/login"
    const { rerender } = render(
      <AuthShell>
        <div>Form Slot</div>
      </AuthShell>
    )
    expect(screen.getAllByText("Study smarter.").length).toBeGreaterThan(0)
    expect(screen.getAllByText("Score higher.").length).toBeGreaterThan(0)
    expect(screen.getByRole("link", { name: /back to home/i })).toHaveAttribute(
      "href",
      "/"
    )
    expect(screen.getByText("Form Slot")).toBeInTheDocument()
    expect(
      screen.getByAltText(/minimalist sunlit study desk/i)
    ).toBeInTheDocument()
    for (const [path, line1, line2, imgAlt, backLabel, backHref] of [
      [
        "/register",
        "Start strong.",
        "Stay consistent.",
        /open blank planner/i,
        /back to home/i,
        "/",
      ],
      [
        "/verify-email",
        "One last step.",
        "Ready to learn.",
        /cobalt wax seal/i,
        /back to sign in/i,
        "/login",
      ],
      [
        "/forgot-password",
        "Never lose",
        "your progress.",
        /brushed-silver and cobalt key/i,
        /back to sign in/i,
        "/login",
      ],
      [
        "/reset-password/token",
        "Stay secure.",
        "Keep learning.",
        /matte-white and silver padlock/i,
        /back to sign in/i,
        "/login",
      ],
    ] as const) {
      mockPathname = path
      rerender(
        <AuthShell>
          <div>Form Slot</div>
        </AuthShell>
      )
      expect(screen.getAllByText(line1).length).toBeGreaterThan(0)
      expect(screen.getAllByText(line2).length).toBeGreaterThan(0)
      expect(screen.getByAltText(imgAlt)).toBeInTheDocument()
      expect(screen.getByRole("link", { name: backLabel })).toHaveAttribute(
        "href",
        backHref
      )
      expect(
        screen.getByRole("link", { name: /vittimul mcq home/i })
      ).toHaveAttribute("href", "/")
    }
  })
})
