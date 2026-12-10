import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { WorkspaceShell } from "@/components/platform/workspace-shell"
import { QuestionBankClient } from "@/components/platform/question-bank-client"

interface QuestionBankFolderPageProps {
  params: Promise<{ folderId: string }>
  searchParams: Promise<{ paper?: string }>
}

export default async function QuestionBankFolderPage({
  params,
  searchParams,
}: QuestionBankFolderPageProps) {
  const session = await auth()
  if (!session?.user) redirect("/login")

  const { folderId } = await params
  const { paper } = await searchParams

  return (
    <WorkspaceShell user={session.user}>
      <QuestionBankClient folderId={folderId} initialPaperId={paper} />
    </WorkspaceShell>
  )
}
