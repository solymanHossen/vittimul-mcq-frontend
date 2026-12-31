import type { Metadata } from "next"
import { auth } from "@/auth"
import { ExamRoomClient } from "@/components/platform/exam-room-client"

export const metadata: Metadata = { title: "Exam Room" }
import { prisma } from "@/lib/server/prisma"
import { getExamVideoGateForUser } from "@/lib/server/video-gate-service"
import {
  getExamResultForUser,
  type ExamResultServiceOutput,
} from "@/lib/server/live-result-service"
import { isLiveExamResultSealed } from "@/lib/live-exam-policy"
import { DEFAULT_BRAND_COLOR, normalizeHexColor } from "@/lib/brand-colors"
import { normalizeBrandIcon } from "@/lib/category-icons"
import type { ExamVideoGateInfo } from "@/types/domain"

interface ExamRoomPageProps {
  params: Promise<{ examId: string }>
  searchParams: Promise<{
    challengeId?: string
    view?: string
    attemptId?: string
    mode?: string
  }>
}

export default async function ExamRoomPage({
  params,
  searchParams,
}: ExamRoomPageProps) {
  const { examId } = await params
  const { challengeId, view, attemptId, mode } = await searchParams
  const initialExamMode =
    mode?.toUpperCase() === "OMR" ? ("OMR" as const) : ("IN_APP" as const)

  let examCategory:
    | { name: string; code: string; brandColor: string; brandIcon: string }
    | undefined
  let initialVideoGate: ExamVideoGateInfo | null = null
  let initialResult: Extract<ExamResultServiceOutput, { ok: true }> | null =
    null

  try {
    const [session, exam] = await Promise.all([
      auth(),
      prisma.exam.findUnique({
        where: { id: examId },
        select: {
          type: true,
          status: true,
          endsAt: true,
          targetTrack: true,
          categoryRef: {
            select: {
              name: true,
              code: true,
              brandColor: true,
              brandIcon: true,
            },
          },
        },
      }),
    ])

    if (session?.user) {
      const endsAtMs = exam?.endsAt ? exam.endsAt.getTime() : null
      const liveSealed = exam
        ? isLiveExamResultSealed({
            type: exam.type,
            status: exam.status,
            endsAtMs,
          })
        : false

      // Load existing result directly if requested (?view=result) OR if user already submitted while Live Exam is sealed
      if (view === "result" || attemptId || (!challengeId && liveSealed)) {
        const existingRes = await getExamResultForUser(session.user.id, examId, {
          attemptId: attemptId ?? null,
        })
        if (existingRes.ok) {
          initialResult = existingRes
        }
      }

      if (!initialResult) {
        initialVideoGate = await getExamVideoGateForUser(
          session.user.id,
          examId,
          challengeId ?? null
        )
      }
    }

    if (exam?.categoryRef) {
      examCategory = {
        name: exam.categoryRef.name,
        code: exam.categoryRef.code,
        brandColor: normalizeHexColor(
          exam.categoryRef.brandColor,
          DEFAULT_BRAND_COLOR
        ),
        brandIcon: normalizeBrandIcon(exam.categoryRef.brandIcon),
      }
    } else if (exam?.targetTrack) {
      const byTrack = await prisma.examCategory.findUnique({
        where: { code: exam.targetTrack },
        select: {
          name: true,
          code: true,
          brandColor: true,
          brandIcon: true,
        },
      })
      if (byTrack) {
        examCategory = {
          name: byTrack.name,
          code: byTrack.code,
          brandColor: normalizeHexColor(
            byTrack.brandColor,
            DEFAULT_BRAND_COLOR
          ),
          brandIcon: normalizeBrandIcon(byTrack.brandIcon),
        }
      }
    }
  } catch {
    // non-blocking fallback if DB unavailable
  }

  return (
    <ExamRoomClient
      examId={examId}
      challengeId={challengeId}
      initialExamMode={initialExamMode}
      examCategory={examCategory}
      initialVideoGate={initialVideoGate}
      initialResult={initialResult}
    />
  )
}
