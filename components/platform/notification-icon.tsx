import {
  Bell,
  BookOpen,
  CheckCircle2,
  CreditCard,
  Gamepad2,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Swords,
  Timer,
} from "lucide-react"
import { getNotificationMeta, type NotificationTone } from "@/lib/notifications"
import { cn } from "@/lib/utils"

const TONE_CLASS_MAP: Record<NotificationTone, string> = {
  primary: "bg-accent text-accent-text",
  success: "bg-success-subtle text-success",
  warning: "bg-warning-subtle text-warning",
  destructive: "bg-destructive-subtle text-destructive-text",
  muted: "bg-muted text-muted-foreground",
}

function renderNotificationIcon(type: string | null | undefined, size: "sm" | "md") {
  const key = (type ?? "SYSTEM").trim().toUpperCase()
  const iconClass = size === "md" ? "size-5" : "size-4"
  switch (key) {
    case "LIVE_EXAM":
    case "EXAM_REMINDER":
      return <Timer className={iconClass} strokeWidth={2} />
    case "EXAM_SUBMITTED":
    case "EXAM_RESULT":
    case "REPORT_RESOLVED":
      return <CheckCircle2 className={iconClass} strokeWidth={2} />
    case "REVIEW_DUE":
    case "VIDEO_LESSON":
    case "STUDY_RESOURCE":
      return <BookOpen className={iconClass} strokeWidth={2} />
    case "QUEST_COMPLETE":
      return <Gamepad2 className={iconClass} strokeWidth={2} />
    case "BATTLE_RESULT":
    case "CHALLENGE_INVITE":
      return <Swords className={iconClass} strokeWidth={2} />
    case "COMMUNITY_REPLY":
    case "DIRECT_MESSAGE":
      return <MessageSquare className={iconClass} strokeWidth={2} />
    case "PAYMENT":
    case "SUBSCRIPTION":
      return <CreditCard className={iconClass} strokeWidth={2} />
    case "CORRECTION":
      return <ShieldCheck className={iconClass} strokeWidth={2} />
    case "SYSTEM":
      return <Sparkles className={iconClass} strokeWidth={2} />
    default:
      return <Bell className={iconClass} strokeWidth={2} />
  }
}

export function NotificationIcon({
  type,
  size = "sm",
  className,
}: {
  type?: string | null
  size?: "sm" | "md"
  className?: string
}) {
  const meta = getNotificationMeta(type)
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-lg",
        size === "md" ? "size-10" : "size-8",
        TONE_CLASS_MAP[meta.tone],
        className
      )}
    >
      {renderNotificationIcon(type, size)}
    </span>
  )
}
