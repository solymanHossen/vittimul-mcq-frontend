import type {
  NotificationCategory,
  WorkspaceNotification,
} from "@/types/domain"

export type NotificationTone =
  | "primary"
  | "success"
  | "warning"
  | "destructive"
  | "muted"

export interface NotificationTypeMeta {
  category: NotificationCategory
  label: string
  tone: NotificationTone
}

const TYPE_META_MAP: Record<string, NotificationTypeMeta> = {
  LIVE_EXAM: { category: "EXAMS", label: "Live Exam", tone: "primary" },
  EXAM_SUBMITTED: {
    category: "EXAMS",
    label: "Exam Result",
    tone: "success",
  },
  EXAM_RESULT: { category: "EXAMS", label: "Result Published", tone: "success" },
  EXAM_REMINDER: { category: "EXAMS", label: "Exam Reminder", tone: "warning" },
  REVIEW_DUE: { category: "STUDY", label: "Spaced Review", tone: "warning" },
  QUEST_COMPLETE: { category: "STUDY", label: "Quest Milestone", tone: "success" },
  VIDEO_LESSON: { category: "STUDY", label: "Video Lesson", tone: "primary" },
  STUDY_RESOURCE: {
    category: "STUDY",
    label: "Study Material",
    tone: "primary",
  },
  BATTLE_RESULT: { category: "SOCIAL", label: "1v1 Battle", tone: "primary" },
  CHALLENGE_INVITE: {
    category: "SOCIAL",
    label: "Challenge",
    tone: "warning",
  },
  COMMUNITY_REPLY: {
    category: "SOCIAL",
    label: "Community",
    tone: "primary",
  },
  DIRECT_MESSAGE: { category: "SOCIAL", label: "Message", tone: "primary" },
  REPORT_RESOLVED: {
    category: "SYSTEM",
    label: "Report Update",
    tone: "success",
  },
  CORRECTION: { category: "SYSTEM", label: "Correction", tone: "warning" },
  PAYMENT: { category: "SYSTEM", label: "Billing", tone: "success" },
  SUBSCRIPTION: { category: "SYSTEM", label: "Plan Update", tone: "primary" },
  SYSTEM: { category: "SYSTEM", label: "System", tone: "muted" },
}

const CATEGORY_TYPES: Record<NotificationCategory, readonly string[]> = {
  EXAMS: ["LIVE_EXAM", "EXAM_SUBMITTED", "EXAM_RESULT", "EXAM_REMINDER"],
  STUDY: ["REVIEW_DUE", "QUEST_COMPLETE", "VIDEO_LESSON", "STUDY_RESOURCE"],
  SOCIAL: [
    "BATTLE_RESULT",
    "CHALLENGE_INVITE",
    "COMMUNITY_REPLY",
    "DIRECT_MESSAGE",
  ],
  SYSTEM: [
    "REPORT_RESOLVED",
    "CORRECTION",
    "PAYMENT",
    "SUBSCRIPTION",
    "SYSTEM",
  ],
}

export function getNotificationMeta(type?: string | null): NotificationTypeMeta {
  const key = (type ?? "SYSTEM").trim().toUpperCase()
  return (
    TYPE_META_MAP[key] ?? {
      category: key.includes("EXAM")
        ? "EXAMS"
        : key.includes("REVIEW") || key.includes("QUEST") || key.includes("STUDY")
          ? "STUDY"
          : key.includes("BATTLE") ||
              key.includes("CHALLENGE") ||
              key.includes("MESSAGE") ||
              key.includes("COMMUNITY")
            ? "SOCIAL"
            : "SYSTEM",
      label: "Update",
      tone: "muted",
    }
  )
}

export function getNotificationCategory(
  type?: string | null
): NotificationCategory {
  return getNotificationMeta(type).category
}

export function getNotificationTypesForCategory(
  category: NotificationCategory
): readonly string[] {
  return CATEGORY_TYPES[category]
}

/**
 * Allows only safe internal relative app paths to prevent open redirects or
 * `javascript:` URI injection from notification JSON payloads.
 */
export function sanitizeNotificationHref(raw: unknown): string {
  if (typeof raw !== "string") return "/dashboard"
  const trimmed = raw.trim()
  if (
    !trimmed ||
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(trimmed)
  ) {
    return "/dashboard"
  }
  return trimmed.slice(0, 300)
}

/** Strictly parses unsigned numeric BigInt notification IDs (`1..9223372036854775807`). */
export function parseNotificationBigIntId(raw: string): bigint | null {
  const trimmed = raw.trim()
  if (!/^\d{1,19}$/.test(trimmed)) return null
  try {
    const value = BigInt(trimmed)
    if (value <= BigInt(0) || value > BigInt("9223372036854775807")) {
      return null
    }
    return value
  } catch {
    return null
  }
}

export function formatNotificationRelativeTime(
  createdAtMs: number,
  nowMs = Date.now()
): string {
  const diffSec = Math.max(0, Math.floor((nowMs - createdAtMs) / 1000))
  if (diffSec < 60) return "Just now"
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDay = Math.floor(diffHr / 24)
  if (diffDay === 1) return "Yesterday"
  if (diffDay < 7) return `${diffDay}d ago`
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
  }).format(new Date(createdAtMs))
}

export function groupNotificationsByDay(
  items: WorkspaceNotification[],
  nowMs = Date.now()
): Array<{ label: string; items: WorkspaceNotification[] }> {
  const now = new Date(nowMs)
  const startOfToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime()
  const startOfYesterday = startOfToday - 86_400_000

  const today: WorkspaceNotification[] = []
  const yesterday: WorkspaceNotification[] = []
  const earlier: WorkspaceNotification[] = []

  for (const item of items) {
    if (item.createdAtMs >= startOfToday) today.push(item)
    else if (item.createdAtMs >= startOfYesterday) yesterday.push(item)
    else earlier.push(item)
  }

  const groups: Array<{ label: string; items: WorkspaceNotification[] }> = []
  if (today.length > 0) groups.push({ label: "Today", items: today })
  if (yesterday.length > 0)
    groups.push({ label: "Yesterday", items: yesterday })
  if (earlier.length > 0) groups.push({ label: "Earlier", items: earlier })
  return groups
}

export function formatUnreadBadge(count: number): string {
  if (count <= 0) return ""
  if (count > 99) return "99+"
  return String(count)
}
