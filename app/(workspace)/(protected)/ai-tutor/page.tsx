import type { Metadata } from "next"
import { Suspense } from "react"
import { AiTutorClient } from "@/components/platform/ai-tutor-client"
import { Skeleton } from "@/components/ui/skeleton"

export const metadata: Metadata = { title: "AI Tutor" }

export default function AiTutorPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
      <AiTutorClient />
    </Suspense>
  )
}
