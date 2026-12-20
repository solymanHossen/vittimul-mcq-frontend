import type { Metadata } from "next"
import Link from "next/link"
import { auth } from "@/auth"
import { isAdminRole } from "@/auth.config"
import { redirect } from "next/navigation"
import { AdminBillingPanel } from "@/components/platform/admin-billing-panel"
import { Button } from "@/components/ui/button"
import { ExternalLink } from "lucide-react"

export const metadata: Metadata = { title: "Plans & Billing · Admin" }

export default async function AdminBillingPage() {
  const session = await auth()
  if (!session?.user) redirect("/login")
  if (!isAdminRole(session.user.role)) redirect("/admin")

  return (
    <div className="flex w-full min-w-0 flex-col gap-5">
      <h1 className="sr-only">Plans &amp; Billing</h1>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          asChild
          variant="outline"
          size="sm"
          className="h-10 rounded-md px-4 text-sm font-extrabold"
        >
          <Link href="/plans">
            Student Plans
            <ExternalLink data-icon="inline-end" aria-hidden="true" />
          </Link>
        </Button>
      </div>
      <AdminBillingPanel />
    </div>
  )
}
