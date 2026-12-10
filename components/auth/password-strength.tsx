"use client"

import { CheckCircle2 } from "lucide-react"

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

  return (
    <div
      className="grid grid-cols-2 gap-1.5 pt-1 text-xs text-muted-foreground"
      aria-label="Password requirements"
    >
      {rules.map((rule) => (
        <span
          key={rule.label}
          className={`flex items-center gap-1.5 ${rule.met ? "font-medium text-foreground" : ""}`}
        >
          <CheckCircle2
            className={`h-3.5 w-3.5 ${rule.met ? "text-foreground" : "opacity-35"}`}
          />
          {rule.label}
        </span>
      ))}
    </div>
  )
}
