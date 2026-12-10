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
      <section className="mx-auto max-w-2xl space-y-4 pt-2 text-center">
        <div className="flex justify-center">
          <Link href="/exams">
            <Button size="lg" className="gap-2 font-medium">
              Start Live Model Test
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
        <h1 className="pt-2 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Welcome back, {session.user.name || "Aspirant"}
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
          Smarter BCS, Bank &amp; NTRCA preparation — anti-cheat live exams,
          FSRS spaced repetition, and precision negative-mark analytics.
        </p>
      </section>

      <DashboardHubClient />
    </WorkspaceShell>
  )
}
