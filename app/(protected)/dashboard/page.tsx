import { auth } from "@/auth"
import { redirect } from "next/navigation"
import Link from "next/link"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { DashboardHubClient } from "@/components/platform/dashboard-hub-client"
import { Button } from "@/components/ui/button"
import { ArrowRight } from "lucide-react"

export default async function DashboardPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <section className="mx-auto max-w-2xl space-y-5 pt-4 text-center">
        <h1 className="text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
          Welcome, {session.user.name || "Student"}
        </h1>
        <p className="text-base leading-relaxed text-muted-foreground">
          Take timed exams, review due questions, and track your accuracy.
        </p>
        <div className="pt-2">
          <Link href="/exams">
            <Button size="lg">
              Start an Exam
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      </section>

      <DashboardHubClient />
    </WorkspaceShell>
  )
}
