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
      <div className="space-y-1.5">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Live Exams
        </h1>
        <p className="text-sm text-muted-foreground">
          Join live model tests, track upcoming schedules, or launch timed
          sprints with negative-marking analytics.
        </p>
      </div>

      <ExamsCatalogClient exams={exams} />
    </WorkspaceShell>
  )
}
