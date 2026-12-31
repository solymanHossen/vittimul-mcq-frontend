import type { Metadata } from "next"
import { requireServerSession } from "@/auth"
import { CommunityClient } from "@/components/platform/community-client"

export const metadata: Metadata = { title: "Community" }

export default async function CommunityPage() {
  const session = await requireServerSession()

  return (
    <CommunityClient
      currentUserId={session.user.id}
      currentUserName={session.user.name || session.user.email}
    />
  )
}
