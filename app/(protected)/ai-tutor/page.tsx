import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { AiTutorClient } from "@/components/platform/ai-tutor-client"

export default async function AiTutorPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <div className="space-y-1.5">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          AI Tutor
        </h1>
        <p className="text-sm text-muted-foreground">
          Instant step-by-step explanations, formula shortcuts, and personalized
          study plans.
        </p>
      </div>
      <AiTutorClient />
    </WorkspaceShell>
  )
}
