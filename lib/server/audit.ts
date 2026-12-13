import "server-only"
import { db, type AuditAction, type AuditSeverity, type StoredAuditLog } from "./db"
import { getClientIp } from "./rate-limit"

const SENSITIVE_KEY_PATTERN =
  /password|secret|token|otp|authorization|cookie|hash|credential/i

function scrubMetadata(
  input?: Record<string, unknown>
): Record<string, unknown> {
  if (!input) return {}
  const safe: Record<string, unknown> = {}

  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      safe[key] = "[REDACTED]"
      continue
    }

    if (value && typeof value === "object" && !Array.isArray(value)) {
      safe[key] = scrubMetadata(value as Record<string, unknown>)
    } else if (typeof value === "string") {
      safe[key] = value.slice(0, 256)
    } else {
      safe[key] = value
    }
  }

  return safe
}

export async function recordAuditEvent(input: {
  request?: Request
  action: AuditAction
  severity?: AuditSeverity
  actorUserId?: string | null
  actorEmail?: string | null
  metadata?: Record<string, unknown>
}): Promise<StoredAuditLog> {
  const ip = input.request ? getClientIp(input.request) : "system"
  const rawUa = input.request?.headers.get("user-agent") ?? "unknown"
  const userAgent = rawUa.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 200)

  return db.auditLogs.append({
    action: input.action,
    severity: input.severity ?? "INFO",
    actorUserId: input.actorUserId ?? null,
    actorEmail: input.actorEmail ? input.actorEmail.toLowerCase() : null,
    ip,
    userAgent,
    metadata: scrubMetadata(input.metadata),
  })
}
