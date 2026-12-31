"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  InfoIcon,
  Loader2Icon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react"

import { cn } from "@/lib/utils"

const Toaster = ({ className, toastOptions, ...props }: ToasterProps) => {
  const { resolvedTheme = "light" } = useTheme()

  return (
    <Sonner
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      position="bottom-right"
      closeButton
      duration={4000}
      gap={10}
      visibleToasts={4}
      offset={{ bottom: 20, right: 20 }}
      mobileOffset={{ bottom: 80, left: 16, right: 16 }}
      className={cn("toaster group font-sans print:hidden", className)}
      icons={{
        success: <CheckCircle2Icon className="size-4" aria-hidden="true" />,
        info: <InfoIcon className="size-4" aria-hidden="true" />,
        warning: <TriangleAlertIcon className="size-4" aria-hidden="true" />,
        error: <AlertCircleIcon className="size-4" aria-hidden="true" />,
        loading: (
          <Loader2Icon className="size-4 animate-spin" aria-hidden="true" />
        ),
        close: <XIcon className="size-3.5" aria-hidden="true" />,
      }}
      toastOptions={{
        ...toastOptions,
        unstyled: true,
        closeButtonAriaLabel: "Close notification",
        classNames: {
          ...toastOptions?.classNames,
          toast: cn(
            "group/toast flex min-h-13.5 w-full items-center gap-3 rounded-xl border border-border bg-surface-elevated/95 px-3.5 py-3 font-sans text-sm leading-snug text-foreground shadow-lg backdrop-blur-md transition-[transform,opacity,height,border-color,box-shadow] duration-200 ease-out focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none",
            toastOptions?.classNames?.toast
          ),
          success: cn("border-success/30", toastOptions?.classNames?.success),
          error: cn("border-destructive/30", toastOptions?.classNames?.error),
          warning: cn("border-warning/35", toastOptions?.classNames?.warning),
          info: cn("border-primary/30", toastOptions?.classNames?.info),
          icon: cn(
            "order-1 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground group-data-[type=error]/toast:bg-destructive-subtle group-data-[type=error]/toast:text-destructive-text group-data-[type=info]/toast:bg-accent group-data-[type=info]/toast:text-accent-text group-data-[type=loading]/toast:bg-muted group-data-[type=loading]/toast:text-primary group-data-[type=success]/toast:bg-success-subtle group-data-[type=success]/toast:text-success group-data-[type=warning]/toast:bg-warning-subtle group-data-[type=warning]/toast:text-warning",
            toastOptions?.classNames?.icon
          ),
          loader: cn(
            "flex items-center justify-center",
            toastOptions?.classNames?.loader
          ),
          content: cn(
            "order-2 flex min-w-0 flex-1 flex-col gap-0.5",
            toastOptions?.classNames?.content
          ),
          title: cn(
            "text-sm leading-snug font-bold tracking-tight text-foreground",
            toastOptions?.classNames?.title
          ),
          description: cn(
            "text-xs leading-relaxed font-medium text-muted-foreground",
            toastOptions?.classNames?.description
          ),
          cancelButton: cn(
            "order-3 inline-flex h-7.5 shrink-0 cursor-pointer items-center justify-center rounded-md border border-border bg-muted px-2.5 font-sans text-xs font-bold text-foreground transition-colors duration-150 hover:bg-accent hover:text-accent-text focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none",
            toastOptions?.classNames?.cancelButton
          ),
          actionButton: cn(
            "order-4 inline-flex h-7.5 shrink-0 cursor-pointer items-center justify-center rounded-md bg-primary px-2.5 font-sans text-xs font-bold text-primary-foreground transition-colors duration-150 hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none",
            toastOptions?.classNames?.actionButton
          ),
          closeButton: cn(
            "order-last inline-flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-transparent text-muted-foreground transition-colors duration-150 hover:border-border hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none",
            toastOptions?.classNames?.closeButton
          ),
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
