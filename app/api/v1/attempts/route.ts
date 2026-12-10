import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import { getPlatformState } from "@/lib/server/platform-store"
import { apiError, apiSuccess } from "@/lib/server/response"

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth) {
    return apiError("Authentication required.", 401, "UNAUTHORIZED")
  }

  const state = getPlatformState()
  const attempts = state.attempts
    .filter((a) => a.userId === auth.user.id)
    .map((a) => ({
      id: a.id,
      examId: a.examId,
      examTitle: a.examTitle,
      examType: a.examType,
      status: a.status,
      startedAtMs: a.startedAtMs,
      submittedAtMs: a.submittedAtMs,
      durationSec: a.durationSec,
      totalCorrect: a.totalCorrect,
      totalWrong: a.totalWrong,
      totalSkipped: a.totalSkipped,
      finalScoreCenti: a.finalScoreCenti,
      whatIfNoGuessScoreCenti: a.whatIfNoGuessScoreCenti,
      secondThoughtLossCenti: a.secondThoughtLossCenti,
      tabSwitchCount: a.tabSwitchCount,
    }))

  return apiSuccess({ attempts }, "Attempt history retrieved.")
}
