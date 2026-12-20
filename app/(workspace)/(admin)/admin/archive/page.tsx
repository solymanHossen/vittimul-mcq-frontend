import type { Metadata } from "next"
import Link from "next/link"
import { auth } from "@/auth"
import { redirect } from "next/navigation"
import { AdminArchivePanel } from "@/components/platform/admin-archive-panel"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { Archive, ExternalLink } from "lucide-react"

export const metadata: Metadata = { title: "Archive Lifecycle · Admin" }

export default async function AdminArchivePage() {
  const session = await auth()
  if (!session?.user) redirect("/login")

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <PageHeader
        title="Archive Lifecycle"
        subtitle="Archive concluded exams, restore with slug safety, and audit lifecycle events"
        icon={<Archive strokeWidth={2.2} aria-hidden="true" />}
        badge={
          <Badge className="rounded-sm border border-primary/25 bg-accent px-2 py-0.5 text-xs font-extrabold text-accent-text">
            Admin
          </Badge>
        }
        actions={
          <Button
            asChild
            variant="outline"
            size="sm"
            className="h-9 rounded-md border-border bg-surface-elevated px-3 text-xs font-extrabold text-foreground hover:border-primary/40 hover:bg-muted/40"
          >
            <Link href="/archive">
              Student Archive
              <ExternalLink data-icon="inline-end" aria-hidden="true" />
            </Link>
          </Button>
        }
      />
      <AdminArchivePanel />
    </div>
  )
}
