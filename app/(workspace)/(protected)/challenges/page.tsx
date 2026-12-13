import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { ChallengesClient } from "@/components/platform/challenges-client"

export default async function ChallengesPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <ChallengesClient
      currentUserName={session.user.name || session.user.email}
    />
  )
}
