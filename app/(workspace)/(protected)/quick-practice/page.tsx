import type { Metadata } from "next"
import { QuickPracticeClient } from "@/components/platform/quick-practice-client"

export const metadata: Metadata = { title: "Quick Practice" }

export default async function QuickPracticePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>
}) {
  const { q } = await searchParams
  const initialSearch = typeof q === "string" ? q.trim().slice(0, 100) : ""

  return <QuickPracticeClient key={initialSearch} initialSearch={initialSearch} />
}
