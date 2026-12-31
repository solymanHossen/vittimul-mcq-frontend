import type { Metadata } from "next"
import { Suspense } from "react"
import { requireServerSession } from "@/auth"
import { QuestGameClient } from "@/components/platform/quest-game-client"
import { WorkspaceLoading } from "@/components/ui/workspace-loading"

export const metadata: Metadata = {
  title: "Subject Quest",
  description:
    "Select a subject and master every topic through progressive stages, combo challenges, boss fights, and FSRS shield defense.",
}

export default async function QuestPage() {
  await requireServerSession()

  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <QuestGameClient />
    </Suspense>
  )
}
