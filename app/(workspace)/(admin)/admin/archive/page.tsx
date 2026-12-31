import type { Metadata } from "next"
import Link from "next/link"
import { requireServerSession } from "@/auth"
import { isAdminRole } from "@/auth.config"
import { AdminArchivePanel } from "@/components/platform/admin-archive-panel"
import { Button } from "@/components/ui/button"
import { ExternalLink } from "lucide-react"

export const metadata: Metadata = { title: "Archive Lifecycle · Admin" }

export default async function AdminArchivePage() {
  const session = await requireServerSession()

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <h1 className="sr-only">Archive Lifecycle</h1>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          asChild
          variant="outline"
          size="sm"
          className="h-10 rounded-md px-4 text-sm font-extrabold"
        >
          <Link href="/archive">
            Student Archive
            <ExternalLink data-icon="inline-end" aria-hidden="true" />
          </Link>
        </Button>
      </div>
      <AdminArchivePanel isAdmin={isAdminRole(session.user.role)} />
    </div>
  )
}
