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

  const firstName =
    (session.user.name || session.user.email.split("@")[0] || "Aspirant").split(
      " "
    )[0]

  return (
    <WorkspaceShell user={session.user}>
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <p className="text-sm font-medium text-muted-foreground">
            Hey, {firstName}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Welcome Back
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link href="/quick-practice">
            <Button variant="outline" className="rounded-full">
              Quick Practice
            </Button>
          </Link>
          <Link href="/exams">
            <Button className="rounded-full">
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
