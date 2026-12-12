import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { QuestionBankClient } from "@/components/platform/question-bank-client"

export default async function QuestionBankPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <WorkspaceShell user={session.user}>
      <QuestionBankClient />
    </WorkspaceShell>
  )
}
