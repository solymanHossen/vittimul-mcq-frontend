import type { Metadata } from "next"
import { requireServerSession } from "@/auth"
import { ChallengesClient } from "@/components/platform/challenges-client"

export const metadata: Metadata = { title: "Battle Arena" }

export default async function ChallengesPage() {
  const session = await requireServerSession()

  return (
    <ChallengesClient
      currentUserName={session.user.name || session.user.email}
    />
  )
}
