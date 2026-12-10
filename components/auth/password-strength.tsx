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
      className="grid grid-cols-2 gap-1.5 pt-1 text-[11px] text-muted-foreground"
      aria-label="Password requirements"
    >
      {rules.map((rule) => (
        <span
          key={rule.label}
          className={`flex items-center gap-1 ${rule.met ? "font-medium text-emerald-500" : ""}`}
        >
          <CheckCircle2
            className={`h-3 w-3 ${rule.met ? "text-emerald-500" : "opacity-40"}`}
          />
          {rule.label}
        </span>
      ))}
    </div>
  )
}
