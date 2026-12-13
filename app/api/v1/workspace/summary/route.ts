import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { hubDb } from "@/lib/server/hub-db"
import { apiError, apiSuccess } from "@/lib/server/response"

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  if (request.nextUrl.searchParams.get("shell") === "true") {
    const shellSummary = await hubDb.workspace.getShellSummary(auth.user)
    return apiSuccess(shellSummary, "Workspace header summary retrieved.")
  }

  const track = request.nextUrl.searchParams.get("track") ?? undefined
  const summary = await hubDb.workspace.getSummary(auth.user, track)
  return apiSuccess(summary, "Workspace summary retrieved.")
}
