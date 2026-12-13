"use client"

import { CheckCircle2 } from "lucide-react"
import { cn } from "@/lib/utils"

interface PasswordStrengthProps {
  password: string
}

export function PasswordStrength({ password }: PasswordStrengthProps) {
  const rules = [
    { label: "Min 8 characters", met: password.length >= 8 },
    { label: "1 uppercase letter", met: /[A-Z]/.test(password) },
    { label: "1 lowercase letter", met: /[a-z]/.test(password) },
    { label: "1 number", met: /\d/.test(password) },
  ]
  const metCount = rules.filter((r) => r.met).length

  return (
    <div className="space-y-2.5 pt-1" aria-label="Password requirements">
      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[0, 1, 2, 3].map((step) => (
          <span
            key={step}
            className={cn(
              "h-1 rounded-full transition-colors duration-200",
              step < metCount ? "bg-success" : "bg-border/70"
            )}
          />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-1.5 text-xs text-muted-foreground min-[360px]:grid-cols-2">
        {rules.map((rule) => (
          <span
            key={rule.label}
            className={cn(
              "flex items-center gap-1.5 transition-colors",
              rule.met && "font-medium text-success"
            )}
          >
            <CheckCircle2
              className={cn(
                "size-3.5 shrink-0",
                rule.met ? "text-success" : "opacity-45"
              )}
              aria-hidden="true"
            />
            <span className="sr-only">{rule.met ? "Met: " : "Not met: "}</span>
            {rule.label}
          </span>
        ))}
      </div>
    </div>
  )
}
