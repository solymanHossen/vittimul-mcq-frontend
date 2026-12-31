import "server-only"
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto"
import { prisma } from "@/lib/server/prisma"
import { env } from "@/lib/env"
import { isStaffRole } from "@/auth.config"
import { isMemoryTestMode } from "@/lib/server/hub-db"
import { recordAuditEvent } from "@/lib/server/audit"
import { pushUserNotification } from "@/lib/server/hub-store"
import {
  buildPaginationMeta,
  parsePaginationParams,
  type PaginationMeta,
} from "@/lib/pagination"
import {
  computeSubscriptionEndDate,
  formatBdtFromPaisa,
  getPlanPriceForCycle,
} from "@/lib/plans"
import { paymentWebhookSchema } from "@/lib/validators/plans"
import { Prisma } from "@/lib/generated/prisma/client"
import type {
  AdminBillingOverviewDto,
  BillingCycle,
  CheckoutQuoteDto,
  CouponDiscountType,
  DailyUsageSnapshot,
  MfsMerchantOption,
  PaymentMethod,
  PaymentOrderDto,
  PaymentOrderStatus,
  PlanEntitlements,
  PlanTier,
  PromoCouponDto,
  SubscriptionPlanDto,
  SubscriptionStatus,
  UserEntitlementSnapshot,
  UserSubscriptionDto,
} from "@/types/plans"

export interface SeedPlanDefinition {
  code: string
  slug: string
  name: string
  tagline: string
  description: string
  tier: PlanTier
  badgeText: string | null
  accentColor: string
  monthlyPricePaisa: number
  quarterlyPricePaisa: number
  semiAnnualPricePaisa?: number
  yearlyPricePaisa: number
  lifetimePricePaisa: number
  allowedCategoryCodes?: string[] | null
  includesVideos?: boolean
  dailyExamLimit: number | null
  dailyAiTutorLimit: number | null
  maxFriendChallengesPerDay: number | null
  canAccessPremiumQuestionBank: boolean
  canAccessLiveModelTests: boolean
  canAccessDetailedAnalytics: boolean
  canAccessCustomDrills: boolean
  canAccessPrioritySupport: boolean
  adFree: boolean
  features: string[]
  sortOrder: number
  isPopular: boolean
  isActive: boolean
}

export interface SeedCouponDefinition {
  code: string
  title: string
  discountType: CouponDiscountType
  discountValue: number
  minOrderPaisa: number
  maxDiscountPaisa: number | null
  applicablePlanCodes: string[] | null
  maxRedemptions: number | null
  maxPerUser: number
  expiresInDays: number | null
  isActive: boolean
}

export const DEFAULT_SUBSCRIPTION_PLANS: SeedPlanDefinition[] = [
  {
    code: "FREE",
    slug: "starter-free",
    name: "Starter (ফ্রি)",
    tagline: "দৈনিক অনুশীলন ও লাইভ টেস্ট শুরু করার জন্য",
    description:
      "বিসিএস, ব্যাংক ও বিশ্ববিদ্যালয় ভর্তি প্রস্তুতির প্রাথমিক অনুশীলন, স্পেসড রিভিশন এবং দৈনিক মডেল টেস্ট।",
    tier: "FREE",
    badgeText: "ফ্রি প্ল্যান",
    accentColor: "#475569",
    monthlyPricePaisa: 0,
    quarterlyPricePaisa: 0,
    semiAnnualPricePaisa: 0,
    yearlyPricePaisa: 0,
    lifetimePricePaisa: 0,
    allowedCategoryCodes: null,
    includesVideos: false,
    dailyExamLimit: 5,
    dailyAiTutorLimit: 5,
    maxFriendChallengesPerDay: 2,
    canAccessPremiumQuestionBank: false,
    canAccessLiveModelTests: true,
    canAccessDetailedAnalytics: false,
    canAccessCustomDrills: true,
    canAccessPrioritySupport: false,
    adFree: false,
    features: [
      "প্রতিদিন সর্বোচ্চ ৫টি মডেল টেস্ট ও প্র্যাকটিস সেট",
      "দৈনিক ৫টি AI Tutor প্রশ্নোত্তর সহায়তা",
      "প্রতিদিন ২টি ফ্রেন্ড চ্যালেঞ্জ রুম",
      "FSRS স্পেসড রিভিশন ও লিডারবোর্ড অ্যাক্সেস",
      "বেসিক প্রশ্নব্যাংক ও কমিউনিটি ফোরাম",
    ],
    sortOrder: 1,
    isPopular: false,
    isActive: true,
  },
  {
    code: "PRO",
    slug: "vittimul-pro",
    name: "Vittimul Pro",
    tagline: "সিরিয়াস বিসিএস, ব্যাংক ও ভর্তি পরীক্ষার্থীদের সেরা পছন্দ",
    description:
      "আনলিমিটেড লাইভ মডেল টেস্ট, পূর্ণাঙ্গ প্রশ্নব্যাংক আর্কাইভ, বিস্তারিত দুর্বলতা বিশ্লেষণ এবং উচ্চতর AI Tutor কোটা।",
    tier: "PRO",
    badgeText: "সবচেয়ে জনপ্রিয়",
    accentColor: "#2563EB",
    monthlyPricePaisa: 29900,
    quarterlyPricePaisa: 79900,
    semiAnnualPricePaisa: 149900,
    yearlyPricePaisa: 249900,
    lifetimePricePaisa: 499900,
    allowedCategoryCodes: null,
    includesVideos: true,
    dailyExamLimit: null,
    dailyAiTutorLimit: 50,
    maxFriendChallengesPerDay: 15,
    canAccessPremiumQuestionBank: true,
    canAccessLiveModelTests: true,
    canAccessDetailedAnalytics: true,
    canAccessCustomDrills: true,
    canAccessPrioritySupport: false,
    adFree: true,
    features: [
      "আনলিমিটেড লাইভ মডেল টেস্ট ও কাস্টম ড্রিল",
      "পূর্ণাঙ্গ প্রিমিয়াম প্রশ্নব্যাংক ও ব্যাখ্যা আর্কাইভ",
      "প্রতিদিন ৫০টি AI Tutor কনসেপ্ট ব্যাখ্যা",
      "প্রতিদিন ১৫টি ফ্রেন্ড চ্যালেঞ্জ ও ব্যাটল রুম",
      "ডিটেইলড টপিক মাস্টারি ও উইকনেস অ্যানালিটিক্স",
      "সম্পূর্ণ বিজ্ঞাপনমুক্ত ফোকাসড স্টাডি এক্সপেরিয়েন্স",
    ],
    sortOrder: 2,
    isPopular: true,
    isActive: true,
  },
  {
    code: "ULTIMATE",
    slug: "vittimul-ultimate",
    name: "Vittimul Ultimate",
    tagline: "কোনো লিমিট ছাড়াই পূর্ণাঙ্গ AI ও প্রাইওরিটি প্রস্তুতি",
    description:
      "আনলিমিটেড AI Tutor, আনলিমিটেড লাইভ পরীক্ষা ও চ্যালেঞ্জ, এক্সক্লুসিভ বিশ্লেষণ এবং প্রাইওরিটি মেন্টর সাপোর্ট।",
    tier: "ULTIMATE",
    badgeText: "সেরা ভ্যালু",
    accentColor: "#7C3AED",
    monthlyPricePaisa: 59900,
    quarterlyPricePaisa: 159900,
    semiAnnualPricePaisa: 299900,
    yearlyPricePaisa: 499900,
    lifetimePricePaisa: 899900,
    allowedCategoryCodes: null,
    includesVideos: true,
    dailyExamLimit: null,
    dailyAiTutorLimit: null,
    maxFriendChallengesPerDay: null,
    canAccessPremiumQuestionBank: true,
    canAccessLiveModelTests: true,
    canAccessDetailedAnalytics: true,
    canAccessCustomDrills: true,
    canAccessPrioritySupport: true,
    adFree: true,
    features: [
      "সব Pro ফিচার + সম্পূর্ণ আনলিমিটেড AI Tutor",
      "আনলিমিটেড লাইভ এক্সাম, কাস্টম ড্রিল ও ব্যাটল রুম",
      "প্রাইওরিটি সাপোর্ট ও দ্রুত প্রশ্ন রিপোর্ট সমাধান",
      "সকল প্রিমিয়াম প্রশ্নব্যাংক, রিলস ও ভিডিও লেসন",
      "অ্যাডভান্সড এক্সাম রেডিনেস ও অ্যাকুরেসি ফোরকাস্ট",
      "নতুন প্রিমিয়াম ফিচারে আর্লি অ্যাক্সেস",
    ],
    sortOrder: 3,
    isPopular: false,
    isActive: true,
  },
]

export const DEFAULT_PROMO_COUPONS: SeedCouponDefinition[] = [
  {
    code: "WELCOME25",
    title: "নতুন শিক্ষার্থীদের জন্য ২৫% ছাড়",
    discountType: "PERCENT",
    discountValue: 25,
    minOrderPaisa: 20000,
    maxDiscountPaisa: 150000,
    applicablePlanCodes: null,
    maxRedemptions: 500,
    maxPerUser: 1,
    expiresInDays: 180,
    isActive: true,
  },
  {
    code: "BCS2026",
    title: "৪৭তম বিসিএস স্পেশাল ৳১০০ ছাড়",
    discountType: "FIXED_PAISA",
    discountValue: 10000,
    minOrderPaisa: 25000,
    maxDiscountPaisa: null,
    applicablePlanCodes: ["PRO", "ULTIMATE"],
    maxRedemptions: 300,
    maxPerUser: 2,
    expiresInDays: 180,
    isActive: true,
  },
  {
    code: "SCHOLAR100",
    title: "মেধাবৃত্তি ১০০% ফ্রি Pro ভাউচার",
    discountType: "PERCENT",
    discountValue: 100,
    minOrderPaisa: 0,
    maxDiscountPaisa: null,
    applicablePlanCodes: ["PRO"],
    maxRedemptions: 50,
    maxPerUser: 1,
    expiresInDays: 90,
    isActive: true,
  },
]

const MAX_PENDING_MANUAL_ORDERS_PER_USER = 3

export type ServiceError = {
  ok: false
  status: number
  code: string
  message: string
}

export type ServiceResult<T> = ({ ok: true } & T) | ServiceError

// ---------------------------------------------------------------------------
// In-memory store for Vitest (isMemoryTestMode()) — mirrors Prisma behavior
// ---------------------------------------------------------------------------
interface MemoryPlanState {
  plans: SubscriptionPlanDto[]
  coupons: PromoCouponDto[]
  subscriptions: Array<{
    id: string
    userId: string
    planId: string
    status: SubscriptionStatus
    billingCycle: BillingCycle
    startedAtMs: number
    currentPeriodStartMs: number
    currentPeriodEndMs: number | null
    cancelAtPeriodEnd: boolean
    cancelledAtMs: number | null
    autoRenew: boolean
    sourceOrderId: string | null
    grantedById: string | null
    notes: string | null
    createdAtMs: number
    updatedAtMs: number
  }>
  orders: Array<
    PaymentOrderDto & {
      idempotencyKey: string | null
      couponId: string | null
    }
  >
  webhookEvents: Map<
    string,
    {
      id: string
      provider: string
      eventId: string
      orderId: string | null
      signatureValid: boolean
      processed: boolean
      createdAtMs: number
    }
  >
  usageOverrides: Map<string, DailyUsageSnapshot>
}

const globalForPlanState = globalThis as unknown as {
  __vittimulPlanState?: MemoryPlanState
}

function buildInitialMemoryPlanState(): MemoryPlanState {
  const now = Date.now()
  const plans: SubscriptionPlanDto[] = DEFAULT_SUBSCRIPTION_PLANS.map(
    (p, idx) => ({
      ...p,
      id: `plan_${p.code.toLowerCase()}`,
      currency: "BDT",
      sortOrder: p.sortOrder ?? idx + 1,
      createdAtMs: now - (10 - idx) * 86_400_000,
      updatedAtMs: now,
    })
  )

  const coupons: PromoCouponDto[] = DEFAULT_PROMO_COUPONS.map((c, idx) => ({
    id: `coupon_${c.code.toLowerCase()}`,
    code: c.code,
    title: c.title,
    discountType: c.discountType,
    discountValue: c.discountValue,
    minOrderPaisa: c.minOrderPaisa,
    maxDiscountPaisa: c.maxDiscountPaisa,
    applicablePlanCodes: c.applicablePlanCodes,
    maxRedemptions: c.maxRedemptions,
    maxPerUser: c.maxPerUser,
    redeemedCount: 0,
    startsAtMs: null,
    expiresAtMs: c.expiresInDays
      ? now + c.expiresInDays * 24 * 60 * 60 * 1000
      : null,
    isActive: c.isActive,
    createdAtMs: now - (5 - idx) * 86_400_000,
  }))

  return {
    plans,
    coupons,
    subscriptions: [],
    orders: [],
    webhookEvents: new Map(),
    usageOverrides: new Map(),
  }
}

export function getMemoryPlanState(): MemoryPlanState {
  if (!globalForPlanState.__vittimulPlanState) {
    globalForPlanState.__vittimulPlanState = buildInitialMemoryPlanState()
  }
  return globalForPlanState.__vittimulPlanState
}

export function resetPlanState(): void {
  globalForPlanState.__vittimulPlanState = buildInitialMemoryPlanState()
}

export function setMemoryUsageOverride(
  userId: string,
  usage: DailyUsageSnapshot
): void {
  getMemoryPlanState().usageOverrides.set(userId, usage)
}

// ---------------------------------------------------------------------------
// Merchant info, formatting, and crypto helpers
// ---------------------------------------------------------------------------
const PLACEHOLDER_MFS_NUMBERS = new Set([
  "01700000001",
  "01700000002",
  "01700000003",
])
const BD_LOCAL_MOBILE_RE = /^01[3-9]\d{8}$/

function resolveConfiguredMfsNumber(
  rawValue: string | undefined,
  devFallback: string
): string | null {
  const cleaned = (rawValue ?? "").replace(/\D/g, "")
  const isProd = process.env.NODE_ENV === "production"
  if (cleaned) {
    if (!BD_LOCAL_MOBILE_RE.test(cleaned)) {
      return isProd ? null : devFallback
    }
    if (isProd && PLACEHOLDER_MFS_NUMBERS.has(cleaned)) {
      return null
    }
    return cleaned
  }
  return isProd ? null : devFallback
}

