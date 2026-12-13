import { QuickPracticeClient } from "@/components/platform/quick-practice-client"

export default async function QuickPracticePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>
}) {
  const { q } = await searchParams
  const initialSearch = typeof q === "string" ? q.trim().slice(0, 100) : ""

  return <QuickPracticeClient key={initialSearch} initialSearch={initialSearch} />
}
