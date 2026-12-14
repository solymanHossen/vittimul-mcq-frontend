"use client"

import * as React from "react"
import { useState } from "react"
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
  PaymentOrderDto,
  PlanTier,
  PromoCouponDto,
  SubscriptionPlanDto,
} from "@/types/plans"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { StatCard } from "@/components/ui/stat-card"
import { SearchInput } from "@/components/ui/search-input"
import { PaginationBar } from "@/components/ui/pagination-bar"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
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
  FieldDescription,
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
  Receipt,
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

  // Payment list filters
  const [statusFilter, setStatusFilter] = useState("ALL")
  const [paymentSearch, setPaymentSearch] = useState("")
  const debouncedSearch = useDebouncedValue(paymentSearch, 300)
  const [paymentsPage, setPaymentsPage] = useResettablePage(
    `${statusFilter}:${debouncedSearch}`
  )

  // Approve / Reject / Refund modals
  const [approveTarget, setApproveTarget] = useState<PaymentOrderDto | null>(
    null
  )
  const [rejectTarget, setRejectTarget] = useState<{
    order: PaymentOrderDto
    mode: "REJECT" | "REFUND"
  } | null>(null)
  const [rejectReason, setRejectReason] = useState("")

  // Plan editor dialog
  const [editingPlan, setEditingPlan] = useState<SubscriptionPlanDto | null>(
    null
  )
  const [createPlanOpen, setCreatePlanOpen] = useState(false)
  const [planForm, setPlanForm] = useState({
    code: "",
    slug: "",
    name: "",
    tagline: "",
    tier: "PRO" as PlanTier,
    badgeText: "",
    monthlyTaka: "299",
    quarterlyTaka: "799",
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
  })

  // Coupon dialog
  const [couponOpen, setCouponOpen] = useState(false)
  const [couponForm, setCouponForm] = useState({
    code: "",
    title: "",
    discountType: "PERCENT" as CouponDiscountType,
    discountValue: "20",
    minOrderTaka: "0",
    maxDiscountTaka: "",
    maxRedemptions: "100",
    maxPerUser: "1",
    expiresAt: "",
  })

  // Direct Grant form
  const [grantForm, setGrantForm] = useState({
    userEmail: "",
    planId: "",
    billingCycle: "MONTHLY" as BillingCycle,
    notes: "",
  })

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
      setRejectReason("")
      invalidateBilling()
      toast.success(
        vars.decision === "APPROVE"
          ? "Payment approved and user subscription activated!"
          : vars.decision === "REJECT"
            ? "Payment order rejected."
            : "Payment refunded and subscription revoked."
      )
    },
    onError: (err) => {
      toast.error(
        err instanceof ApiError ? err.message : "Could not update payment order."
      )
    },
  })

  const savePlanMutation = useMutation({
    mutationFn: async () => {
      const features = planForm.featuresText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean)

      const shared = {
        name: planForm.name.trim(),
        tagline: planForm.tagline.trim(),
        tier: planForm.tier,
        badgeText: planForm.badgeText.trim() || null,
        monthlyPricePaisa: takaToPaisa(planForm.monthlyTaka),
        quarterlyPricePaisa: takaToPaisa(planForm.quarterlyTaka),
        yearlyPricePaisa: takaToPaisa(planForm.yearlyTaka),
        lifetimePricePaisa: takaToPaisa(planForm.lifetimeTaka),
        dailyExamLimit: parseOptionalInt(planForm.dailyExamLimit),
        dailyAiTutorLimit: parseOptionalInt(planForm.dailyAiTutorLimit),
        maxFriendChallengesPerDay: parseOptionalInt(
          planForm.maxFriendChallengesPerDay
        ),
        canAccessPremiumQuestionBank: planForm.canAccessPremiumQuestionBank,
        canAccessLiveModelTests: planForm.canAccessLiveModelTests,
        canAccessDetailedAnalytics: planForm.canAccessDetailedAnalytics,
        canAccessCustomDrills: planForm.canAccessCustomDrills,
        canAccessPrioritySupport: planForm.canAccessPrioritySupport,
        adFree: planForm.adFree,
        isPopular: planForm.isPopular,
        isActive: planForm.isActive,
        features: features.length > 0 ? features : ["Platform access"],
      }

      if (editingPlan) {
        return api.patch(`/admin/plans/${editingPlan.id}`, shared)
      }
      return api.post("/admin/plans", {
        ...shared,
        code: planForm.code.trim().toUpperCase(),
        slug: planForm.slug.trim().toLowerCase(),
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
    mutationFn: async () => {
      const discountValue =
        couponForm.discountType === "PERCENT"
          ? Math.round(Number(couponForm.discountValue))
          : takaToPaisa(couponForm.discountValue)

      return api.post("/admin/coupons", {
        code: couponForm.code.trim().toUpperCase(),
        title: couponForm.title.trim(),
        discountType: couponForm.discountType,
        discountValue,
        minOrderPaisa: takaToPaisa(couponForm.minOrderTaka),
        maxDiscountPaisa: couponForm.maxDiscountTaka.trim()
          ? takaToPaisa(couponForm.maxDiscountTaka)
          : null,
        maxRedemptions: parseOptionalInt(couponForm.maxRedemptions),
        maxPerUser: Math.max(1, Number(couponForm.maxPerUser) || 1),
        expiresAt: couponForm.expiresAt
          ? new Date(couponForm.expiresAt).toISOString()
          : null,
        isActive: true,
      })
    },
    onSuccess: () => {
      setCouponOpen(false)
      setCouponForm({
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
    mutationFn: async () =>
      api.post("/admin/subscriptions/grant", {
        userEmail: grantForm.userEmail.trim(),
        planId: grantForm.planId,
        billingCycle: grantForm.billingCycle,
        notes: grantForm.notes.trim() || undefined,
      }),
    onSuccess: () => {
      setGrantForm({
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
    setPlanForm({
      code: plan.code,
      slug: plan.slug,
      name: plan.name,
      tagline: plan.tagline,
      tier: plan.tier,
      badgeText: plan.badgeText ?? "",
      monthlyTaka: String(plan.monthlyPricePaisa / 100),
      quarterlyTaka: String(plan.quarterlyPricePaisa / 100),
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
    setPlanForm({
      code: "",
      slug: "",
      name: "",
      tagline: "",
      tier: "PRO",
      badgeText: "",
      monthlyTaka: "399",
      quarterlyTaka: "999",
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
  const plans = plansData?.plans ?? []
  const coupons = plansData?.coupons ?? []
  const orders = paymentsData?.orders ?? []
  const ordersPagination = paymentsData?.pagination

  if (plansError instanceof ApiError && plansError.statusCode === 403) {
    return (
      <Alert>
        <CreditCard />
        <AlertTitle>Administrator Access Required</AlertTitle>
        <AlertDescription>
          Subscription plans, promo codes, and MFS payment approvals are
          restricted to Administrator and Super Administrator accounts.
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {/* KPI Stat Cards */}
      {plansLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
          <Skeleton className="h-28 rounded-2xl" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Active Paid Subscribers"
            value={overview?.activePaidSubscribers ?? 0}
            icon={<Users className="size-4" aria-hidden="true" />}
          />
          <StatCard
            label="Total Verified Revenue"
            value={formatBdtFromPaisa(overview?.totalRevenuePaisa ?? 0)}
            icon={<TrendingUp className="size-4" aria-hidden="true" />}
          />
          <StatCard
            label="Pending MFS Reviews"
            value={overview?.pendingReviewOrders ?? 0}
            icon={<Clock className="size-4" aria-hidden="true" />}
          />
          <StatCard
            label="Active Promo Coupons"
            value={overview?.activeCouponsCount ?? 0}
            icon={<Tag className="size-4" aria-hidden="true" />}
          />
        </div>
      )}

      {/* Main Billing Tabs */}
      <Tabs defaultValue="orders" className="flex flex-col gap-5">
        <TabsList className="w-fit">
          <TabsTrigger value="orders">
            Payment Orders
            {(overview?.pendingReviewOrders ?? 0) > 0 && (
              <Badge variant="destructive" className="ml-1.5 text-[10px]">
                {overview?.pendingReviewOrders}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="plans">Plans & Quotas ({plans.length})</TabsTrigger>
          <TabsTrigger value="coupons">
            Promo Coupons ({coupons.length})
          </TabsTrigger>
          <TabsTrigger value="grant">Direct Grant</TabsTrigger>
        </TabsList>

        {/* 1. PAYMENT ORDERS & MFS VERIFICATION */}
        <TabsContent value="orders" className="flex flex-col gap-4">
          <Card>
            <CardHeader className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-col gap-1">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Receipt className="size-4 text-primary" aria-hidden="true" />
                  Payment Orders & MFS Verification Queue
                </CardTitle>
                <CardDescription>
                  Verify bKash, Nagad, and Rocket TrxIDs to atomically activate
                  student subscriptions.
                </CardDescription>
              </div>
              <SearchInput
                value={paymentSearch}
                onChange={(e) => setPaymentSearch(e.target.value)}
                placeholder="Search invoice, TrxID, phone, email..."
                className="w-full sm:w-72"
              />
            </CardHeader>

            <CardContent className="flex flex-col gap-4">
              <ToggleGroup
                type="single"
                variant="outline"
                value={statusFilter}
                onValueChange={(v) => {
                  if (v) setStatusFilter(v)
                }}
                className="flex flex-wrap justify-start"
              >
                <ToggleGroupItem value="ALL">All</ToggleGroupItem>
                <ToggleGroupItem value="UNDER_REVIEW">
                  Under Review
                </ToggleGroupItem>
                <ToggleGroupItem value="PAID">Paid</ToggleGroupItem>
                <ToggleGroupItem value="REJECTED">Rejected</ToggleGroupItem>
                <ToggleGroupItem value="REFUNDED">Refunded</ToggleGroupItem>
              </ToggleGroup>

              {paymentsLoading ? (
                <Skeleton className="h-56 w-full rounded-xl" />
              ) : orders.length === 0 ? (
                <Empty>
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <CreditCard />
                    </EmptyMedia>
                    <EmptyTitle>No matching payment orders</EmptyTitle>
                    <EmptyDescription>
                      Adjust your status filter or search term to inspect other
                      billing records.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <>
                  <div className="overflow-x-auto rounded-xl border border-border/70">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Invoice & Date</TableHead>
                          <TableHead>Student</TableHead>
                          <TableHead>Plan & Cycle</TableHead>
                          <TableHead>MFS / TrxID</TableHead>
                          <TableHead>Amount</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {orders.map((order) => {
                          const meta = ORDER_STATUS_LABELS[order.status]
                          const canReview =
                            order.status === "UNDER_REVIEW" ||
                            order.status === "PENDING"

                          return (
                            <TableRow key={order.id}>
                              <TableCell>
                                <div className="flex flex-col">
                                  <span className="font-mono text-xs font-medium">
                                    {order.invoiceNumber}
                                  </span>
                                  <span className="text-xs text-muted-foreground">
                                    {formatDateShort(order.createdAtMs)}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex flex-col">
                                  <span className="text-sm font-medium">
                                    {order.userName || "Student"}
                                  </span>
                                  <span className="text-xs text-muted-foreground">
                                    {order.userEmail}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex flex-col">
                                  <span className="text-sm font-medium">
                                    {order.planName}
                                  </span>
                                  <span className="text-xs text-muted-foreground">
                                    {BILLING_CYCLE_META[order.billingCycle].label}
                                    {order.couponCode
                                      ? ` · ${order.couponCode}`
                                      : ""}
                                  </span>
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex flex-col">
                                  <span className="text-xs font-medium">
                                    {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                                  </span>
                                  {order.transactionId && (
                                    <span className="font-mono text-xs text-foreground">
                                      {order.transactionId}
                                    </span>
                                  )}
                                  {order.senderNumber && (
                                    <span className="font-mono text-xs text-muted-foreground">
                                      {order.senderNumber}
                                    </span>
                                  )}
                                </div>
                              </TableCell>
                              <TableCell className="font-medium">
                                {formatBdtFromPaisa(order.finalAmountPaisa)}
                              </TableCell>
                              <TableCell>
                                <Badge variant={meta.variant}>{meta.label}</Badge>
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="flex items-center justify-end gap-1.5">
                                  {canReview && (
                                    <>
                                      <Button
                                        size="sm"
                                        onClick={() => setApproveTarget(order)}
                                      >
                                        <CheckCircle2 data-icon="inline-start" />
                                        Approve
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() => {
                                          setRejectReason("")
                                          setRejectTarget({
                                            order,
                                            mode: "REJECT",
                                          })
                                        }}
                                      >
                                        <XCircle data-icon="inline-start" />
                                        Reject
                                      </Button>
                                    </>
                                  )}
                                  {order.status === "PAID" && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => {
                                        setRejectReason("")
                                        setRejectTarget({
                                          order,
                                          mode: "REFUND",
                                        })
                                      }}
                                    >
                                      <RotateCcw data-icon="inline-start" />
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
            </CardContent>
          </Card>
        </TabsContent>

        {/* 2. PLANS & ENTITLEMENTS */}
        <TabsContent value="plans" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              Configure BDT pricing, daily usage quotas, and feature flags for
              every tier.
            </p>
            <Button onClick={openNewPlan}>
              <Plus data-icon="inline-start" />
              New Plan
            </Button>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            {plans.map((plan) => (
              <Card key={plan.id} className="flex flex-col justify-between">
                <CardHeader className="flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Crown className="size-4 text-primary" aria-hidden="true" />
                      {plan.name}
                    </CardTitle>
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
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge variant="secondary">{plan.code}</Badge>
                    <Badge variant="outline">{plan.tier}</Badge>
                    <Badge variant="outline">
                      {plan.activeSubscriberCount ?? 0} active
                    </Badge>
                  </div>
                  <CardDescription>{plan.tagline}</CardDescription>
                </CardHeader>

                <CardContent className="flex flex-col gap-3 text-sm">
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-border/60 bg-muted/30 p-3 text-xs">
                    <div>
                      Monthly:{" "}
                      <strong className="text-foreground">
                        {formatBdtFromPaisa(plan.monthlyPricePaisa)}
                      </strong>
                    </div>
                    <div>
                      Quarterly:{" "}
                      <strong className="text-foreground">
                        {formatBdtFromPaisa(plan.quarterlyPricePaisa)}
                      </strong>
                    </div>
                    <div>
                      Yearly:{" "}
                      <strong className="text-foreground">
                        {formatBdtFromPaisa(plan.yearlyPricePaisa)}
                      </strong>
                    </div>
                    <div>
                      Lifetime:{" "}
                      <strong className="text-foreground">
                        {formatBdtFromPaisa(plan.lifetimePricePaisa)}
                      </strong>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                    <span>• {formatLimitLabel(plan.dailyExamLimit, "Exams")}</span>
                    <span>
                      • {formatLimitLabel(plan.dailyAiTutorLimit, "AI Tutor")}
                    </span>
                    <span>
                      •{" "}
                      {formatLimitLabel(
                        plan.maxFriendChallengesPerDay,
                        "Challenges"
                      )}
                    </span>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2 w-full"
                    onClick={() => openEditPlan(plan)}
                  >
                    <Pencil data-icon="inline-start" />
                    Edit Pricing & Quotas
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* 3. PROMO COUPONS */}
        <TabsContent value="coupons" className="flex flex-col gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-3">
              <div className="flex flex-col gap-1">
                <CardTitle className="text-base">
                  Promo Codes & Scholarship Vouchers
                </CardTitle>
                <CardDescription>
                  Create percentage or fixed-Taka discounts with atomic
                  redemption caps.
                </CardDescription>
              </div>
              <Button onClick={() => setCouponOpen(true)}>
                <Plus data-icon="inline-start" />
                New Coupon
              </Button>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto rounded-xl border border-border/70">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead>Title</TableHead>
                      <TableHead>Discount</TableHead>
                      <TableHead>Usage</TableHead>
                      <TableHead>Expires</TableHead>
                      <TableHead className="text-right">Active</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {coupons.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="font-mono font-semibold">
                          {c.code}
                        </TableCell>
                        <TableCell>{c.title}</TableCell>
                        <TableCell>
                          {c.discountType === "PERCENT"
                            ? `${c.discountValue}%`
                            : formatBdtFromPaisa(c.discountValue)}
                          {c.minOrderPaisa > 0 && (
                            <span className="block text-xs text-muted-foreground">
                              Min {formatBdtFromPaisa(c.minOrderPaisa)}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-sm">
                          {c.redeemedCount} /{" "}
                          {c.maxRedemptions === null ? "∞" : c.maxRedemptions}
                          <span className="block text-xs text-muted-foreground">
                            Max {c.maxPerUser}/user
                          </span>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateShort(c.expiresAtMs)}
                        </TableCell>
                        <TableCell className="text-right">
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
            </CardContent>
          </Card>
        </TabsContent>

        {/* 4. DIRECT SUBSCRIPTION GRANT */}
        <TabsContent value="grant">
          <Card className="max-w-xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Gift className="size-4 text-primary" aria-hidden="true" />
                Grant Plan Directly to Student
              </CardTitle>
              <CardDescription>
                Assign Pro or Ultimate access directly for scholarships, support
                resolutions, or VIP testing. Every grant is recorded in the
                immutable audit log.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  grantMutation.mutate()
                }}
                className="flex flex-col gap-5"
              >
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="grant-email">Student Email</FieldLabel>
                    <Input
                      id="grant-email"
                      type="email"
                      placeholder="student@vittimul.com"
                      value={grantForm.userEmail}
                      onChange={(e) =>
                        setGrantForm((prev) => ({
                          ...prev,
                          userEmail: e.target.value,
                        }))
                      }
                      required
                    />
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="grant-plan">Target Plan</FieldLabel>
                    <Select
                      value={grantForm.planId}
                      onValueChange={(v) =>
                        setGrantForm((prev) => ({ ...prev, planId: v }))
                      }
                    >
                      <SelectTrigger id="grant-plan">
                        <SelectValue placeholder="Choose a plan" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {plans.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name} ({p.tier})
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="grant-cycle">
                      Duration / Billing Cycle
                    </FieldLabel>
                    <Select
                      value={grantForm.billingCycle}
                      onValueChange={(v) =>
                        setGrantForm((prev) => ({
                          ...prev,
                          billingCycle: v as BillingCycle,
                        }))
                      }
                    >
                      <SelectTrigger id="grant-cycle">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          <SelectItem value="MONTHLY">
                            Monthly (30 days)
                          </SelectItem>
                          <SelectItem value="QUARTERLY">
                            Quarterly (90 days)
                          </SelectItem>
                          <SelectItem value="YEARLY">
                            Yearly (365 days)
                          </SelectItem>
                          <SelectItem value="LIFETIME">
                            Lifetime (No Expiry)
                          </SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field>
                    <FieldLabel htmlFor="grant-notes">
                      Audit Reason / Note
                    </FieldLabel>
                    <Textarea
                      id="grant-notes"
                      rows={2}
                      placeholder="e.g., BCS Top Scorer scholarship award"
                      value={grantForm.notes}
                      onChange={(e) =>
                        setGrantForm((prev) => ({
                          ...prev,
                          notes: e.target.value,
                        }))
                      }
                    />
                  </Field>
                </FieldGroup>

                <Button
                  type="submit"
                  disabled={
                    grantMutation.isPending ||
                    !grantForm.userEmail.trim() ||
                    !grantForm.planId
                  }
                >
                  {grantMutation.isPending && (
                    <Spinner data-icon="inline-start" />
                  )}
                  Grant Subscription Now
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Approve Confirmation AlertDialog */}
      <AlertDialog
        open={Boolean(approveTarget)}
        onOpenChange={(open) => {
          if (!open) setApproveTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Approve MFS Payment & Activate?</AlertDialogTitle>
            <AlertDialogDescription>
              Confirm that you received{" "}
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
              from <strong>{approveTarget?.userEmail}</strong>. Approving will
              immediately activate{" "}
              <strong>{approveTarget?.planName}</strong>.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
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
              Confirm Approve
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
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {rejectTarget?.mode === "REFUND"
                ? "Refund Paid Order"
                : "Reject Payment Order"}
            </DialogTitle>
            <DialogDescription>
              Invoice {rejectTarget?.order.invoiceNumber} ·{" "}
              {rejectTarget?.order.userEmail}
            </DialogDescription>
          </DialogHeader>

          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="reject-reason">Reason</FieldLabel>
              <Textarea
                id="reject-reason"
                rows={3}
                placeholder={
                  rejectTarget?.mode === "REFUND"
                    ? "Describe why this order is being refunded..."
                    : "e.g., TrxID not found in bKash statement or amount mismatch"
                }
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
              />
              <FieldDescription>
                This reason will be shared with the student in their billing
                history.
              </FieldDescription>
            </Field>
          </FieldGroup>

          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={
                reviewMutation.isPending || rejectReason.trim().length < 4
              }
              onClick={() => {
                if (!rejectTarget) return
                reviewMutation.mutate({
                  orderId: rejectTarget.order.id,
                  decision: rejectTarget.mode,
                  rejectionReason: rejectReason.trim(),
                })
              }}
            >
              {reviewMutation.isPending && <Spinner data-icon="inline-start" />}
              {rejectTarget?.mode === "REFUND"
                ? "Confirm Refund"
                : "Reject Order"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Create / Edit Plan Dialog */}
      <Dialog open={createPlanOpen} onOpenChange={setCreatePlanOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editingPlan ? `Edit ${editingPlan.name}` : "Create New Plan"}
            </DialogTitle>
            <DialogDescription>
              Leave daily limit inputs blank for unlimited access.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              savePlanMutation.mutate()
            }}
            className="flex flex-col gap-5"
          >
            <FieldGroup>
              {!editingPlan && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field>
                    <FieldLabel htmlFor="plan-code">Plan Code</FieldLabel>
                    <Input
                      id="plan-code"
                      placeholder="PRO_PLUS"
                      value={planForm.code}
                      onChange={(e) =>
                        setPlanForm((p) => ({
                          ...p,
                          code: e.target.value.toUpperCase(),
                        }))
                      }
                      required
                    />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="plan-slug">URL Slug</FieldLabel>
                    <Input
                      id="plan-slug"
                      placeholder="pro-plus"
                      value={planForm.slug}
                      onChange={(e) =>
                        setPlanForm((p) => ({
                          ...p,
                          slug: e.target.value.toLowerCase(),
                        }))
                      }
                      required
                    />
                  </Field>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="plan-name">Plan Name</FieldLabel>
                  <Input
                    id="plan-name"
                    value={planForm.name}
                    onChange={(e) =>
                      setPlanForm((p) => ({ ...p, name: e.target.value }))
                    }
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="plan-tier">Tier</FieldLabel>
                  <Select
                    value={planForm.tier}
                    onValueChange={(v) =>
                      setPlanForm((p) => ({ ...p, tier: v as PlanTier }))
                    }
                  >
                    <SelectTrigger id="plan-tier">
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
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="plan-tagline">Tagline</FieldLabel>
                  <Input
                    id="plan-tagline"
                    value={planForm.tagline}
                    onChange={(e) =>
                      setPlanForm((p) => ({ ...p, tagline: e.target.value }))
                    }
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="plan-badge">Badge Label</FieldLabel>
                  <Input
                    id="plan-badge"
                    placeholder="সবচেয়ে জনপ্রিয়"
                    value={planForm.badgeText}
                    onChange={(e) =>
                      setPlanForm((p) => ({ ...p, badgeText: e.target.value }))
                    }
                  />
                </Field>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <Field>
                  <FieldLabel htmlFor="p-mo">Monthly (৳)</FieldLabel>
                  <Input
                    id="p-mo"
                    type="number"
                    min="0"
                    value={planForm.monthlyTaka}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        monthlyTaka: e.target.value,
                      }))
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="p-q">Quarterly (৳)</FieldLabel>
                  <Input
                    id="p-q"
                    type="number"
                    min="0"
                    value={planForm.quarterlyTaka}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        quarterlyTaka: e.target.value,
                      }))
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="p-yr">Yearly (৳)</FieldLabel>
                  <Input
                    id="p-yr"
                    type="number"
                    min="0"
                    value={planForm.yearlyTaka}
                    onChange={(e) =>
                      setPlanForm((p) => ({ ...p, yearlyTaka: e.target.value }))
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="p-lt">Lifetime (৳)</FieldLabel>
                  <Input
                    id="p-lt"
                    type="number"
                    min="0"
                    value={planForm.lifetimeTaka}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        lifetimeTaka: e.target.value,
                      }))
                    }
                  />
                </Field>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <Field>
                  <FieldLabel htmlFor="l-exam">Daily Exam Limit</FieldLabel>
                  <Input
                    id="l-exam"
                    type="number"
                    min="0"
                    placeholder="Unlimited"
                    value={planForm.dailyExamLimit}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        dailyExamLimit: e.target.value,
                      }))
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="l-ai">Daily AI Limit</FieldLabel>
                  <Input
                    id="l-ai"
                    type="number"
                    min="0"
                    placeholder="Unlimited"
                    value={planForm.dailyAiTutorLimit}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        dailyAiTutorLimit: e.target.value,
                      }))
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="l-ch">Daily Challenges</FieldLabel>
                  <Input
                    id="l-ch"
                    type="number"
                    min="0"
                    placeholder="Unlimited"
                    value={planForm.maxFriendChallengesPerDay}
                    onChange={(e) =>
                      setPlanForm((p) => ({
                        ...p,
                        maxFriendChallengesPerDay: e.target.value,
                      }))
                    }
                  />
                </Field>
              </div>

              <div className="grid gap-3 rounded-xl border border-border/60 p-3 sm:grid-cols-2">
                {[
                  {
                    key: "canAccessPremiumQuestionBank" as const,
                    label: "Premium Question Bank",
                  },
                  {
                    key: "canAccessDetailedAnalytics" as const,
                    label: "Detailed Analytics",
                  },
                  { key: "adFree" as const, label: "Ad-Free Mode" },
                  {
                    key: "canAccessPrioritySupport" as const,
                    label: "Priority Support",
                  },
                  { key: "isPopular" as const, label: "Highlight as Popular" },
                ].map((flag) => (
                  <label
                    key={flag.key}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <span>{flag.label}</span>
                    <Switch
                      checked={planForm[flag.key]}
                      onCheckedChange={(checked) =>
                        setPlanForm((p) => ({ ...p, [flag.key]: checked }))
                      }
                    />
                  </label>
                ))}
              </div>

              <Field>
                <FieldLabel htmlFor="plan-features">
                  Feature Bullets (one per line)
                </FieldLabel>
                <Textarea
                  id="plan-features"
                  rows={4}
                  value={planForm.featuresText}
                  onChange={(e) =>
                    setPlanForm((p) => ({
                      ...p,
                      featuresText: e.target.value,
                    }))
                  }
                />
              </Field>
            </FieldGroup>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreatePlanOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savePlanMutation.isPending}>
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
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Create Promo Coupon</DialogTitle>
            <DialogDescription>
              Promo discounts and redemption limits are enforced atomically on
              the server.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              createCouponMutation.mutate()
            }}
            className="flex flex-col gap-5"
          >
            <FieldGroup>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="c-code">Coupon Code</FieldLabel>
                  <Input
                    id="c-code"
                    placeholder="EID2026"
                    value={couponForm.code}
                    onChange={(e) =>
                      setCouponForm((c) => ({
                        ...c,
                        code: e.target.value.toUpperCase(),
                      }))
                    }
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="c-type">Discount Type</FieldLabel>
                  <Select
                    value={couponForm.discountType}
                    onValueChange={(v) =>
                      setCouponForm((c) => ({
                        ...c,
                        discountType: v as CouponDiscountType,
                      }))
                    }
                  >
                    <SelectTrigger id="c-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="PERCENT">Percentage (%)</SelectItem>
                        <SelectItem value="FIXED_PAISA">
                          Fixed Taka (৳)
                        </SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              <Field>
                <FieldLabel htmlFor="c-title">Campaign Title</FieldLabel>
                <Input
                  id="c-title"
                  placeholder="ঈদ স্পেশাল ২০% ডিসকাউন্ট"
                  value={couponForm.title}
                  onChange={(e) =>
                    setCouponForm((c) => ({ ...c, title: e.target.value }))
                  }
                  required
                />
              </Field>

              <div className="grid gap-4 sm:grid-cols-3">
                <Field>
                  <FieldLabel htmlFor="c-val">
                    {couponForm.discountType === "PERCENT"
                      ? "Percent (%)"
                      : "Amount (৳)"}
                  </FieldLabel>
                  <Input
                    id="c-val"
                    type="number"
                    min="1"
                    max={couponForm.discountType === "PERCENT" ? "100" : undefined}
                    value={couponForm.discountValue}
                    onChange={(e) =>
                      setCouponForm((c) => ({
                        ...c,
                        discountValue: e.target.value,
                      }))
                    }
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="c-min">Min Order (৳)</FieldLabel>
                  <Input
                    id="c-min"
                    type="number"
                    min="0"
                    value={couponForm.minOrderTaka}
                    onChange={(e) =>
                      setCouponForm((c) => ({
                        ...c,
                        minOrderTaka: e.target.value,
                      }))
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="c-cap">Max Discount (৳)</FieldLabel>
                  <Input
                    id="c-cap"
                    type="number"
                    min="1"
                    placeholder="No cap"
                    value={couponForm.maxDiscountTaka}
                    onChange={(e) =>
                      setCouponForm((c) => ({
                        ...c,
                        maxDiscountTaka: e.target.value,
                      }))
                    }
                  />
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Field>
                  <FieldLabel htmlFor="c-max">Max Total Uses</FieldLabel>
                  <Input
                    id="c-max"
                    type="number"
                    min="1"
                    placeholder="Unlimited"
                    value={couponForm.maxRedemptions}
                    onChange={(e) =>
                      setCouponForm((c) => ({
                        ...c,
                        maxRedemptions: e.target.value,
                      }))
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="c-user">Per User Limit</FieldLabel>
                  <Input
                    id="c-user"
                    type="number"
                    min="1"
                    value={couponForm.maxPerUser}
                    onChange={(e) =>
                      setCouponForm((c) => ({
                        ...c,
                        maxPerUser: e.target.value,
                      }))
                    }
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="c-exp">Expires On</FieldLabel>
                  <Input
                    id="c-exp"
                    type="date"
                    value={couponForm.expiresAt}
                    onChange={(e) =>
                      setCouponForm((c) => ({
                        ...c,
                        expiresAt: e.target.value,
                      }))
                    }
                  />
                </Field>
              </div>
            </FieldGroup>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCouponOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={createCouponMutation.isPending}>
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
