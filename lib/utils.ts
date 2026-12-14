import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Extracts 1–2 uppercase initials from a display name or fallback email/handle.
 */
export function getInitials(
  name?: string | null,
  fallback = "US"
): string {
  const source = (name || fallback).trim()
  if (!source) return "US"
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}
