import * as React from "react"
import { cn } from "@/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-24 w-full rounded-md border border-border bg-surface-elevated px-3.5 py-2.5 text-base font-semibold text-foreground transition-colors outline-none placeholder:font-medium placeholder:text-muted-foreground/75 hover:border-foreground/30 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/45 disabled:cursor-not-allowed disabled:bg-muted/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/25 md:text-sm",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
