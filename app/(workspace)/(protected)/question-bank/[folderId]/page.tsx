import type { Metadata } from "next"
import { QuestionBankClient } from "@/components/platform/question-bank-client"

export const metadata: Metadata = { title: "Question Bank Folder" }

interface QuestionBankFolderPageProps {
  params: Promise<{ folderId: string }>
  searchParams: Promise<{ paper?: string }>
}

export default async function QuestionBankFolderPage({
  params,
  searchParams,
}: QuestionBankFolderPageProps) {
  const { folderId } = await params
  const { paper } = await searchParams

  return <QuestionBankClient folderId={folderId} initialPaperId={paper} />
}
