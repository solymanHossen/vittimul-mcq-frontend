import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { ExamsCatalogClient } from "@/components/platform/exams-catalog-client"
import { hubDb } from "@/lib/server/hub-db"

export default async function ExamsPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  const exams = await hubDb.exams.list(session.user.id)

  return (
    <WorkspaceShell user={session.user}>
      <ExamsCatalogClient exams={exams} />
    </WorkspaceShell>
  )
}
