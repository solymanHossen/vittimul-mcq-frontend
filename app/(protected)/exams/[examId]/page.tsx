import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { ExamRoomClient } from "@/components/platform/exam-room-client"

interface ExamRoomPageProps {
  params: Promise<{ examId: string }>
  searchParams: Promise<{ challengeId?: string }>
}

export default async function ExamRoomPage({
  params,
  searchParams,
}: ExamRoomPageProps) {
  const session = await auth()
  if (!session?.user) redirect("/login")

  const { examId } = await params
  const { challengeId } = await searchParams

  return (
    <WorkspaceShell user={session.user}>
      <ExamRoomClient examId={examId} challengeId={challengeId} />
    </WorkspaceShell>
  )
}
