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

export { ThemeProvider, ThemeToggle }
