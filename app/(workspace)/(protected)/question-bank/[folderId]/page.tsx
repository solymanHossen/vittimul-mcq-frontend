import type { Metadata } from "next"
import { QuestionBankClient } from "@/components/platform/question-bank-client"

export const metadata: Metadata = { title: "Question Bank Folder" }

interface QuestionBankFolderPageProps {
  params: Promise<{ folderId: string }>
  searchParams: Promise<{ paper?: string | string[] }>
}

export default async function QuestionBankFolderPage({
  params,
  searchParams,
}: QuestionBankFolderPageProps) {
  const { folderId } = await params
  const { paper } = await searchParams
  const paperId = Array.isArray(paper)
    ? paper[0]
    : typeof paper === "string"
      ? paper
      : undefined

  return <QuestionBankClient folderId={folderId} initialPaperId={paperId} />
}
