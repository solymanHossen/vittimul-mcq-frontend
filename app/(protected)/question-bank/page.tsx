import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { QuestionBankClient } from "@/components/platform/question-bank-client"

export default async function QuestionBankPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <div className="space-y-1.5">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
          Question Bank
        </h1>
      </div>
      <QuestionBankClient />
    </WorkspaceShell>
  )
}
