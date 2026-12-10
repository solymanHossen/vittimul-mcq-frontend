import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { apiSuccess } from "@/lib/server/response"

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  const graph = await hubDb.curriculum.getGraph(auth?.user.id)

  return apiSuccess(graph, "Curriculum graph retrieved.")
}
