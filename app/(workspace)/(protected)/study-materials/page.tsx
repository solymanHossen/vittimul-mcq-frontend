import type { Metadata } from "next"
import { Suspense } from "react"
import { StudyMaterialsClient } from "@/components/platform/study-materials-client"
import { WorkspaceLoading } from "@/components/ui/workspace-loading"

export const metadata: Metadata = { title: "Study Materials" }

export default function StudyMaterialsPage() {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <StudyMaterialsClient />
    </Suspense>
  )
}
