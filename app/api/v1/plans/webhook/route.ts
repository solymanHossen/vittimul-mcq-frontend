import type { NextRequest } from "next/server"
import { planService } from "@/lib/server/plan-service"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiError, apiSuccess } from "@/lib/server/response"

const MAX_WEBHOOK_BYTES = 64 * 1024

async function handlePaymentWebhook(request: NextRequest) {
  const rawBody = await request.text()
  if (!rawBody || Buffer.byteLength(rawBody, "utf8") > MAX_WEBHOOK_BYTES) {
    return apiError("Invalid webhook payload size.", 400, "INVALID_PAYLOAD")
  }

  const signature = request.headers.get("x-vittimul-signature")
  const timestamp = request.headers.get("x-vittimul-timestamp")
  const result = await planService.processPaymentWebhook({
    rawBody,
    signatureHeader: signature,
    timestampHeader: timestamp,
    request,
  })

  if (!result.ok) {
    return apiError(result.message, result.status, result.code)
  }

  return apiSuccess(
    {
      processed: result.processed,
      duplicate: result.duplicate,
      orderStatus: result.orderStatus ?? null,
    },
    result.duplicate ? "Duplicate webhook ignored." : "Webhook processed."
  )
}

export const POST = withApiGuard(handlePaymentWebhook, {
  checkOrigin: false,
  rateLimit: { scope: "plans-webhook", ...RATE_LIMIT_POLICIES.billingWebhook },
})
