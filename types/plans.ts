export type PlanTier = "FREE" | "PRO" | "ULTIMATE"

export type BillingCycle =
  | "MONTHLY"
  | "QUARTERLY"
  | "SEMI_ANNUAL"
  | "YEARLY"
  | "LIFETIME"

export type SubscriptionStatus =
  | "ACTIVE"
  | "PAST_DUE"
  | "CANCELLED"
  | "EXPIRED"

export type PaymentMethod =
  | "BKASH"
  | "NAGAD"
  | "ROCKET"
  | "SSLCOMMERZ"
  | "FREE_TIER"
  | "PROMO_FULL"
  | "ADMIN_GRANT"

export type PaymentOrderStatus =
  | "PENDING"
  | "UNDER_REVIEW"
  | "PAID"
  | "REJECTED"
  | "REFUNDED"
  | "CANCELLED"
  | "EXPIRED"

export type CouponDiscountType = "PERCENT" | "FIXED_PAISA"

export interface PlanEntitlements {
  dailyExamLimit: number | null
  dailyAiTutorLimit: number | null
  maxFriendChallengesPerDay: number | null
  canAccessPremiumQuestionBank: boolean
  canAccessLiveModelTests: boolean
  canAccessDetailedAnalytics: boolean
  canAccessCustomDrills: boolean
  canAccessPrioritySupport: boolean
  adFree: boolean
}

export interface SubscriptionPlanDto extends PlanEntitlements {
  id: string
  code: string
  slug: string
  name: string
  tagline: string
  description: string | null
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
  currency: string
  features: string[]
  sortOrder: number
  isPopular: boolean
  isActive: boolean
  activeSubscriberCount?: number
  createdAtMs: number
  updatedAtMs: number
}

export interface MfsMerchantOption {
  method: "BKASH" | "NAGAD" | "ROCKET"
  label: string
  accountNumber: string
  accountType: "Personal" | "Merchant"
  steps: string[]
}

export interface UserSubscriptionDto {
  id: string
  planId: string
  planCode: string
  planName: string
  tier: PlanTier
  status: SubscriptionStatus
  billingCycle: BillingCycle
  startedAtMs: number
  currentPeriodStartMs: number
  currentPeriodEndMs: number | null
  daysRemaining: number | null
  cancelAtPeriodEnd: boolean
  cancelledAtMs: number | null
  autoRenew: boolean
}

export interface DailyUsageSnapshot {
  examsUsedToday: number
  aiTutorUsedToday: number
  challengesCreatedToday: number
}

export interface UserEntitlementSnapshot {
  plan: SubscriptionPlanDto
  subscription: UserSubscriptionDto | null
  entitlements: PlanEntitlements
  usage: DailyUsageSnapshot
  isStaffBypass: boolean
}

export interface CheckoutQuoteDto {
  planId: string
  planCode: string
  planName: string
  tier: PlanTier
  billingCycle: BillingCycle
  subtotalPaisa: number
  discountPaisa: number
  finalAmountPaisa: number
  currency: string
  coupon: {
    id: string
    code: string
    title: string
    discountType: CouponDiscountType
    discountValue: number
  } | null
}

export interface PaymentOrderDto {
  id: string
  invoiceNumber: string
  userId: string
  userName?: string | null
  userEmail?: string
  planId: string
  planCode: string
  planName: string
  planTier: PlanTier
  couponCode: string | null
  billingCycle: BillingCycle
  paymentMethod: PaymentMethod
  status: PaymentOrderStatus
  subtotalPaisa: number
  discountPaisa: number
  finalAmountPaisa: number
  currency: string
  senderNumber: string | null
  transactionId: string | null
  paymentNote: string | null
  gatewayName: string | null
  gatewayReference: string | null
  rejectionReason: string | null
  reviewedByEmail?: string | null
  reviewedAtMs: number | null
  paidAtMs: number | null
  createdAtMs: number
}

export interface PromoCouponDto {
  id: string
  code: string
  title: string
  discountType: CouponDiscountType
  discountValue: number
  minOrderPaisa: number
  maxDiscountPaisa: number | null
  applicablePlanCodes: string[] | null
  maxRedemptions: number | null
  maxPerUser: number
  redeemedCount: number
  startsAtMs: number | null
  expiresAtMs: number | null
  isActive: boolean
  createdAtMs: number
}

export interface AdminBillingOverviewDto {
  activePaidSubscribers: number
  totalRevenuePaisa: number
  pendingReviewOrders: number
  activeCouponsCount: number
  totalPlansCount: number
}
