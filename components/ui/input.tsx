import * as React from "react"

import { cn } from "@/lib/utils"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-11 w-full min-w-0 rounded-[12px] border border-border bg-muted/30 px-4 py-2.5 text-base text-foreground shadow-none transition-[border-color,background-color,box-shadow] duration-150 outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground/75 hover:border-foreground/30 focus:outline-none focus-visible:border-primary focus-visible:bg-card focus-visible:shadow-[0_0_0_1px_var(--primary)] focus-visible:ring-0 focus-visible:outline-none disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:shadow-[0_0_0_1px_var(--destructive)] dark:bg-muted/25 dark:focus-visible:bg-card",
        className
      )}
      {...props}
    />
  )
}

export { Input }
