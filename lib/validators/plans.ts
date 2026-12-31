import { z } from "zod"

export const BD_PHONE_REGEX = /^(?:\+?88)?01[3-9]\d{8}$/
export const TRX_ID_REGEX = /^[A-Z0-9][A-Z0-9_-]{5,39}$/
export const PLAN_CODE_REGEX = /^[A-Z0-9_]{2,36}$/
export const PLAN_SLUG_REGEX = /^[a-z0-9-]{2,56}$/
export const COUPON_CODE_REGEX = /^[A-Z0-9_-]{3,36}$/
export const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/

export const planTierSchema = z.enum(["FREE", "PRO", "ULTIMATE"])

export const billingCycleSchema = z.enum([
  "MONTHLY",
  "QUARTERLY",
  "SEMI_ANNUAL",
  "YEARLY",
  "LIFETIME",
])

export const checkoutPaymentMethodSchema = z.enum([
  "BKASH",
  "NAGAD",
  "ROCKET",
  "SSLCOMMERZ",
  "FREE_TIER",
  "PROMO_FULL",
])

export const couponDiscountTypeSchema = z.enum(["PERCENT", "FIXED_PAISA"])

export function normalizeBdPhone(raw: string): string {
  const digits = raw.replace(/[\s-]/g, "")
  if (digits.startsWith("+88")) return digits.slice(3)
  if (digits.startsWith("88") && digits.length === 13) return digits.slice(2)
  return digits
}

export const checkoutQuoteSchema = z.object({
  planId: z.string().trim().min(1, "Please select a plan").max(40),
  billingCycle: billingCycleSchema,
  couponCode: z
    .string()
    .trim()
    .max(40)
    .optional()
    .transform((v) => (v && v.length > 0 ? v.toUpperCase() : undefined)),
})

export const createCheckoutOrderSchema = z
  .object({
    planId: z.string().trim().min(1, "Please select a plan").max(40),
    billingCycle: billingCycleSchema,
    paymentMethod: checkoutPaymentMethodSchema,
    expectedAmountPaisa: z.number().int().nonnegative().max(100_000_000).optional(),
    couponCode: z
      .string()
      .trim()
      .max(40)
      .optional()
      .transform((v) => (v && v.length > 0 ? v.toUpperCase() : undefined)),
    senderNumber: z
      .string()
      .trim()
      .max(24)
      .optional()
      .transform((v) => (v && v.length > 0 ? normalizeBdPhone(v) : undefined)),
    transactionId: z
      .string()
      .trim()
      .max(80)
      .optional()
      .transform((v) =>
        v && v.length > 0 ? v.replace(/\s+/g, "").toUpperCase() : undefined
      ),
    paymentNote: z.string().trim().max(280).optional(),
    idempotencyKey: z
      .string()
      .trim()
      .min(8)
      .max(80)
      .regex(/^[a-zA-Z0-9_.:-]+$/, "Invalid idempotency key format")
      .optional(),
  })
  .superRefine((data, ctx) => {
    const isManualMfs =
      data.paymentMethod === "BKASH" ||
      data.paymentMethod === "NAGAD" ||
      data.paymentMethod === "ROCKET"

    if (isManualMfs) {
      if (!data.senderNumber || !BD_PHONE_REGEX.test(data.senderNumber)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["senderNumber"],
          message:
            "Enter a valid 11-digit Bangladeshi mobile number (e.g., 017XXXXXXXX).",
        })
      }
      if (!data.transactionId || !TRX_ID_REGEX.test(data.transactionId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["transactionId"],
          message:
            "Enter a valid Transaction ID / TrxID (6–40 alphanumeric characters).",
        })
      }
    }
  })

export const cancelSubscriptionSchema = z.object({
  reason: z.string().trim().max(240).optional(),
})

export const paymentWebhookSchema = z.object({
  eventId: z.string().trim().min(6).max(120),
  provider: z.enum(["SSLCOMMERZ", "BKASH_PGW", "NAGAD_PGW", "SANDBOX"]),
  eventType: z.enum(["PAYMENT_SUCCEEDED", "PAYMENT_FAILED", "PAYMENT_REFUNDED"]),
  invoiceNumber: z.string().trim().min(4).max(40),
  gatewayReference: z.string().trim().min(4).max(120),
  amountPaisa: z.number().int().nonnegative(),
  currency: z.string().trim().min(3).max(8).default("BDT"),
})

const optionalLimitSchema = z
  .number()
  .int()
  .min(0)
  .max(10000)
  .nullable()
  .optional()

