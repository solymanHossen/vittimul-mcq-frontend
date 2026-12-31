import type { Metadata } from "next"
import { Suspense } from "react"
import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { ExamsCatalogClient } from "@/components/platform/exams-catalog-client"
import { Skeleton } from "@/components/ui/skeleton"
import { hubDb } from "@/lib/server/hub-db"

export const metadata: Metadata = { title: "Live Exams" }

export default async function ExamsPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  const exams = await hubDb.exams.list(session.user.id)

  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <ExamsCatalogClient exams={exams} />
    </Suspense>
  )
}
