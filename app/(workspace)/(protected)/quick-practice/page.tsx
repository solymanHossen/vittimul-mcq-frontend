import type { Metadata } from "next"
import { QuickPracticeClient } from "@/components/platform/quick-practice-client"

export const metadata: Metadata = { title: "Quick Practice" }

export default async function QuickPracticePage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string | string[]
    subjectId?: string | string[]
    topicId?: string | string[]
    count?: string | string[]
    difficulty?: string | string[]
  }>
}) {
  const { q, subjectId, topicId, count, difficulty } = await searchParams
  const initialSearch = typeof q === "string" ? q.trim().slice(0, 100) : ""
  const initialSubjectId =
    typeof subjectId === "string" ? subjectId.trim().slice(0, 30) : ""
  const initialTopicId =
    typeof topicId === "string" ? topicId.trim().slice(0, 30) : ""
  const parsedCount =
    typeof count === "string" && /^\d+$/.test(count.trim())
      ? Math.min(100, Math.max(1, Number(count.trim())))
      : undefined
  const initialDifficulty =
    typeof difficulty === "string" ? difficulty.trim() : ""

  return (
    <QuickPracticeClient
      key={`${initialSearch}:${initialSubjectId}:${initialTopicId}`}
      initialSearch={initialSearch}
      initialSubjectId={initialSubjectId || undefined}
      initialTopicId={initialTopicId || undefined}
      initialCount={parsedCount}
      initialDifficulty={initialDifficulty || undefined}
    />
  )
}
