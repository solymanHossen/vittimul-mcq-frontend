"use client"

import * as React from "react"
import { Search } from "lucide-react"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
} from "@/components/ui/input-group"
import { cn } from "@/lib/utils"

interface SearchInputProps extends React.ComponentProps<typeof InputGroupInput> {
  containerClassName?: string
}

/**
 * Reusable search input composed with official shadcn InputGroup primitives.
 */
export function SearchInput({
  containerClassName,
  className,
  ...props
}: SearchInputProps) {
  return (
    <InputGroup
      className={cn(
        "h-11 rounded-xl border-border/80 bg-secondary/35 shadow-none has-[[data-slot=input-group-control]:focus-visible]:bg-card",
        containerClassName
      )}
    >
      <InputGroupAddon align="inline-start" className="pl-3">
        <Search aria-hidden="true" />
      </InputGroupAddon>
      <InputGroupInput
        className={cn("h-full text-sm", className)}
        {...props}
      />
    </InputGroup>
  )
}
