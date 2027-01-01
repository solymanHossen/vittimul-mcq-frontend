import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { ExamSectionPage, EXAM_SECTIONS } from "@/components/platform/exam-section-page"

export const metadata: Metadata = { title: "Live exams" }
export default async function ExamsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const legacy = typeof params.tab === "string" ? params.tab.toUpperCase() : ""
  const destination = EXAM_SECTIONS.find(item => item.key === legacy)
  if (destination && destination.key !== "LIVE") redirect(destination.href)
  return <ExamSectionPage section="LIVE" />
}
