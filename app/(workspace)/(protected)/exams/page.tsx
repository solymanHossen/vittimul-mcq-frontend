import type { Metadata } from "next"
import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { ExamsCatalogClient } from "@/components/platform/exams-catalog-client"
import { hubDb } from "@/lib/server/hub-db"

export const metadata: Metadata = { title: "Live Exams" }

export default async function ExamsPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  const exams = await hubDb.exams.list(session.user.id)

  return <ExamsCatalogClient exams={exams} />
}
