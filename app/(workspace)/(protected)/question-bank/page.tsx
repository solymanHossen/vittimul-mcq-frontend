import type { Metadata } from "next"
import { QuestionBankClient } from "@/components/platform/question-bank-client"

export const metadata: Metadata = { title: "Question Bank" }

export default async function QuestionBankPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>
}) {
  const { q } = await searchParams
  const initialSearch = typeof q === "string" ? q.trim().slice(0, 100) : ""

  return <QuestionBankClient key={initialSearch} initialSearch={initialSearch} />
}
