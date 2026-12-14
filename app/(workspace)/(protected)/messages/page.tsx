import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { MessagesClient } from "@/components/platform/messages-client"

export default async function MessagesPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <MessagesClient
      currentUserId={session.user.id}
      currentUserName={session.user.name || session.user.email}
    />
  )
}
