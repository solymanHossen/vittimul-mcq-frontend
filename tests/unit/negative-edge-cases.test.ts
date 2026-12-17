import { describe, it, expect } from "vitest"
import { sanitizeCallbackUrl } from "@/lib/security"
import { buildPaginationMeta, parsePaginationParams } from "@/lib/pagination"
import { normalizeHexColor, DEFAULT_BRAND_COLOR } from "@/lib/brand-colors"
import { normalizeBrandIcon, DEFAULT_BRAND_ICON } from "@/lib/category-icons"
import {
  buildReviewEventKey,
  createInitialProgress,
  scheduleFsrsReview,
} from "@/lib/engine/fsrs"
import {
  addStudyDeckCardSchema,
  createQuestionSchema,
  createStudyDeckSchema,
  submitAttemptSchema,
  submitReviewSchema,
} from "@/lib/validators/platform"
import {
  adminCreateCouponSchema,
  adminCreatePlanSchema,
  createCheckoutOrderSchema,
} from "@/lib/validators/plans"

describe("Unit Negative & Boundary Edge-Case Suite", () => {
  it("blocks open-redirect vectors, CRLF injection, and auth redirect loops in sanitizeCallbackUrl", () => {
    const vectors = [
      "//evil.com",
      "/\\evil.com",
      "https://evil.com/phish",
      "http://evil.com",
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "/dashboard\r\nSet-Cookie: pwn=1",
      "/login",
      "/login?next=/admin",
      "/register",
      "/forgot-password",
      "/reset-password/token",
      "/verify-email",
      "",
      null,
      undefined,
    ]
    for (const v of vectors) {
      expect(sanitizeCallbackUrl(v, "/dashboard")).toBe("/dashboard")
    }

    // Legitimate paths survive
    expect(sanitizeCallbackUrl("/practice?mode=FAVORITES")).toBe(
      "/practice?mode=FAVORITES"
    )
    expect(sanitizeCallbackUrl("/favorites#saved")).toBe("/favorites#saved")
  })

  it("clamps invalid, negative, NaN, and huge pagination query params safely", () => {
    const bad = parsePaginationParams(
      new URLSearchParams({ page: "-99", pageSize: "999999" }),
      12,
      60
    )
    expect(bad.page).toBe(1)
    expect(bad.pageSize).toBe(60)
    expect(bad.skip).toBe(0)

    const nonNum = parsePaginationParams(
      new URLSearchParams({ page: "abc", pageSize: "-5" }),
      12,
      60
    )
    expect(nonNum.page).toBe(1)
    expect(nonNum.pageSize).toBe(12)

    const emptyMeta = buildPaginationMeta(0, 5, 12)
    expect(emptyMeta.total).toBe(0)
    expect(emptyMeta.totalPages).toBe(1)
    expect(emptyMeta.page).toBe(1)
    expect(emptyMeta.hasMore).toBe(false)
  })

  it("rejects XSS strings or malformed tokens in brand colors and icons", () => {
    expect(normalizeHexColor("javascript:alert(1)")).toBe(DEFAULT_BRAND_COLOR)
    expect(normalizeHexColor("#12345")).toBe(DEFAULT_BRAND_COLOR)
    expect(normalizeHexColor("<script>")).toBe(DEFAULT_BRAND_COLOR)
    expect(normalizeHexColor("")).toBe(DEFAULT_BRAND_COLOR)

    expect(normalizeBrandIcon("not-a-real-icon")).toBe(DEFAULT_BRAND_ICON)
    expect(normalizeBrandIcon("<img src=x onerror=alert(1)>")).toBe(
      DEFAULT_BRAND_ICON
    )
  })

  it("keeps FSRS scheduler bounded (1..365 days, zero NaN) even on extreme consecutive lapses/easy ratings", () => {
    let p = createInitialProgress("q_edge", 1_700_000_000_000)
    for (let i = 0; i < 30; i++) {
      p = scheduleFsrsReview(p, 1, 1_700_000_000_000 + i * 60_000)
      expect(Number.isFinite(p.stability)).toBe(true)
      expect(Number.isFinite(p.difficulty)).toBe(true)
      expect(p.repetitions).toBe(0)
      expect(p.easeFactor).toBeGreaterThanOrEqual(1.3)
    }
    for (let i = 0; i < 30; i++) {
      p = scheduleFsrsReview(p, 4, 1_700_000_000_000 + i * 86_400_000)
      expect(p.intervalDays).toBeLessThanOrEqual(365)
      expect(p.intervalDays).toBeGreaterThanOrEqual(4)
    }

    const k1 = buildReviewEventKey("u1", "q1", 0, 100, 1)
    const k3 = buildReviewEventKey("u1", "q1", 0, 100, 3)
    expect(k1).not.toBe(k3)
  })

  it("rejects negative Zod validator inputs across Platform, Anki Decks, and Billing schemas", () => {
    expect(
      createStudyDeckSchema.safeParse({ name: "", accentColor: "blue" }).success
    ).toBe(false)
    expect(
      createStudyDeckSchema.safeParse({
        name: "Valid",
        categoryId: "../etc/passwd",
      }).success
    ).toBe(false)

    expect(
      addStudyDeckCardSchema.safeParse({
        mode: "QUESTION",
        questionId: "'; DROP TABLE users;--",
      }).success
    ).toBe(false)
    expect(
      addStudyDeckCardSchema.safeParse({
        mode: "IMPORT",
        limit: 999,
      }).success
    ).toBe(false)

    expect(
      submitReviewSchema.safeParse({ questionId: "q1", rating: 0 }).success
    ).toBe(false)
    expect(
      submitAttemptSchema.safeParse({ answers: [] }).success
    ).toBe(false)

    // 0 correct options rejected
    expect(
      createQuestionSchema.safeParse({
        topicId: "top_1",
        statement: "A valid length question statement?",
        explanation: "Valid explanation",
        options: [
          { optionKey: "A", label: "One", isCorrect: false },
          { optionKey: "B", label: "Two", isCorrect: false },
          { optionKey: "C", label: "Three", isCorrect: false },
          { optionKey: "D", label: "Four", isCorrect: false },
        ],
      }).success
    ).toBe(false)

    // Billing negative tests
    expect(
      createCheckoutOrderSchema.safeParse({
        planId: "plan_pro",
        billingCycle: "MONTHLY",
        paymentMethod: "BKASH",
        senderNumber: "9999",
        transactionId: "!!",
      }).success
    ).toBe(false)

    expect(
      adminCreatePlanSchema.safeParse({
        code: "bad code!",
        slug: "BAD SLUG",
        name: "A",
        tagline: "B",
        tier: "PRO",
        monthlyPricePaisa: -100,
        quarterlyPricePaisa: 0,
        yearlyPricePaisa: 0,
        lifetimePricePaisa: 0,
        features: [],
      }).success
    ).toBe(false)

    expect(
      adminCreateCouponSchema.safeParse({
        code: "OVER100",
        title: "Impossible",
        discountType: "PERCENT",
        discountValue: 101,
      }).success
    ).toBe(false)
  })
})
