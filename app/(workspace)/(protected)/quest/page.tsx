import type { Metadata } from "next"
import { Suspense } from "react"
import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { QuestGameClient } from "@/components/platform/quest-game-client"
import { WorkspaceLoading } from "@/components/ui/workspace-loading"

export const metadata: Metadata = {
  title: "Subject Quest",
  description:
    "Select a subject and master every topic through progressive stages, combo challenges, boss fights, and FSRS shield defense.",
}

export default async function QuestPage() {
  const session = await auth()
  if (!session?.user) {
    redirect("/login")
  }

  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <QuestGameClient />
    </Suspense>
  )
}
