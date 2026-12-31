"use client"

import * as React from "react"
import { useMemo, useState } from "react"
import { Controller, useWatch } from "react-hook-form"
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { toast } from "sonner"
import api, { ApiError } from "@/lib/api"
import { queryKeys } from "@/lib/query-client"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useResettablePage } from "@/hooks/use-resettable-page"
import { useZodForm } from "@/hooks/use-zod-form"
import {
  adminCouponFormSchema,
  adminDirectGrantFormSchema,
  adminOrderDecisionFormSchema,
  buildAdminPlanFormSchema,
  type AdminCouponFormValues,
  type AdminDirectGrantFormValues,
  type AdminOrderDecisionFormValues,
  type AdminPlanFormValues,
} from "@/lib/validators/forms"
import type { PaginationMeta } from "@/lib/pagination"
import {
  BILLING_CYCLE_META,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  formatBdtFromPaisa,
  formatLimitLabel,
} from "@/lib/plans"
import type {
  AdminBillingOverviewDto,
  BillingCycle,
  CouponDiscountType,
  PaymentMethod,
  PaymentOrderDto,
  PlanTier,
  PromoCouponDto,
  SubscriptionPlanDto,
} from "@/types/plans"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Spinner } from "@/components/ui/spinner"
import {
  FilterChipsRow,
  FilterField,
  FilterPopover,
  FilterSearchInput,
  FilterSegmentGroup,
  FilterToolbar,
  type ActiveFilterChip,
} from "@/components/ui/filter-toolbar"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  Gift,
  Pencil,
  Plus,
  RotateCcw,
  Tag,
  TrendingUp,
  Users,
  XCircle,
} from "lucide-react"

interface AdminPlansResponse {
  overview: AdminBillingOverviewDto
  plans: SubscriptionPlanDto[]
  coupons: PromoCouponDto[]
}

interface AdminPaymentsResponse {
  orders: PaymentOrderDto[]
  pagination: PaginationMeta
}

type BillingView = "orders" | "plans" | "coupons" | "grant"

const MODAL_INPUT_CLASS =
  "h-11 rounded-md border-border bg-surface-elevated px-3.5 text-sm font-semibold sm:text-base"
const MODAL_SELECT_CLASS =
  "h-11 w-full rounded-md border-border bg-surface-elevated px-3.5 text-sm font-semibold sm:text-base"
const MODAL_TEXTAREA_CLASS =
  "rounded-md border-border bg-surface-elevated px-3.5 py-2.5 text-sm font-semibold sm:text-base"

function formatDateShort(ms: number | null): string {
  if (!ms) return "—"
  return new Date(ms).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  })
}

function parseOptionalInt(val: string): number | null {
  const trimmed = val.trim()
  if (!trimmed) return null
  const num = Number(trimmed)
  return Number.isFinite(num) && num >= 0 ? Math.trunc(num) : null
}

function takaToPaisa(val: string): number {
  const num = Number(val)
  if (!Number.isFinite(num) || num < 0) return 0
  return Math.round(num * 100)
}

