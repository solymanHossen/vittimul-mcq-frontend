import type { Metadata } from "next"
import { requireServerSession } from "@/auth"
import { MessagesClient } from "@/components/platform/messages-client"

export const metadata: Metadata = { title: "Messages" }

export default async function MessagesPage() {
  const session = await requireServerSession()

  return (
    <MessagesClient
      currentUserId={session.user.id}
      currentUserName={session.user.name || session.user.email}
    />
  )
}
