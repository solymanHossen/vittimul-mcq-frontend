"use client"

import * as React from "react"
import { Moon, Sun } from "lucide-react"
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      {...props}
    >
      <ThemeHotkey />
      {children}
    </NextThemesProvider>
  )
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false
  }

  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  )
}

function ThemeHotkey() {
  const { resolvedTheme, setTheme } = useTheme()

  React.useEffect(() => {
    let meta = document.querySelector<HTMLMetaElement>(
      'meta[name="theme-color"]'
    )
    if (!meta) {
      meta = document.createElement("meta")
      meta.name = "theme-color"
      document.head.appendChild(meta)
    }
    const updateThemeColor = () => {
      meta.content = getComputedStyle(document.documentElement)
        .getPropertyValue("--background")
        .trim()
    }
    updateThemeColor()
    const observer = new MutationObserver(updateThemeColor)
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style"],
    })
    return () => observer.disconnect()
  }, [resolvedTheme])

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat) {
        return
      }

      // Require Alt+Shift+D so single-key shortcuts (e.g. Option D in MCQ/Quest rooms)
      // never collide and WCAG 2.1 SC 2.1.4 (Character Key Shortcuts) is satisfied.
      if (!event.altKey || !event.shiftKey || event.metaKey || event.ctrlKey) {
        return
      }

      if (!event.key || event.key.toLowerCase() !== "d") {
        return
      }

      if (isTypingTarget(event.target)) {
        return
      }

      setTheme(resolvedTheme === "dark" ? "light" : "dark")
    }

    window.addEventListener("keydown", onKeyDown)

    return () => {
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [resolvedTheme, setTheme])

  return null
}

interface ThemeToggleProps {
  className?: string
  iconClassName?: string
  title?: string
  ariaLabel?: string
}

/**
 * Renders the theme toggle immediately on SSR without hydration mismatch by
 * switching Sun/Moon visibility via the `.dark` class applied before first paint.
 */
function ThemeToggle({
  className,
  iconClassName,
  title,
  ariaLabel = "Toggle theme",
}: ThemeToggleProps) {
  const { resolvedTheme, setTheme } = useTheme()

  function handleToggle() {
    const isDark =
      resolvedTheme === "dark" ||
      (!resolvedTheme &&
        typeof document !== "undefined" &&
        document.documentElement.classList.contains("dark"))
    setTheme(isDark ? "light" : "dark")
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={handleToggle}
      title={title}
      aria-label={ariaLabel}
      className={className}
    >
      <Sun
        className={cn("hidden dark:block", iconClassName)}
        aria-hidden="true"
      />
      <Moon
        className={cn("block dark:hidden", iconClassName)}
        aria-hidden="true"
      />
    </Button>
  )
}

/**
 * Dashboard v3 dual-segment Light / Dark pill switcher, SSR hydration-safe via
 * Tailwind `.dark` classes applied before first paint.
 */
function ThemeSegmentedToggle({ className }: { className?: string }) {
  const { setTheme } = useTheme()

  return (
    <div
      role="group"
      aria-label="Color theme"
      className={cn(
        "inline-flex h-10 shrink-0 items-center gap-0.5 rounded-full bg-muted/85 p-1",
        className
      )}
    >
      <button
        type="button"
        onClick={() => setTheme("light")}
        aria-label="Switch to light mode"
        title="Light mode"
        className="inline-flex size-8 items-center justify-center rounded-full bg-surface-elevated text-primary shadow-xs transition-colors focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none dark:bg-transparent dark:text-muted-foreground dark:shadow-none dark:hover:text-foreground"
      >
        <Sun className="size-4" strokeWidth={1.9} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => setTheme("dark")}
        aria-label="Switch to dark mode"
        title="Dark mode"
        className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none dark:bg-surface-elevated dark:text-primary dark:shadow-xs"
      >
        <Moon className="size-4" strokeWidth={1.9} aria-hidden="true" />
      </button>
    </div>
  )
}

export { ThemeProvider, ThemeToggle, ThemeSegmentedToggle }