export function AdminBillingPanel() {
  const queryClient = useQueryClient()
  const [activeView, setActiveView] = useState<BillingView>("orders")

  // Payment list filters
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [providerFilter, setProviderFilter] = useState("ALL")
  const [cycleFilter, setCycleFilter] = useState("ALL")
  const [paymentSearch, setPaymentSearch] = useState("")
  const [orderPopoverOpen, setOrderPopoverOpen] = useState(false)
  const debouncedSearch = useDebouncedValue(paymentSearch, 300)
  const [paymentsPage, setPaymentsPage] = useResettablePage(
    `${statusFilter}:${debouncedSearch}`
  )

  // Plan filters
  const [planStatusFilter, setPlanStatusFilter] = useState("ALL")
  const [planTierFilter, setPlanTierFilter] = useState("ALL")
  const [planSearch, setPlanSearch] = useState("")
  const [planPopoverOpen, setPlanPopoverOpen] = useState(false)

  // Coupon filters
  const [couponStatusFilter, setCouponStatusFilter] = useState("ALL")
  const [couponTypeFilter, setCouponTypeFilter] = useState("ALL")
  const [couponSearch, setCouponSearch] = useState("")
  const [couponPopoverOpen, setCouponPopoverOpen] = useState(false)

  // Direct Grants history filters
  const [grantSearch, setGrantSearch] = useState("")
  const [grantCycleFilter, setGrantCycleFilter] = useState("ALL")
  const [grantPopoverOpen, setGrantPopoverOpen] = useState(false)

  // Approve / Reject / Refund modals
  const [approveTarget, setApproveTarget] = useState<PaymentOrderDto | null>(
    null
  )
  const [rejectTarget, setRejectTarget] = useState<{
    order: PaymentOrderDto
    mode: "REJECT" | "REFUND"
  } | null>(null)
  const orderDecisionForm = useZodForm<AdminOrderDecisionFormValues>(
    adminOrderDecisionFormSchema,
    {
      defaultValues: { rejectionReason: "" },
    }
  )

  // Plan editor dialog
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlanDto | null>(
    null
  )
  const [createPlanOpen, setCreatePlanOpen] = useState(false)
  const planSchema = useMemo(
    () => buildAdminPlanFormSchema(Boolean(editingPlan)),
    [editingPlan]
  )
  const planForm = useZodForm<AdminPlanFormValues>(planSchema, {
    defaultValues: {
      code: "",
      slug: "",
      name: "",
      tagline: "",
      tier: "PRO",
      badgeText: "",
      monthlyTaka: "299",
      quarterlyTaka: "799",
      semiAnnualTaka: "1499",
      yearlyTaka: "2499",
      lifetimeTaka: "4999",
      dailyExamLimit: "",
      dailyAiTutorLimit: "50",
      maxFriendChallengesPerDay: "15",
      canAccessPremiumQuestionBank: true,
      canAccessLiveModelTests: true,
      canAccessDetailedAnalytics: true,
      canAccessCustomDrills: true,
      canAccessPrioritySupport: false,
      adFree: true,
      isPopular: false,
      isActive: true,
      featuresText: "",
    },
  })

  // Coupon dialog
  const [couponOpen, setCouponOpen] = useState(false)
  const couponForm = useZodForm<AdminCouponFormValues>(adminCouponFormSchema, {
    defaultValues: {
      code: "",
      title: "",
      discountType: "PERCENT",
      discountValue: "20",
      minOrderTaka: "0",
      maxDiscountTaka: "",
      maxRedemptions: "100",
      maxPerUser: "1",
      expiresAt: "",
    },
  })
  const watchedCouponType =
    useWatch({ control: couponForm.control, name: "discountType" }) ?? "PERCENT"

  // Direct Grant form
  const grantForm = useZodForm<AdminDirectGrantFormValues>(
    adminDirectGrantFormSchema,
    {
      defaultValues: {
        userEmail: "",
        planId: "",
        billingCycle: "MONTHLY",
        notes: "",
      },
    }
  )

  const {
    data: plansData,
    isLoading: plansLoading,
    error: plansError,
  } = useQuery({
    queryKey: queryKeys.admin.billingPlans,
    queryFn: async ({ signal }) => {
      const res = await api.get<AdminPlansResponse>("/admin/plans", { signal })
      return res.data
    },
  })

  const { data: paymentsData, isLoading: paymentsLoading } = useQuery({
    queryKey: queryKeys.admin.billingPayments({
      status: statusFilter,
      q: debouncedSearch,
      page: paymentsPage,
      pageSize: 12,
    }),
    queryFn: async ({ signal }) => {
      const qs = new URLSearchParams({
        page: String(paymentsPage),
        pageSize: "12",
      })
      if (statusFilter !== "ALL") qs.set("status", statusFilter)
      if (debouncedSearch.trim()) qs.set("q", debouncedSearch.trim())
      const res = await api.get<AdminPaymentsResponse>(
        `/admin/payments?${qs.toString()}`,
        { signal }
      )
      return res.data
    },
    placeholderData: keepPreviousData,
  })

  const { data: grantsData, isLoading: grantsLoading } = useQuery({
    queryKey: queryKeys.admin.billingPayments({
      status: "PAID",
      q: "",
      page: 1,
      pageSize: 50,
    }),
    enabled: activeView === "grant",
    queryFn: async ({ signal }) => {
      const res = await api.get<AdminPaymentsResponse>(
        "/admin/payments?status=PAID&page=1&pageSize=50",
        { signal }
      )
      return res.data
    },
  })

  const invalidateBilling = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all })
    void queryClient.invalidateQueries({ queryKey: queryKeys.plans.all })
  }

  const reviewMutation = useMutation({
    mutationFn: async (vars: {
      orderId: string
      decision: "APPROVE" | "REJECT" | "REFUND"
      rejectionReason?: string
    }) => {
      const res = await api.patch(`/admin/payments/${vars.orderId}`, {
        decision: vars.decision,
        rejectionReason: vars.rejectionReason,
      })
      return res.data
    },
    onSuccess: (_data, vars) => {
      setApproveTarget(null)
      setRejectTarget(null)
      orderDecisionForm.reset({ rejectionReason: "" })
      invalidateBilling()
      toast.success(
        vars.decision === "APPROVE"
          ? "Payment approved and subscription activated!"
          : vars.decision === "REJECT"
            ? "Payment order rejected."
            : "Payment refunded and subscription revoked."
      )
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not update order."
      )
    },
  })

  const savePlanMutation = useMutation({
    mutationFn: async (values: AdminPlanFormValues) => {
      const features = values.featuresText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean)

      const shared = {
        name: values.name.trim(),
        tagline: values.tagline.trim(),
        tier: values.tier,
        badgeText: values.badgeText.trim() || null,
        monthlyPricePaisa: takaToPaisa(values.monthlyTaka),
        quarterlyPricePaisa: takaToPaisa(values.quarterlyTaka),
        semiAnnualPricePaisa: takaToPaisa(values.semiAnnualTaka),
        yearlyPricePaisa: takaToPaisa(values.yearlyTaka),
        lifetimePricePaisa: takaToPaisa(values.lifetimeTaka),
        dailyExamLimit: parseOptionalInt(values.dailyExamLimit),
        dailyAiTutorLimit: parseOptionalInt(values.dailyAiTutorLimit),
        maxFriendChallengesPerDay: parseOptionalInt(
          values.maxFriendChallengesPerDay
        ),
        canAccessPremiumQuestionBank: values.canAccessPremiumQuestionBank,
        canAccessLiveModelTests: values.canAccessLiveModelTests,
        canAccessDetailedAnalytics: values.canAccessDetailedAnalytics,
        canAccessCustomDrills: values.canAccessCustomDrills,
        canAccessPrioritySupport: values.canAccessPrioritySupport,
        adFree: values.adFree,
        isPopular: values.isPopular,
        isActive: values.isActive,
        features: features.length > 0 ? features : ["Platform access"],
      }

      if (editingPlan) {
        return api.patch(`/admin/plans/${editingPlan.id}`, shared)
      }
      return api.post("/admin/plans", {
        ...shared,
        code: values.code.trim().toUpperCase(),
        slug: values.slug.trim().toLowerCase(),
      })
    },
    onSuccess: () => {
      setEditingPlan(null)
      setCreatePlanOpen(false)
      invalidateBilling()
      toast.success(editingPlan ? "Plan updated." : "New plan created.")
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not save plan."
      )
    },
  })

  const togglePlanActiveMutation = useMutation({
    mutationFn: async (vars: { planId: string; isActive: boolean }) =>
      api.patch(`/admin/plans/${vars.planId}`, { isActive: vars.isActive }),
    onSuccess: () => {
      invalidateBilling()
      toast.success("Plan visibility updated.")
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Failed to update plan."
      )
    },
  })

  const createCouponMutation = useMutation({
    mutationFn: async (values: AdminCouponFormValues) => {
      const discountValue =
        values.discountType === "PERCENT"
          ? Math.round(Number(values.discountValue))
          : takaToPaisa(values.discountValue)

      return api.post("/admin/coupons", {
        code: values.code.trim().toUpperCase(),
        title: values.title.trim(),
        discountType: values.discountType,
        discountValue,
        minOrderPaisa: takaToPaisa(values.minOrderTaka),
        maxDiscountPaisa: values.maxDiscountTaka.trim()
          ? takaToPaisa(values.maxDiscountTaka)
          : null,
        maxRedemptions: parseOptionalInt(values.maxRedemptions),
        maxPerUser: Math.max(1, Number(values.maxPerUser) || 1),
        expiresAt: values.expiresAt
          ? new Date(values.expiresAt).toISOString()
          : null,
        isActive: true,
      })
    },
    onSuccess: () => {
      setCouponOpen(false)
      couponForm.reset({
        code: "",
        title: "",
        discountType: "PERCENT",
        discountValue: "20",
        minOrderTaka: "0",
        maxDiscountTaka: "",
        maxRedemptions: "100",
        maxPerUser: "1",
        expiresAt: "",
      })
      invalidateBilling()
      toast.success("Promo coupon created.")
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not create coupon."
      )
    },
  })

  const toggleCouponMutation = useMutation({
    mutationFn: async (vars: { couponId: string; isActive: boolean }) =>
      api.patch(`/admin/coupons/${vars.couponId}`, { isActive: vars.isActive }),
    onSuccess: () => {
      invalidateBilling()
      toast.success("Coupon status updated.")
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not update coupon."
      )
    },
  })

  const grantMutation = useMutation({
    mutationFn: async (values: AdminDirectGrantFormValues) =>
      api.post("/admin/subscriptions/grant", {
        userEmail: values.userEmail.trim(),
        planId: values.planId,
        billingCycle: values.billingCycle,
        notes: values.notes.trim() || undefined,
      }),
    onSuccess: () => {
      grantForm.reset({
        userEmail: "",
        planId: "",
        billingCycle: "MONTHLY",
        notes: "",
      })
      invalidateBilling()
      toast.success("Subscription granted successfully!")
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not grant subscription."
      )
    },
  })

  const openEditPlan = (plan: SubscriptionPlanDto) => {
    setEditingPlan(plan)
    setCreatePlanOpen(true)
    planForm.reset({
      code: plan.code,
      slug: plan.slug,
      name: plan.name,
      tagline: plan.tagline,
      tier: plan.tier,
      badgeText: plan.badgeText ?? "",
      monthlyTaka: String(plan.monthlyPricePaisa / 100),
      quarterlyTaka: String(plan.quarterlyPricePaisa / 100),
      semiAnnualTaka: String((plan.semiAnnualPricePaisa ?? 0) / 100),
      yearlyTaka: String(plan.yearlyPricePaisa / 100),
      lifetimeTaka: String(plan.lifetimePricePaisa / 100),
      dailyExamLimit:
        plan.dailyExamLimit === null ? "" : String(plan.dailyExamLimit),
      dailyAiTutorLimit:
        plan.dailyAiTutorLimit === null ? "" : String(plan.dailyAiTutorLimit),
      maxFriendChallengesPerDay:
        plan.maxFriendChallengesPerDay === null
          ? ""
          : String(plan.maxFriendChallengesPerDay),
      canAccessPremiumQuestionBank: plan.canAccessPremiumQuestionBank,
      canAccessLiveModelTests: plan.canAccessLiveModelTests,
      canAccessDetailedAnalytics: plan.canAccessDetailedAnalytics,
      canAccessCustomDrills: plan.canAccessCustomDrills,
      canAccessPrioritySupport: plan.canAccessPrioritySupport,
      adFree: plan.adFree,
      isPopular: plan.isPopular,
      isActive: plan.isActive,
      featuresText: plan.features.join("\n"),
    })
  }

  const openNewPlan = () => {
    setEditingPlan(null)
    setCreatePlanOpen(true)
    planForm.reset({
      code: "",
      slug: "",
      name: "",
      tagline: "",
      tier: "PRO",
      badgeText: "",
      monthlyTaka: "399",
      quarterlyTaka: "999",
      semiAnnualTaka: "1799",
      yearlyTaka: "2999",
      lifetimeTaka: "5999",
      dailyExamLimit: "",
      dailyAiTutorLimit: "60",
      maxFriendChallengesPerDay: "20",
      canAccessPremiumQuestionBank: true,
      canAccessLiveModelTests: true,
      canAccessDetailedAnalytics: true,
      canAccessCustomDrills: true,
      canAccessPrioritySupport: false,
      adFree: true,
      isPopular: false,
      isActive: true,
      featuresText:
        "আনলিমিটেড মডেল টেস্ট\nপূর্ণাঙ্গ প্রশ্নব্যাংক অ্যাক্সেস\nAI Tutor সহায়তা",
    })
  }

  const overview = plansData?.overview
  const plans = useMemo(() => plansData?.plans ?? [], [plansData?.plans])
  const coupons = useMemo(() => plansData?.coupons ?? [], [plansData?.coupons])
  const orders = useMemo(
    () => paymentsData?.orders ?? [],
    [paymentsData?.orders]
  )
  const ordersPagination = paymentsData?.pagination

  // Filtered Orders (provider + billing cycle client refinement)
  const filteredOrders = useMemo(
    () =>
      orders.filter((order) => {
        if (
          providerFilter !== "ALL" &&
          order.paymentMethod !== providerFilter
        ) {
          return false
        }
        if (cycleFilter !== "ALL" && order.billingCycle !== cycleFilter) {
          return false
        }
        return true
      }),
    [orders, providerFilter, cycleFilter]
  )

  const orderPopoverCount = [
    providerFilter !== "ALL",
    cycleFilter !== "ALL",
  ].filter(Boolean).length

  const orderChips: ActiveFilterChip[] = []
  if (statusFilter !== "ALL") {
    orderChips.push({
      key: "status",
      label: `Status: ${
        ORDER_STATUS_LABELS[statusFilter as keyof typeof ORDER_STATUS_LABELS]
          ?.label ?? statusFilter
      }`,
      onClear: () => setStatusFilter("ALL"),
    })
  }
  if (providerFilter !== "ALL") {
    orderChips.push({
      key: "provider",
      label: `Provider: ${
        PAYMENT_METHOD_LABELS[providerFilter as PaymentMethod] ?? providerFilter
      }`,
      onClear: () => setProviderFilter("ALL"),
    })
  }
  if (cycleFilter !== "ALL") {
    orderChips.push({
      key: "cycle",
      label: `Cycle: ${
        BILLING_CYCLE_META[cycleFilter as BillingCycle]?.label ?? cycleFilter
      }`,
      onClear: () => setCycleFilter("ALL"),
    })
  }
  if (paymentSearch.trim()) {
    orderChips.push({
      key: "search",
      label: `Search: "${paymentSearch.trim()}"`,
      onClear: () => setPaymentSearch(""),
    })
  }

  const resetOrderFilters = () => {
    setStatusFilter("ALL")
    setProviderFilter("ALL")
    setCycleFilter("ALL")
    setPaymentSearch("")
  }

  // Filtered Plans
  const filteredPlans = useMemo(() => {
    const q = planSearch.trim().toLowerCase()
    return plans.filter((plan) => {
      if (planStatusFilter === "ACTIVE" && !plan.isActive) return false
      if (planStatusFilter === "INACTIVE" && plan.isActive) return false
      if (planTierFilter !== "ALL" && plan.tier !== planTierFilter) return false
      if (!q) return true
      return (
        plan.name.toLowerCase().includes(q) ||
        plan.code.toLowerCase().includes(q) ||
        plan.tagline.toLowerCase().includes(q)
      )
    })
  }, [plans, planStatusFilter, planTierFilter, planSearch])

  const planPopoverCount = planTierFilter !== "ALL" ? 1 : 0
  const planChips: ActiveFilterChip[] = []
  if (planStatusFilter !== "ALL") {
    planChips.push({
      key: "planStatus",
      label: `Status: ${planStatusFilter === "ACTIVE" ? "Active" : "Hidden"}`,
      onClear: () => setPlanStatusFilter("ALL"),
    })
  }
  if (planTierFilter !== "ALL") {
    planChips.push({
      key: "planTier",
      label: `Tier: ${planTierFilter}`,
      onClear: () => setPlanTierFilter("ALL"),
    })
  }
  if (planSearch.trim()) {
    planChips.push({
      key: "planSearch",
      label: `Search: "${planSearch.trim()}"`,
      onClear: () => setPlanSearch(""),
    })
  }

  const resetPlanFilters = () => {
    setPlanStatusFilter("ALL")
    setPlanTierFilter("ALL")
    setPlanSearch("")
  }

  // Filtered Coupons
  const filteredCoupons = useMemo(() => {
    const q = couponSearch.trim().toLowerCase()
    return coupons.filter((c) => {
      if (couponStatusFilter === "ACTIVE" && !c.isActive) return false
      if (couponStatusFilter === "INACTIVE" && c.isActive) return false
      if (couponTypeFilter !== "ALL" && c.discountType !== couponTypeFilter) {
        return false
      }
      if (!q) return true
      return (
        c.code.toLowerCase().includes(q) || c.title.toLowerCase().includes(q)
      )
    })
  }, [coupons, couponStatusFilter, couponTypeFilter, couponSearch])

  const couponPopoverCount = couponTypeFilter !== "ALL" ? 1 : 0
  const couponChips: ActiveFilterChip[] = []
  if (couponStatusFilter !== "ALL") {
    couponChips.push({
      key: "couponStatus",
      label: `Status: ${couponStatusFilter === "ACTIVE" ? "Active" : "Paused"}`,
      onClear: () => setCouponStatusFilter("ALL"),
    })
  }
  if (couponTypeFilter !== "ALL") {
    couponChips.push({
      key: "couponType",
      label: `Type: ${couponTypeFilter === "PERCENT" ? "Percentage" : "Fixed Taka"}`,
      onClear: () => setCouponTypeFilter("ALL"),
    })
  }
  if (couponSearch.trim()) {
    couponChips.push({
      key: "couponSearch",
      label: `Search: "${couponSearch.trim()}"`,
      onClear: () => setCouponSearch(""),
    })
  }

  const resetCouponFilters = () => {
    setCouponStatusFilter("ALL")
    setCouponTypeFilter("ALL")
    setCouponSearch("")
  }

  // Filtered Direct Grants
  const recentGrants = useMemo(() => {
    const q = grantSearch.trim().toLowerCase()
    return (grantsData?.orders ?? []).filter((order) => {
      if (order.paymentMethod !== "ADMIN_GRANT") return false
      if (
        grantCycleFilter !== "ALL" &&
        order.billingCycle !== grantCycleFilter
      ) {
        return false
      }
      if (!q) return true
      return (
        order.invoiceNumber.toLowerCase().includes(q) ||
        (order.userName ?? "").toLowerCase().includes(q) ||
        (order.userEmail ?? "").toLowerCase().includes(q) ||
        order.planName.toLowerCase().includes(q)
      )
    })
  }, [grantsData?.orders, grantSearch, grantCycleFilter])

  const grantPopoverCount = grantCycleFilter !== "ALL" ? 1 : 0
  const grantChips: ActiveFilterChip[] = []
  if (grantCycleFilter !== "ALL") {
    grantChips.push({
      key: "grantCycle",
      label: `Cycle: ${
        BILLING_CYCLE_META[grantCycleFilter as BillingCycle]?.label ??
        grantCycleFilter
      }`,
      onClear: () => setGrantCycleFilter("ALL"),
    })
  }
  if (grantSearch.trim()) {
    grantChips.push({
      key: "grantSearch",
      label: `Search: "${grantSearch.trim()}"`,
      onClear: () => setGrantSearch(""),
    })
  }

  const resetGrantFilters = () => {
    setGrantCycleFilter("ALL")
    setGrantSearch("")
  }

  if (plansError instanceof ApiError && plansError.statusCode === 403) {
    return (
      <Alert className="rounded-lg border border-border bg-surface-elevated shadow-2xs">
        <CreditCard aria-hidden="true" />
        <AlertTitle className="font-display text-lg font-extrabold">
          Administrator Access Required
        </AlertTitle>
        <AlertDescription className="text-sm font-semibold sm:text-base">
          Subscription plans, promo codes, and MFS payment approvals are
          restricted to Administrator accounts.
        </AlertDescription>
      </Alert>
    )
  }

  const billingKpis = [
    {
      label: "Paid Subscribers",
      value: (overview?.activePaidSubscribers ?? 0).toLocaleString(),
      hint: "Active paid memberships",
      icon: Users,
      iconClass: "bg-accent text-accent-text",
      valueClass: "text-accent-text",
    },
    {
      label: "Verified Revenue",
      value: formatBdtFromPaisa(overview?.totalRevenuePaisa ?? 0),
      hint: "Approved payments total",
      icon: TrendingUp,
      iconClass: "bg-success-subtle text-success",
      valueClass: "text-success",
    },
    {
      label: "Pending MFS",
      value: (overview?.pendingReviewOrders ?? 0).toLocaleString(),
      hint: "Awaiting manual review",
      icon: Clock,
      iconClass:
        (overview?.pendingReviewOrders ?? 0) > 0
          ? "bg-warning-subtle text-warning"
          : "bg-accent text-accent-text",
      valueClass:
        (overview?.pendingReviewOrders ?? 0) > 0
          ? "text-warning"
          : "text-accent-text",
    },
    {
      label: "Active Coupons",
      value: (overview?.activeCouponsCount ?? 0).toLocaleString(),
      hint: "Redeemable promo codes",
      icon: Tag,
      iconClass: "bg-muted text-foreground",
      valueClass: "text-foreground",
    },
  ]

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      {/* Row 1: Bold KPI Strip */}
      {plansLoading ? (
        <div
          className="grid grid-cols-2 gap-3.5 xl:grid-cols-4"
          role="status"
          aria-label="Loading billing metrics"
          aria-busy="true"
        >
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton
              key={i}
              className="h-28 rounded-lg bg-surface-elevated shadow-2xs"
            />
          ))}
        </div>
      ) : (
        <section
          aria-label="Billing metrics"
          className="grid grid-cols-2 gap-3.5 xl:grid-cols-4"
        >
          {billingKpis.map((card) => {
            const Icon = card.icon
            return (
              <div
                key={card.label}
                className="flex min-w-0 flex-col gap-2.5 rounded-lg border border-border bg-surface-elevated p-4 shadow-2xs sm:p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-extrabold text-muted-foreground">
                    {card.label}
                  </span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-md",
                      card.iconClass
                    )}
                  >
                    <Icon className="size-4.5" strokeWidth={2.2} />
                  </span>
                </div>
                <p
                  className={cn(
                    "font-display text-3xl leading-none font-extrabold tracking-tight tabular-nums sm:text-4xl",
                    card.valueClass
                  )}
                >
                  {card.value}
                </p>
                <p className="truncate text-sm font-semibold text-muted-foreground">
                  {card.hint}
                </p>
              </div>
            )
          })}
        </section>
      )}

      {/* Row 2: Main Billing View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/75 pt-4">
        <FilterSegmentGroup
          value={activeView}
          onValueChange={(next) => setActiveView(next as BillingView)}
          ariaLabel="Billing management views"
          options={[
            {
              value: "orders",
              label: "Payments",
              count: overview?.pendingReviewOrders || undefined,
              icon: <CreditCard className="size-4" aria-hidden="true" />,
            },
            {
              value: "plans",
              label: "Plans",
              count: plans.length,
              icon: <Crown className="size-4" aria-hidden="true" />,
            },
            {
              value: "coupons",
              label: "Coupons",
              count: coupons.length,
              icon: <Tag className="size-4" aria-hidden="true" />,
            },
            {
              value: "grant",
              label: "Direct Grant",
              icon: <Gift className="size-4" aria-hidden="true" />,
            },
          ]}
        />
      </div>

      {/* 1. PAYMENT ORDERS */}
      {activeView === "orders" && (
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex min-w-0 flex-col gap-3">
            <FilterToolbar aria-label="Filter payment orders">
              <FilterSegmentGroup
                value={statusFilter}
                onValueChange={setStatusFilter}
                ariaLabel="Filter payment orders by status"
                options={[
                  { value: "ALL", label: "All" },
                  { value: "UNDER_REVIEW", label: "Under Review" },
                  { value: "PAID", label: "Paid" },
                  { value: "REJECTED", label: "Rejected" },
                  { value: "REFUNDED", label: "Refunded" },
                ]}
              />

              <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-2xl xl:justify-end">
                <FilterSearchInput
                  value={paymentSearch}
                  onChange={setPaymentSearch}
                  placeholder="Search invoice, TrxID, student email..."
                  ariaLabel="Search payment orders"
                />

                <FilterPopover
                  open={orderPopoverOpen}
                  onOpenChange={setOrderPopoverOpen}
                  activeCount={orderPopoverCount}
                  title="Filter Payments"
                  onClear={() => {
                    setProviderFilter("ALL")
                    setCycleFilter("ALL")
                  }}
                >
                  <FilterField label="Payment Provider">
                    <Select
                      value={providerFilter}
                      onValueChange={setProviderFilter}
                    >
                      <SelectTrigger
                        aria-label="Filter by payment provider"
                        className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                      >
                        <SelectValue placeholder="All Providers" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="ALL">All Providers</SelectItem>
                          {(
                            Object.entries(PAYMENT_METHOD_LABELS) as Array<
                              [PaymentMethod, string]
                            >
                          ).map(([key, label]) => (
                            <SelectItem key={key} value={key}>
                              {label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </FilterField>

                  <FilterField label="Billing Cycle">
                    <Select value={cycleFilter} onValueChange={setCycleFilter}>
                      <SelectTrigger
                        aria-label="Filter by billing cycle"
                        className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                      >
                        <SelectValue placeholder="All Cycles" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="ALL">All Cycles</SelectItem>
                          {(
                            Object.entries(BILLING_CYCLE_META) as Array<
                              [BillingCycle, { label: string }]
                            >
                          ).map(([key, meta]) => (
                            <SelectItem key={key} value={key}>
                              {meta.label}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </FilterField>
                </FilterPopover>
              </div>
            </FilterToolbar>

            <FilterChipsRow
              chips={orderChips}
              onResetAll={resetOrderFilters}
            />
          </div>

          {paymentsLoading ? (
            <Skeleton className="h-60 w-full rounded-lg bg-surface-elevated" />
          ) : filteredOrders.length === 0 ? (
            <div className="rounded-lg border border-border bg-surface-elevated p-6 shadow-2xs">
              <Empty className="py-5">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <CreditCard aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>No payment orders</EmptyTitle>
                  <EmptyDescription>
                    Try clearing your filter or search query.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto rounded-lg border border-border bg-surface-elevated shadow-2xs">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="h-12 px-4 text-sm font-extrabold">
                        Invoice
                      </TableHead>
                      <TableHead className="h-12 px-4 text-sm font-extrabold">
                        Student
                      </TableHead>
                      <TableHead className="h-12 px-4 text-sm font-extrabold">
                        Plan
                      </TableHead>
                      <TableHead className="h-12 px-4 text-sm font-extrabold">
                        MFS / TrxID
                      </TableHead>
                      <TableHead className="h-12 px-4 text-sm font-extrabold">
                        Amount
                      </TableHead>
                      <TableHead className="h-12 px-4 text-sm font-extrabold">
                        Status
                      </TableHead>
                      <TableHead className="h-12 px-4 text-right text-sm font-extrabold">
                        Action
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredOrders.map((order) => {
                      const meta = ORDER_STATUS_LABELS[order.status]
                      const canReview =
                        order.status === "UNDER_REVIEW" ||
                        order.status === "PENDING"

                      return (
                        <TableRow key={order.id}>
                          <TableCell className="px-4 py-3.5">
                            <div className="flex flex-col gap-0.5">
                              <span className="font-mono text-sm font-extrabold text-foreground">
                                {order.invoiceNumber}
                              </span>
                              <span className="text-sm font-semibold text-muted-foreground tabular-nums">
                                {formatDateShort(order.createdAtMs)}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="px-4 py-3.5">
                            <div className="flex flex-col gap-0.5">
                              <span className="text-sm font-extrabold text-foreground sm:text-base">
                                {order.userName || "Student"}
                              </span>
                              <span className="text-sm font-semibold text-muted-foreground">
                                {order.userEmail}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="px-4 py-3.5">
                            <div className="flex flex-col gap-0.5">
                              <span className="text-sm font-extrabold text-foreground sm:text-base">
                                {order.planName}
                              </span>
                              <span className="text-sm font-semibold text-muted-foreground">
                                {BILLING_CYCLE_META[order.billingCycle].label}
                                {order.couponCode
                                  ? ` · ${order.couponCode}`
                                  : ""}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="px-4 py-3.5">
                            <div className="flex flex-col gap-0.5">
                              <span className="text-sm font-extrabold text-foreground">
                                {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                              </span>
                              {order.transactionId && (
                                <span className="font-mono text-sm font-bold text-foreground">
                                  {order.transactionId}
                                </span>
                              )}
                              {order.senderNumber && (
                                <span className="font-mono text-sm font-semibold text-muted-foreground">
                                  {order.senderNumber}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="px-4 py-3.5 font-display text-base font-extrabold text-foreground tabular-nums sm:text-lg">
                            {formatBdtFromPaisa(order.finalAmountPaisa)}
                          </TableCell>
                          <TableCell className="px-4 py-3.5">
                            <Badge
                              variant={meta.variant}
                              dot
                              className="rounded-sm px-2.5 py-0.5 text-xs font-extrabold sm:text-sm"
                            >
                              {meta.label}
                            </Badge>
                          </TableCell>
                          <TableCell className="px-4 py-3.5 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {canReview && (
                                <>
                                  <Button
                                    size="sm"
                                    className="h-10 rounded-md px-3.5 text-sm font-extrabold"
                                    onClick={() => setApproveTarget(order)}
                                  >
                                    <CheckCircle2
                                      data-icon="inline-start"
                                      aria-hidden="true"
                                    />
                                    Approve
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-10 rounded-md px-3.5 text-sm font-extrabold"
                                    onClick={() => {
                                      orderDecisionForm.reset({
                                        rejectionReason: "",
                                      })
                                      setRejectTarget({
                                        order,
                                        mode: "REJECT",
                                      })
                                    }}
                                  >
                                    <XCircle
                                      data-icon="inline-start"
                                      aria-hidden="true"
                                    />
                                    Reject
                                  </Button>
                                </>
                              )}
                              {order.status === "PAID" && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="h-10 rounded-md px-3.5 text-sm font-extrabold text-muted-foreground hover:bg-destructive-subtle hover:text-destructive-text"
                                  onClick={() => {
                                    orderDecisionForm.reset({
                                      rejectionReason: "",
                                    })
                                    setRejectTarget({
                                      order,
                                      mode: "REFUND",
                                    })
                                  }}
                                >
                                  <RotateCcw
                                    data-icon="inline-start"
                                    aria-hidden="true"
                                  />
                                  Refund
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>

              {ordersPagination && ordersPagination.totalPages > 1 && (
                <PaginationBar
                  pagination={ordersPagination}
                  onPageChange={setPaymentsPage}
                />
              )}
            </>
          )}
        </div>
      )}

      {/* 2. PLANS & QUOTAS */}
      {activeView === "plans" && (
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex min-w-0 flex-col gap-3">
            <FilterToolbar aria-label="Filter subscription plans">
              <FilterSegmentGroup
                value={planStatusFilter}
                onValueChange={setPlanStatusFilter}
                ariaLabel="Filter plans by visibility"
                options={[
                  { value: "ALL", label: "All", count: plans.length },
                  {
                    value: "ACTIVE",
                    label: "Active",
                    count: plans.filter((p) => p.isActive).length,
                  },
                  {
                    value: "INACTIVE",
                    label: "Hidden",
                    count: plans.filter((p) => !p.isActive).length,
                  },
                ]}
              />

              <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-2xl xl:justify-end">
                <FilterSearchInput
                  value={planSearch}
                  onChange={setPlanSearch}
                  placeholder="Search plan name, code, or tagline..."
                  ariaLabel="Search subscription plans"
                />

                <div className="flex items-center gap-2">
                  <FilterPopover
                    open={planPopoverOpen}
                    onOpenChange={setPlanPopoverOpen}
                    activeCount={planPopoverCount}
                    title="Filter Plans"
                    onClear={() => setPlanTierFilter("ALL")}
                  >
                    <FilterField label="Plan Tier">
                      <Select
                        value={planTierFilter}
                        onValueChange={setPlanTierFilter}
                      >
                        <SelectTrigger
                          aria-label="Filter by plan tier"
                          className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                        >
                          <SelectValue placeholder="All Tiers" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="ALL">All Tiers</SelectItem>
                            <SelectItem value="FREE">FREE</SelectItem>
                            <SelectItem value="PRO">PRO</SelectItem>
                            <SelectItem value="ULTIMATE">ULTIMATE</SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </FilterField>
                  </FilterPopover>

                  <Button
                    size="sm"
                    className="h-11 rounded-md px-4 text-sm font-extrabold"
                    onClick={openNewPlan}
                  >
                    <Plus data-icon="inline-start" aria-hidden="true" />
                    New Plan
                  </Button>
                </div>
              </div>
            </FilterToolbar>

            <FilterChipsRow chips={planChips} onResetAll={resetPlanFilters} />
          </div>

          {filteredPlans.length === 0 ? (
            <div className="rounded-lg border border-border bg-surface-elevated p-6 shadow-2xs">
              <Empty className="py-5">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Crown aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>No matching plans</EmptyTitle>
                  <EmptyDescription>
                    Adjust your filters or create a new subscription plan.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-3">
              {filteredPlans.map((plan) => (
                <article
                  key={plan.id}
                  className={cn(
                    "flex min-w-0 flex-col justify-between gap-5 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs transition-[background-color,border-color,box-shadow] duration-150 ease-out hover:border-primary/40 hover:shadow-xs sm:p-6",
                    plan.isPopular &&
                      "border-primary/40 bg-linear-to-br from-surface-elevated via-surface-elevated to-accent/35"
                  )}
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                          <Crown
                            className="size-5"
                            strokeWidth={2.2}
                            aria-hidden="true"
                          />
                        </span>
                        <div className="min-w-0">
                          <h2 className="truncate font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                            {plan.name}
                          </h2>
                          <p className="truncate text-sm font-semibold text-muted-foreground">
                            {plan.tagline}
                          </p>
                        </div>
                      </div>
                      <Switch
                        checked={plan.isActive}
                        onCheckedChange={(checked) =>
                          togglePlanActiveMutation.mutate({
                            planId: plan.id,
                            isActive: checked,
                          })
                        }
                        aria-label={`Toggle ${plan.name} active`}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant="outline"
                        className="rounded-sm border-border bg-muted/45 font-mono text-xs font-extrabold text-foreground sm:text-sm"
                      >
                        {plan.code}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="rounded-sm text-xs font-extrabold sm:text-sm"
                      >
                        {plan.tier}
                      </Badge>
                      <Badge
                        variant="success"
                        className="rounded-sm text-xs font-extrabold tabular-nums sm:text-sm"
                      >
                        {plan.activeSubscriberCount ?? 0} active
                      </Badge>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border/75 pt-4">
                    <div>
                      <span className="text-xs font-extrabold text-muted-foreground uppercase">
                        Monthly
                      </span>
                      <p className="mt-0.5 font-display text-lg font-extrabold text-foreground tabular-nums sm:text-xl">
                        {formatBdtFromPaisa(plan.monthlyPricePaisa)}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs font-extrabold text-muted-foreground uppercase">
                        Quarterly
                      </span>
                      <p className="mt-0.5 font-display text-lg font-extrabold text-foreground tabular-nums sm:text-xl">
                        {formatBdtFromPaisa(plan.quarterlyPricePaisa)}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs font-extrabold text-muted-foreground uppercase">
                        Yearly
                      </span>
                      <p className="mt-0.5 font-display text-lg font-extrabold text-foreground tabular-nums sm:text-xl">
                        {formatBdtFromPaisa(plan.yearlyPricePaisa)}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs font-extrabold text-muted-foreground uppercase">
                        Lifetime
                      </span>
                      <p className="mt-0.5 font-display text-lg font-extrabold text-foreground tabular-nums sm:text-xl">
                        {formatBdtFromPaisa(plan.lifetimePricePaisa)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 border-t border-border/75 pt-4">
                    <div className="flex flex-wrap gap-2">
                      <Badge
                        variant="outline"
                        className="rounded-sm bg-muted/40 px-2.5 py-0.5 text-xs font-bold text-foreground sm:text-sm"
                      >
                        {formatLimitLabel(plan.dailyExamLimit, "Exams")}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="rounded-sm bg-muted/40 px-2.5 py-0.5 text-xs font-bold text-foreground sm:text-sm"
                      >
                        {formatLimitLabel(plan.dailyAiTutorLimit, "AI")}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="rounded-sm bg-muted/40 px-2.5 py-0.5 text-xs font-bold text-foreground sm:text-sm"
                      >
                        {formatLimitLabel(
                          plan.maxFriendChallengesPerDay,
                          "Rooms"
                        )}
                      </Badge>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      className="h-11 w-full rounded-md text-sm font-extrabold sm:text-base"
                      onClick={() => openEditPlan(plan)}
                    >
                      <Pencil data-icon="inline-start" aria-hidden="true" />
                      Edit Plan
                    </Button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. PROMO COUPONS */}
      {activeView === "coupons" && (
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex min-w-0 flex-col gap-3">
            <FilterToolbar aria-label="Filter promo coupons">
              <FilterSegmentGroup
                value={couponStatusFilter}
                onValueChange={setCouponStatusFilter}
                ariaLabel="Filter coupons by status"
                options={[
                  { value: "ALL", label: "All", count: coupons.length },
                  {
                    value: "ACTIVE",
                    label: "Active",
                    count: coupons.filter((c) => c.isActive).length,
                  },
                  {
                    value: "INACTIVE",
                    label: "Paused",
                    count: coupons.filter((c) => !c.isActive).length,
                  },
                ]}
              />

              <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center xl:max-w-2xl xl:justify-end">
                <FilterSearchInput
                  value={couponSearch}
                  onChange={setCouponSearch}
                  placeholder="Search promo code or title..."
                  ariaLabel="Search promo coupons"
                />

                <div className="flex items-center gap-2">
                  <FilterPopover
                    open={couponPopoverOpen}
                    onOpenChange={setCouponPopoverOpen}
                    activeCount={couponPopoverCount}
                    title="Filter Coupons"
                    onClear={() => setCouponTypeFilter("ALL")}
                  >
                    <FilterField label="Discount Type">
                      <Select
                        value={couponTypeFilter}
                        onValueChange={setCouponTypeFilter}
                      >
                        <SelectTrigger
                          aria-label="Filter by discount type"
                          className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                        >
                          <SelectValue placeholder="All Types" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="ALL">All Types</SelectItem>
                            <SelectItem value="PERCENT">
                              Percentage (%)
                            </SelectItem>
                            <SelectItem value="FIXED_PAISA">
                              Fixed Taka (৳)
                            </SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </FilterField>
                  </FilterPopover>

                  <Button
                    size="sm"
                    className="h-11 rounded-md px-4 text-sm font-extrabold"
                    onClick={() => setCouponOpen(true)}
                  >
                    <Plus data-icon="inline-start" aria-hidden="true" />
                    New Coupon
                  </Button>
                </div>
              </div>
            </FilterToolbar>

            <FilterChipsRow
              chips={couponChips}
              onResetAll={resetCouponFilters}
            />
          </div>

          {filteredCoupons.length === 0 ? (
            <div className="rounded-lg border border-border bg-surface-elevated p-6 shadow-2xs">
              <Empty className="py-5">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <Tag aria-hidden="true" />
                  </EmptyMedia>
                  <EmptyTitle>
                    {coupons.length === 0
                      ? "No promo coupons yet"
                      : "No matching promo coupons"}
                  </EmptyTitle>
                  <EmptyDescription>
                    {coupons.length === 0
                      ? "Create a promo coupon to offer seasonal or scholarship discounts."
                      : "Try clearing your coupon filters or search query."}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-border bg-surface-elevated shadow-2xs">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="h-12 px-4 text-sm font-extrabold">
                      Code
                    </TableHead>
                    <TableHead className="h-12 px-4 text-sm font-extrabold">
                      Title
                    </TableHead>
                    <TableHead className="h-12 px-4 text-sm font-extrabold">
                      Discount
                    </TableHead>
                    <TableHead className="h-12 px-4 text-sm font-extrabold">
                      Redemptions
                    </TableHead>
                    <TableHead className="h-12 px-4 text-sm font-extrabold">
                      Expires
                    </TableHead>
                    <TableHead className="h-12 px-4 text-right text-sm font-extrabold">
                      Active
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCoupons.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="px-4 py-3.5 font-mono text-sm font-extrabold text-foreground sm:text-base">
                        {c.code}
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-sm font-extrabold text-foreground sm:text-base">
                        {c.title}
                      </TableCell>
                      <TableCell className="px-4 py-3.5 tabular-nums">
                        <span className="font-display text-base font-extrabold text-foreground sm:text-lg">
                          {c.discountType === "PERCENT"
                            ? `${c.discountValue}%`
                            : formatBdtFromPaisa(c.discountValue)}
                        </span>
                        {c.minOrderPaisa > 0 && (
                          <span className="block text-sm font-semibold text-muted-foreground">
                            Min {formatBdtFromPaisa(c.minOrderPaisa)}
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-3.5 tabular-nums">
                        <span className="text-sm font-extrabold text-foreground sm:text-base">
                          {c.redeemedCount} /{" "}
                          {c.maxRedemptions === null ? "∞" : c.maxRedemptions}
                        </span>
                        <span className="block text-sm font-semibold text-muted-foreground">
                          Max {c.maxPerUser}/user
                        </span>
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-sm font-bold text-muted-foreground tabular-nums sm:text-base">
                        {formatDateShort(c.expiresAtMs)}
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-right">
                        <Switch
                          checked={c.isActive}
                          onCheckedChange={(checked) =>
                            toggleCouponMutation.mutate({
                              couponId: c.id,
                              isActive: checked,
                            })
                          }
                          aria-label={`Toggle coupon ${c.code}`}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}

      {/* 4. DIRECT GRANT + RECENT GRANTS TABLE */}
      {activeView === "grant" && (
        <div className="flex min-w-0 flex-col gap-6">
          <section className="flex max-w-2xl flex-col gap-5 rounded-lg border border-border bg-surface-elevated p-5 shadow-2xs sm:p-6">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-text">
                <Gift className="size-5" strokeWidth={2.2} aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-0.5">
                <h2 className="font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                  Grant Subscription
                </h2>
                <p className="text-sm font-semibold text-muted-foreground sm:text-base">
                  Activate a plan directly for scholarship, staff, or support
                  accounts.
                </p>
              </div>
            </div>

            <form
              onSubmit={grantForm.handleSubmit((values) =>
                grantMutation.mutate(values)
              )}
              noValidate
              className="flex flex-col gap-4 border-t border-border/75 pt-5"
            >
              <FieldGroup className="gap-4">
                <Field
                  data-invalid={
                    Boolean(grantForm.formState.errors.userEmail) || undefined
                  }
                >
                  <FieldLabel
                    htmlFor="grant-email"
                    className="text-sm font-extrabold"
                  >
                    Student Email
                  </FieldLabel>
                  <Input
                    id="grant-email"
                    type="email"
                    placeholder="student@vittimul.com"
                    aria-invalid={
                      Boolean(grantForm.formState.errors.userEmail) || undefined
                    }
                    className={MODAL_INPUT_CLASS}
                    {...grantForm.register("userEmail")}
                  />
                  <FieldError errors={[grantForm.formState.errors.userEmail]} />
                </Field>

                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Controller
                    control={grantForm.control}
                    name="planId"
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid || undefined}>
                        <FieldLabel
                          htmlFor="grant-plan"
                          className="text-sm font-extrabold"
                        >
                          Plan
                        </FieldLabel>
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger
                            id="grant-plan"
                            aria-invalid={fieldState.invalid || undefined}
                            className={MODAL_SELECT_CLASS}
                          >
                            <SelectValue placeholder="Select plan" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              {plans.map((p) => (
                                <SelectItem key={p.id} value={p.id}>
                                  {p.name}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                        <FieldError errors={[fieldState.error]} />
                      </Field>
                    )}
                  />

                  <Controller
                    control={grantForm.control}
                    name="billingCycle"
                    render={({ field }) => (
                      <Field>
                        <FieldLabel
                          htmlFor="grant-cycle"
                          className="text-sm font-extrabold"
                        >
                          Duration
                        </FieldLabel>
                        <Select
                          value={field.value}
                          onValueChange={field.onChange}
                        >
                          <SelectTrigger
                            id="grant-cycle"
                            className={MODAL_SELECT_CLASS}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectItem value="MONTHLY">
                                Monthly (30d)
                              </SelectItem>
                              <SelectItem value="QUARTERLY">
                                Quarterly (90d)
                              </SelectItem>
                              <SelectItem value="SEMI_ANNUAL">
                                6 Months (180d)
                              </SelectItem>
                              <SelectItem value="YEARLY">
                                Yearly (365d)
                              </SelectItem>
                              <SelectItem value="LIFETIME">Lifetime</SelectItem>
                            </SelectGroup>
                          </SelectContent>
                        </Select>
                      </Field>
                    )}
                  />
                </div>

                <Field
                  data-invalid={
                    Boolean(grantForm.formState.errors.notes) || undefined
                  }
                >
                  <FieldLabel
                    htmlFor="grant-notes"
                    className="text-sm font-extrabold"
                  >
                    Audit Note
                  </FieldLabel>
                  <Textarea
                    id="grant-notes"
                    rows={2}
                    placeholder="e.g. Scholarship or support grant"
                    aria-invalid={
                      Boolean(grantForm.formState.errors.notes) || undefined
                    }
                    className={MODAL_TEXTAREA_CLASS}
                    {...grantForm.register("notes")}
                  />
                  <FieldError errors={[grantForm.formState.errors.notes]} />
                </Field>
              </FieldGroup>

              <Button
                type="submit"
                size="sm"
                className="h-11 rounded-md px-5 text-sm font-extrabold sm:text-base"
                disabled={grantMutation.isPending}
              >
                {grantMutation.isPending && (
                  <Spinner data-icon="inline-start" />
                )}
                Grant Plan Now
              </Button>
            </form>
          </section>

          <section className="flex min-w-0 flex-col gap-4 border-t border-border/75 pt-5">
            <h3 className="font-display text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
              Recent Direct Grants
            </h3>

            <div className="flex min-w-0 flex-col gap-3">
              <FilterToolbar aria-label="Filter direct grants">
                <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:items-center">
                  <FilterSearchInput
                    value={grantSearch}
                    onChange={setGrantSearch}
                    placeholder="Search granted student, email, plan, or invoice..."
                    ariaLabel="Search direct grants"
                  />

                  <FilterPopover
                    open={grantPopoverOpen}
                    onOpenChange={setGrantPopoverOpen}
                    activeCount={grantPopoverCount}
                    title="Filter Grants"
                    onClear={() => setGrantCycleFilter("ALL")}
                  >
                    <FilterField label="Billing Cycle">
                      <Select
                        value={grantCycleFilter}
                        onValueChange={setGrantCycleFilter}
                      >
                        <SelectTrigger
                          aria-label="Filter grants by cycle"
                          className="h-10 w-full rounded-md border-border bg-surface-elevated px-3 text-sm font-bold text-foreground"
                        >
                          <SelectValue placeholder="All Cycles" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="ALL">All Cycles</SelectItem>
                            {(
                              Object.entries(BILLING_CYCLE_META) as Array<
                                [BillingCycle, { label: string }]
                              >
                            ).map(([key, meta]) => (
                              <SelectItem key={key} value={key}>
                                {meta.label}
                              </SelectItem>
                            ))}
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </FilterField>
                  </FilterPopover>
                </div>
              </FilterToolbar>

              <FilterChipsRow
                chips={grantChips}
                onResetAll={resetGrantFilters}
              />
            </div>

            {grantsLoading ? (
              <Skeleton className="h-40 w-full rounded-lg bg-surface-elevated" />
            ) : recentGrants.length === 0 ? (
              <div className="rounded-lg border border-border bg-surface-elevated p-6 shadow-2xs">
                <Empty className="py-4">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <Gift aria-hidden="true" />
                    </EmptyMedia>
                    <EmptyTitle>No direct grants found</EmptyTitle>
                    <EmptyDescription>
                      Complimentary admin grants will appear here once issued.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-border bg-surface-elevated shadow-2xs">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="h-12 px-4 text-sm font-extrabold">
                        Invoice
                      </TableHead>
                      <TableHead className="h-12 px-4 text-sm font-extrabold">
                        Student
                      </TableHead>
                      <TableHead className="h-12 px-4 text-sm font-extrabold">
                        Plan
                      </TableHead>
                      <TableHead className="h-12 px-4 text-sm font-extrabold">
                        Cycle
                      </TableHead>
                      <TableHead className="h-12 px-4 text-right text-sm font-extrabold">
                        Granted On
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentGrants.map((grant) => (
                      <TableRow key={grant.id}>
                        <TableCell className="px-4 py-3.5 font-mono text-sm font-extrabold text-foreground">
                          {grant.invoiceNumber}
                        </TableCell>
                        <TableCell className="px-4 py-3.5">
                          <div className="flex flex-col gap-0.5">
                            <span className="text-sm font-extrabold text-foreground sm:text-base">
                              {grant.userName || "Student"}
                            </span>
                            <span className="text-sm font-semibold text-muted-foreground">
                              {grant.userEmail}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-sm font-extrabold text-foreground sm:text-base">
                          {grant.planName}
                        </TableCell>
                        <TableCell className="px-4 py-3.5">
                          <Badge
                            variant="outline"
                            className="rounded-sm px-2.5 py-0.5 text-xs font-extrabold sm:text-sm"
                          >
                            {BILLING_CYCLE_META[grant.billingCycle].label}
                          </Badge>
                        </TableCell>
                        <TableCell className="px-4 py-3.5 text-right text-sm font-bold text-muted-foreground tabular-nums sm:text-base">
                          {formatDateShort(grant.createdAtMs)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Approve Confirmation */}
      <AlertDialog
        open={Boolean(approveTarget)}
        onOpenChange={(open) => {
          if (!open) setApproveTarget(null)
        }}
      >
        <AlertDialogContent className="rounded-lg">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              Approve MFS Payment?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm font-semibold sm:text-base">
              Confirm{" "}
              <strong>
                {formatBdtFromPaisa(approveTarget?.finalAmountPaisa ?? 0)}
              </strong>{" "}
              via{" "}
              <strong>
                {approveTarget
                  ? PAYMENT_METHOD_LABELS[approveTarget.paymentMethod]
                  : ""}
              </strong>{" "}
              (TrxID: <strong>{approveTarget?.transactionId ?? "N/A"}</strong>)
              for <strong>{approveTarget?.userEmail}</strong>. This activates{" "}
              <strong>{approveTarget?.planName}</strong> immediately.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="h-10 rounded-md px-4 text-sm font-extrabold">
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              className="h-10 rounded-md px-4 text-sm font-extrabold"
              onClick={() => {
                if (!approveTarget) return
                reviewMutation.mutate({
                  orderId: approveTarget.id,
                  decision: "APPROVE",
                })
              }}
              disabled={reviewMutation.isPending}
            >
              {reviewMutation.isPending && <Spinner data-icon="inline-start" />}
              Approve &amp; Activate
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reject / Refund Dialog */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open) setRejectTarget(null)
        }}
      >
        <DialogContent className="rounded-lg sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              {rejectTarget?.mode === "REFUND"
                ? "Refund Paid Order"
                : "Reject Payment Order"}
            </DialogTitle>
            <DialogDescription className="text-sm font-semibold sm:text-base">
              {rejectTarget?.order.invoiceNumber} ·{" "}
              {rejectTarget?.order.userEmail}
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={orderDecisionForm.handleSubmit((values) => {
              if (!rejectTarget) return
              reviewMutation.mutate({
                orderId: rejectTarget.order.id,
                decision: rejectTarget.mode,
                rejectionReason: values.rejectionReason.trim(),
              })
            })}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup>
              <Field
                data-invalid={
                  Boolean(
                    orderDecisionForm.formState.errors.rejectionReason
                  ) || undefined
                }
              >
                <FieldLabel
                  htmlFor="reject-reason"
                  className="text-sm font-extrabold"
                >
                  Reason
                </FieldLabel>
                <Textarea
                  id="reject-reason"
                  rows={3}
                  placeholder="Enter a clear reason for the student"
                  aria-invalid={
                    Boolean(
                      orderDecisionForm.formState.errors.rejectionReason
                    ) || undefined
                  }
                  className={MODAL_TEXTAREA_CLASS}
                  {...orderDecisionForm.register("rejectionReason")}
                />
                <FieldError
                  errors={[orderDecisionForm.formState.errors.rejectionReason]}
                />
              </Field>
            </FieldGroup>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 rounded-md px-4 text-sm font-extrabold"
                onClick={() => setRejectTarget(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                size="sm"
                className="h-10 rounded-md px-4 text-sm font-extrabold"
                disabled={reviewMutation.isPending}
              >
                {reviewMutation.isPending && (
                  <Spinner data-icon="inline-start" />
                )}
                {rejectTarget?.mode === "REFUND" ? "Confirm Refund" : "Reject"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create / Edit Plan Dialog */}
      <Dialog open={createPlanOpen} onOpenChange={setCreatePlanOpen}>
        <DialogContent className="max-h-11/12 overflow-y-auto rounded-lg sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              {editingPlan ? `Edit ${editingPlan.name}` : "Create Plan"}
            </DialogTitle>
            <DialogDescription className="text-sm font-semibold sm:text-base">
              Leave daily limit inputs blank for unlimited access.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={planForm.handleSubmit((values) =>
              savePlanMutation.mutate(values)
            )}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup className="gap-4">
              {!editingPlan && (
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Controller
                    control={planForm.control}
                    name="code"
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid || undefined}>
                        <FieldLabel
                          htmlFor="plan-code"
                          className="text-sm font-extrabold"
                        >
                          Code
                        </FieldLabel>
                        <Input
                          id="plan-code"
                          placeholder="PRO_PLUS"
                          value={field.value}
                          onChange={(e) =>
                            field.onChange(e.target.value.toUpperCase())
                          }
                          aria-invalid={fieldState.invalid || undefined}
                          className={MODAL_INPUT_CLASS}
                        />
                        <FieldError errors={[fieldState.error]} />
                      </Field>
                    )}
                  />
                  <Controller
                    control={planForm.control}
                    name="slug"
                    render={({ field, fieldState }) => (
                      <Field data-invalid={fieldState.invalid || undefined}>
                        <FieldLabel
                          htmlFor="plan-slug"
                          className="text-sm font-extrabold"
                        >
                          Slug
                        </FieldLabel>
                        <Input
                          id="plan-slug"
                          placeholder="pro-plus"
                          value={field.value}
                          onChange={(e) =>
                            field.onChange(e.target.value.toLowerCase())
                          }
                          aria-invalid={fieldState.invalid || undefined}
                          className={MODAL_INPUT_CLASS}
                        />
                        <FieldError errors={[fieldState.error]} />
                      </Field>
                    )}
                  />
                </div>
              )}

              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field
                  data-invalid={
                    Boolean(planForm.formState.errors.name) || undefined
                  }
                >
                  <FieldLabel
                    htmlFor="plan-name"
                    className="text-sm font-extrabold"
                  >
                    Name
                  </FieldLabel>
                  <Input
                    id="plan-name"
                    aria-invalid={
                      Boolean(planForm.formState.errors.name) || undefined
                    }
                    className={MODAL_INPUT_CLASS}
                    {...planForm.register("name")}
                  />
                  <FieldError errors={[planForm.formState.errors.name]} />
                </Field>
                <Controller
                  control={planForm.control}
                  name="tier"
                  render={({ field }) => (
                    <Field>
                      <FieldLabel
                        htmlFor="plan-tier"
                        className="text-sm font-extrabold"
                      >
                        Tier
                      </FieldLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <SelectTrigger
                          id="plan-tier"
                          className={MODAL_SELECT_CLASS}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="FREE">FREE</SelectItem>
                            <SelectItem value="PRO">PRO</SelectItem>
                            <SelectItem value="ULTIMATE">ULTIMATE</SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                  )}
                />
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2">
                <Field
                  data-invalid={
                    Boolean(planForm.formState.errors.tagline) || undefined
                  }
                >
                  <FieldLabel
                    htmlFor="plan-tagline"
                    className="text-sm font-extrabold"
                  >
                    Tagline
                  </FieldLabel>
                  <Input
                    id="plan-tagline"
                    aria-invalid={
                      Boolean(planForm.formState.errors.tagline) || undefined
                    }
                    className={MODAL_INPUT_CLASS}
                    {...planForm.register("tagline")}
                  />
                  <FieldError errors={[planForm.formState.errors.tagline]} />
                </Field>
                <Field>
                  <FieldLabel
                    htmlFor="plan-badge"
                    className="text-sm font-extrabold"
                  >
                    Badge
                  </FieldLabel>
                  <Input
                    id="plan-badge"
                    placeholder="সবচেয়ে জনপ্রিয়"
                    className={MODAL_INPUT_CLASS}
                    {...planForm.register("badgeText")}
                  />
                </Field>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-4">
                {(
                  [
                    { id: "p-mo", name: "monthlyTaka", label: "Monthly (৳)" },
                    {
                      id: "p-q",
                      name: "quarterlyTaka",
                      label: "Quarterly (৳)",
                    },
                    {
                      id: "p-sa",
                      name: "semiAnnualTaka",
                      label: "6 Months (৳)",
                    },
                    { id: "p-yr", name: "yearlyTaka", label: "Yearly (৳)" },
                    {
                      id: "p-lt",
                      name: "lifetimeTaka",
                      label: "Lifetime (৳)",
                    },
                  ] as const
                ).map((priceField) => (
                  <Field
                    key={priceField.name}
                    data-invalid={
                      Boolean(planForm.formState.errors[priceField.name]) ||
                      undefined
                    }
                  >
                    <FieldLabel
                      htmlFor={priceField.id}
                      className="text-sm font-extrabold"
                    >
                      {priceField.label}
                    </FieldLabel>
                    <Input
                      id={priceField.id}
                      type="number"
                      min="0"
                      aria-invalid={
                        Boolean(planForm.formState.errors[priceField.name]) ||
                        undefined
                      }
                      className={MODAL_INPUT_CLASS}
                      {...planForm.register(priceField.name)}
                    />
                    <FieldError
                      errors={[planForm.formState.errors[priceField.name]]}
                    />
                  </Field>
                ))}
              </div>

              <div className="grid gap-3.5 sm:grid-cols-3">
                {(
                  [
                    {
                      id: "l-exam",
                      name: "dailyExamLimit",
                      label: "Daily Exams",
                    },
                    {
                      id: "l-ai",
                      name: "dailyAiTutorLimit",
                      label: "Daily AI",
                    },
                    {
                      id: "l-ch",
                      name: "maxFriendChallengesPerDay",
                      label: "Daily Battles",
                    },
                  ] as const
                ).map((limField) => (
                  <Field
                    key={limField.name}
                    data-invalid={
                      Boolean(planForm.formState.errors[limField.name]) ||
                      undefined
                    }
                  >
                    <FieldLabel
                      htmlFor={limField.id}
                      className="text-sm font-extrabold"
                    >
                      {limField.label}
                    </FieldLabel>
                    <Input
                      id={limField.id}
                      type="number"
                      min="0"
                      placeholder="Unlimited"
                      aria-invalid={
                        Boolean(planForm.formState.errors[limField.name]) ||
                        undefined
                      }
                      className={MODAL_INPUT_CLASS}
                      {...planForm.register(limField.name)}
                    />
                    <FieldError
                      errors={[planForm.formState.errors[limField.name]]}
                    />
                  </Field>
                ))}
              </div>

              <div className="grid gap-3 rounded-md border border-border bg-muted/35 p-4 sm:grid-cols-2">
                {(
                  [
                    {
                      key: "canAccessPremiumQuestionBank",
                      label: "Premium Question Bank",
                    },
                    {
                      key: "canAccessDetailedAnalytics",
                      label: "Detailed Analytics",
                    },
                    { key: "adFree", label: "Ad-Free Mode" },
                    {
                      key: "canAccessPrioritySupport",
                      label: "Priority Support",
                    },
                    { key: "isPopular", label: "Highlight Popular" },
                  ] as const
                ).map((flag) => (
                  <Controller
                    key={flag.key}
                    control={planForm.control}
                    name={flag.key}
                    render={({ field }) => (
                      <label className="flex items-center justify-between gap-2 text-sm font-bold text-foreground sm:text-base">
                        <span>{flag.label}</span>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </label>
                    )}
                  />
                ))}
              </div>

              <Field>
                <FieldLabel
                  htmlFor="plan-features"
                  className="text-sm font-extrabold"
                >
                  Features (one per line)
                </FieldLabel>
                <Textarea
                  id="plan-features"
                  rows={4}
                  className={MODAL_TEXTAREA_CLASS}
                  {...planForm.register("featuresText")}
                />
              </Field>
            </FieldGroup>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 rounded-md px-4 text-sm font-extrabold"
                onClick={() => setCreatePlanOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-10 rounded-md px-4 text-sm font-extrabold"
                disabled={savePlanMutation.isPending}
              >
                {savePlanMutation.isPending && (
                  <Spinner data-icon="inline-start" />
                )}
                {editingPlan ? "Save Changes" : "Create Plan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create Coupon Dialog */}
      <Dialog open={couponOpen} onOpenChange={setCouponOpen}>
        <DialogContent className="rounded-lg sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              New Promo Coupon
            </DialogTitle>
            <DialogDescription className="text-sm font-semibold sm:text-base">
              Validated and redeemed atomically on the server.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={couponForm.handleSubmit((values) =>
              createCouponMutation.mutate(values)
            )}
            noValidate
            className="flex flex-col gap-4"
          >
            <FieldGroup className="gap-4">
              <div className="grid gap-3.5 sm:grid-cols-2">
                <Controller
                  control={couponForm.control}
                  name="code"
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid || undefined}>
                      <FieldLabel
                        htmlFor="c-code"
                        className="text-sm font-extrabold"
                      >
                        Code
                      </FieldLabel>
                      <Input
                        id="c-code"
                        placeholder="EID2026"
                        value={field.value}
                        onChange={(e) =>
                          field.onChange(e.target.value.toUpperCase())
                        }
                        aria-invalid={fieldState.invalid || undefined}
                        className={cn(MODAL_INPUT_CLASS, "font-mono")}
                      />
                      <FieldError errors={[fieldState.error]} />
                    </Field>
                  )}
                />
                <Controller
                  control={couponForm.control}
                  name="discountType"
                  render={({ field }) => (
                    <Field>
                      <FieldLabel
                        htmlFor="c-type"
                        className="text-sm font-extrabold"
                      >
                        Type
                      </FieldLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <SelectTrigger
                          id="c-type"
                          className={MODAL_SELECT_CLASS}
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectGroup>
                            <SelectItem value="PERCENT">
                              Percentage (%)
                            </SelectItem>
                            <SelectItem value="FIXED_PAISA">
                              Fixed Taka (৳)
                            </SelectItem>
                          </SelectGroup>
                        </SelectContent>
                      </Select>
                    </Field>
                  )}
                />
              </div>

              <Field
                data-invalid={
                  Boolean(couponForm.formState.errors.title) || undefined
                }
              >
                <FieldLabel
                  htmlFor="c-title"
                  className="text-sm font-extrabold"
                >
                  Title
                </FieldLabel>
                <Input
                  id="c-title"
                  placeholder="ঈদ স্পেশাল ২০% ডিসকাউন্ট"
                  aria-invalid={
                    Boolean(couponForm.formState.errors.title) || undefined
                  }
                  className={MODAL_INPUT_CLASS}
                  {...couponForm.register("title")}
                />
                <FieldError errors={[couponForm.formState.errors.title]} />
              </Field>

              <div className="grid gap-3.5 sm:grid-cols-3">
                <Field
                  data-invalid={
                    Boolean(couponForm.formState.errors.discountValue) ||
                    undefined
                  }
                >
                  <FieldLabel
                    htmlFor="c-val"
                    className="text-sm font-extrabold"
                  >
                    {watchedCouponType === "PERCENT"
                      ? "Percent (%)"
                      : "Amount (৳)"}
                  </FieldLabel>
                  <Input
                    id="c-val"
                    type="number"
                    min="1"
                    max={watchedCouponType === "PERCENT" ? "100" : undefined}
                    aria-invalid={
                      Boolean(couponForm.formState.errors.discountValue) ||
                      undefined
                    }
                    className={MODAL_INPUT_CLASS}
                    {...couponForm.register("discountValue")}
                  />
                  <FieldError
                    errors={[couponForm.formState.errors.discountValue]}
                  />
                </Field>
                <Field
                  data-invalid={
                    Boolean(couponForm.formState.errors.minOrderTaka) ||
                    undefined
                  }
                >
                  <FieldLabel
                    htmlFor="c-min"
                    className="text-sm font-extrabold"
                  >
                    Min Order (৳)
                  </FieldLabel>
                  <Input
                    id="c-min"
                    type="number"
                    min="0"
                    aria-invalid={
                      Boolean(couponForm.formState.errors.minOrderTaka) ||
                      undefined
                    }
                    className={MODAL_INPUT_CLASS}
                    {...couponForm.register("minOrderTaka")}
                  />
                  <FieldError
                    errors={[couponForm.formState.errors.minOrderTaka]}
                  />
                </Field>
                <Field
                  data-invalid={
                    Boolean(couponForm.formState.errors.maxDiscountTaka) ||
                    undefined
                  }
                >
                  <FieldLabel
                    htmlFor="c-cap"
                    className="text-sm font-extrabold"
                  >
                    Max Cap (৳)
                  </FieldLabel>
                  <Input
                    id="c-cap"
                    type="number"
                    min="1"
                    placeholder="No cap"
                    aria-invalid={
                      Boolean(couponForm.formState.errors.maxDiscountTaka) ||
                      undefined
                    }
                    className={MODAL_INPUT_CLASS}
                    {...couponForm.register("maxDiscountTaka")}
                  />
                  <FieldError
                    errors={[couponForm.formState.errors.maxDiscountTaka]}
                  />
                </Field>
              </div>

              <div className="grid gap-3.5 sm:grid-cols-3">
                <Field
                  data-invalid={
                    Boolean(couponForm.formState.errors.maxRedemptions) ||
                    undefined
                  }
                >
                  <FieldLabel
                    htmlFor="c-max"
                    className="text-sm font-extrabold"
                  >
                    Total Uses
                  </FieldLabel>
                  <Input
                    id="c-max"
                    type="number"
                    min="1"
                    placeholder="Unlimited"
                    aria-invalid={
                      Boolean(couponForm.formState.errors.maxRedemptions) ||
                      undefined
                    }
                    className={MODAL_INPUT_CLASS}
                    {...couponForm.register("maxRedemptions")}
                  />
                  <FieldError
                    errors={[couponForm.formState.errors.maxRedemptions]}
                  />
                </Field>
                <Field
                  data-invalid={
                    Boolean(couponForm.formState.errors.maxPerUser) || undefined
                  }
                >
                  <FieldLabel
                    htmlFor="c-user"
                    className="text-sm font-extrabold"
                  >
                    Per User
                  </FieldLabel>
                  <Input
                    id="c-user"
                    type="number"
                    min="1"
                    aria-invalid={
                      Boolean(couponForm.formState.errors.maxPerUser) ||
                      undefined
                    }
                    className={MODAL_INPUT_CLASS}
                    {...couponForm.register("maxPerUser")}
                  />
                  <FieldError
                    errors={[couponForm.formState.errors.maxPerUser]}
                  />
                </Field>
                <Field>
                  <FieldLabel
                    htmlFor="c-exp"
                    className="text-sm font-extrabold"
                  >
                    Expires
                  </FieldLabel>
                  <Input
                    id="c-exp"
                    type="date"
                    className={MODAL_INPUT_CLASS}
                    {...couponForm.register("expiresAt")}
                  />
                </Field>
              </div>
            </FieldGroup>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 rounded-md px-4 text-sm font-extrabold"
                onClick={() => setCouponOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                className="h-10 rounded-md px-4 text-sm font-extrabold"
                disabled={createCouponMutation.isPending}
              >
                {createCouponMutation.isPending && (
                  <Spinner data-icon="inline-start" />
                )}
                Create Coupon
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
