import type { Metadata } from "next"
import { ExamSectionPage } from "@/components/platform/exam-section-page"

export const metadata: Metadata = { title: "Upcoming exams" }
export default function Page() { return <ExamSectionPage section="UPCOMING" /> }
