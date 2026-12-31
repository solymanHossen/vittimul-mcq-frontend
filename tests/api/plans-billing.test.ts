import { describe, it, expect, beforeEach, afterEach } from "vitest"
import { NextRequest } from "next/server"
import { POST as loginPost } from "@/app/api/v1/auth/login/route"
import { GET as plansGet } from "@/app/api/v1/plans/route"
import { POST as quotePost } from "@/app/api/v1/plans/quote/route"
import { POST as checkoutPost } from "@/app/api/v1/plans/checkout/route"
import { GET as subscriptionGet } from "@/app/api/v1/plans/subscription/route"
import { POST as cancelPost } from "@/app/api/v1/plans/subscription/cancel/route"
import { POST as webhookPost } from "@/app/api/v1/plans/webhook/route"
import {
  GET as adminPlansGet,
  POST as adminPlansPost,
} from "@/app/api/v1/admin/plans/route"
import { PATCH as adminPlanPatch } from "@/app/api/v1/admin/plans/[planId]/route"
import { POST as adminCouponPost } from "@/app/api/v1/admin/coupons/route"
import { GET as adminPaymentsGet } from "@/app/api/v1/admin/payments/route"
import { PATCH as adminPaymentPatch } from "@/app/api/v1/admin/payments/[orderId]/route"
import { POST as adminGrantPost } from "@/app/api/v1/admin/subscriptions/grant/route"
import { POST as aiTutorPost } from "@/app/api/v1/ai-tutor/route"
import { db } from "@/lib/server/db"
import { verifyAccessToken } from "@/lib/server/jwt"
import { resetPlatformState } from "@/lib/server/platform-store"
import { resetRateLimiter } from "@/lib/server/rate-limit"
import {
  resetPlanState,
  setMemoryUsageOverride,
  signWebhookPayload,
} from "@/lib/server/plan-service"

