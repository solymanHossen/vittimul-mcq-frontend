"use client"

import * as React from "react"
import { Moon, Sun } from "lucide-react"
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes"
import { Switch as SwitchPrimitive } from "radix-ui"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const emptySubscribe = () => () => {}

function useHydrated() {
  return React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )
}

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
 * Tactile Light / Dark pill toggle switch built on Radix Switch.
 * Clicking anywhere on the track flips between light and dark themes, and
 * SSR visual position stays hydration-safe via Tailwind `.dark` classes.
 */
function ThemeSegmentedToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme()
  const hydrated = useHydrated()
  const isDark = hydrated && resolvedTheme === "dark"

  function handleToggle() {
    const currentlyDark =
      resolvedTheme === "dark" ||
      (!resolvedTheme &&
        typeof document !== "undefined" &&
        document.documentElement.classList.contains("dark"))
    setTheme(currentlyDark ? "light" : "dark")
  }

  return (
    <SwitchPrimitive.Root
      data-slot="theme-switch"
      checked={isDark}
      onCheckedChange={handleToggle}
      aria-label={
        hydrated
          ? isDark
            ? "Switch to light mode"
            : "Switch to dark mode"
          : "Toggle color theme"
      }
      title={
        hydrated
          ? isDark
            ? "Switch to light mode (Alt+Shift+D)"
            : "Switch to dark mode (Alt+Shift+D)"
          : "Toggle color theme"
      }
      className={cn(
        "group/theme-switch relative inline-flex h-10 w-[72px] shrink-0 cursor-pointer items-center rounded-full bg-muted/85 p-1 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-none active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100",
        className
      )}
    >
      <SwitchPrimitive.Thumb
        data-slot="theme-switch-thumb"
        aria-hidden="true"
        className="pointer-events-none absolute top-1 left-1 size-8 translate-x-0 rounded-full bg-surface-elevated shadow-xs ring-1 ring-border/40 transition-transform duration-200 ease-out motion-reduce:transition-none dark:translate-x-8"
      />
      <span
        aria-hidden="true"
        className="relative inline-flex size-8 items-center justify-center text-primary transition-colors dark:text-muted-foreground/80 dark:group-hover/theme-switch:text-foreground"
      >
        <Sun className="size-4" strokeWidth={1.9} />
      </span>
      <span
        aria-hidden="true"
        className="relative inline-flex size-8 items-center justify-center text-muted-foreground/80 transition-colors group-hover/theme-switch:text-foreground dark:text-primary dark:group-hover/theme-switch:text-primary"
      >
        <Moon className="size-4" strokeWidth={1.9} />
      </span>
    </SwitchPrimitive.Root>
  )
}

export { ThemeProvider, ThemeToggle, ThemeSegmentedToggle }
