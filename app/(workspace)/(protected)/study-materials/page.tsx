import { Suspense } from "react"
import { StudyMaterialsClient } from "@/components/platform/study-materials-client"
import { WorkspaceLoading } from "@/components/ui/workspace-loading"

export default function StudyMaterialsPage() {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <StudyMaterialsClient />
    </Suspense>
  )
}
