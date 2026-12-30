import type { Metadata } from "next"
import { Suspense } from "react"
import { redirect } from "next/navigation"
import { auth } from "@/auth"
import { archiveService } from "@/lib/server/archive-service"
import { ArchiveExplorerClient } from "@/components/platform/archive-explorer-client"
import { WorkspaceLoading } from "@/components/ui/workspace-loading"

export const metadata: Metadata = { title: "Exam Archive" }

export default async function ArchivePage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  const initialData = await archiveService.listArchivedExams(session.user.id, {
    limit: 12,
    sort: "newest",
  })

  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <ArchiveExplorerClient initialData={initialData} />
    </Suspense>
  )
}
