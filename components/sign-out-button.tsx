"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/components/auth-provider"
import { Button, type buttonVariants } from "@/components/ui/button"
import { LogOut } from "lucide-react"
import type { VariantProps } from "class-variance-authority"

interface SignOutButtonProps extends VariantProps<typeof buttonVariants> {
  className?: string
}

export function SignOutButton({
  className,
  variant = "outline",
  size = "sm",
}: SignOutButtonProps) {
  const [loading, setLoading] = useState(false)
  const { logout } = useAuth()
  const router = useRouter()

  const handleSignOut = async () => {
    setLoading(true)
    try {
      await logout()
      router.push("/login")
      router.refresh()
    } finally {
      setLoading(false)
    }
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={handleSignOut}
      disabled={loading}
      className={`gap-2 text-sm font-medium ${className ?? ""}`}
    >
      <LogOut className="h-4 w-4" />
      {loading ? "Signing out..." : "Sign Out"}
    </Button>
  )
}
