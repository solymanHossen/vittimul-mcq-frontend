"use client"

import { useState, type ComponentProps, type MouseEvent } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/components/auth-provider"
import { Button, type buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { LogOut } from "lucide-react"
import type { VariantProps } from "class-variance-authority"

interface SignOutButtonProps
  extends
    Omit<ComponentProps<typeof Button>, "variant" | "size" | "children">,
    VariantProps<typeof buttonVariants> {
  className?: string
  label?: string
  loadingLabel?: string
}

export function SignOutButton({
  className,
  variant = "outline",
  size = "sm",
  label = "Sign Out",
  loadingLabel = "Signing out...",
  onClick,
  disabled,
  ...props
}: SignOutButtonProps) {
  const [loading, setLoading] = useState(false)
  const { logout } = useAuth()
  const router = useRouter()

  const handleSignOut = async (event: MouseEvent<HTMLButtonElement>) => {
    onClick?.(event)
    if (loading) return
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
      disabled={disabled || loading}
      className={cn("gap-2 text-sm font-medium", className)}
      {...props}
    >
      <LogOut data-icon="inline-start" aria-hidden="true" />
      {loading ? loadingLabel : label}
    </Button>
  )
}
