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

    await user.type(screen.getByLabelText(/পুরো নাম/), "Solyman")
    await user.type(screen.getByLabelText(/ইমেইল ঠিকানা/), "new@vittimul.com")
    await user.type(screen.getByLabelText(/^পাসওয়ার্ড$/), "StrongPass1")
    await user.type(screen.getByLabelText(/পাসওয়ার্ড নিশ্চিত করুন/), "Mismatch1")

    await user.click(screen.getByRole("button", { name: /অ্যাকাউন্ট তৈরি করুন/ }))
    expect(
      await screen.findByText(/passwords do not match/i)
    ).toBeInTheDocument()

    // Fix confirmPassword and submit
    const confirmInput = screen.getByLabelText(/পাসওয়ার্ড নিশ্চিত করুন/)
    await user.clear(confirmInput)
    await user.type(confirmInput, "StrongPass1")
    await user.click(screen.getByRole("button", { name: /অ্যাকাউন্ট তৈরি করুন/ }))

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
      screen.getByLabelText(/নিবন্ধিত ইমেইল/),
      "student@vittimul.com"
    )
    await user.click(screen.getByRole("button", { name: /রিসেট লিংক পাঠান/ }))

    expect(
      await screen.findByText(/পাসওয়ার্ড বদলের লিংক পাঠানো হয়েছে/)
    ).toBeInTheDocument()
  })

  it("ResetPasswordForm handles missing token and submits valid password reset", async () => {
    const { rerender } = render(<ResetPasswordForm token="" />)
    expect(screen.getByText(/লিংকটি আর কার্যকর নেই/)).toBeInTheDocument()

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
    await user.type(screen.getByLabelText(/নতুন পাসওয়ার্ড$/), "UpdatedPass1")
    await user.type(
      screen.getByLabelText(/নতুন পাসওয়ার্ড নিশ্চিত করুন/),
      "UpdatedPass1"
    )
    await user.click(
      screen.getByRole("button", { name: /নতুন পাসওয়ার্ড সংরক্ষণ করুন/ })
    )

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
      screen.getByLabelText(/ইমেইল ঠিকানা/),
      "student@vittimul.com"
    )
    await user.click(screen.getByRole("button", { name: /নতুন কোড পাঠান/ }))

    expect(
      await screen.findByText(/নতুন ৬ সংখ্যার যাচাইকরণ কোড/)
    ).toBeInTheDocument()
    expect(screen.getByText("654321")).toBeInTheDocument()
  })

  it("AuthShell preserves login and shows unique imagery for other auth flows", () => {
    mockPathname = "/login"
    const { rerender } = render(
      <AuthShell>
        <div>Form Slot</div>
      </AuthShell>
    )
    expect(screen.getByText("প্রস্তুতি হোক আত্মবিশ্বাসের।")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: /হোম পেজে ফিরুন/ })).toHaveAttribute(
      "href",
      "/"
    )
    expect(screen.getByText("Form Slot")).toBeInTheDocument()
    expect(screen.getByAltText(/একজন শিক্ষার্থী/)).toBeInTheDocument()
    for (const [path, guidance, imageAlt] of [
      [
        "/register",
        "প্রস্তুতি হোক আত্মবিশ্বাসের।",
        "লাইব্রেরিতে বই হাতে বসে আছেন একজন শিক্ষার্থী",
      ],
      [
        "/forgot-password",
        "প্রস্তুতি থেমে নয়।",
        "লাইব্রেরিতে বসে ফোনে অ্যাকাউন্টের তথ্য দেখছেন একজন শিক্ষার্থী",
      ],
      [
        "/reset-password/token",
        "নিরাপদ থাকুন।",
        "লাইব্রেরিতে বসে ফোনে অ্যাকাউন্টের তথ্য দেখছেন একজন শিক্ষার্থী",
      ],
      [
        "/verify-email",
        "যাচাই হলেই শুরু।",
        "লাইব্রেরিতে খাতায় লিখে পড়ছেন একজন শিক্ষার্থী",
      ],
    ]) {
      mockPathname = path!
      rerender(
        <AuthShell>
          <div>Form Slot</div>
        </AuthShell>
      )
      expect(screen.getByText(guidance!)).toBeInTheDocument()
      expect(screen.getByAltText(imageAlt!)).toBeInTheDocument()
      expect(
        screen.getByRole("link", { name: /হোম পেজে ফিরুন/ })
      ).toHaveAttribute("href", "/")
      expect(
        screen.getByRole("link", { name: /ভিত্তিমূল MCQ হোম/ })
      ).toHaveAttribute("href", "/")
    }
  })
})
