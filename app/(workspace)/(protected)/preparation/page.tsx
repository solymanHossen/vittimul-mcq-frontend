import type { Metadata } from "next"
import { Suspense } from "react"
import { PreparationClient } from "@/components/platform/preparation-client"
import { WorkspaceLoading } from "@/components/ui/workspace-loading"

export const metadata: Metadata = { title: "My Preparation" }

export default function PreparationPage() {
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <PreparationClient />
    </Suspense>
  )
}
