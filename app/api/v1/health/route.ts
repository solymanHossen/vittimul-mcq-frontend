import { apiSuccess } from "@/lib/server/response"

export async function GET() {
  return apiSuccess(
    {
      status: "ok",
      service: "vittimul-mcq-api",
      version: "1.0.0",
      timestamp: new Date().toISOString(),
    },
    "Service is healthy"
  )
}
