import type { Metadata } from "next"
import { Suspense } from "react"
import { requireServerSession } from "@/auth"
import { ExamsCatalogClient } from "@/components/platform/exams-catalog-client"
import { Skeleton } from "@/components/ui/skeleton"
import { hubDb } from "@/lib/server/hub-db"

export const metadata: Metadata = { title: "Live Exams" }

export default async function ExamsPage() {
  const session = await requireServerSession()

  const exams = await hubDb.exams.list(session.user.id)

  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <ExamsCatalogClient exams={exams} />
    </Suspense>
  )
}