export function getMfsMerchantOptions(): MfsMerchantOption[] {
  const bkash = resolveConfiguredMfsNumber(
    process.env.MFS_BKASH_NUMBER ?? env.MFS_BKASH_NUMBER,
    "01700000001"
  )
  const nagad = resolveConfiguredMfsNumber(
    process.env.MFS_NAGAD_NUMBER ?? env.MFS_NAGAD_NUMBER,
    "01700000002"
  )
  const rocket = resolveConfiguredMfsNumber(
    process.env.MFS_ROCKET_NUMBER ?? env.MFS_ROCKET_NUMBER,
    "01700000003"
  )

  const options: MfsMerchantOption[] = []
  if (bkash) {
    options.push({
      method: "BKASH",
      label: "bKash",
      accountNumber: bkash,
      accountType: "Personal",
      steps: [
        `bKash অ্যাপ থেকে "Send Money" সিলেক্ট করে ${bkash} নম্বরে নির্ধারিত টাকা পাঠান।`,
        "রেফারেন্সে আপনার ইমেইল বা প্ল্যানের নাম লিখুন।",
        "লেনদেন শেষে প্রাপ্ত Transaction ID (TrxID) ও আপনার bKash নম্বর নিচে জমা দিন।",
      ],
    })
  }
  if (nagad) {
    options.push({
      method: "NAGAD",
      label: "Nagad",
      accountNumber: nagad,
      accountType: "Personal",
      steps: [
        `Nagad অ্যাপ থেকে "Send Money" সিলেক্ট করে ${nagad} নম্বরে নির্ধারিত টাকা পাঠান।`,
        "সফল লেনদেনের পর প্রাপ্ত TxnID কপি করুন।",
        "আপনার Nagad নম্বর এবং TxnID নিচের ফর্মে জমা দিন।",
      ],
    })
  }
  if (rocket) {
    options.push({
      method: "ROCKET",
      label: "Rocket",
      accountNumber: rocket,
      accountType: "Personal",
      steps: [
        `Rocket অ্যাপ বা *322# থেকে ${rocket} নম্বরে "Send Money" করুন।`,
        "SMS-এ প্রাপ্ত Transaction ID (TrxID) সংরক্ষণ করুন।",
        "আপনার Rocket নম্বর ও TrxID নিচে লিখে সাবমিট করুন।",
      ],
    })
  }
  return options
}

function resolvePagination(
  input: { page?: string | number | null; pageSize?: string | number | null },
  defaultPageSize = 12,
  maxPageSize = 50
) {
  const sp = new URLSearchParams()
  if (input.page !== undefined && input.page !== null) {
    sp.set("page", String(input.page))
  }
  if (input.pageSize !== undefined && input.pageSize !== null) {
    sp.set("pageSize", String(input.pageSize))
  }
  return parsePaginationParams(sp, defaultPageSize, maxPageSize)
}