async function loginAs(
  email: string,
  password: string
): Promise<{ token: string; userId: string }> {
  const res = await loginPost(
    new NextRequest("http://localhost:3006/api/v1/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    })
  )
  const body = await res.json()
  return {
    token: body.data.accessToken as string,
    userId: body.data.user.id as string,
  }
}

describe("Subscription Plans, Bangladeshi MFS Checkout & Billing Security Suite", () => {
  let studentToken: string
  let studentUserId: string
  let adminToken: string
  const originalWebhookSecret = process.env.PAYMENT_WEBHOOK_SECRET

  beforeEach(async () => {
    resetRateLimiter()
    await db.reset({ seed: true })
    resetPlatformState()
    resetPlanState()
    process.env.PAYMENT_WEBHOOK_SECRET = "test-webhook-signing-secret-32chars!!"

    const student = await loginAs("student@vittimul.com", "Student123!")
    studentToken = student.token
    studentUserId = student.userId
    adminToken = (await loginAs("admin@vittimul.com", "Admin123!")).token
  })

  afterEach(() => {
    if (originalWebhookSecret === undefined) {
      delete process.env.PAYMENT_WEBHOOK_SECRET
    } else {
      process.env.PAYMENT_WEBHOOK_SECRET = originalWebhookSecret
    }
  })

  it("rejects checkout and quotes immediately after a device session is revoked", async () => {
    const payload = await verifyAccessToken(studentToken)
    expect(payload?.sid).toBeTruthy()
    await db.refreshTokens.revokeFamily(payload!.sid!)
    for (const handler of [quotePost, checkoutPost]) {
      const response = await handler(
        new NextRequest("http://localhost:3006/api/v1/plans/checkout", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${studentToken}`,
          },
          body: JSON.stringify({
            planId: "plan_pro",
            billingCycle: "YEARLY",
            paymentMethod: "PROMO_FULL",
          }),
        })
      )
      expect(response.status).toBe(401)
    }
  })

  it("rejects changed totals and mismatched idempotency replays", async () => {
    const submit = (payload: Record<string, unknown>, token = studentToken) =>
      checkoutPost(
        new NextRequest("http://localhost:3006/api/v1/plans/checkout", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        })
      )
    const payload = {
      planId: "plan_pro",
      billingCycle: "MONTHLY",
      paymentMethod: "PROMO_FULL",
      couponCode: "SCHOLAR100",
      idempotencyKey: "secure_checkout_attempt_001",
      expectedAmountPaisa: 0,
    }
    const changed = await submit({ ...payload, expectedAmountPaisa: 100 })
    expect(changed.status).toBe(409)
    expect((await changed.json()).code).toBe("PRICE_CHANGED")
    expect((await submit(payload)).status).toBe(201)
    expect((await submit(payload)).status).toBe(200)
    for (const modification of [
      { billingCycle: "YEARLY" },
      { planId: "plan_ultimate" },
      { couponCode: "WELCOME25" },
    ]) {
      const conflict = await submit({ ...payload, ...modification })
      expect(conflict.status).toBe(409)
      expect((await conflict.json()).code).toBe("IDEMPOTENCY_CONFLICT")
    }
    expect((await submit(payload, adminToken)).status).toBe(409)
  })

  it("blocks browser cross-origin checkout before processing a payment", async () => {
    const response = await checkoutPost(
      new NextRequest("http://localhost:3006/api/v1/plans/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
          Origin: "https://untrusted.example",
          "sec-fetch-site": "cross-site",
        },
        body: "{}",
      })
    )
    expect(response.status).toBe(403)
    expect((await response.json()).code).toBe("CROSS_ORIGIN_FORBIDDEN")
  })

  it("lists public plans with MFS options and calculates server-verified promo quotes", async () => {
    const res = await plansGet(new NextRequest("http://localhost:3006/api/v1/plans"))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.data.plans).toHaveLength(3)
    expect(body.data.mfsOptions.map((m: { method: string }) => m.method)).toEqual([
      "BKASH",
      "NAGAD",
      "ROCKET",
    ])

    // Valid 25% coupon quote on PRO yearly (249900 paisa -> 62475 discount)
    const proPlan = body.data.plans.find((p: { code: string }) => p.code === "PRO")
    const quoteRes = await quotePost(
      new NextRequest("http://localhost:3006/api/v1/plans/quote", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({
          planId: proPlan.id,
          billingCycle: "YEARLY",
          couponCode: "welcome25",
        }),
      })
    )
    expect(quoteRes.status).toBe(200)
    const quoteBody = await quoteRes.json()
    expect(quoteBody.data.quote.subtotalPaisa).toBe(249900)
    expect(quoteBody.data.quote.discountPaisa).toBe(62475)
    expect(quoteBody.data.quote.finalAmountPaisa).toBe(187425)

    // SCHOLAR100 is restricted to PRO -> must fail on ULTIMATE
    const ultPlan = body.data.plans.find(
      (p: { code: string }) => p.code === "ULTIMATE"
    )
    const mismatchRes = await quotePost(
      new NextRequest("http://localhost:3006/api/v1/plans/quote", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({
          planId: ultPlan.id,
          billingCycle: "MONTHLY",
          couponCode: "SCHOLAR100",
        }),
      })
    )
    expect(mismatchRes.status).toBe(400)
    expect((await mismatchRes.json()).code).toBe("COUPON_PLAN_MISMATCH")
  })

  it("activates 100%-promo plan immediately, honors idempotency keys, and enforces per-user coupon limits", async () => {
    const idemKey = "chk_idempotent_scholar_001"
    const first = await checkoutPost(
      new NextRequest("http://localhost:3006/api/v1/plans/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({
          planId: "plan_pro",
          billingCycle: "MONTHLY",
          paymentMethod: "PROMO_FULL",
          couponCode: "SCHOLAR100",
          idempotencyKey: idemKey,
        }),
      })
    )
    expect(first.status).toBe(201)
    const firstBody = await first.json()
    expect(firstBody.data.activated).toBe(true)
    expect(firstBody.data.order.status).toBe("PAID")
    expect(firstBody.data.order.finalAmountPaisa).toBe(0)
    expect(firstBody.data.entitlements.plan.code).toBe("PRO")

    // Exact idempotency replay returns 200 with same invoice
    const replay = await checkoutPost(
      new NextRequest("http://localhost:3006/api/v1/plans/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({
          planId: "plan_pro",
          billingCycle: "MONTHLY",
          paymentMethod: "PROMO_FULL",
          couponCode: "SCHOLAR100",
          idempotencyKey: idemKey,
        }),
      })
    )
    expect(replay.status).toBe(200)
    const replayBody = await replay.json()
    expect(replayBody.data.idempotentReplay).toBe(true)
    expect(replayBody.data.order.invoiceNumber).toBe(
      firstBody.data.order.invoiceNumber
    )

    // Trying to redeem SCHOLAR100 again with a NEW idempotency key is blocked (maxPerUser: 1)
    const secondRedeem = await checkoutPost(
      new NextRequest("http://localhost:3006/api/v1/plans/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({
          planId: "plan_pro",
          billingCycle: "MONTHLY",
          paymentMethod: "PROMO_FULL",
          couponCode: "SCHOLAR100",
          idempotencyKey: "chk_idempotent_scholar_002",
        }),
      })
    )
    expect(secondRedeem.status).toBe(400)
    expect((await secondRedeem.json()).code).toBe("COUPON_USER_LIMIT_REACHED")
  })

  it("enforces MFS validation, unique TrxID replay defense, RBAC admin approval, and double-approve protection", async () => {
    // Invalid BD phone rejected
    const badPhone = await checkoutPost(
      new NextRequest("http://localhost:3006/api/v1/plans/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({
          planId: "plan_ultimate",
          billingCycle: "MONTHLY",
          paymentMethod: "BKASH",
          senderNumber: "12345",
          transactionId: "BKS999888",
        }),
      })
    )
    expect(badPhone.status).toBe(400)

    // Valid bKash manual payment creates UNDER_REVIEW order
    const submitRes = await checkoutPost(
      new NextRequest("http://localhost:3006/api/v1/plans/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({
          planId: "plan_ultimate",
          billingCycle: "MONTHLY",
          paymentMethod: "BKASH",
          senderNumber: "+8801712345678",
          transactionId: "BKS7REPLAY01",
        }),
      })
    )
    expect(submitRes.status).toBe(201)
    const submitBody = await submitRes.json()
    expect(submitBody.data.activated).toBe(false)
    expect(submitBody.data.order.status).toBe("UNDER_REVIEW")
    expect(submitBody.data.order.senderNumber).toBe("01712345678")

    const orderId = submitBody.data.order.id as string

    // Duplicate TrxID replay attack blocked with 409
    const dupTrx = await checkoutPost(
      new NextRequest("http://localhost:3006/api/v1/plans/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({
          planId: "plan_ultimate",
          billingCycle: "MONTHLY",
          paymentMethod: "BKASH",
          senderNumber: "01712345678",
          transactionId: "BKS7REPLAY01",
        }),
      })
    )
    expect(dupTrx.status).toBe(409)
    expect((await dupTrx.json()).code).toBe("DUPLICATE_TRANSACTION_ID")

    // Student cannot self-approve their payment (RBAC 403)
    const selfApprove = await adminPaymentPatch(
      new NextRequest(`http://localhost:3006/api/v1/admin/payments/${orderId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({ decision: "APPROVE" }),
      }),
      { params: Promise.resolve({ orderId }) }
    )
    expect(selfApprove.status).toBe(403)

    // Admin approves order atomically
    const approveRes = await adminPaymentPatch(
      new NextRequest(`http://localhost:3006/api/v1/admin/payments/${orderId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ decision: "APPROVE" }),
      }),
      { params: Promise.resolve({ orderId }) }
    )
    expect(approveRes.status).toBe(200)
    expect((await approveRes.json()).data.order.status).toBe("PAID")

    // Double-approval rejected with 409
    const doubleApprove = await adminPaymentPatch(
      new NextRequest(`http://localhost:3006/api/v1/admin/payments/${orderId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ decision: "APPROVE" }),
      }),
      { params: Promise.resolve({ orderId }) }
    )
    expect(doubleApprove.status).toBe(409)

    // Verify student subscription is now ULTIMATE & can schedule cancellation
    const subRes = await subscriptionGet(
      new NextRequest("http://localhost:3006/api/v1/plans/subscription", {
        headers: { Authorization: `Bearer ${studentToken}` },
      })
    )
    expect(subRes.status).toBe(200)
    expect((await subRes.json()).data.entitlements.plan.code).toBe("ULTIMATE")

    const cancelRes = await cancelPost(
      new NextRequest("http://localhost:3006/api/v1/plans/subscription/cancel", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({ reason: "Testing cancel" }),
      })
    )
    expect(cancelRes.status).toBe(200)
    expect((await cancelRes.json()).data.entitlements.subscription.cancelAtPeriodEnd).toBe(
      true
    )
  })

  it("enforces server-side daily AI Tutor plan quota and unlocks after admin upgrade grant", async () => {
    // Simulate Free user already used 5/5 AI Tutor queries today
    setMemoryUsageOverride(studentUserId, {
      examsUsedToday: 0,
      aiTutorUsedToday: 5,
      challengesCreatedToday: 0,
    })

    const blocked = await aiTutorPost(
      new NextRequest("http://localhost:3006/api/v1/ai-tutor", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({
          action: "SEND_MESSAGE",
          message: "Explain Article 7 of Bangladesh Constitution",
        }),
      })
    )
    expect(blocked.status).toBe(403)
    expect((await blocked.json()).code).toBe("PLAN_LIMIT_REACHED")

    // Admin grants ULTIMATE (unlimited AI Tutor)
    const grantRes = await adminGrantPost(
      new NextRequest("http://localhost:3006/api/v1/admin/subscriptions/grant", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          userEmail: "student@vittimul.com",
          planId: "plan_ultimate",
          billingCycle: "MONTHLY",
          notes: "Quota test grant",
        }),
      })
    )
    expect(grantRes.status).toBe(201)

    // Now the exact same AI Tutor request succeeds
    const allowed = await aiTutorPost(
      new NextRequest("http://localhost:3006/api/v1/ai-tutor", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({
          action: "SEND_MESSAGE",
          message: "Explain Article 7 of Bangladesh Constitution",
        }),
      })
    )
    expect(allowed.status).toBe(200)
  })

  it("verifies HMAC-SHA256 gateway webhooks, blocks amount tampering, and ignores duplicate events", async () => {
    // Create PENDING SSLCommerz order
    const orderRes = await checkoutPost(
      new NextRequest("http://localhost:3006/api/v1/plans/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${studentToken}`,
        },
        body: JSON.stringify({
          planId: "plan_pro",
          billingCycle: "MONTHLY",
          paymentMethod: "SSLCOMMERZ",
        }),
      })
    )
    expect(orderRes.status).toBe(201)
    const invoiceNumber = (await orderRes.json()).data.order
      .invoiceNumber as string

    const secret = process.env.PAYMENT_WEBHOOK_SECRET!

    // 1. Invalid signature -> 401
    const rawTamperedSig = JSON.stringify({
      eventId: "evt_ssl_001",
      provider: "SSLCOMMERZ",
      eventType: "PAYMENT_SUCCEEDED",
      invoiceNumber,
      gatewayReference: "SSL-VAL-1001",
      amountPaisa: 29900,
      currency: "BDT",
    })
    const badSigRes = await webhookPost(
      new NextRequest("http://localhost:3006/api/v1/plans/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-vittimul-signature": "sha256=" + "0".repeat(64),
        },
        body: rawTamperedSig,
      })
    )
    expect(badSigRes.status).toBe(401)

    // 2. Valid signature but tampered amountPaisa -> 400 AMOUNT_MISMATCH
    const rawWrongAmount = JSON.stringify({
      eventId: "evt_ssl_wrong_amt",
      provider: "SSLCOMMERZ",
      eventType: "PAYMENT_SUCCEEDED",
      invoiceNumber,
      gatewayReference: "SSL-VAL-1002",
      amountPaisa: 100,
      currency: "BDT",
    })
    const wrongAmtRes = await webhookPost(
      new NextRequest("http://localhost:3006/api/v1/plans/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-vittimul-signature": signWebhookPayload(rawWrongAmount, secret),
        },
        body: rawWrongAmount,
      })
    )
    expect(wrongAmtRes.status).toBe(400)
    expect((await wrongAmtRes.json()).code).toBe("AMOUNT_MISMATCH")

    // 3. Valid signature & exact amount -> 200 PAID + activates PRO
    const validSig = signWebhookPayload(rawTamperedSig, secret)
    const okRes = await webhookPost(
      new NextRequest("http://localhost:3006/api/v1/plans/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-vittimul-signature": `sha256=${validSig}`,
        },
        body: rawTamperedSig,
      })
    )
    expect(okRes.status).toBe(200)
    const okBody = await okRes.json()
    expect(okBody.data.processed).toBe(true)
    expect(okBody.data.orderStatus).toBe("PAID")

    // 4. Replaying the same eventId -> idempotent duplicate: true
    const dupRes = await webhookPost(
      new NextRequest("http://localhost:3006/api/v1/plans/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-vittimul-signature": validSig,
        },
        body: rawTamperedSig,
      })
    )
    expect(dupRes.status).toBe(200)
    expect((await dupRes.json()).data.duplicate).toBe(true)
  })

  it("supports admin plan CRUD, coupon creation, and paginated payments overview", async () => {
    const createPlanRes = await adminPlansPost(
      new NextRequest("http://localhost:3006/api/v1/admin/plans", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          code: "BCS_CRASH",
          slug: "bcs-crash",
          name: "BCS Crash Pack",
          tagline: "90-day intensive BCS sprint",
          tier: "PRO",
          monthlyPricePaisa: 19900,
          quarterlyPricePaisa: 49900,
          yearlyPricePaisa: 159900,
          lifetimePricePaisa: 299900,
          dailyExamLimit: null,
          dailyAiTutorLimit: 30,
          maxFriendChallengesPerDay: 10,
          features: ["Unlimited exams", "30 daily AI Tutor queries"],
        }),
      })
    )
    expect(createPlanRes.status).toBe(201)
    const createdPlanId = (await createPlanRes.json()).data.plan.id as string

    const patchPlanRes = await adminPlanPatch(
      new NextRequest(`http://localhost:3006/api/v1/admin/plans/${createdPlanId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ monthlyPricePaisa: 24900 }),
      }),
      { params: Promise.resolve({ planId: createdPlanId }) }
    )
    expect(patchPlanRes.status).toBe(200)
    expect((await patchPlanRes.json()).data.plan.monthlyPricePaisa).toBe(24900)

    const couponRes = await adminCouponPost(
      new NextRequest("http://localhost:3006/api/v1/admin/coupons", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          code: "RAMADAN30",
          title: "Ramadan 30% Off",
          discountType: "PERCENT",
          discountValue: 30,
          minOrderPaisa: 10000,
          maxRedemptions: 100,
          maxPerUser: 1,
        }),
      })
    )
    expect(couponRes.status).toBe(201)

    const [overviewRes, paymentsRes] = await Promise.all([
      adminPlansGet(
        new NextRequest("http://localhost:3006/api/v1/admin/plans", {
          headers: { Authorization: `Bearer ${adminToken}` },
        })
      ),
      adminPaymentsGet(
        new NextRequest("http://localhost:3006/api/v1/admin/payments?page=1&pageSize=5", {
          headers: { Authorization: `Bearer ${adminToken}` },
        })
      ),
    ])
    expect(overviewRes.status).toBe(200)
    expect((await overviewRes.json()).data.plans.length).toBe(4)
    expect(paymentsRes.status).toBe(200)
  })
})
