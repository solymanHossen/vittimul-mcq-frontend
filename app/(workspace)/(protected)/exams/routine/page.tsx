import type { Metadata } from "next"
import { ExamSectionPage } from "@/components/platform/exam-section-page"

export const metadata: Metadata = { title: "Exam routine" }
export default function Page() { return <ExamSectionPage section="ROUTINE" /> }
