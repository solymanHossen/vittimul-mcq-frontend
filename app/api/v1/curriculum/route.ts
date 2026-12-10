import type { NextRequest } from "next/server"
import { authenticateRequest } from "@/lib/server/auth-service"
import {
  getPlatformState,
  getUserProgressMap,
} from "@/lib/server/platform-store"
import { computeTopicMastery } from "@/lib/engine/fsrs"
import { apiSuccess } from "@/lib/server/response"

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  const state = getPlatformState()

  const progressMap = auth ? getUserProgressMap(auth.user.id) : {}
  const topicMastery = computeTopicMastery({
    subjects: state.subjects,
    topics: state.topics,
    questions: state.questions,
    progressMap,
  })

  return apiSuccess(
    {
      subjects: state.subjects,
      topics: state.topics,
      prerequisites: state.prerequisites,
      videos: state.videos,
      confusionGroups: state.confusionGroups,
      topicMastery,
    },
    "Curriculum graph retrieved."
  )
}
