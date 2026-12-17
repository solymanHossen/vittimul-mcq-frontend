// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import { renderToStaticMarkup } from "react-dom/server"
import { Navbar } from "@/components/navbar"
import type { SafeUser } from "@/types/auth"

const mockUseAuth = vi.fn()

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}))

vi.mock("@/components/auth-provider", () => ({
  useAuth: () => mockUseAuth(),
}))

const demoUser: SafeUser = {
  id: "usr_1",
  email: "student@vittimul.com",
  name: "Demo Aspirant",
  role: "STUDENT",
  isActive: true,
  emailVerified: true,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
}

describe("Navbar", () => {
  beforeEach(() => {
    mockUseAuth.mockReturnValue({
      user: null,
      status: "loading",
      refreshSession: vi.fn(),
      setUser: vi.fn(),
      logout: vi.fn(),
    })
  })

  it("renders theme toggle and auth actions immediately in SSR HTML without waiting for mount", () => {
    const html = renderToStaticMarkup(<Navbar />)

    expect(html).toContain('aria-label="Toggle theme"')
    expect(html).toContain('href="/login"')
    expect(html).toContain("Log In")
    expect(html).toContain('href="/register"')
    expect(html).toContain("Create Free Account")
  })

  it("supports Bengali labels when requested without changing the English default", () => {
    render(<Navbar locale="bn" />)

    expect(screen.getAllByRole("link", { name: "পরীক্ষা" })).not.toHaveLength(0)
    expect(
      screen.getByRole("button", { name: "থিম পরিবর্তন" })
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole("link", { name: "ফ্রি অ্যাকাউন্ট তৈরি করুন" })
    ).not.toHaveLength(0)
  })

  it("renders dashboard link and sign-out button when authenticated", () => {
    mockUseAuth.mockReturnValue({
      user: demoUser,
      status: "authenticated",
      refreshSession: vi.fn(),
      setUser: vi.fn(),
      logout: vi.fn(),
    })

    render(<Navbar />)

    expect(
      screen.getByRole("button", { name: "Toggle theme" })
    ).toBeInTheDocument()
    expect(screen.getAllByRole("link", { name: /Dashboard/ })).not.toHaveLength(
      0
    )
    expect(
      screen.getAllByRole("button", { name: /Sign Out/ })
    ).not.toHaveLength(0)
  })

  it("links authenticated admin users directly to Admin Studio", () => {
    mockUseAuth.mockReturnValue({
      user: { ...demoUser, role: "ADMIN" },
      status: "authenticated",
      refreshSession: vi.fn(),
      setUser: vi.fn(),
      logout: vi.fn(),
    })

    render(<Navbar />)

    const adminLinks = screen.getAllByRole("link", { name: /Admin Studio/ })
    expect(adminLinks).not.toHaveLength(0)
    expect(adminLinks[0]).toHaveAttribute("href", "/admin")
  })
})
