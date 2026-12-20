import type { ContentStatus, ExamType } from "@/types/domain"

export interface ExamReleaseWindow {
  type: ExamType
  status?: ContentStatus | string | null
  endsAtMs?: number | null
}

/**
 * Industry-standard Live MCQ anti-leak policy:
 * - Practice, Custom Sprint, Archive, Micro Drill, and Friend Challenge exams
 *   always release scores, answer keys, and explanations immediately.
 * - Active windowed LIVE_MODEL_TEST exams (`endsAtMs > now`) seal all correct
 *   answers, explanations, and scores until the global live window closes (`endsAtMs`)
 *   so early finishers cannot leak answers while other candidates are still taking the exam.
 * - Once `now >= endsAtMs` (or the exam is archived), results, merit rank,
 *   answer keys, and explanations unlock for every participant simultaneously.
 */
export function isLiveExamResultSealed(
  exam: ExamReleaseWindow,
  nowMs: number = Date.now()
): boolean {
  if (exam.type !== "LIVE_MODEL_TEST") return false
  if (exam.status === "ARCHIVED") return false
  if (typeof exam.endsAtMs !== "number" || !Number.isFinite(exam.endsAtMs)) {
    return false
  }
  return exam.endsAtMs > nowMs
}

export function isLiveExamConcluded(
  exam: ExamReleaseWindow,
  nowMs: number = Date.now()
): boolean {
  if (exam.type !== "LIVE_MODEL_TEST") return false
  if (exam.status === "ARCHIVED") return true
  if (typeof exam.endsAtMs !== "number" || !Number.isFinite(exam.endsAtMs)) {
    return false
  }
  return exam.endsAtMs <= nowMs
}

export function formatResultCountdown(remainingMs: number): string {
  const safeSec = Math.max(0, Math.ceil(remainingMs / 1000))
  const days = Math.floor(safeSec / 86_400)
  const hours = Math.floor((safeSec % 86_400) / 3_600)
  const minutes = Math.floor((safeSec % 3_600) / 60)
  const seconds = safeSec % 60

  const hh = String(hours).padStart(2, "0")
  const mm = String(minutes).padStart(2, "0")
  const ss = String(seconds).padStart(2, "0")
  return days > 0 ? `${days}d ${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`
}
