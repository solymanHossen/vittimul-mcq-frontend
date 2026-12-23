"use client"

import * as React from "react"
import { containsHtmlMarkup, sanitizeRichHtml } from "@/lib/sanitize"
import { cn } from "@/lib/utils"

interface SafeRichTextProps {
  content: string | null | undefined
  className?: string
  as?: "p" | "div" | "span"
}

/**
 * Renders plain text directly or sanitizes HTML/rich explanations via
 * strict allowlist sanitizer before rendering so stored XSS cannot execute.
 */
export function SafeRichText({
  content,
  className,
  as: Component = "p",
}: SafeRichTextProps) {
  const value = content ?? ""
  const hasHtml = containsHtmlMarkup(value)

  const sanitized = React.useMemo(
    () => (hasHtml ? sanitizeRichHtml(value) : ""),
    [hasHtml, value]
  )

  if (!hasHtml) {
    return <Component className={className}>{value}</Component>
  }

  return (
    <Component
      className={cn(
        "[&_p]:mb-1.5 last:[&_p]:mb-0 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-xs",
        className
      )}
      dangerouslySetInnerHTML={{ __html: sanitized }}
    />
  )
}
