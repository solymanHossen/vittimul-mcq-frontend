import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { withApiGuard } from "@/lib/server/api-guard"
import { RATE_LIMIT_POLICIES } from "@/lib/server/rate-limit"
import { apiSuccess } from "@/lib/server/response"

async function handleGetCurriculum(request: NextRequest) {
  const auth = await authenticateRequest(request)
  const graph = await hubDb.curriculum.getGraph(auth?.user.id)

  return apiSuccess(graph, "Curriculum graph retrieved.")
}

export const GET = withApiGuard(handleGetCurriculum, {
  rateLimit: { scope: "curriculum-read", ...RATE_LIMIT_POLICIES.read },
})