function generateInvoiceNumber(): string {
  const now = new Date()
  const ym = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, "0")}`
  const suffix = randomBytes(4).toString("hex").toUpperCase()
  return `VTM-${ym}-${suffix}`
}

/**
 * Returns the UTC timestamp for the start of the current day in Asia/Dhaka (UTC+6).
 */
export function getDhakaStartOfToday(now = new Date()): Date {
  const dhakaOffsetMs = 6 * 60 * 60 * 1000
  const shifted = new Date(now.getTime() + dhakaOffsetMs)
  const startShifted = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate(),
    0,
    0,
    0,
    0
  )
  return new Date(startShifted - dhakaOffsetMs)
}

export function signWebhookPayload(
  rawBody: string,
  secret: string,
  timestampHeader?: string | null
): string {
  const payload = timestampHeader ? `${timestampHeader}.${rawBody}` : rawBody
  return createHmac("sha256", secret).update(payload, "utf8").digest("hex")
}

export function verifyWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
  timestampHeader?: string | null
): boolean {
  if (!signatureHeader || !secret) return false

  // Require replay-protected signed timestamp in production
  const isProd = process.env.NODE_ENV === "production"
  if (isProd && !timestampHeader?.trim()) {
    return false
  }

  const trimmedTs = timestampHeader?.trim() || null
  if (trimmedTs) {
    const parsedTs = Number(trimmedTs)
    const tsMs =
      Number.isFinite(parsedTs) && parsedTs > 1_000_000_000_000
        ? parsedTs
        : parsedTs * 1000
    if (
      !Number.isFinite(tsMs) ||
      Math.abs(Date.now() - tsMs) > 5 * 60 * 1000
    ) {
      return false
    }
  }
  const cleaned = signatureHeader
    .trim()
    .replace(/^sha256=/i, "")
    .toLowerCase()
  if (!/^[a-f0-9]{64}$/.test(cleaned)) return false

  const expected = signWebhookPayload(rawBody, secret, trimmedTs)
  const a = Buffer.from(cleaned, "hex")
  const b = Buffer.from(expected, "hex")
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

function extractEntitlements(plan: SubscriptionPlanDto): PlanEntitlements {
  return {
    dailyExamLimit: plan.dailyExamLimit,
    dailyAiTutorLimit: plan.dailyAiTutorLimit,
    maxFriendChallengesPerDay: plan.maxFriendChallengesPerDay,
    canAccessPremiumQuestionBank: plan.canAccessPremiumQuestionBank,
    canAccessLiveModelTests: plan.canAccessLiveModelTests,
    canAccessDetailedAnalytics: plan.canAccessDetailedAnalytics,
    canAccessCustomDrills: plan.canAccessCustomDrills,
    canAccessPrioritySupport: plan.canAccessPrioritySupport,
    adFree: plan.adFree,
  }
}

function asStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((v): v is string => typeof v === "string")
  }
  return []
}

function mapPrismaPlan(
  row: Prisma.SubscriptionPlanGetPayload<object>,
  activeSubscriberCount?: number
): SubscriptionPlanDto {
  return {
    id: row.id,
    code: row.code,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    description: row.description,
    tier: row.tier,
    badgeText: row.badgeText,
    accentColor: row.accentColor,
    monthlyPricePaisa: row.monthlyPricePaisa,
    quarterlyPricePaisa: row.quarterlyPricePaisa,
    semiAnnualPricePaisa: row.semiAnnualPricePaisa,
    yearlyPricePaisa: row.yearlyPricePaisa,
    lifetimePricePaisa: row.lifetimePricePaisa,
    allowedCategoryCodes: Array.isArray(row.allowedCategoryCodes)
      ? row.allowedCategoryCodes.filter((c): c is string => typeof c === "string")
      : null,
    includesVideos: row.includesVideos,
    currency: row.currency,
    dailyExamLimit: row.dailyExamLimit,
    dailyAiTutorLimit: row.dailyAiTutorLimit,
    maxFriendChallengesPerDay: row.maxFriendChallengesPerDay,
    canAccessPremiumQuestionBank: row.canAccessPremiumQuestionBank,
    canAccessLiveModelTests: row.canAccessLiveModelTests,
    canAccessDetailedAnalytics: row.canAccessDetailedAnalytics,
    canAccessCustomDrills: row.canAccessCustomDrills,
    canAccessPrioritySupport: row.canAccessPrioritySupport,
    adFree: row.adFree,
    features: asStringArray(row.features),
    sortOrder: row.sortOrder,
    isPopular: row.isPopular,
    isActive: row.isActive,
    ...(activeSubscriberCount !== undefined ? { activeSubscriberCount } : {}),
    createdAtMs: row.createdAt.getTime(),
    updatedAtMs: row.updatedAt.getTime(),
  }
}

function mapPrismaCoupon(
  row: Prisma.PromoCouponGetPayload<object>
): PromoCouponDto {
  const codes = Array.isArray(row.applicablePlanCodes)
    ? row.applicablePlanCodes.filter((c): c is string => typeof c === "string")
    : null
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    discountType: row.discountType,
    discountValue: row.discountValue,
    minOrderPaisa: row.minOrderPaisa,
    maxDiscountPaisa: row.maxDiscountPaisa,
    applicablePlanCodes: codes && codes.length > 0 ? codes : null,
    maxRedemptions: row.maxRedemptions,
    maxPerUser: row.maxPerUser,
    redeemedCount: row.redeemedCount,
    startsAtMs: row.startsAt ? row.startsAt.getTime() : null,
    expiresAtMs: row.expiresAt ? row.expiresAt.getTime() : null,
    isActive: row.isActive,
    createdAtMs: row.createdAt.getTime(),
  }
}

function mapPrismaOrder(
  row: Prisma.PaymentOrderGetPayload<{
    include: {
      plan: { select: { code: true; name: true; tier: true } }
      coupon: { select: { code: true } }
      user: { select: { name: true; email: true } }
      reviewedBy: { select: { email: true } }
    }
  }>
): PaymentOrderDto {
  return {
    id: row.id,
    invoiceNumber: row.invoiceNumber,
    userId: row.userId,
    userName: row.user?.name ?? null,
    userEmail: row.user?.email,
    planId: row.planId,
    planCode: row.plan.code,
    planName: row.plan.name,
    planTier: row.plan.tier,
    couponCode: row.coupon?.code ?? null,
    billingCycle: row.billingCycle,
    paymentMethod: row.paymentMethod,
    status: row.status,
    subtotalPaisa: row.subtotalPaisa,
    discountPaisa: row.discountPaisa,
    finalAmountPaisa: row.finalAmountPaisa,
    currency: row.currency,
    senderNumber: row.senderNumber,
    transactionId: row.transactionId,
    paymentNote: row.paymentNote,
    gatewayName: row.gatewayName,
    gatewayReference: row.gatewayReference,
    rejectionReason: row.rejectionReason,
    reviewedByEmail: row.reviewedBy?.email ?? null,
    reviewedAtMs: row.reviewedAt ? row.reviewedAt.getTime() : null,
    paidAtMs: row.paidAt ? row.paidAt.getTime() : null,
    createdAtMs: row.createdAt.getTime(),
  }
}

function mapSubscriptionDto(sub: {
  id: string
  planId: string
  status: SubscriptionStatus
  billingCycle: BillingCycle
  startedAtMs: number
  currentPeriodStartMs: number
  currentPeriodEndMs: number | null
  cancelAtPeriodEnd: boolean
  cancelledAtMs: number | null
  autoRenew: boolean
  plan: { code: string; name: string; tier: PlanTier }
}): UserSubscriptionDto {
  const now = Date.now()
  const daysRemaining =
    sub.currentPeriodEndMs !== null
      ? Math.max(0, Math.ceil((sub.currentPeriodEndMs - now) / 86_400_000))
      : null

  return {
    id: sub.id,
    planId: sub.planId,
    planCode: sub.plan.code,
    planName: sub.plan.name,
    tier: sub.plan.tier,
    status: sub.status,
    billingCycle: sub.billingCycle,
    startedAtMs: sub.startedAtMs,
    currentPeriodStartMs: sub.currentPeriodStartMs,
    currentPeriodEndMs: sub.currentPeriodEndMs,
    daysRemaining,
    cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
    cancelledAtMs: sub.cancelledAtMs,
    autoRenew: sub.autoRenew,
  }
}

/**
 * Pure server-side coupon validation and integer paisa discount calculator.
 */
export function evaluateCouponForOrder(input: {
  coupon: PromoCouponDto
  planCode: string
  subtotalPaisa: number
  userRedemptionsCount: number
  nowMs?: number
}): ServiceResult<{ discountPaisa: number }> {
  const nowMs = input.nowMs ?? Date.now()
  const { coupon, planCode, subtotalPaisa, userRedemptionsCount } = input

  if (!coupon.isActive) {
    return {
      ok: false,
      status: 400,
      code: "COUPON_INACTIVE",
      message: "This promo code is no longer active.",
    }
  }
  if (coupon.startsAtMs !== null && nowMs < coupon.startsAtMs) {
    return {
      ok: false,
      status: 400,
      code: "COUPON_NOT_STARTED",
      message: "This promo code is not valid yet.",
    }
  }
  if (coupon.expiresAtMs !== null && nowMs > coupon.expiresAtMs) {
    return {
      ok: false,
      status: 400,
      code: "COUPON_EXPIRED",
      message: "This promo code has expired.",
    }
  }
  if (
    coupon.maxRedemptions !== null &&
    coupon.redeemedCount >= coupon.maxRedemptions
  ) {
    return {
      ok: false,
      status: 400,
      code: "COUPON_EXHAUSTED",
      message: "This promo code has reached its redemption limit.",
    }
  }
  if (userRedemptionsCount >= coupon.maxPerUser) {
    return {
      ok: false,
      status: 400,
      code: "COUPON_USER_LIMIT_REACHED",
      message: "You have already used this promo code the maximum allowed times.",
    }
  }
  if (
    coupon.applicablePlanCodes &&
    coupon.applicablePlanCodes.length > 0 &&
    !coupon.applicablePlanCodes.includes(planCode.toUpperCase())
  ) {
    return {
      ok: false,
      status: 400,
      code: "COUPON_PLAN_MISMATCH",
      message: "This promo code does not apply to the selected plan.",
    }
  }
  if (subtotalPaisa < coupon.minOrderPaisa) {
    return {
      ok: false,
      status: 400,
      code: "COUPON_MIN_ORDER_NOT_MET",
      message: `Minimum order of ${formatBdtFromPaisa(coupon.minOrderPaisa)} is required for this promo code.`,
    }
  }

  let discountPaisa = 0
  if (coupon.discountType === "PERCENT") {
    discountPaisa = Math.floor((subtotalPaisa * coupon.discountValue) / 100)
    if (
      coupon.maxDiscountPaisa !== null &&
      discountPaisa > coupon.maxDiscountPaisa
    ) {
      discountPaisa = coupon.maxDiscountPaisa
    }
  } else {
    discountPaisa = coupon.discountValue
  }

  discountPaisa = Math.max(0, Math.min(subtotalPaisa, discountPaisa))
  return { ok: true, discountPaisa }
}

let defaultPlansEnsured = false

async function ensureDefaultPlansPrisma(): Promise<void> {
  if (defaultPlansEnsured) return
  const count = await prisma.subscriptionPlan.count()
  if (count > 0) {
    defaultPlansEnsured = true
    return
  }

  for (const plan of DEFAULT_SUBSCRIPTION_PLANS) {
    await prisma.subscriptionPlan.upsert({
      where: { code: plan.code },
      update: {},
      create: {
        code: plan.code,
        slug: plan.slug,
        name: plan.name,
        tagline: plan.tagline,
        description: plan.description,
        tier: plan.tier,
        badgeText: plan.badgeText,
        accentColor: plan.accentColor,
        monthlyPricePaisa: plan.monthlyPricePaisa,
        quarterlyPricePaisa: plan.quarterlyPricePaisa,
        semiAnnualPricePaisa: plan.semiAnnualPricePaisa ?? 0,
        yearlyPricePaisa: plan.yearlyPricePaisa,
        lifetimePricePaisa: plan.lifetimePricePaisa,
        includesVideos: plan.includesVideos ?? true,
        dailyExamLimit: plan.dailyExamLimit,
        dailyAiTutorLimit: plan.dailyAiTutorLimit,
        maxFriendChallengesPerDay: plan.maxFriendChallengesPerDay,
        canAccessPremiumQuestionBank: plan.canAccessPremiumQuestionBank,
        canAccessLiveModelTests: plan.canAccessLiveModelTests,
        canAccessDetailedAnalytics: plan.canAccessDetailedAnalytics,
        canAccessCustomDrills: plan.canAccessCustomDrills,
        canAccessPrioritySupport: plan.canAccessPrioritySupport,
        adFree: plan.adFree,
        features: plan.features,
        sortOrder: plan.sortOrder,
        isPopular: plan.isPopular,
        isActive: plan.isActive,
      },
    })
  }
  defaultPlansEnsured = true
}

async function getDailyUsage(userId: string): Promise<DailyUsageSnapshot> {
  if (isMemoryTestMode()) {
    const override = getMemoryPlanState().usageOverrides.get(userId)
    if (override) return override

    const [{ getPlatformState }, { getHubState }] = await Promise.all([
      import("@/lib/server/platform-store"),
      import("@/lib/server/hub-store"),
    ])
    const startMs = getDhakaStartOfToday().getTime()
    const pState = getPlatformState()
    const hState = getHubState()

    const examsUsedToday = pState.attempts.filter(
      (a) => a.userId === userId && a.startedAtMs >= startMs
    ).length
    const challengesCreatedToday = pState.challenges.filter(
      (c) => c.hostId === userId && c.createdAtMs >= startMs
    ).length
    const aiTutorUsedToday = hState.aiSessions
      .filter((s) => s.userId === userId)
      .reduce(
        (sum, s) =>
          sum +
          s.messages.filter((m) => m.role === "user" && m.createdAtMs >= startMs)
            .length,
        0
      )

    return { examsUsedToday, aiTutorUsedToday, challengesCreatedToday }
  }

  const startOfToday = getDhakaStartOfToday()
  const [examsUsedToday, aiTutorUsedToday, challengesCreatedToday] =
    await Promise.all([
      prisma.examAttempt.count({
        where: { userId, startedAt: { gte: startOfToday } },
      }),
      prisma.aiTutorMessage.count({
        where: {
          role: "user",
          createdAt: { gte: startOfToday },
          session: { userId },
        },
      }),
      prisma.friendChallenge.count({
        where: { hostId: userId, createdAt: { gte: startOfToday } },
      }),
    ])

  return { examsUsedToday, aiTutorUsedToday, challengesCreatedToday }
}

async function notifyUserBilling(
  userId: string,
  title: string,
  body: string
): Promise<void> {
  if (isMemoryTestMode()) {
    pushUserNotification(userId, {
      title,
      body,
      href: "/plans",
    })
    return
  }

  await prisma.notification
    .create({
      data: {
        userId,
        type: "SYSTEM",
        title: title.slice(0, 160),
        body: body.slice(0, 500),
        data: { href: "/plans" },
      },
    })
    .catch(() => {})
}

// ---------------------------------------------------------------------------
// Core Public, Student, Webhook, and Admin Plan Service
// ---------------------------------------------------------------------------
export const planService = {
  async listPublicPlans(): Promise<SubscriptionPlanDto[]> {
    if (isMemoryTestMode()) {
      return getMemoryPlanState()
        .plans.filter((p) => p.isActive)
        .sort((a, b) => a.sortOrder - b.sortOrder)
    }

    await ensureDefaultPlansPrisma()
    const rows = await prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { monthlyPricePaisa: "asc" }],
    })
    return rows.map((row) => mapPrismaPlan(row))
  },

  async getUserEntitlements(user: {
    id: string
    role?: string | null
  }): Promise<UserEntitlementSnapshot> {
    const isStaffBypass = isStaffRole(user.role)
    const usage = await getDailyUsage(user.id)

    if (isMemoryTestMode()) {
      const state = getMemoryPlanState()
      const now = Date.now()
      for (const sub of state.subscriptions) {
        if (
          sub.userId === user.id &&
          sub.status === "ACTIVE" &&
          sub.currentPeriodEndMs !== null &&
          sub.currentPeriodEndMs <= now
        ) {
          sub.status = "EXPIRED"
          sub.updatedAtMs = now
        }
      }

      const activeSub = state.subscriptions
        .filter((s) => s.userId === user.id && s.status === "ACTIVE")
        .sort((a, b) => b.createdAtMs - a.createdAtMs)[0]

      const fallbackFree =
        state.plans.find((p) => p.tier === "FREE" && p.isActive) ??
        state.plans[0]

      const resolvedPlan =
        (activeSub
          ? state.plans.find((p) => p.id === activeSub.planId)
          : null) ?? fallbackFree

      const subscriptionDto = activeSub
        ? mapSubscriptionDto({
            ...activeSub,
            plan: {
              code: resolvedPlan.code,
              name: resolvedPlan.name,
              tier: resolvedPlan.tier,
            },
          })
        : null

      return {
        plan: resolvedPlan,
        subscription: subscriptionDto,
        entitlements: isStaffBypass
          ? {
              dailyExamLimit: null,
              dailyAiTutorLimit: null,
              maxFriendChallengesPerDay: null,
              canAccessPremiumQuestionBank: true,
              canAccessLiveModelTests: true,
              canAccessDetailedAnalytics: true,
              canAccessCustomDrills: true,
              canAccessPrioritySupport: true,
              adFree: true,
            }
          : extractEntitlements(resolvedPlan),
        usage,
        isStaffBypass,
      }
    }

    await ensureDefaultPlansPrisma()
    const now = new Date()

    const [latestActiveSub, fallbackFree] = await Promise.all([
      prisma.userSubscription.findFirst({
        where: {
          userId: user.id,
          status: "ACTIVE",
        },
        include: { plan: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.subscriptionPlan.findFirst({
        where: { tier: "FREE", isActive: true },
        orderBy: { sortOrder: "asc" },
      }),
    ])

    // Lazily expire ONLY when an expired ACTIVE row is actually encountered (avoids write-on-every-read!)
    let activeSub = latestActiveSub
    if (
      activeSub &&
      activeSub.currentPeriodEnd &&
      activeSub.currentPeriodEnd <= now
    ) {
      await prisma.userSubscription.updateMany({
        where: {
          userId: user.id,
          status: "ACTIVE",
          currentPeriodEnd: { lte: now },
        },
        data: { status: "EXPIRED" },
      })
      activeSub = null
    }

    const rawPlan =
      activeSub?.plan ??
      fallbackFree ??
      (await prisma.subscriptionPlan.findFirstOrThrow({
        orderBy: { sortOrder: "asc" },
      }))

    const planDto = mapPrismaPlan(rawPlan)
    const subscriptionDto = activeSub
      ? mapSubscriptionDto({
          id: activeSub.id,
          planId: activeSub.planId,
          status: activeSub.status,
          billingCycle: activeSub.billingCycle,
          startedAtMs: activeSub.startedAt.getTime(),
          currentPeriodStartMs: activeSub.currentPeriodStart.getTime(),
          currentPeriodEndMs: activeSub.currentPeriodEnd
            ? activeSub.currentPeriodEnd.getTime()
            : null,
          cancelAtPeriodEnd: activeSub.cancelAtPeriodEnd,
          cancelledAtMs: activeSub.cancelledAt
            ? activeSub.cancelledAt.getTime()
            : null,
          autoRenew: activeSub.autoRenew,
          plan: {
            code: planDto.code,
            name: planDto.name,
            tier: planDto.tier,
          },
        })
      : null

    return {
      plan: planDto,
      subscription: subscriptionDto,
      entitlements: isStaffBypass
        ? {
            dailyExamLimit: null,
            dailyAiTutorLimit: null,
            maxFriendChallengesPerDay: null,
            canAccessPremiumQuestionBank: true,
            canAccessLiveModelTests: true,
            canAccessDetailedAnalytics: true,
            canAccessCustomDrills: true,
            canAccessPrioritySupport: true,
            adFree: true,
          }
        : extractEntitlements(planDto),
      usage,
      isStaffBypass,
    }
  },

  async getCompactPlanBadge(user: {
    id: string
    role?: string | null
  }): Promise<{ code: string; name: string; tier: PlanTier }> {
    if (isMemoryTestMode()) {
      const snap = await this.getUserEntitlements(user)
      return {
        code: snap.plan.code,
        name: snap.plan.name,
        tier: snap.plan.tier,
      }
    }

    await ensureDefaultPlansPrisma()
    const now = new Date()
    const activeSub = await prisma.userSubscription.findFirst({
      where: {
        userId: user.id,
        status: "ACTIVE",
        OR: [{ currentPeriodEnd: null }, { currentPeriodEnd: { gt: now } }],
      },
      select: {
        plan: { select: { code: true, name: true, tier: true } },
      },
      orderBy: { createdAt: "desc" },
    })
    if (activeSub?.plan) {
      return {
        code: activeSub.plan.code,
        name: activeSub.plan.name,
        tier: activeSub.plan.tier as PlanTier,
      }
    }

    const freePlan = await prisma.subscriptionPlan.findFirst({
      where: { tier: "FREE", isActive: true },
      select: { code: true, name: true, tier: true },
      orderBy: { sortOrder: "asc" },
    })
    return freePlan
      ? {
          code: freePlan.code,
          name: freePlan.name,
          tier: freePlan.tier as PlanTier,
        }
      : { code: "FREE", name: "Free", tier: "FREE" }
  },

  async assertDailyQuota(
    user: { id: string; role?: string | null },
    resource: "EXAM" | "AI_TUTOR" | "CHALLENGE"
  ): Promise<
    | { allowed: true; snapshot: UserEntitlementSnapshot }
    | {
        allowed: false
        status: 403
        code: "PLAN_LIMIT_REACHED"
        message: string
        snapshot: UserEntitlementSnapshot
      }
  > {
    const snapshot = await this.getUserEntitlements(user)
    if (snapshot.isStaffBypass) {
      return { allowed: true, snapshot }
    }

    if (resource === "EXAM") {
      const limit = snapshot.entitlements.dailyExamLimit
      if (limit !== null && snapshot.usage.examsUsedToday >= limit) {
        return {
          allowed: false,
          status: 403,
          code: "PLAN_LIMIT_REACHED",
          message: `Daily exam limit reached (${snapshot.usage.examsUsedToday}/${limit} on ${snapshot.plan.name}). Upgrade to Pro for unlimited exams.`,
          snapshot,
        }
      }
    } else if (resource === "AI_TUTOR") {
      const limit = snapshot.entitlements.dailyAiTutorLimit
      if (limit !== null && snapshot.usage.aiTutorUsedToday >= limit) {
        return {
          allowed: false,
          status: 403,
          code: "PLAN_LIMIT_REACHED",
          message: `Daily AI Tutor limit reached (${snapshot.usage.aiTutorUsedToday}/${limit} on ${snapshot.plan.name}). Upgrade your plan for more AI Tutor guidance.`,
          snapshot,
        }
      }
    } else if (resource === "CHALLENGE") {
      const limit = snapshot.entitlements.maxFriendChallengesPerDay
      if (limit !== null && snapshot.usage.challengesCreatedToday >= limit) {
        return {
          allowed: false,
          status: 403,
          code: "PLAN_LIMIT_REACHED",
          message: `Daily Friend Challenge limit reached (${snapshot.usage.challengesCreatedToday}/${limit} on ${snapshot.plan.name}). Upgrade to host more rooms.`,
          snapshot,
        }
      }
    }

    return { allowed: true, snapshot }
  },

  async quoteCheckout(input: {
    userId: string
    planId: string
    billingCycle: BillingCycle
    couponCode?: string
  }): Promise<ServiceResult<{ quote: CheckoutQuoteDto }>> {
    let plan: SubscriptionPlanDto | null = null
    let coupon: PromoCouponDto | null = null
    let userRedemptionsCount = 0

    if (isMemoryTestMode()) {
      const state = getMemoryPlanState()
      plan =
        state.plans.find(
          (p) =>
            p.isActive &&
            (p.id === input.planId || p.code === input.planId.toUpperCase())
        ) ?? null
      if (input.couponCode) {
        coupon =
          state.coupons.find((c) => c.code === input.couponCode!.toUpperCase()) ??
          null
        if (coupon) {
          userRedemptionsCount = state.orders.filter(
            (o) =>
              o.userId === input.userId &&
              o.couponId === coupon!.id &&
              o.status !== "REJECTED" &&
              o.status !== "CANCELLED" &&
              o.status !== "EXPIRED" &&
              o.status !== "REFUNDED"
          ).length
        }
      }
    } else {
      await ensureDefaultPlansPrisma()
      const planRow = await prisma.subscriptionPlan.findFirst({
        where: {
          isActive: true,
          OR: [
            { id: input.planId },
            { code: input.planId.toUpperCase() },
          ],
        },
      })
      if (planRow) plan = mapPrismaPlan(planRow)

      if (input.couponCode) {
        const couponRow = await prisma.promoCoupon.findUnique({
          where: { code: input.couponCode.toUpperCase() },
        })
        if (couponRow) {
          coupon = mapPrismaCoupon(couponRow)
          userRedemptionsCount = await prisma.paymentOrder.count({
            where: {
              userId: input.userId,
              couponId: couponRow.id,
              status: {
                notIn: ["REJECTED", "CANCELLED", "EXPIRED", "REFUNDED"],
              },
            },
          })
        }
      }
    }

    if (!plan) {
      return {
        ok: false,
        status: 404,
        code: "PLAN_NOT_FOUND",
        message: "Selected subscription plan was not found or is inactive.",
      }
    }

    const subtotalPaisa = getPlanPriceForCycle(plan, input.billingCycle)
    if (plan.tier !== "FREE" && subtotalPaisa <= 0) {
      return {
        ok: false,
        status: 400,
        code: "CYCLE_UNAVAILABLE",
        message: "This billing cycle is not available for the selected plan.",
      }
    }

    let discountPaisa = 0
    if (input.couponCode) {
      if (!coupon) {
        return {
          ok: false,
          status: 404,
          code: "COUPON_NOT_FOUND",
          message: "Promo code not found. Please double-check the spelling.",
        }
      }
      if (plan.tier === "FREE") {
        return {
          ok: false,
          status: 400,
          code: "COUPON_NOT_APPLICABLE_FREE",
          message: "Promo codes apply only to paid plans.",
        }
      }
      const evaluation = evaluateCouponForOrder({
        coupon,
        planCode: plan.code,
        subtotalPaisa,
        userRedemptionsCount,
      })
      if (!evaluation.ok) {
        return evaluation
      }
      discountPaisa = evaluation.discountPaisa
    }

    const finalAmountPaisa = Math.max(0, subtotalPaisa - discountPaisa)

    return {
      ok: true,
      quote: {
        planId: plan.id,
        planCode: plan.code,
        planName: plan.name,
        tier: plan.tier,
        billingCycle: input.billingCycle,
        subtotalPaisa,
        discountPaisa,
        finalAmountPaisa,
        currency: plan.currency,
        coupon: coupon
          ? {
              id: coupon.id,
              code: coupon.code,
              title: coupon.title,
              discountType: coupon.discountType,
              discountValue: coupon.discountValue,
            }
          : null,
      },
    }
  },

  async createCheckoutOrder(input: {
    user: { id: string; email: string; name: string | null; role?: string | null }
    planId: string
    billingCycle: BillingCycle
    paymentMethod: PaymentMethod
    expectedAmountPaisa?: number
    couponCode?: string
    senderNumber?: string
    transactionId?: string
    paymentNote?: string
    idempotencyKey?: string
    request?: Request
  }): Promise<
    ServiceResult<{
      order: PaymentOrderDto
      activated: boolean
      idempotentReplay: boolean
    }>
  > {
    const matchesReplay = (order: PaymentOrderDto) =>
      order.userId === input.user.id &&
      order.planId === input.planId &&
      order.billingCycle === input.billingCycle &&
      order.couponCode === (input.couponCode ?? null) &&
      (input.expectedAmountPaisa === undefined || input.expectedAmountPaisa === order.finalAmountPaisa) &&
      (order.finalAmountPaisa === 0 || (
        order.paymentMethod === input.paymentMethod &&
        order.senderNumber === (input.senderNumber ?? null) &&
        order.transactionId === (input.transactionId ?? null)
      ))
    const replayConflict = {
      ok: false as const,
      status: 409,
      code: "IDEMPOTENCY_CONFLICT",
      message: "This checkout attempt already belongs to a different payment. Check billing history before starting again.",
    }
    // 1. Check idempotency key replay first
    if (input.idempotencyKey) {
      if (isMemoryTestMode()) {
        const existing = getMemoryPlanState().orders.find(
          (o) => o.idempotencyKey === input.idempotencyKey
        )
        if (existing) {
          if (!matchesReplay(existing)) return replayConflict
          return {
            ok: true,
            order: existing,
            activated: existing.status === "PAID",
            idempotentReplay: true,
          }
        }
      } else {
        const existing = await prisma.paymentOrder.findUnique({
          where: { idempotencyKey: input.idempotencyKey },
          include: {
            plan: { select: { code: true, name: true, tier: true } },
            coupon: { select: { code: true } },
            user: { select: { name: true, email: true } },
            reviewedBy: { select: { email: true } },
          },
        })
        if (existing) {
          if (!matchesReplay(mapPrismaOrder(existing))) {
            return {
              ok: false,
              status: 409,
              code: "IDEMPOTENCY_CONFLICT",
              message: "Idempotency key conflict. Please refresh and retry.",
            }
          }
          return {
            ok: true,
            order: mapPrismaOrder(existing),
            activated: existing.status === "PAID",
            idempotentReplay: true,
          }
        }
      }
    }

    // 2. Always recompute price & validate coupon on the server
    const quoteRes = await this.quoteCheckout({
      userId: input.user.id,
      planId: input.planId,
      billingCycle: input.billingCycle,
      couponCode: input.couponCode,
    })
    if (!quoteRes.ok) return quoteRes
    const { quote } = quoteRes

    if (input.expectedAmountPaisa !== undefined && input.expectedAmountPaisa !== quote.finalAmountPaisa) {
      return {
        ok: false,
        status: 409,
        code: "PRICE_CHANGED",
        message: "The price or discount changed. Confirm the updated total before submitting payment.",
      }
    }

    const isInstantZeroCost =
      quote.tier === "FREE" || quote.finalAmountPaisa === 0

    // Enforce payment method consistency with calculated server amount
    let effectivePaymentMethod: PaymentMethod = input.paymentMethod
    if (quote.tier === "FREE") {
      effectivePaymentMethod = "FREE_TIER"
    } else if (quote.finalAmountPaisa === 0) {
      effectivePaymentMethod = "PROMO_FULL"
    } else if (
      effectivePaymentMethod === "FREE_TIER" ||
      effectivePaymentMethod === "PROMO_FULL" ||
      effectivePaymentMethod === "ADMIN_GRANT"
    ) {
      return {
        ok: false,
        status: 400,
        code: "PAYMENT_METHOD_REQUIRED",
        message:
          "Please choose bKash, Nagad, Rocket, or SSLCommerz to complete a paid plan checkout.",
      }
    }

    const isManualMfs =
      effectivePaymentMethod === "BKASH" ||
      effectivePaymentMethod === "NAGAD" ||
      effectivePaymentMethod === "ROCKET"

    if (isManualMfs) {
      const configuredMfs = getMfsMerchantOptions()
      const methodConfigured = configuredMfs.some(
        (opt) => opt.method === effectivePaymentMethod
      )
      if (!methodConfigured) {
        return {
          ok: false,
          status: 503,
          code: "MFS_NOT_CONFIGURED",
          message:
            "This mobile payment channel is temporarily unavailable. Please try another method or contact support.",
        }
      }
    }

    if (isManualMfs && (!input.senderNumber || !input.transactionId)) {
      return {
        ok: false,
        status: 400,
        code: "MFS_DETAILS_REQUIRED",
        message: "Sender mobile number and Transaction ID (TrxID) are required.",
      }
    }

    const invoiceNumber = generateInvoiceNumber()
    const now = new Date()

    // 3. Memory mode branch (Vitest)
    if (isMemoryTestMode()) {
      const state = getMemoryPlanState()
      if (isManualMfs) {
        const pendingCount = state.orders.filter(
          (o) => o.userId === input.user.id && o.status === "UNDER_REVIEW"
        ).length
        if (pendingCount >= MAX_PENDING_MANUAL_ORDERS_PER_USER) {
          return {
            ok: false,
            status: 429,
            code: "TOO_MANY_PENDING_ORDERS",
            message:
              "You already have pending payment verifications under review. Please wait for admin review before submitting another.",
          }
        }
        const dupTrx = state.orders.find(
          (o) =>
            o.transactionId &&
            o.transactionId === input.transactionId &&
            o.status !== "REJECTED"
        )
        if (dupTrx) {
          return {
            ok: false,
            status: 409,
            code: "DUPLICATE_TRANSACTION_ID",
            message:
              "This Transaction ID (TrxID) has already been submitted. Contact support if you need help.",
          }
        }
      }

      const orderStatus: PaymentOrderStatus = isInstantZeroCost
        ? "PAID"
        : isManualMfs
          ? "UNDER_REVIEW"
          : "PENDING"

      const orderId = `ord_${randomUUID().slice(0, 14)}`
      const orderRecord = {
        id: orderId,
        invoiceNumber,
        idempotencyKey: input.idempotencyKey ?? null,
        userId: input.user.id,
        userName: input.user.name,
        userEmail: input.user.email,
        planId: quote.planId,
        planCode: quote.planCode,
        planName: quote.planName,
        planTier: quote.tier,
        couponId: quote.coupon?.id ?? null,
        couponCode: quote.coupon?.code ?? null,
        billingCycle: quote.billingCycle,
        paymentMethod: effectivePaymentMethod,
        status: orderStatus,
        subtotalPaisa: quote.subtotalPaisa,
        discountPaisa: quote.discountPaisa,
        finalAmountPaisa: quote.finalAmountPaisa,
        currency: quote.currency,
        senderNumber: isManualMfs ? (input.senderNumber ?? null) : null,
        transactionId: isManualMfs ? (input.transactionId ?? null) : null,
        paymentNote: input.paymentNote ?? null,
        gatewayName:
          effectivePaymentMethod === "SSLCOMMERZ" ? "SSLCOMMERZ" : null,
        gatewayReference: null,
        rejectionReason: null,
        reviewedByEmail: null,
        reviewedAtMs: isInstantZeroCost ? now.getTime() : null,
        paidAtMs: isInstantZeroCost ? now.getTime() : null,
        createdAtMs: now.getTime(),
      }

      if (isInstantZeroCost && quote.coupon) {
        const memCoupon = state.coupons.find((c) => c.id === quote.coupon!.id)
        if (memCoupon) {
          if (
            memCoupon.maxRedemptions !== null &&
            memCoupon.redeemedCount >= memCoupon.maxRedemptions
          ) {
            return {
              ok: false,
              status: 409,
              code: "COUPON_EXHAUSTED",
              message: "This promo code has reached its redemption limit.",
            }
          }
          memCoupon.redeemedCount += 1
        }
      }

      state.orders.unshift(orderRecord)

      if (isInstantZeroCost) {
        for (const existingSub of state.subscriptions) {
          if (
            existingSub.userId === input.user.id &&
            existingSub.status === "ACTIVE"
          ) {
            existingSub.status = "CANCELLED"
            existingSub.cancelledAtMs = now.getTime()
            existingSub.updatedAtMs = now.getTime()
          }
        }
        const endDate = computeSubscriptionEndDate(
          now,
          quote.billingCycle,
          quote.tier
        )
        state.subscriptions.push({
          id: `sub_${randomUUID().slice(0, 14)}`,
          userId: input.user.id,
          planId: quote.planId,
          status: "ACTIVE",
          billingCycle: quote.billingCycle,
          startedAtMs: now.getTime(),
          currentPeriodStartMs: now.getTime(),
          currentPeriodEndMs: endDate ? endDate.getTime() : null,
          cancelAtPeriodEnd: false,
          cancelledAtMs: null,
          autoRenew: false,
          sourceOrderId: orderId,
          grantedById: null,
          notes: quote.coupon ? `Promo ${quote.coupon.code}` : null,
          createdAtMs: now.getTime(),
          updatedAtMs: now.getTime(),
        })
      }

      await recordAuditEvent({
        request: input.request,
        action: isInstantZeroCost
          ? "BILLING_PLAN_ACTIVATED"
          : "BILLING_ORDER_CREATED",
        actorUserId: input.user.id,
        actorEmail: input.user.email,
        metadata: {
          invoiceNumber,
          planCode: quote.planCode,
          billingCycle: quote.billingCycle,
          paymentMethod: effectivePaymentMethod,
          finalAmountPaisa: quote.finalAmountPaisa,
          couponCode: quote.coupon?.code ?? null,
        },
      })

      return {
        ok: true,
        order: orderRecord,
        activated: isInstantZeroCost,
        idempotentReplay: false,
      }
    }

    // 4. Prisma MySQL atomic transaction branch (serialized per user via FOR UPDATE lock)
    try {
      const created = await prisma.$transaction(async (tx) => {
        // Lock user row to prevent parallel checkout requests bypassing pending-order or per-user coupon limits
        await tx.$executeRaw`SELECT id FROM users WHERE id = ${input.user.id} FOR UPDATE`

        if (isManualMfs) {
          const pendingCount = await tx.paymentOrder.count({
            where: { userId: input.user.id, status: "UNDER_REVIEW" },
          })
          if (pendingCount >= MAX_PENDING_MANUAL_ORDERS_PER_USER) {
            throw Object.assign(new Error("TOO_MANY_PENDING_ORDERS"), {
              appCode: "TOO_MANY_PENDING_ORDERS",
            })
          }
        }

        if (isInstantZeroCost && quote.coupon) {
          const couponRow = await tx.promoCoupon.findUnique({
            where: { id: quote.coupon.id },
          })
          if (!couponRow || !couponRow.isActive) {
            throw Object.assign(new Error("COUPON_INACTIVE"), {
              appCode: "COUPON_INACTIVE",
            })
          }
          // Re-check per-user redemption cap inside the transaction to stop parallel bypasses
          const txUserRedemptions = await tx.paymentOrder.count({
            where: {
              userId: input.user.id,
              couponId: couponRow.id,
              status: { notIn: ["REJECTED", "CANCELLED", "EXPIRED"] },
            },
          })
          if (txUserRedemptions >= couponRow.maxPerUser) {
            throw Object.assign(new Error("COUPON_USER_LIMIT"), {
              appCode: "COUPON_USER_LIMIT",
            })
          }
          if (couponRow.maxRedemptions !== null) {
            const updatedCoupon = await tx.promoCoupon.updateMany({
              where: {
                id: couponRow.id,
                redeemedCount: { lt: couponRow.maxRedemptions },
              },
              data: { redeemedCount: { increment: 1 } },
            })
            if (updatedCoupon.count !== 1) {
              throw Object.assign(new Error("COUPON_EXHAUSTED"), {
                appCode: "COUPON_EXHAUSTED",
              })
            }
          } else {
            await tx.promoCoupon.update({
              where: { id: couponRow.id },
              data: { redeemedCount: { increment: 1 } },
            })
          }
        } else if (quote.coupon) {
          // Re-validate coupon eligibility and per-user caps inside the transaction for paid/manual MFS orders
          const couponRow = await tx.promoCoupon.findUnique({
            where: { id: quote.coupon.id },
          })
          if (
            !couponRow ||
            !couponRow.isActive ||
            (couponRow.startsAt && couponRow.startsAt > now) ||
            (couponRow.expiresAt && couponRow.expiresAt < now)
          ) {
            throw Object.assign(new Error("COUPON_INVALID"), {
              appCode: "COUPON_EXHAUSTED",
            })
          }
          if (
            couponRow.maxRedemptions !== null &&
            couponRow.redeemedCount >= couponRow.maxRedemptions
          ) {
            throw Object.assign(new Error("COUPON_EXHAUSTED"), {
              appCode: "COUPON_EXHAUSTED",
            })
          }
          const txUserRedemptions = await tx.paymentOrder.count({
            where: {
              userId: input.user.id,
              couponId: couponRow.id,
              status: { notIn: ["REJECTED", "CANCELLED", "EXPIRED"] },
            },
          })
          if (txUserRedemptions >= couponRow.maxPerUser) {
            throw Object.assign(new Error("COUPON_USER_LIMIT"), {
              appCode: "COUPON_USER_LIMIT",
            })
          }
        }

        const orderStatus: PaymentOrderStatus = isInstantZeroCost
          ? "PAID"
          : isManualMfs
            ? "UNDER_REVIEW"
            : "PENDING"

        const order = await tx.paymentOrder.create({
          data: {
            invoiceNumber,
            idempotencyKey: input.idempotencyKey ?? null,
            userId: input.user.id,
            planId: quote.planId,
            couponId: quote.coupon?.id ?? null,
            billingCycle: quote.billingCycle,
            paymentMethod: effectivePaymentMethod,
            status: orderStatus,
            subtotalPaisa: quote.subtotalPaisa,
            discountPaisa: quote.discountPaisa,
            finalAmountPaisa: quote.finalAmountPaisa,
            currency: quote.currency,
            senderNumber: isManualMfs ? (input.senderNumber ?? null) : null,
            transactionId: isManualMfs ? (input.transactionId ?? null) : null,
            paymentNote: input.paymentNote ?? null,
            gatewayName:
              effectivePaymentMethod === "SSLCOMMERZ" ? "SSLCOMMERZ" : null,
            paidAt: isInstantZeroCost ? now : null,
            reviewedAt: isInstantZeroCost ? now : null,
          },
          include: {
            plan: { select: { code: true, name: true, tier: true } },
            coupon: { select: { code: true } },
            user: { select: { name: true, email: true } },
            reviewedBy: { select: { email: true } },
          },
        })

        if (isInstantZeroCost) {
          await tx.userSubscription.updateMany({
            where: { userId: input.user.id, status: "ACTIVE" },
            data: { status: "CANCELLED", cancelledAt: now },
          })

          const periodEnd = computeSubscriptionEndDate(
            now,
            quote.billingCycle,
            quote.tier
          )

          await tx.userSubscription.create({
            data: {
              userId: input.user.id,
              planId: quote.planId,
              status: "ACTIVE",
              billingCycle: quote.billingCycle,
              startedAt: now,
              currentPeriodStart: now,
              currentPeriodEnd: periodEnd,
              sourceOrderId: order.id,
              notes: quote.coupon
                ? `Activated with promo ${quote.coupon.code}`
                : "Activated directly",
            },
          })
        }

        return order
      })

      await Promise.all([
        recordAuditEvent({
          request: input.request,
          action: isInstantZeroCost
            ? "BILLING_PLAN_ACTIVATED"
            : "BILLING_ORDER_CREATED",
          actorUserId: input.user.id,
          actorEmail: input.user.email,
          metadata: {
            orderId: created.id,
            invoiceNumber: created.invoiceNumber,
            planCode: quote.planCode,
            billingCycle: quote.billingCycle,
            paymentMethod: effectivePaymentMethod,
            finalAmountPaisa: quote.finalAmountPaisa,
            couponCode: quote.coupon?.code ?? null,
          },
        }),
        notifyUserBilling(
          input.user.id,
          isInstantZeroCost
            ? `${quote.planName} চালু হয়েছে`
            : `পেমেন্ট রিভিউয়ের জন্য জমা হয়েছে (${created.invoiceNumber})`,
          isInstantZeroCost
            ? `আপনার ${quote.planName} প্ল্যান সফলভাবে অ্যাক্টিভ হয়েছে।`
            : `${effectivePaymentMethod} TrxID যাচাইয়ের পর স্বয়ংক্রিয়ভাবে আপনার ${quote.planName} প্ল্যান চালু হয়ে যাবে।`
        ),
      ])

      return {
        ok: true,
        order: mapPrismaOrder(created),
        activated: isInstantZeroCost,
        idempotentReplay: false,
      }
    } catch (error: unknown) {
      const err = error as { code?: string; appCode?: string; meta?: { target?: unknown } }
      if (err.appCode === "TOO_MANY_PENDING_ORDERS") {
        return {
          ok: false,
          status: 429,
          code: "TOO_MANY_PENDING_ORDERS",
          message:
            "You already have pending payment verifications under review. Please wait for admin approval before submitting another.",
        }
      }
      if (err.appCode === "COUPON_EXHAUSTED") {
        return {
          ok: false,
          status: 409,
          code: "COUPON_EXHAUSTED",
          message: "This promo code has reached its redemption limit.",
        }
      }
      if (err.appCode === "COUPON_USER_LIMIT") {
        return {
          ok: false,
          status: 409,
          code: "COUPON_USER_LIMIT_REACHED",
          message:
            "You have already reached the usage limit for this promo code.",
        }
      }
      if (err.appCode === "COUPON_INACTIVE") {
        return {
          ok: false,
          status: 400,
          code: "COUPON_INACTIVE",
          message: "This promo code is no longer active.",
        }
      }
      if (err.code === "P2002") {
        if (input.idempotencyKey) {
          const raced = await prisma.paymentOrder.findUnique({
            where: { idempotencyKey: input.idempotencyKey },
            include: {
              plan: { select: { code: true, name: true, tier: true } },
              coupon: { select: { code: true } },
              user: { select: { name: true, email: true } },
              reviewedBy: { select: { email: true } },
            },
          })
          if (raced) {
            if (!matchesReplay(mapPrismaOrder(raced))) {
              return {
                ok: false,
                status: 409,
                code: "IDEMPOTENCY_CONFLICT",
                message: "Idempotency key conflict. Please refresh and retry.",
              }
            }
            return {
              ok: true,
              order: mapPrismaOrder(raced),
              activated: raced.status === "PAID",
              idempotentReplay: true,
            }
          }
        }
        return {
          ok: false,
          status: 409,
          code: "DUPLICATE_TRANSACTION_ID",
          message:
            "This Transaction ID (TrxID) or order has already been submitted.",
        }
      }
      throw error
    }
  },

  async getUserBillingSummary(
    user: { id: string; role?: string | null },
    paginationInput: { page?: string | number | null; pageSize?: string | number | null }
  ): Promise<{
    entitlements: UserEntitlementSnapshot
    orders: PaymentOrderDto[]
    ordersPagination: PaginationMeta
    mfsOptions: MfsMerchantOption[]
  }> {
    const { page, pageSize, skip } = resolvePagination(paginationInput, 8, 50)

    const entitlements = await this.getUserEntitlements(user)
    const mfsOptions = getMfsMerchantOptions()

    if (isMemoryTestMode()) {
      const all = getMemoryPlanState().orders.filter((o) => o.userId === user.id)
      const orders = all.slice(skip, skip + pageSize)
      return {
        entitlements,
        orders,
        ordersPagination: buildPaginationMeta(all.length, page, pageSize),
        mfsOptions,
      }
    }

    const [total, rows] = await Promise.all([
      prisma.paymentOrder.count({ where: { userId: user.id } }),
      prisma.paymentOrder.findMany({
        where: { userId: user.id },
        include: {
          plan: { select: { code: true, name: true, tier: true } },
          coupon: { select: { code: true } },
          user: { select: { name: true, email: true } },
          reviewedBy: { select: { email: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
    ])

    return {
      entitlements,
      orders: rows.map(mapPrismaOrder),
      ordersPagination: buildPaginationMeta(total, page, pageSize),
      mfsOptions,
    }
  },

  async cancelUserSubscription(input: {
    user: { id: string; email: string }
    reason?: string
    request?: Request
  }): Promise<ServiceResult<{ cancelled: boolean }>> {
    const now = new Date()

    if (isMemoryTestMode()) {
      const active = getMemoryPlanState().subscriptions.find(
        (s) => s.userId === input.user.id && s.status === "ACTIVE"
      )
      if (!active) {
        return {
          ok: false,
          status: 404,
          code: "NO_ACTIVE_SUBSCRIPTION",
          message: "No active paid subscription found to cancel.",
        }
      }
      active.cancelAtPeriodEnd = true
      active.autoRenew = false
      active.cancelledAtMs = now.getTime()
      active.updatedAtMs = now.getTime()
      await recordAuditEvent({
        request: input.request,
        action: "BILLING_SUBSCRIPTION_CANCELLED",
        actorUserId: input.user.id,
        actorEmail: input.user.email,
        metadata: { subscriptionId: active.id, reason: input.reason ?? null },
      })
      return { ok: true, cancelled: true }
    }

    const active = await prisma.userSubscription.findFirst({
      where: {
        userId: input.user.id,
        status: "ACTIVE",
        plan: { tier: { not: "FREE" } },
      },
      orderBy: { createdAt: "desc" },
    })

    if (!active) {
      return {
        ok: false,
        status: 404,
        code: "NO_ACTIVE_SUBSCRIPTION",
        message: "No active paid subscription found to cancel.",
      }
    }

    await prisma.userSubscription.update({
      where: { id: active.id },
      data: {
        cancelAtPeriodEnd: true,
        autoRenew: false,
        cancelledAt: now,
        notes: input.reason ? `Cancelled by user: ${input.reason}`.slice(0, 250) : active.notes,
      },
    })

    await recordAuditEvent({
      request: input.request,
      action: "BILLING_SUBSCRIPTION_CANCELLED",
      actorUserId: input.user.id,
      actorEmail: input.user.email,
      metadata: { subscriptionId: active.id, reason: input.reason ?? null },
    })

    return { ok: true, cancelled: true }
  },

  // -------------------------------------------------------------------------
  // Gateway Webhook Processor (HMAC-SHA256 verified + strictly idempotent)
  // -------------------------------------------------------------------------
  async processPaymentWebhook(input: {
    rawBody: string
    signatureHeader: string | null
    timestampHeader?: string | null
    request?: Request
  }): Promise<
    ServiceResult<{
      processed: boolean
      duplicate: boolean
      orderStatus?: PaymentOrderStatus
    }>
  > {
    const secret =
      process.env.PAYMENT_WEBHOOK_SECRET?.trim() || env.PAYMENT_WEBHOOK_SECRET
    if (!secret) {
      return {
        ok: false,
        status: 503,
        code: "WEBHOOK_NOT_CONFIGURED",
        message: "Payment webhook secret is not configured on the server.",
      }
    }

    const signatureValid = verifyWebhookSignature(
      input.rawBody,
      input.signatureHeader,
      secret,
      input.timestampHeader
    )
    if (!signatureValid) {
      await recordAuditEvent({
        request: input.request,
        action: "BILLING_WEBHOOK_REJECTED",
        severity: "CRITICAL",
        metadata: { reason: "INVALID_HMAC_SIGNATURE" },
      })
      return {
        ok: false,
        status: 401,
        code: "INVALID_WEBHOOK_SIGNATURE",
        message: "Invalid webhook signature.",
      }
    }

    let rawJson: unknown
    try {
      rawJson = JSON.parse(input.rawBody)
    } catch {
      return {
        ok: false,
        status: 400,
        code: "INVALID_JSON",
        message: "Webhook payload is not valid JSON.",
      }
    }

    const parsed = paymentWebhookSchema.safeParse(rawJson)
    if (!parsed.success) {
      return {
        ok: false,
        status: 400,
        code: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "Invalid webhook payload.",
      }
    }

    const payload = parsed.data
    const payloadHash = createHash("sha256").update(input.rawBody).digest("hex")
    const now = new Date()

    if (isMemoryTestMode()) {
      const state = getMemoryPlanState()
      if (state.webhookEvents.has(payload.eventId)) {
        return { ok: true, processed: false, duplicate: true }
      }
      const order = state.orders.find(
        (o) => o.invoiceNumber === payload.invoiceNumber
      )
      if (!order) {
        return {
          ok: false,
          status: 404,
          code: "ORDER_NOT_FOUND",
          message: "Payment order not found.",
        }
      }
      if (
        payload.eventType === "PAYMENT_SUCCEEDED" &&
        (payload.amountPaisa !== order.finalAmountPaisa ||
          payload.currency.toUpperCase() !== order.currency.toUpperCase())
      ) {
        await recordAuditEvent({
          request: input.request,
          action: "BILLING_WEBHOOK_REJECTED",
          severity: "CRITICAL",
          metadata: {
            reason: "AMOUNT_OR_CURRENCY_MISMATCH",
            invoiceNumber: payload.invoiceNumber,
            expectedPaisa: order.finalAmountPaisa,
            receivedPaisa: payload.amountPaisa,
          },
        })
        return {
          ok: false,
          status: 400,
          code: "AMOUNT_MISMATCH",
          message: "Webhook amount or currency does not match order total.",
        }
      }

      if (payload.eventType === "PAYMENT_SUCCEEDED" && order.status !== "PAID") {
        order.status = "PAID"
        order.gatewayName = payload.provider
        order.gatewayReference = payload.gatewayReference
        order.paidAtMs = now.getTime()
        order.reviewedAtMs = now.getTime()

        for (const s of state.subscriptions) {
          if (s.userId === order.userId && s.status === "ACTIVE") {
            s.status = "CANCELLED"
            s.cancelledAtMs = now.getTime()
          }
        }
        const endDate = computeSubscriptionEndDate(
          now,
          order.billingCycle,
          order.planTier
        )
        state.subscriptions.push({
          id: `sub_${randomUUID().slice(0, 14)}`,
          userId: order.userId,
          planId: order.planId,
          status: "ACTIVE",
          billingCycle: order.billingCycle,
          startedAtMs: now.getTime(),
          currentPeriodStartMs: now.getTime(),
          currentPeriodEndMs: endDate ? endDate.getTime() : null,
          cancelAtPeriodEnd: false,
          cancelledAtMs: null,
          autoRenew: false,
          sourceOrderId: order.id,
          grantedById: null,
          notes: `Gateway ${payload.provider} (${payload.gatewayReference})`,
          createdAtMs: now.getTime(),
          updatedAtMs: now.getTime(),
        })
      } else if (payload.eventType === "PAYMENT_FAILED") {
        order.status = "REJECTED"
        order.rejectionReason = `Gateway ${payload.provider} reported payment failure.`
      } else if (payload.eventType === "PAYMENT_REFUNDED") {
        order.status = "REFUNDED"
        for (const s of state.subscriptions) {
          if (s.sourceOrderId === order.id && s.status === "ACTIVE") {
            s.status = "CANCELLED"
            s.cancelledAtMs = now.getTime()
          }
        }
      }

      state.webhookEvents.set(payload.eventId, {
        id: `wh_${randomUUID().slice(0, 12)}`,
        provider: payload.provider,
        eventId: payload.eventId,
        orderId: order.id,
        signatureValid: true,
        processed: true,
        createdAtMs: now.getTime(),
      })

      await recordAuditEvent({
        request: input.request,
        action: "BILLING_WEBHOOK_PROCESSED",
        actorUserId: order.userId,
        metadata: {
          provider: payload.provider,
          eventId: payload.eventId,
          eventType: payload.eventType,
          invoiceNumber: payload.invoiceNumber,
        },
      })

      return { ok: true, processed: true, duplicate: false, orderStatus: order.status }
    }

    // Prisma MySQL transaction
    const existingEvent = await prisma.paymentWebhookEvent.findUnique({
      where: { eventId: payload.eventId },
    })
    if (existingEvent) {
      return { ok: true, processed: false, duplicate: true }
    }

    const order = await prisma.paymentOrder.findUnique({
      where: { invoiceNumber: payload.invoiceNumber },
      include: { plan: true },
    })
    if (!order) {
      return {
        ok: false,
        status: 404,
        code: "ORDER_NOT_FOUND",
        message: "Payment order not found.",
      }
    }

    if (
      payload.eventType === "PAYMENT_SUCCEEDED" &&
      (payload.amountPaisa !== order.finalAmountPaisa ||
        payload.currency.toUpperCase() !== order.currency.toUpperCase())
    ) {
      await prisma.paymentWebhookEvent.create({
        data: {
          provider: payload.provider,
          eventId: payload.eventId,
          orderId: order.id,
          signatureValid: true,
          processed: false,
          payload: payload as unknown as Prisma.InputJsonValue,
          errorMessage: "AMOUNT_OR_CURRENCY_MISMATCH",
        },
      })
      return {
        ok: false,
        status: 400,
        code: "AMOUNT_MISMATCH",
        message: "Webhook amount or currency does not match order total.",
      }
    }

    let txResult: {
      resultingStatus: PaymentOrderStatus
      transitionedToPaid: boolean
      duplicate?: boolean
    }
    try {
      txResult = await prisma.$transaction(async (tx) => {
        let resultingStatus: PaymentOrderStatus = order.status
        let transitionedToPaid = false

        if (payload.eventType === "PAYMENT_SUCCEEDED") {
          const updated = await tx.paymentOrder.updateMany({
            where: {
              id: order.id,
              status: { in: ["PENDING", "UNDER_REVIEW"] },
            },
            data: {
              status: "PAID",
              gatewayName: payload.provider,
              gatewayReference: payload.gatewayReference,
              gatewayPayloadHash: payloadHash,
              paidAt: now,
              reviewedAt: now,
            },
          })
          if (updated.count === 1) {
            resultingStatus = "PAID"
            transitionedToPaid = true
            if (order.couponId) {
              const coupon = await tx.promoCoupon.findUnique({
                where: { id: order.couponId },
                select: { maxRedemptions: true },
              })
              if (coupon && coupon.maxRedemptions !== null) {
                const bumped = await tx.promoCoupon.updateMany({
                  where: {
                    id: order.couponId,
                    redeemedCount: { lt: coupon.maxRedemptions },
                  },
                  data: { redeemedCount: { increment: 1 } },
                })
                if (bumped.count !== 1) {
                  // Route paid gateway callback hitting coupon cap to UNDER_REVIEW for manual reconciliation
                  // and fall through to persist PaymentWebhookEvent idempotency!
                  await tx.paymentOrder.update({
                    where: { id: order.id },
                    data: {
                      status: "UNDER_REVIEW",
                      rejectionReason:
                        "Paid via gateway after coupon redemption cap reached — queued for admin reconciliation.",
                    },
                  })
                  resultingStatus = "UNDER_REVIEW"
                  transitionedToPaid = false
                }
              } else if (coupon) {
                await tx.promoCoupon.updateMany({
                  where: { id: order.couponId },
                  data: { redeemedCount: { increment: 1 } },
                })
              }
            }
            if (transitionedToPaid) {
              await tx.$executeRaw`SELECT id FROM users WHERE id = ${order.userId} FOR UPDATE`
              await tx.userSubscription.updateMany({
                where: { userId: order.userId, status: "ACTIVE" },
                data: { status: "CANCELLED", cancelledAt: now },
              })
              await tx.userSubscription.create({
                data: {
                  userId: order.userId,
                  planId: order.planId,
                  status: "ACTIVE",
                  billingCycle: order.billingCycle,
                  startedAt: now,
                  currentPeriodStart: now,
                  currentPeriodEnd: computeSubscriptionEndDate(
                    now,
                    order.billingCycle,
                    order.plan.tier
                  ),
                  sourceOrderId: order.id,
                  notes: `Gateway ${payload.provider} (${payload.gatewayReference})`,
                },
              })
            }
          }
        } else if (payload.eventType === "PAYMENT_FAILED") {
          const failed = await tx.paymentOrder.updateMany({
            where: {
              id: order.id,
              status: { in: ["PENDING", "UNDER_REVIEW"] },
            },
            data: {
              status: "REJECTED",
              gatewayName: payload.provider,
              gatewayReference: payload.gatewayReference,
              rejectionReason: `Gateway ${payload.provider} reported payment failure.`,
            },
          })
          if (failed.count === 1) {
            resultingStatus = "REJECTED"
          }
        } else if (payload.eventType === "PAYMENT_REFUNDED") {
          const refunded = await tx.paymentOrder.updateMany({
            where: { id: order.id, status: "PAID" },
            data: { status: "REFUNDED" },
          })
          if (refunded.count === 1) {
            await tx.userSubscription.updateMany({
              where: { sourceOrderId: order.id, status: "ACTIVE" },
              data: { status: "CANCELLED", cancelledAt: now },
            })
            if (order.couponId) {
              await tx.promoCoupon.updateMany({
                where: { id: order.couponId, redeemedCount: { gt: 0 } },
                data: { redeemedCount: { decrement: 1 } },
              })
            }
            resultingStatus = "REFUNDED"
          }
        }

        try {
          await tx.paymentWebhookEvent.create({
            data: {
              provider: payload.provider,
              eventId: payload.eventId,
              orderId: order.id,
              signatureValid: true,
              processed: true,
              payload: payload as unknown as Prisma.InputJsonValue,
            },
          })
        } catch (webhookErr) {
          if ((webhookErr as { code?: string })?.code === "P2002") {
            throw Object.assign(new Error("DUPLICATE_WEBHOOK"), {
              appCode: "DUPLICATE_WEBHOOK_EVENT",
            })
          }
          throw webhookErr
        }

        return { resultingStatus, transitionedToPaid }
      })
    } catch (err) {
      const appErr = err as { code?: string; appCode?: string }
      if (appErr?.appCode === "DUPLICATE_WEBHOOK_EVENT") {
        return { ok: true, processed: false, duplicate: true }
      }
      if (appErr?.code === "P2002") {
        return {
          ok: false,
          status: 409,
          code: "GATEWAY_REFERENCE_CONFLICT",
          message:
            "This gateway reference has already been recorded on another order.",
        }
      }
      throw err
    }

    if (txResult.transitionedToPaid) {
      await notifyUserBilling(
        order.userId,
        `${order.plan.name} চালু হয়েছে`,
        `আপনার অনলাইন পেমেন্ট (${order.invoiceNumber}) সফলভাবে নিশ্চিত হয়েছে।`
      )
    }

    const nextStatus = txResult.resultingStatus

    await recordAuditEvent({
      request: input.request,
      action: "BILLING_WEBHOOK_PROCESSED",
      actorUserId: order.userId,
      metadata: {
        provider: payload.provider,
        eventId: payload.eventId,
        eventType: payload.eventType,
        invoiceNumber: payload.invoiceNumber,
        resultingStatus: nextStatus,
      },
    })

    return { ok: true, processed: true, duplicate: false, orderStatus: nextStatus }
  },

  // -------------------------------------------------------------------------
  // Admin Billing Management (ADMIN / SUPER_ADMIN only)
  // -------------------------------------------------------------------------
  async getAdminPlansAndOverview(): Promise<{
    overview: AdminBillingOverviewDto
    plans: SubscriptionPlanDto[]
    coupons: PromoCouponDto[]
  }> {
    if (isMemoryTestMode()) {
      const state = getMemoryPlanState()
      const now = Date.now()
      const paidPlanIds = new Set(
        state.plans.filter((p) => p.tier !== "FREE").map((p) => p.id)
      )
      const activePaidSubscribers = state.subscriptions.filter(
        (s) =>
          s.status === "ACTIVE" &&
          paidPlanIds.has(s.planId) &&
          (s.currentPeriodEndMs === null || s.currentPeriodEndMs > now)
      ).length
      const totalRevenuePaisa = state.orders
        .filter((o) => o.status === "PAID")
        .reduce((acc, o) => acc + o.finalAmountPaisa, 0)
      const pendingReviewOrders = state.orders.filter(
        (o) => o.status === "UNDER_REVIEW"
      ).length
      const activeCouponsCount = state.coupons.filter((c) => c.isActive).length

      return {
        overview: {
          activePaidSubscribers,
          totalRevenuePaisa,
          pendingReviewOrders,
          activeCouponsCount,
          totalPlansCount: state.plans.length,
        },
        plans: state.plans
          .map((p) => ({
            ...p,
            activeSubscriberCount: state.subscriptions.filter(
              (s) => s.planId === p.id && s.status === "ACTIVE"
            ).length,
          }))
          .sort((a, b) => a.sortOrder - b.sortOrder),
        coupons: [...state.coupons].sort((a, b) => b.createdAtMs - a.createdAtMs),
      }
    }

    await ensureDefaultPlansPrisma()
    const now = new Date()

    const [
      plansRows,
      couponsRows,
      subCounts,
      activePaidSubscribers,
      revenueAgg,
      pendingReviewOrders,
    ] = await Promise.all([
      prisma.subscriptionPlan.findMany({
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      }),
      prisma.promoCoupon.findMany({
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.userSubscription.groupBy({
        by: ["planId"],
        where: {
          status: "ACTIVE",
          OR: [{ currentPeriodEnd: null }, { currentPeriodEnd: { gt: now } }],
        },
        _count: { id: true },
      }),
      prisma.userSubscription.count({
        where: {
          status: "ACTIVE",
          plan: { tier: { not: "FREE" } },
          OR: [{ currentPeriodEnd: null }, { currentPeriodEnd: { gt: now } }],
        },
      }),
      prisma.paymentOrder.aggregate({
        where: { status: "PAID" },
        _sum: { finalAmountPaisa: true },
      }),
      prisma.paymentOrder.count({
        where: { status: "UNDER_REVIEW" },
      }),
    ])

    const countByPlan = new Map<string, number>()
    for (const row of subCounts) {
      countByPlan.set(row.planId, row._count.id)
    }

    const plans = plansRows.map((p) =>
      mapPrismaPlan(p, countByPlan.get(p.id) ?? 0)
    )
    const coupons = couponsRows.map(mapPrismaCoupon)

    return {
      overview: {
        activePaidSubscribers,
        totalRevenuePaisa: revenueAgg._sum.finalAmountPaisa ?? 0,
        pendingReviewOrders,
        activeCouponsCount: coupons.filter((c) => c.isActive).length,
        totalPlansCount: plans.length,
      },
      plans,
      coupons,
    }
  },

  async adminCreatePlan(input: {
    actor: { id: string; email: string }
    data: Omit<SeedPlanDefinition, "description"> & {
      description?: string | null
    }
    request?: Request
  }): Promise<ServiceResult<{ plan: SubscriptionPlanDto }>> {
    const now = Date.now()
    if (isMemoryTestMode()) {
      const state = getMemoryPlanState()
      if (
        state.plans.some(
          (p) => p.code === input.data.code || p.slug === input.data.slug
        )
      ) {
        return {
          ok: false,
          status: 409,
          code: "PLAN_CONFLICT",
          message: "A plan with this code or slug already exists.",
        }
      }
      const created: SubscriptionPlanDto = {
        ...input.data,
        description: input.data.description ?? null,
        badgeText: input.data.badgeText ?? null,
        id: `plan_${randomUUID().slice(0, 12)}`,
        currency: "BDT",
        activeSubscriberCount: 0,
        createdAtMs: now,
        updatedAtMs: now,
      }
      state.plans.push(created)
      await recordAuditEvent({
        request: input.request,
        action: "ADMIN_PLAN_CREATED",
        actorUserId: input.actor.id,
        actorEmail: input.actor.email,
        metadata: { planId: created.id, code: created.code },
      })
      return { ok: true, plan: created }
    }

    try {
      const row = await prisma.subscriptionPlan.create({
        data: {
          code: input.data.code,
          slug: input.data.slug,
          name: input.data.name,
          tagline: input.data.tagline,
          description: input.data.description ?? null,
          tier: input.data.tier,
          badgeText: input.data.badgeText ?? null,
          accentColor: input.data.accentColor,
          monthlyPricePaisa: input.data.monthlyPricePaisa,
          quarterlyPricePaisa: input.data.quarterlyPricePaisa,
          semiAnnualPricePaisa: input.data.semiAnnualPricePaisa ?? 0,
          yearlyPricePaisa: input.data.yearlyPricePaisa,
          lifetimePricePaisa: input.data.lifetimePricePaisa,
          ...(input.data.allowedCategoryCodes !== undefined
            ? {
                allowedCategoryCodes:
                  input.data.allowedCategoryCodes === null
                    ? Prisma.JsonNull
                    : input.data.allowedCategoryCodes,
              }
            : {}),
          includesVideos: input.data.includesVideos ?? true,
          dailyExamLimit: input.data.dailyExamLimit,
          dailyAiTutorLimit: input.data.dailyAiTutorLimit,
          maxFriendChallengesPerDay: input.data.maxFriendChallengesPerDay,
          canAccessPremiumQuestionBank: input.data.canAccessPremiumQuestionBank,
          canAccessLiveModelTests: input.data.canAccessLiveModelTests,
          canAccessDetailedAnalytics: input.data.canAccessDetailedAnalytics,
          canAccessCustomDrills: input.data.canAccessCustomDrills,
          canAccessPrioritySupport: input.data.canAccessPrioritySupport,
          adFree: input.data.adFree,
          features: input.data.features,
          sortOrder: input.data.sortOrder,
          isPopular: input.data.isPopular,
          isActive: input.data.isActive,
        },
      })
      await recordAuditEvent({
        request: input.request,
        action: "ADMIN_PLAN_CREATED",
        actorUserId: input.actor.id,
        actorEmail: input.actor.email,
        metadata: { planId: row.id, code: row.code },
      })
      return { ok: true, plan: mapPrismaPlan(row, 0) }
    } catch (error: unknown) {
      if ((error as { code?: string }).code === "P2002") {
        return {
          ok: false,
          status: 409,
          code: "PLAN_CONFLICT",
          message: "A plan with this code or slug already exists.",
        }
      }
      throw error
    }
  },

  async adminUpdatePlan(input: {
    actor: { id: string; email: string }
    planId: string
    patch: Partial<
      Omit<
        SubscriptionPlanDto,
        "id" | "code" | "slug" | "currency" | "createdAtMs" | "updatedAtMs"
      >
    >
    request?: Request
  }): Promise<ServiceResult<{ plan: SubscriptionPlanDto }>> {
    if (isMemoryTestMode()) {
      const state = getMemoryPlanState()
      const idx = state.plans.findIndex((p) => p.id === input.planId)
      if (idx === -1) {
        return {
          ok: false,
          status: 404,
          code: "PLAN_NOT_FOUND",
          message: "Plan not found.",
        }
      }
      const next = {
        ...state.plans[idx],
        ...input.patch,
        updatedAtMs: Date.now(),
      }
      state.plans[idx] = next
      await recordAuditEvent({
        request: input.request,
        action: "ADMIN_PLAN_UPDATED",
        actorUserId: input.actor.id,
        actorEmail: input.actor.email,
        metadata: { planId: next.id, code: next.code },
      })
      return { ok: true, plan: next }
    }

    const existing = await prisma.subscriptionPlan.findUnique({
      where: { id: input.planId },
    })
    if (!existing) {
      return {
        ok: false,
        status: 404,
        code: "PLAN_NOT_FOUND",
        message: "Plan not found.",
      }
    }

    const updated = await prisma.subscriptionPlan.update({
      where: { id: input.planId },
      data: {
        ...(input.patch.name !== undefined ? { name: input.patch.name } : {}),
        ...(input.patch.tagline !== undefined
          ? { tagline: input.patch.tagline }
          : {}),
        ...(input.patch.description !== undefined
          ? { description: input.patch.description }
          : {}),
        ...(input.patch.tier !== undefined ? { tier: input.patch.tier } : {}),
        ...(input.patch.badgeText !== undefined
          ? { badgeText: input.patch.badgeText }
          : {}),
        ...(input.patch.accentColor !== undefined
          ? { accentColor: input.patch.accentColor }
          : {}),
        ...(input.patch.monthlyPricePaisa !== undefined
          ? { monthlyPricePaisa: input.patch.monthlyPricePaisa }
          : {}),
        ...(input.patch.quarterlyPricePaisa !== undefined
          ? { quarterlyPricePaisa: input.patch.quarterlyPricePaisa }
          : {}),
        ...(input.patch.semiAnnualPricePaisa !== undefined
          ? { semiAnnualPricePaisa: input.patch.semiAnnualPricePaisa }
          : {}),
        ...(input.patch.yearlyPricePaisa !== undefined
          ? { yearlyPricePaisa: input.patch.yearlyPricePaisa }
          : {}),
        ...(input.patch.lifetimePricePaisa !== undefined
          ? { lifetimePricePaisa: input.patch.lifetimePricePaisa }
          : {}),
        ...(input.patch.allowedCategoryCodes !== undefined
          ? {
              allowedCategoryCodes:
                input.patch.allowedCategoryCodes === null
                  ? Prisma.JsonNull
                  : input.patch.allowedCategoryCodes,
            }
          : {}),
        ...(input.patch.includesVideos !== undefined
          ? { includesVideos: input.patch.includesVideos }
          : {}),
        ...(input.patch.dailyExamLimit !== undefined
          ? { dailyExamLimit: input.patch.dailyExamLimit }
          : {}),
        ...(input.patch.dailyAiTutorLimit !== undefined
          ? { dailyAiTutorLimit: input.patch.dailyAiTutorLimit }
          : {}),
        ...(input.patch.maxFriendChallengesPerDay !== undefined
          ? {
              maxFriendChallengesPerDay: input.patch.maxFriendChallengesPerDay,
            }
          : {}),
        ...(input.patch.canAccessPremiumQuestionBank !== undefined
          ? {
              canAccessPremiumQuestionBank:
                input.patch.canAccessPremiumQuestionBank,
            }
          : {}),
        ...(input.patch.canAccessLiveModelTests !== undefined
          ? { canAccessLiveModelTests: input.patch.canAccessLiveModelTests }
          : {}),
        ...(input.patch.canAccessDetailedAnalytics !== undefined
          ? {
              canAccessDetailedAnalytics:
                input.patch.canAccessDetailedAnalytics,
            }
          : {}),
        ...(input.patch.canAccessCustomDrills !== undefined
          ? { canAccessCustomDrills: input.patch.canAccessCustomDrills }
          : {}),
        ...(input.patch.canAccessPrioritySupport !== undefined
          ? { canAccessPrioritySupport: input.patch.canAccessPrioritySupport }
          : {}),
        ...(input.patch.adFree !== undefined
          ? { adFree: input.patch.adFree }
          : {}),
        ...(input.patch.features !== undefined
          ? { features: input.patch.features }
          : {}),
        ...(input.patch.sortOrder !== undefined
          ? { sortOrder: input.patch.sortOrder }
          : {}),
        ...(input.patch.isPopular !== undefined
          ? { isPopular: input.patch.isPopular }
          : {}),
        ...(input.patch.isActive !== undefined
          ? { isActive: input.patch.isActive }
          : {}),
      },
    })

    await recordAuditEvent({
      request: input.request,
      action: "ADMIN_PLAN_UPDATED",
      actorUserId: input.actor.id,
      actorEmail: input.actor.email,
      metadata: { planId: updated.id, code: updated.code },
    })

    return { ok: true, plan: mapPrismaPlan(updated) }
  },

  async adminCreateCoupon(input: {
    actor: { id: string; email: string }
    data: {
      code: string
      title: string
      discountType: CouponDiscountType
      discountValue: number
      minOrderPaisa: number
      maxDiscountPaisa?: number | null
      applicablePlanCodes?: string[] | null
      maxRedemptions?: number | null
      maxPerUser: number
      startsAt?: string | null
      expiresAt?: string | null
      isActive: boolean
    }
    request?: Request
  }): Promise<ServiceResult<{ coupon: PromoCouponDto }>> {
    if (isMemoryTestMode()) {
      const state = getMemoryPlanState()
      if (state.coupons.some((c) => c.code === input.data.code)) {
        return {
          ok: false,
          status: 409,
          code: "COUPON_EXISTS",
          message: "A promo coupon with this code already exists.",
        }
      }
      const created: PromoCouponDto = {
        id: `coupon_${randomUUID().slice(0, 12)}`,
        code: input.data.code,
        title: input.data.title,
        discountType: input.data.discountType,
        discountValue: input.data.discountValue,
        minOrderPaisa: input.data.minOrderPaisa,
        maxDiscountPaisa: input.data.maxDiscountPaisa ?? null,
        applicablePlanCodes: input.data.applicablePlanCodes ?? null,
        maxRedemptions: input.data.maxRedemptions ?? null,
        maxPerUser: input.data.maxPerUser,
        redeemedCount: 0,
        startsAtMs: input.data.startsAt
          ? new Date(input.data.startsAt).getTime()
          : null,
        expiresAtMs: input.data.expiresAt
          ? new Date(input.data.expiresAt).getTime()
          : null,
        isActive: input.data.isActive,
        createdAtMs: Date.now(),
      }
      state.coupons.unshift(created)
      await recordAuditEvent({
        request: input.request,
        action: "ADMIN_COUPON_CREATED",
        actorUserId: input.actor.id,
        actorEmail: input.actor.email,
        metadata: { couponId: created.id, code: created.code },
      })
      return { ok: true, coupon: created }
    }

    try {
      const row = await prisma.promoCoupon.create({
        data: {
          code: input.data.code,
          title: input.data.title,
          discountType: input.data.discountType,
          discountValue: input.data.discountValue,
          minOrderPaisa: input.data.minOrderPaisa,
          maxDiscountPaisa: input.data.maxDiscountPaisa ?? null,
          applicablePlanCodes:
            input.data.applicablePlanCodes &&
            input.data.applicablePlanCodes.length > 0
              ? input.data.applicablePlanCodes
              : undefined,
          maxRedemptions: input.data.maxRedemptions ?? null,
          maxPerUser: input.data.maxPerUser,
          startsAt: input.data.startsAt ? new Date(input.data.startsAt) : null,
          expiresAt: input.data.expiresAt
            ? new Date(input.data.expiresAt)
            : null,
          isActive: input.data.isActive,
          createdById: input.actor.id,
        },
      })

      await recordAuditEvent({
        request: input.request,
        action: "ADMIN_COUPON_CREATED",
        actorUserId: input.actor.id,
        actorEmail: input.actor.email,
        metadata: { couponId: row.id, code: row.code },
      })

      return { ok: true, coupon: mapPrismaCoupon(row) }
    } catch (error: unknown) {
      if ((error as { code?: string }).code === "P2002") {
        return {
          ok: false,
          status: 409,
          code: "COUPON_EXISTS",
          message: "A promo coupon with this code already exists.",
        }
      }
      throw error
    }
  },

  async adminUpdateCoupon(input: {
    actor: { id: string; email: string }
    couponId: string
    patch: {
      title?: string
      discountValue?: number
      minOrderPaisa?: number
      maxDiscountPaisa?: number | null
      maxRedemptions?: number | null
      maxPerUser?: number
      expiresAt?: string | null
      isActive?: boolean
    }
    request?: Request
  }): Promise<ServiceResult<{ coupon: PromoCouponDto }>> {
    if (isMemoryTestMode()) {
      const state = getMemoryPlanState()
      const idx = state.coupons.findIndex((c) => c.id === input.couponId)
      if (idx === -1) {
        return {
          ok: false,
          status: 404,
          code: "COUPON_NOT_FOUND",
          message: "Coupon not found.",
        }
      }
      const next: PromoCouponDto = {
        ...state.coupons[idx],
        ...(input.patch.title !== undefined ? { title: input.patch.title } : {}),
        ...(input.patch.discountValue !== undefined
          ? { discountValue: input.patch.discountValue }
          : {}),
        ...(input.patch.minOrderPaisa !== undefined
          ? { minOrderPaisa: input.patch.minOrderPaisa }
          : {}),
        ...(input.patch.maxDiscountPaisa !== undefined
          ? { maxDiscountPaisa: input.patch.maxDiscountPaisa }
          : {}),
        ...(input.patch.maxRedemptions !== undefined
          ? { maxRedemptions: input.patch.maxRedemptions }
          : {}),
        ...(input.patch.maxPerUser !== undefined
          ? { maxPerUser: input.patch.maxPerUser }
          : {}),
        ...(input.patch.expiresAt !== undefined
          ? {
              expiresAtMs: input.patch.expiresAt
                ? new Date(input.patch.expiresAt).getTime()
                : null,
            }
          : {}),
        ...(input.patch.isActive !== undefined
          ? { isActive: input.patch.isActive }
          : {}),
      }
      state.coupons[idx] = next
      await recordAuditEvent({
        request: input.request,
        action: "ADMIN_COUPON_UPDATED",
        actorUserId: input.actor.id,
        actorEmail: input.actor.email,
        metadata: { couponId: next.id, code: next.code },
      })
      return { ok: true, coupon: next }
    }

    const existing = await prisma.promoCoupon.findUnique({
      where: { id: input.couponId },
    })
    if (!existing) {
      return {
        ok: false,
        status: 404,
        code: "COUPON_NOT_FOUND",
        message: "Coupon not found.",
      }
    }

    if (
      existing.discountType === "PERCENT" &&
      input.patch.discountValue !== undefined &&
      input.patch.discountValue > 100
    ) {
      return {
        ok: false,
        status: 400,
        code: "INVALID_DISCOUNT_VALUE",
        message: "Percentage discount cannot exceed 100%.",
      }
    }

    const updated = await prisma.promoCoupon.update({
      where: { id: input.couponId },
      data: {
        ...(input.patch.title !== undefined ? { title: input.patch.title } : {}),
        ...(input.patch.discountValue !== undefined
          ? { discountValue: input.patch.discountValue }
          : {}),
        ...(input.patch.minOrderPaisa !== undefined
          ? { minOrderPaisa: input.patch.minOrderPaisa }
          : {}),
        ...(input.patch.maxDiscountPaisa !== undefined
          ? { maxDiscountPaisa: input.patch.maxDiscountPaisa }
          : {}),
        ...(input.patch.maxRedemptions !== undefined
          ? { maxRedemptions: input.patch.maxRedemptions }
          : {}),
        ...(input.patch.maxPerUser !== undefined
          ? { maxPerUser: input.patch.maxPerUser }
          : {}),
        ...(input.patch.expiresAt !== undefined
          ? {
              expiresAt: input.patch.expiresAt
                ? new Date(input.patch.expiresAt)
                : null,
            }
          : {}),
        ...(input.patch.isActive !== undefined
          ? { isActive: input.patch.isActive }
          : {}),
      },
    })

    await recordAuditEvent({
      request: input.request,
      action: "ADMIN_COUPON_UPDATED",
      actorUserId: input.actor.id,
      actorEmail: input.actor.email,
      metadata: { couponId: updated.id, code: updated.code },
    })

    return { ok: true, coupon: mapPrismaCoupon(updated) }
  },

  async listAdminPayments(input: {
    status?: string | null
    q?: string | null
    page?: string | number | null
    pageSize?: string | number | null
  }): Promise<{
    orders: PaymentOrderDto[]
    pagination: PaginationMeta
  }> {
    const { page, pageSize, skip } = resolvePagination(input, 12, 50)
    const VALID_PAYMENT_STATUSES = new Set<PaymentOrderStatus>([
      "PENDING",
      "UNDER_REVIEW",
      "PAID",
      "REJECTED",
      "CANCELLED",
      "REFUNDED",
      "EXPIRED",
    ])
    const upperStatus = input.status?.trim().toUpperCase()
    const statusFilter =
      upperStatus &&
      upperStatus !== "ALL" &&
      VALID_PAYMENT_STATUSES.has(upperStatus as PaymentOrderStatus)
        ? (upperStatus as PaymentOrderStatus)
        : undefined
    const q = input.q?.trim().toLowerCase() || ""

    if (isMemoryTestMode()) {
      let filtered = [...getMemoryPlanState().orders]
      if (statusFilter) {
        filtered = filtered.filter((o) => o.status === statusFilter)
      }
      if (q) {
        filtered = filtered.filter(
          (o) =>
            o.invoiceNumber.toLowerCase().includes(q) ||
            (o.transactionId?.toLowerCase().includes(q) ?? false) ||
            (o.senderNumber?.toLowerCase().includes(q) ?? false) ||
            (o.userEmail?.toLowerCase().includes(q) ?? false) ||
            o.planName.toLowerCase().includes(q)
        )
      }
      return {
        orders: filtered.slice(skip, skip + pageSize),
        pagination: buildPaginationMeta(filtered.length, page, pageSize),
      }
    }

    const where: Prisma.PaymentOrderWhereInput = {
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(q
        ? {
            OR: [
              { invoiceNumber: { contains: q } },
              { transactionId: { contains: q } },
              { senderNumber: { contains: q } },
              { user: { email: { contains: q } } },
              { user: { name: { contains: q } } },
            ],
          }
        : {}),
    }

    const [total, rows] = await Promise.all([
      prisma.paymentOrder.count({ where }),
      prisma.paymentOrder.findMany({
        where,
        include: {
          plan: { select: { code: true, name: true, tier: true } },
          coupon: { select: { code: true } },
          user: { select: { name: true, email: true } },
          reviewedBy: { select: { email: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
    ])

    return {
      orders: rows.map(mapPrismaOrder),
      pagination: buildPaginationMeta(total, page, pageSize),
    }
  },

  async adminReviewPaymentOrder(input: {
    actor: { id: string; email: string }
    orderId: string
    decision: "APPROVE" | "REJECT" | "REFUND"
    rejectionReason?: string
    request?: Request
  }): Promise<ServiceResult<{ order: PaymentOrderDto }>> {
    const now = new Date()

    if (isMemoryTestMode()) {
      const state = getMemoryPlanState()
      const order = state.orders.find((o) => o.id === input.orderId)
      if (!order) {
        return {
          ok: false,
          status: 404,
          code: "ORDER_NOT_FOUND",
          message: "Payment order not found.",
        }
      }

      if (input.decision === "APPROVE") {
        if (order.status !== "PENDING" && order.status !== "UNDER_REVIEW") {
          return {
            ok: false,
            status: 409,
            code: "ORDER_ALREADY_PROCESSED",
            message: `Order cannot be approved from ${order.status} state.`,
          }
        }
        order.status = "PAID"
        order.paidAtMs = now.getTime()
        order.reviewedAtMs = now.getTime()
        order.reviewedByEmail = input.actor.email

        if (order.couponId) {
          const c = state.coupons.find((cp) => cp.id === order.couponId)
          if (c) c.redeemedCount += 1
        }

        for (const s of state.subscriptions) {
          if (s.userId === order.userId && s.status === "ACTIVE") {
            s.status = "CANCELLED"
            s.cancelledAtMs = now.getTime()
          }
        }
        const endDate = computeSubscriptionEndDate(
          now,
          order.billingCycle,
          order.planTier
        )
        state.subscriptions.push({
          id: `sub_${randomUUID().slice(0, 14)}`,
          userId: order.userId,
          planId: order.planId,
          status: "ACTIVE",
          billingCycle: order.billingCycle,
          startedAtMs: now.getTime(),
          currentPeriodStartMs: now.getTime(),
          currentPeriodEndMs: endDate ? endDate.getTime() : null,
          cancelAtPeriodEnd: false,
          cancelledAtMs: null,
          autoRenew: false,
          sourceOrderId: order.id,
          grantedById: input.actor.id,
          notes: `Approved by ${input.actor.email}`,
          createdAtMs: now.getTime(),
          updatedAtMs: now.getTime(),
        })
      } else if (input.decision === "REJECT") {
        if (order.status !== "PENDING" && order.status !== "UNDER_REVIEW") {
          return {
            ok: false,
            status: 409,
            code: "ORDER_ALREADY_PROCESSED",
            message: `Order cannot be rejected from ${order.status} state.`,
          }
        }
        order.status = "REJECTED"
        order.rejectionReason = input.rejectionReason ?? "Verification failed."
        order.reviewedAtMs = now.getTime()
        order.reviewedByEmail = input.actor.email
      } else {
        if (order.status !== "PAID") {
          return {
            ok: false,
            status: 409,
            code: "ORDER_NOT_REFUNDABLE",
            message: "Only paid orders can be refunded.",
          }
        }
        order.status = "REFUNDED"
        order.rejectionReason = input.rejectionReason ?? "Refunded by admin."
        order.reviewedAtMs = now.getTime()
        order.reviewedByEmail = input.actor.email
        for (const s of state.subscriptions) {
          if (s.sourceOrderId === order.id && s.status === "ACTIVE") {
            s.status = "CANCELLED"
            s.cancelledAtMs = now.getTime()
          }
        }
      }

      await recordAuditEvent({
        request: input.request,
        action:
          input.decision === "APPROVE"
            ? "ADMIN_PAYMENT_APPROVED"
            : input.decision === "REJECT"
              ? "ADMIN_PAYMENT_REJECTED"
              : "ADMIN_PAYMENT_REFUNDED",
        severity: input.decision === "REFUND" ? "WARN" : "INFO",
        actorUserId: input.actor.id,
        actorEmail: input.actor.email,
        metadata: {
          orderId: order.id,
          invoiceNumber: order.invoiceNumber,
          decision: input.decision,
        },
      })

      return { ok: true, order }
    }

    // Prisma MySQL atomic conditional update — prevents double-approval races!
    const existing = await prisma.paymentOrder.findUnique({
      where: { id: input.orderId },
      include: { plan: true },
    })
    if (!existing) {
      return {
        ok: false,
        status: 404,
        code: "ORDER_NOT_FOUND",
        message: "Payment order not found.",
      }
    }

    try {
      const updatedOrder = await prisma.$transaction(async (tx) => {
        if (input.decision === "APPROVE") {
          const claim = await tx.paymentOrder.updateMany({
            where: {
              id: existing.id,
              status: { in: ["PENDING", "UNDER_REVIEW"] },
            },
            data: {
              status: "PAID",
              paidAt: now,
              reviewedAt: now,
              reviewedById: input.actor.id,
              rejectionReason: null,
            },
          })
          if (claim.count !== 1) {
            throw Object.assign(new Error("ALREADY_PROCESSED"), {
              appCode: "ORDER_ALREADY_PROCESSED",
            })
          }

          if (existing.couponId) {
            const coupon = await tx.promoCoupon.findUnique({
              where: { id: existing.couponId },
              select: { maxRedemptions: true },
            })
            if (coupon && coupon.maxRedemptions !== null) {
              const inc = await tx.promoCoupon.updateMany({
                where: {
                  id: existing.couponId,
                  redeemedCount: { lt: coupon.maxRedemptions },
                },
                data: { redeemedCount: { increment: 1 } },
              })
              if (inc.count !== 1) {
                throw Object.assign(new Error("COUPON_EXHAUSTED"), {
                  appCode: "COUPON_EXHAUSTED",
                })
              }
            } else if (coupon) {
              await tx.promoCoupon.updateMany({
                where: { id: existing.couponId },
                data: { redeemedCount: { increment: 1 } },
              })
            }
          }

          // If user already has an active subscription on the same paid plan with remaining time, extend smoothly!
          const currentActive = await tx.userSubscription.findFirst({
            where: {
              userId: existing.userId,
              status: "ACTIVE",
              planId: existing.planId,
              currentPeriodEnd: { gt: now },
            },
            orderBy: { currentPeriodEnd: "desc" },
          })

          await tx.$executeRaw`SELECT id FROM users WHERE id = ${existing.userId} FOR UPDATE`

          const baseStart = currentActive?.currentPeriodEnd ?? now
          const nextEnd = computeSubscriptionEndDate(
            baseStart,
            existing.billingCycle,
            existing.plan.tier
          )

          await tx.userSubscription.updateMany({
            where: { userId: existing.userId, status: "ACTIVE" },
            data: { status: "CANCELLED", cancelledAt: now },
          })

          await tx.userSubscription.create({
            data: {
              userId: existing.userId,
              planId: existing.planId,
              status: "ACTIVE",
              billingCycle: existing.billingCycle,
              startedAt: now,
              currentPeriodStart: now,
              currentPeriodEnd: nextEnd,
              sourceOrderId: existing.id,
              grantedById: input.actor.id,
              notes: `Approved invoice ${existing.invoiceNumber}`,
            },
          })
        } else if (input.decision === "REJECT") {
          const claim = await tx.paymentOrder.updateMany({
            where: {
              id: existing.id,
              status: { in: ["PENDING", "UNDER_REVIEW"] },
            },
            data: {
              status: "REJECTED",
              rejectionReason: input.rejectionReason ?? "Verification failed.",
              reviewedAt: now,
              reviewedById: input.actor.id,
            },
          })
          if (claim.count !== 1) {
            throw Object.assign(new Error("ALREADY_PROCESSED"), {
              appCode: "ORDER_ALREADY_PROCESSED",
            })
          }
        } else {
          const claim = await tx.paymentOrder.updateMany({
            where: { id: existing.id, status: "PAID" },
            data: {
              status: "REFUNDED",
              rejectionReason: input.rejectionReason ?? "Refunded by admin.",
              reviewedAt: now,
              reviewedById: input.actor.id,
            },
          })
          if (claim.count !== 1) {
            throw Object.assign(new Error("NOT_REFUNDABLE"), {
              appCode: "ORDER_NOT_REFUNDABLE",
            })
          }
          await tx.userSubscription.updateMany({
            where: { sourceOrderId: existing.id, status: "ACTIVE" },
            data: { status: "CANCELLED", cancelledAt: now },
          })
          if (existing.couponId) {
            await tx.promoCoupon.updateMany({
              where: { id: existing.couponId, redeemedCount: { gt: 0 } },
              data: { redeemedCount: { decrement: 1 } },
            })
          }
        }

        return tx.paymentOrder.findUniqueOrThrow({
          where: { id: existing.id },
          include: {
            plan: { select: { code: true, name: true, tier: true } },
            coupon: { select: { code: true } },
            user: { select: { name: true, email: true } },
            reviewedBy: { select: { email: true } },
          },
        })
      })

      await Promise.all([
        recordAuditEvent({
          request: input.request,
          action:
            input.decision === "APPROVE"
              ? "ADMIN_PAYMENT_APPROVED"
              : input.decision === "REJECT"
                ? "ADMIN_PAYMENT_REJECTED"
                : "ADMIN_PAYMENT_REFUNDED",
          severity: input.decision === "REFUND" ? "WARN" : "INFO",
          actorUserId: input.actor.id,
          actorEmail: input.actor.email,
          metadata: {
            orderId: updatedOrder.id,
            invoiceNumber: updatedOrder.invoiceNumber,
            targetUserId: updatedOrder.userId,
            decision: input.decision,
            amountPaisa: updatedOrder.finalAmountPaisa,
          },
        }),
        notifyUserBilling(
          updatedOrder.userId,
          input.decision === "APPROVE"
            ? `পেমেন্ট অনুমোদিত — ${updatedOrder.plan.name} চালু!`
            : input.decision === "REJECT"
              ? `পেমেন্ট বাতিল হয়েছে (${updatedOrder.invoiceNumber})`
              : `পেমেন্ট রিফান্ড সম্পন্ন (${updatedOrder.invoiceNumber})`,
          input.decision === "APPROVE"
            ? `আপনার ${updatedOrder.plan.name} সাবস্ক্রিপশন এখন সক্রিয় আছে।`
            : (updatedOrder.rejectionReason ??
                "বিস্তারিত জানতে বিলিং পেজ দেখুন।")
        ),
      ])

      return { ok: true, order: mapPrismaOrder(updatedOrder) }
    } catch (error: unknown) {
      const appCode = (error as { appCode?: string }).appCode
      if (appCode === "ORDER_ALREADY_PROCESSED") {
        return {
          ok: false,
          status: 409,
          code: "ORDER_ALREADY_PROCESSED",
          message: "This payment order has already been reviewed.",
        }
      }
      if (appCode === "ORDER_NOT_REFUNDABLE") {
        return {
          ok: false,
          status: 409,
          code: "ORDER_NOT_REFUNDABLE",
          message: "Only paid orders can be refunded.",
        }
      }
      if (appCode === "COUPON_EXHAUSTED") {
        return {
          ok: false,
          status: 409,
          code: "COUPON_EXHAUSTED",
          message:
            "This order's promo coupon has reached its maximum redemption limit.",
        }
      }
      throw error
    }
  },

  async adminGrantSubscription(input: {
    actor: { id: string; email: string }
    userEmail: string
    planId: string
    billingCycle: BillingCycle
    notes?: string
    request?: Request
  }): Promise<ServiceResult<{ order: PaymentOrderDto }>> {
    const email = input.userEmail.trim().toLowerCase()
    const now = new Date()
    const invoiceNumber = generateInvoiceNumber()

    if (isMemoryTestMode()) {
      const { db } = await import("@/lib/server/db")
      const targetUser = await db.users.findByEmail(email)
      if (!targetUser) {
        return {
          ok: false,
          status: 404,
          code: "USER_NOT_FOUND",
          message: `No user found with email ${email}.`,
        }
      }
      const state = getMemoryPlanState()
      const plan = state.plans.find(
        (p) => p.id === input.planId || p.code === input.planId.toUpperCase()
      )
      if (!plan) {
        return {
          ok: false,
          status: 404,
          code: "PLAN_NOT_FOUND",
          message: "Selected plan not found.",
        }
      }

      const orderId = `ord_${randomUUID().slice(0, 14)}`
      const orderRecord = {
        id: orderId,
        invoiceNumber,
        idempotencyKey: null,
        userId: targetUser.id,
        userName: targetUser.name,
        userEmail: targetUser.email,
        planId: plan.id,
        planCode: plan.code,
        planName: plan.name,
        planTier: plan.tier,
        couponId: null,
        couponCode: null,
        billingCycle: input.billingCycle,
        paymentMethod: "ADMIN_GRANT" as PaymentMethod,
        status: "PAID" as PaymentOrderStatus,
        subtotalPaisa: getPlanPriceForCycle(plan, input.billingCycle),
        discountPaisa: getPlanPriceForCycle(plan, input.billingCycle),
        finalAmountPaisa: 0,
        currency: plan.currency,
        senderNumber: null,
        transactionId: null,
        paymentNote: input.notes ?? `Granted by ${input.actor.email}`,
        gatewayName: null,
        gatewayReference: null,
        rejectionReason: null,
        reviewedByEmail: input.actor.email,
        reviewedAtMs: now.getTime(),
        paidAtMs: now.getTime(),
        createdAtMs: now.getTime(),
      }
      state.orders.unshift(orderRecord)

      for (const s of state.subscriptions) {
        if (s.userId === targetUser.id && s.status === "ACTIVE") {
          s.status = "CANCELLED"
          s.cancelledAtMs = now.getTime()
        }
      }
      const endDate = computeSubscriptionEndDate(
        now,
        input.billingCycle,
        plan.tier
      )
      state.subscriptions.push({
        id: `sub_${randomUUID().slice(0, 14)}`,
        userId: targetUser.id,
        planId: plan.id,
        status: "ACTIVE",
        billingCycle: input.billingCycle,
        startedAtMs: now.getTime(),
        currentPeriodStartMs: now.getTime(),
        currentPeriodEndMs: endDate ? endDate.getTime() : null,
        cancelAtPeriodEnd: false,
        cancelledAtMs: null,
        autoRenew: false,
        sourceOrderId: orderId,
        grantedById: input.actor.id,
        notes: input.notes ?? null,
        createdAtMs: now.getTime(),
        updatedAtMs: now.getTime(),
      })

      await recordAuditEvent({
        request: input.request,
        action: "ADMIN_SUBSCRIPTION_GRANTED",
        actorUserId: input.actor.id,
        actorEmail: input.actor.email,
        metadata: {
          targetUserId: targetUser.id,
          targetEmail: targetUser.email,
          planCode: plan.code,
          billingCycle: input.billingCycle,
        },
      })

      return { ok: true, order: orderRecord }
    }

    const [targetUser, plan] = await Promise.all([
      prisma.user.findFirst({
        where: { email, deletedAt: null },
        select: { id: true, email: true, name: true },
      }),
      prisma.subscriptionPlan.findFirst({
        where: {
          OR: [{ id: input.planId }, { code: input.planId.toUpperCase() }],
        },
      }),
    ])

    if (!targetUser) {
      return {
        ok: false,
        status: 404,
        code: "USER_NOT_FOUND",
        message: `No user found with email ${email}.`,
      }
    }
    if (!plan) {
      return {
        ok: false,
        status: 404,
        code: "PLAN_NOT_FOUND",
        message: "Selected plan not found.",
      }
    }

    const subtotal = getPlanPriceForCycle(mapPrismaPlan(plan), input.billingCycle)
    const created = await prisma.$transaction(async (tx) => {
      const order = await tx.paymentOrder.create({
        data: {
          invoiceNumber,
          userId: targetUser.id,
          planId: plan.id,
          billingCycle: input.billingCycle,
          paymentMethod: "ADMIN_GRANT",
          status: "PAID",
          subtotalPaisa: subtotal,
          discountPaisa: subtotal,
          finalAmountPaisa: 0,
          currency: plan.currency,
          paymentNote: input.notes ?? `Granted by ${input.actor.email}`,
          reviewedById: input.actor.id,
          reviewedAt: now,
          paidAt: now,
        },
        include: {
          plan: { select: { code: true, name: true, tier: true } },
          coupon: { select: { code: true } },
          user: { select: { name: true, email: true } },
          reviewedBy: { select: { email: true } },
        },
      })

      await tx.$executeRaw`SELECT id FROM users WHERE id = ${targetUser.id} FOR UPDATE`

      await tx.userSubscription.updateMany({
        where: { userId: targetUser.id, status: "ACTIVE" },
        data: { status: "CANCELLED", cancelledAt: now },
      })

      await tx.userSubscription.create({
        data: {
          userId: targetUser.id,
          planId: plan.id,
          status: "ACTIVE",
          billingCycle: input.billingCycle,
          startedAt: now,
          currentPeriodStart: now,
          currentPeriodEnd: computeSubscriptionEndDate(
            now,
            input.billingCycle,
            plan.tier
          ),
          sourceOrderId: order.id,
          grantedById: input.actor.id,
          notes: input.notes ?? `Granted by ${input.actor.email}`,
        },
      })

      return order
    })

    await Promise.all([
      recordAuditEvent({
        request: input.request,
        action: "ADMIN_SUBSCRIPTION_GRANTED",
        actorUserId: input.actor.id,
        actorEmail: input.actor.email,
        metadata: {
          targetUserId: targetUser.id,
          targetEmail: targetUser.email,
          planCode: plan.code,
          billingCycle: input.billingCycle,
          invoiceNumber: created.invoiceNumber,
        },
      }),
      notifyUserBilling(
        targetUser.id,
        `অ্যাডমিন থেকে ${plan.name} প্ল্যান অ্যাক্টিভ করা হয়েছে`,
        input.notes || `আপনার অ্যাকাউন্টে ${plan.name} সাবস্ক্রিপশন চালু হয়েছে।`
      ),
    ])

    return { ok: true, order: mapPrismaOrder(created) }
  },
}
