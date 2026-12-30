import type { Metadata } from "next"
import { AiTutorClient } from "@/components/platform/ai-tutor-client"

export const metadata: Metadata = { title: "AI Tutor" }

export default function AiTutorPage() {
  return <AiTutorClient />
}
