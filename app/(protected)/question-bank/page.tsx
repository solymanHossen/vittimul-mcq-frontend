import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { QuestionBankClient } from "@/components/platform/question-bank-client"

export default async function QuestionBankPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>
}) {
  const session = await auth()
  if (!session?.user) redirect("/login")

  const { q } = await searchParams
  const initialSearch = typeof q === "string" ? q.trim().slice(0, 100) : ""

  return (
    <WorkspaceShell user={session.user}>
      <QuestionBankClient key={initialSearch} initialSearch={initialSearch} />
    </WorkspaceShell>
  )
}
