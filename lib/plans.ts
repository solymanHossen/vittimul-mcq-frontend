import type {
  BillingCycle,
  PaymentMethod,
  PaymentOrderStatus,
  PlanTier,
  SubscriptionPlanDto,
} from "@/types/plans"

export const PLAN_TIER_RANK: Record<PlanTier, number> = {
  FREE: 0,
  PRO: 1,
  ULTIMATE: 2,
}

export const BILLING_CYCLE_META: Record<
  BillingCycle,
  {
    label: string
    labelBn: string
    shortLabel: string
    months: number | null
    durationDays: number | null
  }
> = {
  MONTHLY: {
    label: "Monthly",
    labelBn: "মাসিক",
    shortLabel: "/mo",
    months: 1,
    durationDays: 30,
  },
  QUARTERLY: {
    label: "Quarterly",
    labelBn: "৩ মাস",
    shortLabel: "/3 mo",
    months: 3,
    durationDays: 90,
  },
  SEMI_ANNUAL: {
    label: "6 Months",
    labelBn: "ষান্মাসিক",
    shortLabel: "/6 mo",
    months: 6,
    durationDays: 180,
  },
  YEARLY: {
    label: "Yearly",
    labelBn: "বার্ষিক",
    shortLabel: "/yr",
    months: 12,
    durationDays: 365,
  },
  LIFETIME: {
    label: "Lifetime",
    labelBn: "লাইফটাইম",
    shortLabel: "one-time",
    months: null,
    durationDays: null,
  },
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  BKASH: "bKash",
  NAGAD: "Nagad",
  ROCKET: "Rocket",
  SSLCOMMERZ: "SSLCommerz",
  FREE_TIER: "Free Starter",
  PROMO_FULL: "100% Promo Voucher",
  ADMIN_GRANT: "Admin Grant",
}

export const ORDER_STATUS_LABELS: Record<
  PaymentOrderStatus,
  {
    label: string
    variant:
      | "default"
      | "secondary"
      | "destructive"
      | "outline"
      | "success"
      | "warning"
  }
> = {
  PENDING: { label: "Pending", variant: "warning" },
  UNDER_REVIEW: { label: "Under Review", variant: "warning" },
  PAID: { label: "Paid", variant: "success" },
  REJECTED: { label: "Rejected", variant: "destructive" },
  REFUNDED: { label: "Refunded", variant: "secondary" },
  CANCELLED: { label: "Cancelled", variant: "secondary" },
  EXPIRED: { label: "Expired", variant: "secondary" },
}

/**
 * Formats integer BDT paisa (100 paisa = ৳1) into a clean Taka display string.
 */
export function formatBdtFromPaisa(paisa: number): string {
  const safe = Number.isFinite(paisa) ? Math.max(0, Math.round(paisa)) : 0
  const taka = safe / 100
  const hasFraction = safe % 100 !== 0
  const formatted = new Intl.NumberFormat("en-BD", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(taka)
  return `৳${formatted}`
}

export function getPlanPriceForCycle(
  plan: Pick<
    SubscriptionPlanDto,
    | "monthlyPricePaisa"
    | "quarterlyPricePaisa"
    | "semiAnnualPricePaisa"
    | "yearlyPricePaisa"
    | "lifetimePricePaisa"
  >,
  cycle: BillingCycle
): number {
  switch (cycle) {
    case "MONTHLY":
      return plan.monthlyPricePaisa
    case "QUARTERLY":
      return plan.quarterlyPricePaisa
    case "SEMI_ANNUAL":
      return (
        plan.semiAnnualPricePaisa ||
        Math.round(plan.monthlyPricePaisa * 5.2) ||
        Math.round(plan.yearlyPricePaisa * 0.65)
      )
    case "YEARLY":
      return plan.yearlyPricePaisa
    case "LIFETIME":
      return plan.lifetimePricePaisa
  }
}

export function computeCycleSavingsPercent(
  monthlyPricePaisa: number,
  cyclePricePaisa: number,
  cycle: BillingCycle
): number {
  const months = BILLING_CYCLE_META[cycle].months
  if (!months || months <= 1 || monthlyPricePaisa <= 0 || cyclePricePaisa <= 0) {
    return 0
  }
  const full = monthlyPricePaisa * months
  if (cyclePricePaisa >= full) return 0
  return Math.round(((full - cyclePricePaisa) / full) * 100)
}

export function computeSubscriptionEndDate(
  start: Date,
  cycle: BillingCycle,
  tier: PlanTier
): Date | null {
  if (tier === "FREE" || cycle === "LIFETIME") {
    return null
  }
  const days = BILLING_CYCLE_META[cycle].durationDays ?? 30
  return new Date(start.getTime() + days * 24 * 60 * 60 * 1000)
}

export function formatLimitLabel(limit: number | null, unit: string): string {
  if (limit === null) return `Unlimited ${unit}`
  return `${limit} ${unit}/day`
}
