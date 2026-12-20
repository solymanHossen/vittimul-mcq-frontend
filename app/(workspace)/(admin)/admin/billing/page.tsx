import type { Metadata } from "next"
import Link from "next/link"
import { auth } from "@/auth"
import { isAdminRole } from "@/auth.config"
import { redirect } from "next/navigation"
import { AdminBillingPanel } from "@/components/platform/admin-billing-panel"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/ui/page-header"
import { CreditCard, ExternalLink } from "lucide-react"

export const metadata: Metadata = { title: "Plans & Billing · Admin" }

export default async function AdminBillingPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")
  if (!isAdminRole(session.user.role)) redirect("/admin")

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <PageHeader
        title="Plans & Billing"
        subtitle="Subscription tiers, MFS payment verification, promo codes, and direct grants"
        icon={<CreditCard strokeWidth={2.2} aria-hidden="true" />}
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
            <Link href="/plans">
              Student Plans
              <ExternalLink data-icon="inline-end" aria-hidden="true" />
            </Link>
          </Button>
        }
      />
      <AdminBillingPanel />
    </div>
  )
}