export const adminCreatePlanSchema = z.object({
  code: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .pipe(z.string().regex(PLAN_CODE_REGEX, "Code must be uppercase A-Z, 0-9, _")),
  slug: z
    .string()
    .trim()
    .transform((v) => v.toLowerCase())
    .pipe(z.string().regex(PLAN_SLUG_REGEX, "Slug must be lowercase a-z, 0-9, -")),
  name: z.string().trim().min(2).max(120),
  tagline: z.string().trim().min(2).max(200),
  description: z.string().trim().max(1000).nullable().optional(),
  tier: planTierSchema,
  badgeText: z.string().trim().max(60).nullable().optional(),
  accentColor: z.string().trim().regex(HEX_COLOR_REGEX).default("#2563EB"),
  monthlyPricePaisa: z.number().int().min(0).max(50_000_000),
  quarterlyPricePaisa: z.number().int().min(0).max(50_000_000),
  semiAnnualPricePaisa: z.number().int().min(0).max(50_000_000).optional(),
  yearlyPricePaisa: z.number().int().min(0).max(50_000_000),
  lifetimePricePaisa: z.number().int().min(0).max(100_000_000),
  allowedCategoryCodes: z.array(z.string().trim().min(1).max(32)).nullable().optional(),
  includesVideos: z.boolean().optional(),
  dailyExamLimit: optionalLimitSchema,
  dailyAiTutorLimit: optionalLimitSchema,
  maxFriendChallengesPerDay: optionalLimitSchema,
  canAccessPremiumQuestionBank: z.boolean().default(false),
  canAccessLiveModelTests: z.boolean().default(true),
  canAccessDetailedAnalytics: z.boolean().default(false),
  canAccessCustomDrills: z.boolean().default(true),
  canAccessPrioritySupport: z.boolean().default(false),
  adFree: z.boolean().default(false),
  features: z.array(z.string().trim().min(1).max(160)).min(1).max(16),
  sortOrder: z.number().int().min(0).max(100).default(10),
  isPopular: z.boolean().default(false),
  isActive: z.boolean().default(true),
})

export const adminUpdatePlanSchema = adminCreatePlanSchema
  .omit({ code: true, slug: true })
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  })

export const adminCreateCouponSchema = z
  .object({
    code: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .pipe(
        z.string().regex(COUPON_CODE_REGEX, "Coupon code must be 3–36 chars A-Z/0-9/_/-")
      ),
    title: z.string().trim().min(2).max(120),
    discountType: couponDiscountTypeSchema,
    discountValue: z.number().int().min(1).max(50_000_000),
    minOrderPaisa: z.number().int().min(0).max(50_000_000).default(0),
    maxDiscountPaisa: z.number().int().min(1).max(50_000_000).nullable().optional(),
    applicablePlanCodes: z
      .array(z.string().trim().min(1).max(40).transform((v) => v.toUpperCase()))
      .max(20)
      .nullable()
      .optional(),
    maxRedemptions: z.number().int().min(1).max(1_000_000).nullable().optional(),
    maxPerUser: z.number().int().min(1).max(50).default(1),
    startsAt: z.string().datetime().nullable().optional(),
    expiresAt: z.string().datetime().nullable().optional(),
    isActive: z.boolean().default(true),
  })
  .superRefine((data, ctx) => {
    if (data.discountType === "PERCENT" && data.discountValue > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["discountValue"],
        message: "Percentage discount cannot exceed 100%.",
      })
    }
  })

export const adminUpdateCouponSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    discountValue: z.number().int().min(1).max(50_000_000).optional(),
    minOrderPaisa: z.number().int().min(0).max(50_000_000).optional(),
    maxDiscountPaisa: z.number().int().min(1).max(50_000_000).nullable().optional(),
    maxRedemptions: z.number().int().min(1).max(1_000_000).nullable().optional(),
    maxPerUser: z.number().int().min(1).max(50).optional(),
    expiresAt: z.string().datetime().nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one field to update.",
  })

export const adminReviewPaymentSchema = z
  .object({
    decision: z.enum(["APPROVE", "REJECT", "REFUND"]),
    rejectionReason: z.string().trim().max(280).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      (data.decision === "REJECT" || data.decision === "REFUND") &&
      (!data.rejectionReason || data.rejectionReason.length < 4)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rejectionReason"],
        message: "Please provide a clear reason (at least 4 characters).",
      })
    }
  })

export const adminGrantSubscriptionSchema = z.object({
  userEmail: z.string().trim().email("Enter a valid user email"),
  planId: z.string().trim().min(1, "Select a plan").max(40),
  billingCycle: billingCycleSchema,
  notes: z.string().trim().max(240).optional(),
})
